"""Build a conservative locale coverage snapshot from saved AppDrift records.

No network calls; exact country/phrase matches only. Structural coverage is not
proof of relevant intent, language quality, rankings, conversion or completion.
"""
import ast
import csv
import json
from pathlib import Path

root = Path(__file__).parent
source = ast.parse((root / 'research_appdrift.py').read_text(encoding='utf-8'))
markets = next(ast.literal_eval(node.value) for node in source.body
               if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == 'MARKETS' for t in node.targets))
records = {}
for name in ('appdrift-market-results.jsonl', 'appdrift-alternatives.jsonl'):
    path = root / name
    if path.exists():
        for line in path.read_text(encoding='utf-8').splitlines():
            row = json.loads(line)
            key = (row['country'], row['keyword'].casefold().strip())
            previous = records.get(key)
            if previous is None or row['queried_at'] > previous['queried_at']:
                records[key] = row

historical = json.loads((root / 'appdrift-us-historical.json').read_text(encoding='utf-8'))['scores']

def field_status(country, phrase):
    row = records.get((country, phrase.casefold().strip()))
    if not row and country == 'us':
        row = historical.get(phrase.casefold().strip())
        if row:
            return f"{row['popularity']}/{row['difficulty']} (historical text record)"
    if not row:
        return 'unverified'
    return f"{row['popularity']}/{row['difficulty']}" + (' (estimate <=5)' if row['popularity'] <= 5 else '')

output = root / 'locale-keyword-progress.csv'
with output.open('w', encoding='utf-8', newline='') as f:
    writer = csv.writer(f)
    writer.writerow(('locale', 'sample_country', 'name_phrase', 'name_popularity_difficulty',
                     'subtitle_phrase', 'subtitle_popularity_difficulty', 'keyword_phrases',
                     'keyword_phrases_with_exact_saved_score', 'status'))
    us_folder = root / 'fastlane' / 'metadata' / 'en-US'
    us_name = (us_folder / 'name.txt').read_text(encoding='utf-8-sig').strip().removesuffix('Tempo').strip(' :：–—-')
    us_subtitle = (us_folder / 'subtitle.txt').read_text(encoding='utf-8-sig').strip()
    us_phrases = [x.strip() for x in (us_folder / 'keywords.txt').read_text(encoding='utf-8-sig').split(',') if x.strip()]
    us_scored = sum(field_status('us', phrase) != 'unverified' for phrase in us_phrases)
    writer.writerow(('en-US', 'us', us_name, field_status('us', us_name),
                     us_subtitle, field_status('us', us_subtitle), len(us_phrases), us_scored,
                     'US working draft selected; performance unverified'))
    for locale, country in markets:
        folder = root / 'fastlane' / 'metadata' / locale
        name = (folder / 'name.txt').read_text(encoding='utf-8-sig').strip().removesuffix('Tempo').strip(' :：–—-')
        subtitle = (folder / 'subtitle.txt').read_text(encoding='utf-8-sig').strip()
        phrases = [x.strip() for x in (folder / 'keywords.txt').read_text(encoding='utf-8-sig').strip().split(',') if x.strip()]
        scored = sum((country, phrase.casefold()) in records for phrase in phrases)
        writer.writerow((locale, country, name, field_status(country, name), subtitle,
                         field_status(country, subtitle), len(phrases), scored,
                         'pending: intent, alternatives, local wording and keyword field review'))
print(f'Wrote {len(markets) + 1} locale rows to {output}')
