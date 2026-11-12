"""Apply the reviewed one-time keyword reductions for Apple's 100-byte limit.

The indices refer to complete comma-separated phrases in the pre-QA drafts.
Run only once; the before/after log is a guard and preserves removed candidates.
"""
import json
from pathlib import Path

ROOT = Path(__file__).parent
METADATA = ROOT / 'fastlane' / 'metadata'
LOG = ROOT / 'keyword-byte-adjustments.json'
KEEP = {
    'ja': [0, 2, 4, 5, 6], 'ko': [0, 1, 2, 4, 5, 6],
    'hi': [0, 2, 5, 6], 'ar-SA': [0, 1, 2, 4], 'tr': [0, 1, 2, 4, 5],
    'th': [1, 2, 5], 'vi': [0, 1, 2, 5], 'uk': [0, 1, 5],
    'ru': [0, 1, 5], 'el': [0, 1, 4], 'he': [0, 1, 2, 4],
    'hu': [0, 1, 2, 4, 5], 'ro': [0, 1, 2, 3, 5],
    'sk': [0, 1, 2, 4, 5], 'bn-BD': [0, 1, 5], 'ur-PK': [0, 1, 2, 5, 6],
    'gu-IN': [0, 1, 5], 'kn-IN': [0, 1], 'ml-IN': [1, 2, 5],
    'mr-IN': [0, 1, 5], 'or-IN': [0, 1, 5], 'pa-IN': [0, 1, 5],
    'ta-IN': [0, 2, 5], 'te-IN': [0, 1, 2],
}

if LOG.exists():
    raise SystemExit('Adjustment log already exists; refusing to reapply index-based edits.')

plans = []
for locale, keep in KEEP.items():
    path = METADATA / locale / 'keywords.txt'
    original = path.read_text(encoding='utf-8-sig').strip()
    terms = original.split(',')
    selected = [terms[index] for index in keep]
    if locale == 'tr':
        assert selected[-1] == 'işe başlama'
        selected[-1] = 'işe odaklanma'
    replacement = ','.join(selected)
    if len(original.encode('utf-8')) <= 100 or len(replacement.encode('utf-8')) > 100:
        raise SystemExit(f'{locale}: unexpected source or replacement byte length; no files changed')
    plans.append({'locale': locale, 'before': original, 'after': replacement,
                  'before_bytes': len(original.encode('utf-8')),
                  'after_bytes': len(replacement.encode('utf-8')),
                  'removed': [term for term in terms if term not in selected]})

# Validate all plans before any write. Log the intended changes first so that a
# partial interruption remains auditable; never silently recompute from edits.
LOG.write_text(json.dumps(plans, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
for plan in plans:
    (METADATA / plan['locale'] / 'keywords.txt').write_text(plan['after'] + '\n', encoding='utf-8')
print(f'Adjusted {len(plans)} locale keyword fields; originals retained in {LOG.name}.')
