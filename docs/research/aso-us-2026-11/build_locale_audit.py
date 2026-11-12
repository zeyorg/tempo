"""Create a reproducible audit of local ASO drafts using only saved evidence.

This checks literal phrase matches; it does not certify language, intent or
Apple indexing. It makes no network requests and never changes listing files.
"""
import csv
import json
import unicodedata
from pathlib import Path

ROOT = Path(__file__).parent
METADATA = ROOT / 'fastlane' / 'metadata'
FIELDS = ('name', 'subtitle', 'keywords', 'promotional_text', 'description')


def normalized(value):
    return unicodedata.normalize('NFC', value).casefold().strip()


def read_rows(filename):
    return [json.loads(line) for line in (ROOT / filename).read_text(encoding='utf-8').splitlines() if line.strip()]


scores = read_rows('appdrift-alternatives.jsonl') + read_rows('appdrift-market-results.jsonl')
errors = read_rows('appdrift-research-errors.jsonl')
historical = json.loads((ROOT / 'appdrift-us-historical.json').read_text(encoding='utf-8'))
tracker = list(csv.DictReader((ROOT / 'locale-keyword-progress.csv').open(encoding='utf-8-sig', newline='')))
reports = []
for item in tracker:
    locale, country = item['locale'], item['sample_country']
    folder = METADATA / locale
    fields = {key: (folder / f'{key}.txt').read_text(encoding='utf-8-sig').strip() for key in FIELDS}
    name_phrase = fields['name'].removesuffix('Tempo').strip(' :：–—-')
    surface_errors = {
        'name': sum(1 for r in errors if r['country'] == country and normalized(r['keyword']) == normalized(name_phrase)),
        'subtitle': sum(1 for r in errors if r['country'] == country and normalized(r['keyword']) == normalized(fields['subtitle'])),
    }
    entries = []
    for phrase in fields['keywords'].split(','):
        matches = [r for r in scores if r['country'] == country and normalized(r['keyword']) == normalized(phrase)]
        failures = [r for r in errors if r['country'] == country and normalized(r['keyword']) == normalized(phrase)]
        matches.sort(key=lambda r: r['queried_at'])
        latest = matches[-1] if matches else None
        if latest is None and country == 'us':
            previous = historical['scores'].get(normalized(phrase))
            if previous:
                latest = {**previous, 'queried_at': '2026-11-11 (historical text record)',
                          'top_apps': [], 'source': historical['source']}
        entries.append({'phrase': phrase, 'score': None if latest is None else {
            'popularity': latest['popularity'], 'difficulty': latest['difficulty'],
            'queried_at': latest['queried_at'], 'top_apps': latest.get('top_apps', []),
            'source': latest.get('source', 'saved JSONL')},
            'recorded_503_attempts': len(failures),
            'literal_in_name_or_subtitle': normalized(phrase) in normalized(fields['name']) or normalized(phrase) in normalized(fields['subtitle'])})
    reports.append({'locale': locale, 'sample_country': country, 'name': fields['name'],
        'subtitle': fields['subtitle'], 'name_score': item['name_popularity_difficulty'],
        'subtitle_score': item['subtitle_popularity_difficulty'], 'keyword_field': fields['keywords'],
        'surface_503_attempts': surface_errors,
        'field_characters': {key: len(value) for key, value in fields.items()},
        'keyword_bytes': len(fields['keywords'].encode('utf-8')), 'keyword_entries': entries,
        'semantic_review': 'unverified: machine-readable checks do not establish translation fidelity, local wording, or product fit'})

(ROOT / 'locale-audit.json').write_text(json.dumps(reports, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
lines = ['# Per-locale keyword field evidence', '',
    'Generated from local drafts and exact country/phrase matches. Scores are estimates, not traffic or conversion. '
    'A missing score is unverified; a 503 is a service error, not zero demand. Literal matches do not establish search intent or language quality.', '']
for report in reports:
    lines += [f"## {report['locale']} (sample: {report['sample_country']})", '',
              f"Name: {report['name']} — {report['name_score']}; subtitle: {report['subtitle']} — {report['subtitle_score']}.",
              f"Recorded HTTP 503s for these exact surface phrases: name {report['surface_503_attempts']['name']}, subtitle {report['surface_503_attempts']['subtitle']}.",
              f"Keyword field ({report['keyword_bytes']}/100 UTF-8 bytes): `{report['keyword_field']}`", '']
    for entry in report['keyword_entries']:
        score = entry['score']
        evidence = (f"{score['popularity']}/{score['difficulty']}" +
                    (' (historical US text record)' if score['source'] != 'saved JSONL' else '')) if score else 'unverified'
        apps = '; '.join((x.get('title') or '') for x in score['top_apps'][:2]) if score else ''
        failure = f"; {entry['recorded_503_attempts']} recorded 503(s)" if entry['recorded_503_attempts'] else ''
        lines.append(f"- `{entry['phrase']}`: {evidence}{failure}" + (f'; top apps: {apps}' if apps else ''))
    lines += ['', 'Language, product fit and natural query wording: not established by this automated inventory.', '']
(ROOT / 'locale-field-evidence.md').write_text('\n'.join(lines), encoding='utf-8')
print(f'Inventoried {len(reports)} locales and {sum(len(r["keyword_entries"]) for r in reports)} exact field phrases.')
