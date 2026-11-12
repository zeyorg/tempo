"""Check local App Store metadata drafts; this does not verify translations or search demand."""
from pathlib import Path
import unicodedata

ROOT = Path(__file__).parent / 'fastlane' / 'metadata'
LOCALES = '''ar-SA bn-BD ca cs da de-DE el en-AU en-CA en-GB en-US es-ES es-MX
fi fr-CA fr-FR gu-IN he hi hr hu id it ja kn-IN ko ml-IN mr-IN ms
nl-NL no or-IN pa-IN pl pt-BR pt-PT ro ru sk sl-SI sv ta-IN te-IN th
tr uk ur-PK vi zh-Hans zh-Hant'''.split()
LIMITS = {'name': 30, 'subtitle': 30, 'keywords': 100, 'promotional_text': 170, 'description': 4000}
ATOMS = ('https://focustempo.app/privacy.html', 'https://focustempo.app/terms.html', 'support@focustempo.app')
URL_FIELDS = {'privacy_url': 'https://focustempo.app/privacy.html', 'support_url': 'https://focustempo.app'}

errors = []
warnings = []
counts = {}
source = {}
for field in LIMITS:
    path = ROOT / 'en-US' / f'{field}.txt'
    if path.is_file():
        source[field] = path.read_text(encoding='utf-8-sig').strip()

for locale in LOCALES:
    counts[locale] = {}
    for field, limit in LIMITS.items():
        path = ROOT / locale / f'{field}.txt'
        if not path.is_file():
            errors.append(f'{locale}/{field}: missing')
            continue
        value = path.read_text(encoding='utf-8-sig').strip()
        counts[locale][field] = len(value)
        measured = len(value.encode('utf-8')) if field == 'keywords' else len(value)
        if not value or measured > limit:
            unit = 'bytes' if field == 'keywords' else 'characters'
            errors.append(f'{locale}/{field}: {measured}/{limit} {unit}')
        if locale not in ('en-US', 'en-GB', 'en-AU', 'en-CA') and value == source.get(field):
            warnings.append(f'{locale}/{field}: identical to English source')
        if '\ufffd' in value:
            errors.append(f'{locale}/{field}: replacement character')
        if field in ('name', 'promotional_text', 'description') and 'Tempo' not in value:
            warnings.append(f'{locale}/{field}: brand Tempo not found verbatim')
        if field == 'description':
            for atom in ATOMS:
                if atom not in value:
                    errors.append(f'{locale}/{field}: missing {atom}')
            digits = ''.join(str(unicodedata.digit(c)) if c.isdecimal() else c for c in value)
            if '24' not in digits:
                errors.append(f'{locale}/{field}: 24-hour value missing')
            if locale not in ('en-US', 'en-GB', 'en-AU', 'en-CA') and '24 hours' in value:
                warnings.append(f'{locale}/{field}: English 24 hours appears in non-English text')
        if field == 'keywords' and (', ' in value or value.startswith(',') or value.endswith(',')):
            warnings.append(f'{locale}/{field}: keyword spacing or comma formatting')
        if field == 'keywords':
            terms = [x.strip().casefold() for x in value.split(',')]
            if len(terms) != len(set(terms)):
                warnings.append(f'{locale}/{field}: duplicate keyword phrase')
    for field, expected in URL_FIELDS.items():
        path = ROOT / locale / f'{field}.txt'
        if not path.is_file():
            errors.append(f'{locale}/{field}: missing')
        elif path.read_text(encoding='utf-8-sig').strip() != expected:
            warnings.append(f'{locale}/{field}: differs from verified source URL')

for locale in LOCALES:
    print(f"{locale}: " + ', '.join(f'{field}={counts[locale].get(field, "missing")}' for field in LIMITS))
print(f'\n{len(errors)} errors; {len(warnings)} warnings')
print('Keyword limit checked in UTF-8 bytes; other limits are checked in Unicode code points.')
for item in errors:
    print('ERROR ' + item)
for item in warnings:
    print('WARNING ' + item)
print('Manual/semantic checks remain: translation fidelity, terminology, intent, locale research, exact numeric meaning and brand consistency.')
raise SystemExit(bool(errors))
