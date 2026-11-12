"""Screen locale subscription copy for the local 24-hour unit.

This is not a translation, legal, cancellation-logic or product-terms check.
It checks only that a normalized 24 is followed closely by the expected local
hour word in each of the 50 description drafts.
"""
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).parent / 'fastlane' / 'metadata'
HOUR_WORDS = {
    'en-US': 'hours', 'en-GB': 'hours', 'en-CA': 'hours', 'en-AU': 'hours',
    'de-DE': 'Stunden', 'fr-FR': 'heures', 'fr-CA': 'heures', 'es-ES': 'horas',
    'es-MX': 'horas', 'pt-BR': 'horas', 'pt-PT': 'horas', 'it': 'ore',
    'nl-NL': 'uur', 'ja': '時間', 'ko': '시간', 'zh-Hans': '小时', 'zh-Hant': '小時',
    'hi': 'घंटे', 'id': 'jam', 'ar-SA': 'ساعة', 'tr': 'saat', 'pl': 'godziny',
    'sv': 'timmar', 'no': 'timer', 'da': 'timer', 'fi': 'tuntia', 'th': 'ชั่วโมง',
    'vi': 'giờ', 'ms': 'jam', 'uk': 'години', 'ru': 'часа', 'el': 'ώρες',
    'he': 'שעות', 'cs': 'hodin', 'hu': 'órával', 'ro': 'ore', 'sk': 'hodín',
    'hr': 'sata', 'sl-SI': 'ur', 'ca': 'hores', 'bn-BD': 'ঘণ্টা', 'ur-PK': 'گھنٹے',
    'gu-IN': 'કલાક', 'kn-IN': 'ಗಂಟೆ', 'ml-IN': 'മണിക്കൂർ', 'mr-IN': 'तास',
    'or-IN': 'ଘଣ୍ଟା', 'pa-IN': 'ਘੰਟੇ', 'ta-IN': 'மணி', 'te-IN': 'గంటలు',
}

failed = []
for locale, word in HOUR_WORDS.items():
    value = (ROOT / locale / 'description.txt').read_text(encoding='utf-8-sig')
    normalized = ''.join(str(unicodedata.digit(c)) if c.isdecimal() else c for c in value)
    # Bound the gap so an unrelated occurrence elsewhere cannot pass.
    if not re.search(r'(?<!\d)24\s*(?:de\s+)?' + re.escape(word), normalized, re.IGNORECASE):
        failed.append(locale)
print(f'24-hour local-unit screen: {len(HOUR_WORDS) - len(failed)}/{len(HOUR_WORDS)} pass')
for locale in failed:
    print(f'FAIL {locale}: expected localized hour unit after 24')
print('This screen does not verify sentence meaning, cancellation conditions, or naturalness.')
raise SystemExit(bool(failed))
