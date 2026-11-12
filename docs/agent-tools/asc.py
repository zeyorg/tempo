"""App Store Connect API client using the private vibe-aso configuration.

Examples:
  py -3 docs/agent-tools/asc.py GET /v1/apps/6789775308
  Get-Content -Raw payload.json | py -3 docs/agent-tools/asc.py PATCH /v1/appInfoLocalizations/ID

Requires Python's cryptography package. Requests must be explicitly authorized;
the caller must GET changed resources afterward to verify their values.
"""

import argparse
import base64
import json
import os
from pathlib import Path
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature


def b64(value):
    return base64.urlsafe_b64encode(value).rstrip(b'=').decode('ascii')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('method', choices=('GET', 'POST', 'PATCH', 'DELETE'))
    parser.add_argument('path', help='App Store Connect API path beginning with /v1/ or /v2/')
    args = parser.parse_args()
    if not args.path.startswith(('/v1/', '/v2/')) or '\n' in args.path or '\r' in args.path:
        parser.error('path must begin with /v1/ or /v2/')

    config_path = Path.home() / '.vibe-aso' / 'config.json'
    try:
        config = json.loads(config_path.read_text(encoding='utf-8-sig')).get('asc', {})
        key_id = os.environ.get('ASC_KEY_ID') or config.get('key_id')
        issuer = os.environ.get('ASC_ISSUER_ID') or config.get('issuer_id')
        key_path = os.environ.get('ASC_P8') or config.get('p8_path')
        if not all((key_id, issuer, key_path)):
            raise ValueError('Missing ASC key ID, issuer ID, or private key path in private configuration')
        key = serialization.load_pem_private_key(Path(key_path).expanduser().read_bytes(), password=None)
        if not isinstance(key, ec.EllipticCurvePrivateKey) or not isinstance(key.curve, ec.SECP256R1):
            raise ValueError('ASC key must be an EC P-256 private key')
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f'Configuration error: {exc}', file=sys.stderr)
        return 2

    now = int(time.time())
    header = b64(json.dumps({'alg': 'ES256', 'kid': key_id, 'typ': 'JWT'}, separators=(',', ':')).encode())
    # Leave room for clock skew under Apple's maximum 20-minute token lifetime.
    payload = b64(json.dumps({'iss': issuer, 'iat': now, 'exp': now + 600, 'aud': 'appstoreconnect-v1'}, separators=(',', ':')).encode())
    message = f'{header}.{payload}'.encode('ascii')
    r, s = decode_dss_signature(key.sign(message, ec.ECDSA(hashes.SHA256())))
    token = message.decode('ascii') + '.' + b64(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))
    body = None
    if args.method in ('POST', 'PATCH'):
        try:
            body = json.dumps(json.load(sys.stdin), ensure_ascii=False).encode('utf-8')
        except (ValueError, OSError) as exc:
            print(f'Invalid JSON on stdin: {exc}', file=sys.stderr)
            return 2
    request = Request('https://api.appstoreconnect.apple.com' + args.path, data=body, method=args.method,
                      headers={'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'})
    try:
        with urlopen(request, timeout=30) as response:
            print(f'HTTP {response.status}')
            result = response.read().decode('utf-8')
    except HTTPError as exc:
        print(f'HTTP {exc.code}', file=sys.stderr)
        print(exc.read().decode('utf-8', errors='replace'), file=sys.stderr)
        return 1
    except URLError as exc:
        print(f'Connection error: {exc.reason}', file=sys.stderr)
        return 1
    if result:
        print(result)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
