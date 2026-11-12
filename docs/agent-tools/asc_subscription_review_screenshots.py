"""Attach one authorized local screenshot to Tempo's three subscription records.

Defaults to read-only checks. --apply reserves each empty screenshot resource,
uploads exactly the provided bytes through Apple's prescribed operations,
commits the MD5 checksum, and verifies the resource and subscription readback.
It never submits a subscription or app and does not replace existing images.
"""
import argparse
import hashlib
import json
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from PIL import Image

ASC = Path(__file__).parent / 'asc.py'
LOG_DIR = Path(__file__).resolve().parents[1] / 'release'
SUBSCRIPTIONS = {
    'annual': '6825622495',
    'monthly': '6825621782',
    'weekly': '6825620362',
}
RESOURCE = 'subscriptionAppStoreReviewScreenshots'


def asc(method, path, body=None):
    result = subprocess.run([sys.executable, str(ASC), method, path],
        input=None if body is None else json.dumps(body, ensure_ascii=False),
        capture_output=True, text=True, encoding='utf-8')
    if result.returncode:
        # The client never emits its token. Bound error output to avoid logging
        # response data unrelated to the requested resource.
        raise RuntimeError(f'ASC {method} {path}: {result.stderr[:1200]}')
    parts = result.stdout.split('\n', 1)
    return json.loads(parts[1]) if len(parts) > 1 and parts[1].strip() else {}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('image', type=Path)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--retry-log', action='store_true', help='Use a separate receipt after an inspected failed attempt.')
    args = parser.parse_args()
    log = LOG_DIR / ('subscription-review-screenshot-retry-1242.json' if args.retry_log
                     else 'subscription-review-screenshot-upload.json')
    image = args.image.resolve(strict=True)
    with Image.open(image) as picture:
        picture.verify()
    with Image.open(image) as picture:
        if picture.format not in ('PNG', 'JPEG'):
            raise SystemExit('Expected an unmodified PNG or JPEG screenshot.')
        width, height, image_format = *picture.size, picture.format
    data = image.read_bytes()
    md5 = hashlib.md5(data, usedforsecurity=False).hexdigest()
    sha256 = hashlib.sha256(data).hexdigest()
    print(f'Image: {image_format} {width}x{height}, {len(data)} bytes; SHA-256 {sha256}', flush=True)

    current = {}
    for plan, subscription_id in SUBSCRIPTIONS.items():
        subscription = asc('GET', f'/v1/subscriptions/{subscription_id}')['data']
        screenshot = asc('GET', f'/v1/subscriptions/{subscription_id}/appStoreReviewScreenshot').get('data')
        current[plan] = screenshot
        print(f'{plan}: subscription {subscription["attributes"].get("state")}; '
              f'review screenshot {"present" if screenshot else "absent"}', flush=True)
        if screenshot:
            raise SystemExit(f'{plan}: existing screenshot detected; stopped without replacing it.')
    if not args.apply:
        return
    if log.exists():
        raise SystemExit(f'{log.name} already exists; inspect existing upload state before any retry.')

    results = {'started_at': datetime.now(timezone.utc).isoformat(), 'source_sha256': sha256,
               'source_md5': md5, 'source_bytes': len(data), 'source_dimensions': [width, height],
               'plans': {}}

    def save():
        temp = log.with_suffix('.tmp')
        temp.write_text(json.dumps(results, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        temp.replace(log)

    save()
    for plan, subscription_id in SUBSCRIPTIONS.items():
        results['plans'][plan] = {'subscription_id': subscription_id, 'status': 'reserving'}
        save()
        payload = {'data': {'type': RESOURCE,
            'attributes': {'fileName': image.name, 'fileSize': len(data)},
            'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': subscription_id}}}}}
        reserved = asc('POST', '/v1/subscriptionAppStoreReviewScreenshots', payload)['data']
        screenshot_id = reserved['id']
        results['plans'][plan].update({'screenshot_id': screenshot_id, 'status': 'reserved'})
        save()
        operations = reserved.get('attributes', {}).get('uploadOperations') or []
        ranges = sorted((int(op['offset']), int(op['offset']) + int(op['length'])) for op in operations)
        cursor = 0
        for start, end in ranges:
            if start != cursor or end <= start or end > len(data):
                raise RuntimeError(f'{plan}: invalid upload ranges; resource {screenshot_id} remains reserved.')
            cursor = end
        if cursor != len(data):
            raise RuntimeError(f'{plan}: incomplete upload operations; resource {screenshot_id} remains reserved.')
        for op in operations:
            parsed = urlparse(op['url'])
            if parsed.scheme != 'https' or not parsed.netloc or op['method'] not in ('PUT', 'POST'):
                raise RuntimeError(f'{plan}: invalid upload operation; resource {screenshot_id} remains reserved.')
            offset, length = int(op['offset']), int(op['length'])
            headers = {h['name']: h['value'] for h in op.get('requestHeaders', [])}
            request = Request(op['url'], data=data[offset:offset + length], headers=headers, method=op['method'])
            try:
                with urlopen(request, timeout=60) as response:
                    if not 200 <= response.status < 300:
                        raise RuntimeError(f'{plan}: asset upload returned HTTP {response.status}.')
            except (HTTPError, URLError, OSError) as exc:
                # Presigned URLs and headers are never printed or saved.
                raise RuntimeError(f'{plan}: asset upload failed ({type(exc).__name__}); '
                                   f'resource {screenshot_id} remains reserved.') from None
        results['plans'][plan]['status'] = 'uploaded_uncommitted'
        save()
        asc('PATCH', f'/v1/{RESOURCE}/{screenshot_id}', {'data': {'type': RESOURCE, 'id': screenshot_id,
            'attributes': {'uploaded': True, 'sourceFileChecksum': md5}}})
        results['plans'][plan]['status'] = 'committed_processing'
        save()
        for attempt in range(6):
            resource = asc('GET', f'/v1/{RESOURCE}/{screenshot_id}')['data']
            attrs = resource.get('attributes', {})
            delivery = attrs.get('assetDeliveryState') or {}
            status = delivery.get('state')
            if status in ('COMPLETE', 'FAILED'):
                break
            if attempt < 5:
                time.sleep(2)
        attached = asc('GET', f'/v1/subscriptions/{subscription_id}/appStoreReviewScreenshot').get('data')
        subscription = asc('GET', f'/v1/subscriptions/{subscription_id}')['data']
        same_id = bool(attached and attached.get('id') == screenshot_id)
        checksum = attrs.get('sourceFileChecksum')
        checksum_matches = checksum is not None and checksum.lower() == md5.lower()
        verified = status == 'COMPLETE' and same_id and checksum_matches
        results['plans'][plan].update({'status': 'verified' if verified else 'unverified',
            'asset_state': status, 'attached_id_matches': same_id, 'checksum_matches': checksum_matches,
            'asset_errors': delivery.get('errors', []), 'subscription_state': subscription['attributes'].get('state')})
        save()
        print(f'{plan}: {results["plans"][plan]["status"]}; asset={status}; '
              f'attachment={same_id}; checksum={checksum_matches}; '
              f'subscription={results["plans"][plan]["subscription_state"]}', flush=True)
        if not verified:
            raise RuntimeError(f'{plan}: screenshot has not been fully verified; stopped before the next plan.')
    results['finished_at'] = datetime.now(timezone.utc).isoformat()
    save()


if __name__ == '__main__':
    try:
        main()
    except (RuntimeError, OSError, ValueError, KeyError) as exc:
        print(f'Stopped: {exc}', file=sys.stderr)
        raise SystemExit(1)
