"""Resume a small, foreground AppDrift sweep; stop immediately on rate limiting.

Scores are estimates for a country/phrase, not proof of rank or conversions.
Each result is written immediately to JSONL. This script does not change listings.
"""
import datetime
import json
import os
from pathlib import Path
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import urlopen

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')

ROOT = Path(__file__).parent
RESULTS = ROOT / 'appdrift-market-results.jsonl'
# A locale can serve more than one country; these are explicit sampled markets.
MARKETS = [('de-DE', 'de'), ('fr-FR', 'fr'), ('es-ES', 'es'), ('pt-BR', 'br'),
           ('ja', 'jp'), ('en-GB', 'gb'), ('en-CA', 'ca'), ('en-AU', 'au'),
           ('es-MX', 'mx'), ('fr-CA', 'ca'), ('it', 'it'), ('nl-NL', 'nl'),
           ('ko', 'kr'), ('zh-Hant', 'tw'), ('zh-Hans', 'cn'), ('hi', 'in'),
           ('id', 'id'), ('ar-SA', 'sa'), ('tr', 'tr'), ('pl', 'pl'),
           ('sv', 'se'), ('no', 'no'), ('da', 'dk'), ('fi', 'fi'), ('pt-PT', 'pt'),
           ('th', 'th'), ('vi', 'vn'), ('ms', 'my'), ('uk', 'ua'), ('ru', 'ru'),
           ('el', 'gr'), ('he', 'il'), ('cs', 'cz'), ('hu', 'hu'), ('ro', 'ro'),
           ('sk', 'sk'), ('hr', 'hr'), ('sl-SI', 'si'), ('ca', 'es'),
           ('bn-BD', 'bd'), ('ur-PK', 'pk'), ('gu-IN', 'in'), ('kn-IN', 'in'),
           ('ml-IN', 'in'), ('mr-IN', 'in'), ('or-IN', 'in'), ('pa-IN', 'in'),
           ('ta-IN', 'in'), ('te-IN', 'in')]

done = set()
if RESULTS.exists():
    for line in RESULTS.read_text(encoding='utf-8').splitlines():
        row = json.loads(line)
        done.add((row['country'], row['keyword'].casefold()))
alternatives = ROOT / 'appdrift-alternatives.jsonl'
if alternatives.exists():
    for line in alternatives.read_text(encoding='utf-8').splitlines():
        row = json.loads(line)
        done.add((row['country'], row['keyword'].casefold()))
if os.environ.get('APPDRIFT_SKIP_503') == '1':
    errors = ROOT / 'appdrift-research-errors.jsonl'
    if errors.exists():
        for line in errors.read_text(encoding='utf-8').splitlines():
            row = json.loads(line)
            if row.get('status') == 503:
                done.add((row['country'], row['keyword'].casefold()))

budget = int(sys.argv[1]) if len(sys.argv) > 1 else 8
count = 0
attempts = 0
consecutive_unavailable = 0
for locale, country in MARKETS:
    if locale in os.environ.get('APPDRIFT_SKIP_LOCALES', '').split(','):
        continue
    folder = ROOT / 'fastlane' / 'metadata' / locale
    name = (folder / 'name.txt').read_text(encoding='utf-8-sig').strip()
    subtitle = (folder / 'subtitle.txt').read_text(encoding='utf-8-sig').strip()
    # Tempo is the trailing brand. Removing every occurrence corrupts words
    # such as Temporizador and produces false research results.
    keyword = name.removesuffix('Tempo').strip(' :：–—-')
    for phrase, surface in ((keyword, 'name'), (subtitle, 'subtitle')):
        if not phrase or (country, phrase.casefold()) in done:
            continue
        query = urlencode({'keyword': phrase, 'platform': 'ios', 'country': country})
        if attempts >= budget:
            print('Batch request limit reached; results saved.')
            sys.exit(0)
        attempts += 1
        try:
            with urlopen('https://appdrift-backend-1fabfc95f592.herokuapp.com/public/keyword-difficulty/check?' + query, timeout=20) as response:
                result = json.load(response)
            data = result.get('data')
            if not isinstance(data, dict) or not isinstance(data.get('popularity'), (int, float)) or not isinstance(data.get('difficulty'), (int, float)):
                print(f'Stopped: no usable data for {locale}/{surface}: {result.get("message")}')
                sys.exit(1)
        except HTTPError as error:
            if error.code == 503:
                consecutive_unavailable += 1
                with (ROOT / 'appdrift-research-errors.jsonl').open('a', encoding='utf-8') as output:
                    output.write(json.dumps({'queried_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                                             'locale': locale, 'country': country, 'keyword': phrase,
                                             'status': 503}, ensure_ascii=False) + '\n')
                print(f'Unavailable: HTTP 503 for {locale}/{surface}; recorded for later.', flush=True)
                if consecutive_unavailable < 2:
                    continue
                print('Stopped after two consecutive 503 responses.')
                sys.exit(1)
            print(f'Stopped: HTTP {error.code} for {locale}/{surface}; Retry-After={error.headers.get("Retry-After")}; no retries in this run.')
            sys.exit(1)
        except (URLError, TimeoutError, ValueError) as error:
            print(f'Stopped: {type(error).__name__} for {locale}/{surface}: {error}')
            sys.exit(1)
        row = {'queried_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
               'locale': locale, 'country': country, 'surface': surface, 'keyword': phrase,
               'popularity': data['popularity'], 'difficulty': data['difficulty'],
               'result_count': data.get('resultCount'),
               'top_apps': [{'title': a.get('title'), 'reviews': a.get('reviews')} for a in data.get('topApps', [])[:5]],
               'measured_at': data.get('measuredAt'), 'freshness': data.get('freshness')}
        consecutive_unavailable = 0
        with RESULTS.open('a', encoding='utf-8') as output:
            output.write(json.dumps(row, ensure_ascii=False) + '\n')
        done.add((country, phrase.casefold()))
        count += 1
        print(f'{locale}/{country} {phrase}: popularity {data["popularity"]}, difficulty {data["difficulty"]}', flush=True)
        if attempts >= budget:
            print('Batch limit reached; results saved.')
            sys.exit(0)
print('Candidate queue exhausted.')
