"""Upload approved local listing metadata to the existing editable iOS version.

Default is read-only preflight. --apply performs only the user's authorized
app-info and version-localization writes, followed by GET verification. A
baseline and per-resource outcomes are stored locally; no key/token is printed.
This script never submits an app or modifies pricing, availability or IAPs.
"""
import argparse
import base64
import hashlib
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature

ROOT = Path(__file__).parent
METADATA = ROOT / 'fastlane' / 'metadata'
APP_ID = '6789775308'
ORIGIN = 'https://api.appstoreconnect.apple.com'
STATE = ROOT / 'asc-localization-upload-state.json'
BASELINE = ROOT / 'asc-localization-baseline.json'
LOCALES = '''ar-SA bn-BD ca cs da de-DE el en-AU en-CA en-GB en-US es-ES es-MX
fi fr-CA fr-FR gu-IN he hi hr hu id it ja kn-IN ko ml-IN mr-IN ms
nl-NL no or-IN pa-IN pl pt-BR pt-PT ro ru sk sl-SI sv ta-IN te-IN th
tr uk ur-PK vi zh-Hans zh-Hant'''.split()


class StopUpload(Exception):
    pass


def b64(value):
    return base64.urlsafe_b64encode(value).rstrip(b'=').decode('ascii')


def token(config, key):
    now = int(time.time())
    header = b64(json.dumps({'alg': 'ES256', 'kid': config['key_id'], 'typ': 'JWT'}, separators=(',', ':')).encode())
    payload = b64(json.dumps({'iss': config['issuer_id'], 'iat': now, 'exp': now + 600,
                              'aud': 'appstoreconnect-v1'}, separators=(',', ':')).encode())
    message = f'{header}.{payload}'.encode('ascii')
    r, s = decode_dss_signature(key.sign(message, ec.ECDSA(hashes.SHA256())))
    return message.decode('ascii') + '.' + b64(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    for script in ('validate_locales.py', 'validate_subscription_durations.py'):
        result = subprocess.run([sys.executable, '-B', str(ROOT / script)], capture_output=True, text=True, encoding='utf-8')
        if result.returncode:
            raise SystemExit(f'Validation failed: {script}\n{result.stdout}\n{result.stderr}')
    config = json.loads((Path.home() / '.vibe-aso' / 'config.json').read_text(encoding='utf-8-sig'))['asc']
    config['key_id'] = os.environ.get('ASC_KEY_ID') or config.get('key_id')
    config['issuer_id'] = os.environ.get('ASC_ISSUER_ID') or config.get('issuer_id')
    key_path = os.environ.get('ASC_P8') or config.get('p8_path')
    key = serialization.load_pem_private_key(Path(key_path).expanduser().read_bytes(), password=None)
    if not isinstance(key, ec.EllipticCurvePrivateKey) or not isinstance(key.curve, ec.SECP256R1):
        raise SystemExit('App Store Connect key is not an EC P-256 private key.')

    def request(method, path, body=None):
        url = path if path.startswith('https://') else ORIGIN + path
        parsed = urlparse(url)
        if parsed.scheme != 'https' or parsed.netloc != 'api.appstoreconnect.apple.com':
            raise StopUpload('Unexpected API host in pagination link.')
        payload = None if body is None else json.dumps(body, ensure_ascii=False).encode('utf-8')
        req = Request(url, data=payload, method=method, headers={
            'Authorization': 'Bearer ' + token(config, key), 'Content-Type': 'application/json'})
        try:
            with urlopen(req, timeout=30) as response:
                raw = response.read()
                return response.status, json.loads(raw) if raw else {}
        except HTTPError as exc:
            raw = exc.read().decode('utf-8', errors='replace')
            try:
                error = json.loads(raw)
            except ValueError:
                error = {'errors': [{'detail': raw[:300]}]}
            if exc.code in (401, 403, 429) or exc.code >= 500:
                raise StopUpload(f'HTTP {exc.code}; Retry-After={exc.headers.get("Retry-After")}; '
                                 f'errors={json.dumps(error.get("errors", []), ensure_ascii=False)[:1000]}')
            return exc.code, error
        except (URLError, TimeoutError, OSError, ValueError) as exc:
            # A failed connection after a write may have committed: stop and
            # GET current state before any later resume, never blindly retry.
            raise StopUpload(f'{type(exc).__name__}: {exc}; write outcome may be unknown') from exc

    def get_pages(path):
        result = []
        while path:
            status, payload = request('GET', path)
            if status != 200:
                raise StopUpload(f'GET failed HTTP {status}: {json.dumps(payload, ensure_ascii=False)[:1000]}')
            data = payload.get('data')
            result.extend(data if isinstance(data, list) else [data])
            path = payload.get('links', {}).get('next')
        return result

    versions = get_pages(f'/v1/apps/{APP_ID}/appStoreVersions?limit=50')
    versions = [x for x in versions if x['attributes'].get('platform') == 'IOS'
                and x['attributes'].get('appVersionState', x['attributes'].get('appStoreState')) == 'PREPARE_FOR_SUBMISSION']
    infos = get_pages(f'/v1/apps/{APP_ID}/appInfos?limit=50')
    infos = [x for x in infos if x['attributes'].get('state', x['attributes'].get('appStoreState')) == 'PREPARE_FOR_SUBMISSION']
    if len(versions) != 1 or len(infos) != 1:
        raise StopUpload(f'Expected one editable iOS version and one editable app info; found {len(versions)} and {len(infos)}.')
    version_id, info_id = versions[0]['id'], infos[0]['id']
    info_items = get_pages(f'/v1/appInfos/{info_id}/appInfoLocalizations?limit=200')
    version_items = get_pages(f'/v1/appStoreVersions/{version_id}/appStoreVersionLocalizations?limit=200')
    info_by_locale = {x['attributes']['locale']: x for x in info_items}
    version_by_locale = {x['attributes']['locale']: x for x in version_items}
    if len(info_by_locale) != len(info_items) or len(version_by_locale) != len(version_items):
        raise StopUpload('Duplicate locale returned by API; no writes attempted.')

    desired = {}
    for locale in LOCALES:
        folder = METADATA / locale
        read = lambda field: (folder / f'{field}.txt').read_text(encoding='utf-8-sig').strip()
        desired[locale] = {
            'info': {'name': read('name'), 'subtitle': read('subtitle'), 'privacyPolicyUrl': read('privacy_url')},
            'version': {'description': read('description'), 'keywords': read('keywords'),
                        'promotionalText': read('promotional_text'), 'supportUrl': read('support_url')},
        }
    if desired['en-US']['info']['name'] != 'Focus Training: Tempo' or desired['en-US']['info']['subtitle'] != 'Stop Procrastination':
        raise StopUpload('The approved US name or subtitle differs from the local draft.')
    digest = hashlib.sha256(json.dumps(desired, ensure_ascii=False, sort_keys=True).encode('utf-8')).hexdigest()
    print(f'Preflight: {len(LOCALES)} validated locales; version {versions[0]["attributes"].get("versionString")}; '
          f'currently {len(info_items)} app-info and {len(version_items)} version localizations; draft SHA-256 {digest}.', flush=True)
    if not args.apply:
        for surface, collection in (('info', info_by_locale), ('version', version_by_locale)):
            missing = []
            mismatched = {}
            for locale in LOCALES:
                item = collection.get(locale)
                if not item:
                    missing.append(locale)
                    continue
                diffs = [k for k, v in desired[locale][surface].items() if item['attributes'].get(k) != v]
                if diffs:
                    mismatched[locale] = diffs
            print(f'{surface}: {len(LOCALES) - len(missing) - len(mismatched)}/{len(LOCALES)} match; '
                  f'missing={missing}; mismatched={mismatched}', flush=True)
        return

    if STATE.exists():
        state = json.loads(STATE.read_text(encoding='utf-8'))
        if state['draft_sha256'] != digest or state['version_id'] != version_id or state['app_info_id'] != info_id:
            raise StopUpload('Existing upload state does not match current draft or target; inspect before resuming.')
    else:
        if BASELINE.exists():
            raise StopUpload('Baseline already exists but upload state does not; inspect before proceeding.')
        BASELINE.write_text(json.dumps({'captured_at': datetime.now(timezone.utc).isoformat(),
            'version_id': version_id, 'app_info_id': info_id, 'app_info_localizations': info_items,
            'version_localizations': version_items}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        state = {'created_at': datetime.now(timezone.utc).isoformat(), 'draft_sha256': digest,
                 'version_id': version_id, 'app_info_id': info_id, 'results': {}}

    def save():
        temp = STATE.with_suffix('.tmp')
        temp.write_text(json.dumps(state, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        temp.replace(STATE)

    save()
    for surface, resource_type, parent_type, parent_id in (
        ('info', 'appInfoLocalizations', 'appInfos', info_id),
        ('version', 'appStoreVersionLocalizations', 'appStoreVersions', version_id),
    ):
        # ASC can automatically create a matching version localization while an
        # app-info localization is created. Refresh once between the two passes.
        if surface == 'version':
            version_items = get_pages(f'/v1/appStoreVersions/{version_id}/appStoreVersionLocalizations?limit=200')
            version_by_locale = {x['attributes']['locale']: x for x in version_items}
            if len(version_by_locale) != len(version_items):
                raise StopUpload('Duplicate version locale returned during refresh.')
        collection = info_by_locale if surface == 'info' else version_by_locale
        for locale in LOCALES:
            state['results'].setdefault(locale, {})
            if surface == 'version' and state['results'][locale].get('info', {}).get('status') != 'verified':
                state['results'][locale][surface] = {'status': 'skipped', 'reason': 'app-info localization not verified'}
                save()
                print(f'{locale}/{surface}: skipped because app info was not verified', flush=True)
                continue
            attrs = desired[locale][surface]
            existing = collection.get(locale)
            if existing and all(existing['attributes'].get(k) == v for k, v in attrs.items()):
                state['results'][locale][surface] = {'status': 'verified', 'id': existing['id'], 'action': 'already matched'}
                save()
                continue
            if existing:
                method, path = 'PATCH', f'/v1/{resource_type}/{existing["id"]}'
                data = {'type': resource_type, 'id': existing['id'], 'attributes': attrs}
            else:
                method, path = 'POST', f'/v1/{resource_type}'
                relationship = 'appInfo' if surface == 'info' else 'appStoreVersion'
                data = {'type': resource_type, 'attributes': {'locale': locale, **attrs},
                        'relationships': {relationship: {'data': {'type': parent_type, 'id': parent_id}}}}
            status, payload = request(method, path, {'data': data})
            if status not in (200, 201):
                error = payload.get('errors', [])
                state['results'][locale][surface] = {'status': 'failed', 'http': status, 'errors': error}
                save()
                print(f'{locale}/{surface}: HTTP {status}; {json.dumps(error, ensure_ascii=False)[:600]}', flush=True)
                continue
            resource_id = payload.get('data', {}).get('id')
            if not resource_id:
                raise StopUpload(f'{locale}/{surface}: successful write returned no id; read back before resuming.')
            verify_status, verified = request('GET', f'/v1/{resource_type}/{resource_id}')
            returned = verified.get('data', {}).get('attributes', {})
            diffs = [k for k, v in attrs.items() if returned.get(k) != v]
            state['results'][locale][surface] = {'status': 'verified' if verify_status == 200 and not diffs else 'mismatch',
                                                  'id': resource_id, 'http': verify_status, 'mismatched_fields': diffs,
                                                  'action': method}
            save()
            print(f'{locale}/{surface}: {state["results"][locale][surface]["status"]}' +
                  (f' (fields: {", ".join(diffs)})' if diffs else ''), flush=True)
    print('Batch complete. See asc-localization-upload-state.json for verified and failed surfaces.', flush=True)


if __name__ == '__main__':
    try:
        main()
    except StopUpload as exc:
        print(f'Stopped safely: {exc}', file=sys.stderr)
        raise SystemExit(1)
