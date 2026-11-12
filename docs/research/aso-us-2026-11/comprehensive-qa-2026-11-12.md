# Comprehensive locale QA — 2026-11-12

Scope: independent desk reviews of Western and Asian locale copy, keyword evidence and the validator, followed by local fixes and rechecks. This is not native-language certification, an App Store Connect validation or an upload. The user's US name/subtitle remain `Focus Training: Tempo` / `Stop Procrastination`.

## Corrected findings

1. **Keyword size: previous pass was wrong.** Apple's [platform-version metadata reference](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/) says keywords may contain up to 100 bytes. The old validator counted Unicode code points only, so 24 fields that passed it exceeded 100 UTF-8 bytes. The validator now enforces UTF-8 bytes for keywords. Those 24 fields were reduced using complete existing phrases; the original and replacement for each locale, including removed terms, are in `keyword-byte-adjustments.json`. There are now 249 keyword phrases instead of 318; 69 slots were removed. Coverage and demand for retained phrases remain provisional. Apple also describes this as 100 characters on its product-page guidance, so ASC acceptance must still be verified before submission.
2. **Separate URL metadata was missing.** All 50 locales now have `privacy_url.txt` and `support_url.txt`, based on the existing ASC en-US privacy URL `https://focustempo.app/privacy.html` and support URL `https://focustempo.app`. Both URLs returned HTTP 200; the support contact on the homepage is Cloudflare-obfuscated but decodes to `support@focustempo.app`. The validator checks both files. Website reachability on one date is not a guarantee of ongoing support or a full policy audit.
3. **Unsupported analytics copy.** The source and translated descriptions claimed best-focus windows. Current `AnalyticsScreen.tsx` presents peak distraction windows based on urge timing, not a verified best-focus-window feature. That claim was removed from all 50 drafts, retaining supported urge and return information.
4. **Locale-specific wording.** Malay `layari dorongan` changed to the body-consistent `hadapi dorongan`; its exact search estimate is unverified. The Urdu definition was made consistent with its surrounding urge wording. The unnatural Japanese distraction-timer and questionable Tamil impulse phrases were removed as part of the byte reduction; their alternatives are not asserted as researched. Punjabi wording for urge may also suggest stimulation, and remains a lower-confidence language-review flag.
5. **Research tooling and provenance.** The progress generator now picks the newest exact JSONL result by timestamp and derives the US phrase count from the actual draft. Seven US historical keyword scores are represented with provenance in `appdrift-us-historical.json`, instead of being mislabeled as missing JSONL evidence. Historical scores remain estimates, and unrelated top-app intent is not converted into predicted traffic.

## Verification

- `validate_locales.py`: 50 locales, 0 errors and 0 warnings; keywords checked as UTF-8 bytes, other text lengths as Unicode code points, with URLs/atoms and formatting checked. This cannot establish semantic fidelity or Apple acceptance.
- `validate_subscription_durations.py`: 50/50 contain the number 24 followed by the local hour unit. This does not prove the sentence's negation, subscription terms, natural grammar or purchase flow.
- Isolated regression checks verified that the validator rejects a 102-byte Japanese field, detects a missing privacy URL and flags `24 days` in place of `24 hours`; tracker checks verified newest timestamp selection and dynamic US keyword counts. No real drafts were mutated by these tests.
- Exact phrase-overlap screen: zero full keyword phrases appear literally inside the same locale's name/subtitle; inflections and semantic duplicates are not covered.
- The other reviewers found no definite meaning reversals in the edited analytics bullets; this does not substitute for native-language review.

## Remaining risks

- The 24 reduced fields may have lost useful coverage, particularly in scripts where a full phrase uses many UTF-8 bytes. Preserved removed candidates can be reconsidered after launch or if better evidence supports different tradeoffs. AppDrift lacks exact usable scores for many retained phrases; 503s are unverified, not zero.
- Some translations, especially Indic and right-to-left descriptions and subscription sentences, remain lower confidence. The current app source uses English `Clean`, `Returned` and `Escaped` labels, while metadata translates those concepts. Metadata localization does not establish in-app localization.
- Outcome labels and the clean-rep analytics metric use related but not identical rules; a recorded return action is not necessarily a qualifying scored return. Marketing copy should not be read as the full scoring specification.
- App Store Connect content status and missing subscription review screenshots are recorded separately in `pre-upload-qa-2026-11-12.md`. No ASC write, upload or submission was performed in this QA.
