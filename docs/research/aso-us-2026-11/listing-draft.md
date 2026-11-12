# Tempo App Store listing — working draft

Updated 2026-11-11. File only: nothing has been written to App Store Connect or submitted. The owner chose the name and subtitle below. All 50 supported locales were selected for a later localization pass, reusing this locale set for screenshots and in-app strings. Research and validate local search terms per market; English scores are US-only, not evidence for other countries.

## US name and subtitle — chosen

- Name: `Focus Training: Tempo` — 21 / 30 characters.
- Subtitle: `Stop Procrastination` — 20 / 30 characters.
- Main keyword: focus training — AppDrift popularity 78, difficulty 49.
- Subtitle keyword: stop procrastination — popularity 74, difficulty 42.

Both are subject to App Store Connect availability and the next version's metadata workflow. Selecting them here is not permission to publish.

## US keyword field - chosen draft

```text
deep work,urge surfing,adhd timer,distraction timer,focus streak,task initiation,work sessions
```

94 / 100 characters. AppDrift scores are US popularity / difficulty; these are keyword-level estimates, not projected installs or a measurement of combined field performance. Distinct complete phrases satisfy the skill, although shared words still consume space. Apple may combine words across fields, but we cannot guarantee coverage or ranking for individual phrases from this draft.

| Phrase | Popularity | Difficulty | Fit and caveat |
|---|---:|---:|---|
| deep work | 51 | 44 | Focused work is a direct use case. |
| urge surfing | 32 | 28 | Signature feature; some searchers may expect addiction recovery. |
| adhd timer | 70 | 46 | Relevant timer use, but users may expect ADHD-specific tools; no treatment claim. |
| distraction timer | 71 | 35 | Focus timer aimed at interruptions; some searchers expect an app blocker Tempo lacks. |
| focus streak | 43 | 28 | Tempo has streaks; some results are similarly named apps. |
| task initiation | 53 | 30 | Quick Rep may help people start; it is not specialized ADHD coaching. |
| work sessions | 96 | 47 | Describes reps; 96 is a striking vendor estimate, not proven search volume, and results include coworking. |

This supersedes the previous 100-character proposal `deep work,urge surfing,adhd timer,study timer,impulse control,train your focus,procrastination timer`. The changes are hypotheses: replace `study timer` with `distraction timer`, estimated 71/35 versus 77/66; replace `impulse control` with `focus streak`, 43/28 versus 25/33; replace `train your focus` with `task initiation`, 53/30 versus 60/38; replace `procrastination timer` with `work sessions`, 96/47 versus 73/40. The latter two reduce repetition of words already in the title/subtitle while retaining distinct complete phrases. These swaps do not prove greater reach: phrases overlap, difficulty is a proxy, and AppDrift estimates are not known to be linear. This 94-character version deliberately leaves six characters unused; no meaningful additional full phrase was established to fit. `study timer` and `train your focus` remain plausible alternatives.

The audit results and first three apps for 14 checked terms are in `appdrift-qa-2026-11-11.txt`; the next query was blocked by HTTP 429. The new list was not exhaustive. The user accepted this field as the working draft on 2026-11-11. Recheck current App Store Connect metadata before any write.

## Existing US copy — reference, not verified live

The most recent documented App Store Connect read on 2026-11-09 appears in `docs/release/tem-313-asc-answers.md` under “Current listing text.” That document contains the 148-character promotional text, 2,019-character description, existing keywords and subscription language. Keep it as the baseline for review. The current ASC state has not been freshly fetched in this pass; no description or promotional text change is approved yet.

## Localization source analysis (preliminary)

- Brand: Tempo, a proper name; preserve its agreed brand form. `Focus Training` is the descriptive search concept, not part of the brand.
- Product terms: rep, urge, escape route, return, reset, Focus Tank, streak, Clean / Returned / Escaped. Adapt for meaning and consistency with the in-app experience; Focus Tank is a named feature. Review local in-app terminology when those locales are prepared.
- Translate idioms by meaning. Preserve iPhone / iPad / Apple Watch, URLs, support email, product identifiers, and numbers or units as applicable.
- Research local demand for each market rather than assuming translated English phrases are searched there. If AppDrift cannot supply a locale, mark that market unverified.
- The en-US keyword field is chosen as a working draft. Refresh ASC source text before generating the other locales. The selected 50 include en-US plus 49 targets; Apple locale availability should be checked at execution time.

## Next steps

1. The US name, subtitle and keyword field have been selected as a working draft. Refresh them if future evidence warrants a change.
2. Refresh the five en-US fields from App Store Connect and draft changes to promo/description against the actual app and subscription configuration.
3. Run market-specific keyword research and adapt the agreed US concept list for all 50 selected locales; validate character limits and verbatim atoms.
4. Prepare screenshots, pricing and in-app localization in the remaining vibe-aso phases as requested. Upload, submissions, and any external changes remain separate from this local draft.

Setup check on 2026-11-11: ASC API key/config and Ruby were unavailable to the skill, and no translation engine was configured. This blocks its automated ASC read/upload and configured localization pipeline; it does not block local drafting. Fastlane and screenshot renderer dependencies were also missing. Do not place credentials in the repository.

