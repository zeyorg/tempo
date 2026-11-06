# Mockup review

## Result

Four separate PNGs were generated with native Hermes `image_generate`, visually inspected individually, and copied byte-for-byte into this directory. Exact tool-returned prompts for all five generation calls are in `GENERATION-PROMPTS.json`; `MANIFEST.json` records dimensions, source paths and SHA-256 checksums.

| Final image | Dimensions | Actual visual check |
| --- | --- | --- |
| `06-return-anchored.png` | 935 × 1683 | Upper-left hierarchy; semantic return arrow/Returned cue; original practice and leveling copy retained; footer Continue and home indicator unobstructed. No XP, timer, saved rep or count added. |
| `06-return-centered.png` | 935 × 1682 | Same copy, outcome cue and footer as A; primary message centered in upper-middle. No extra content or clipping. One-pixel height difference is generated output, not a meaningful design difference. |
| `07-archetype.png` | 853 × 1844 | New sentence reads exactly “Fatigue or anxiety can make your focus drift.” Task switching/Anxiety retained. ~13 is still a qualified first-month target for 4×/week, roughly 3/week. Level 1/full-to-start and zero returns retained. All three outcome definitions, disclosure and Continue visible. |
| `08-paywall-production.png` | 853 × 1844 | No beta or trial claim. Full analytics preview visibly labeled sample data, including 72%, Peak 9pm, Phone 38%, records and history. Only the two current source feature groups. Annual selected, monthly visible, prices once each, View all plans, complete two-line billing/renewal disclosure, Restore/Terms/Privacy, purchase CTA and home indicator present. |

## Recommendation

Prefer **centered return B** for this particular moment: it acknowledges the practice return before moving on. Anchored A is clearer as an instructional layout but feels more like another setup step. Keep both for owner comparison. All return text is identical across the variants, so the comparison is not confounded by a copy rewrite.

The shortened archetype keeps the useful fatigue/anxiety context in one cautious sentence rather than reducing it to a vague “drift” sentence. This is proposed mockup copy only; `focusArchetype.ts` was not edited.

## Corrective edit

The first production paywall generation had tiny, single-line legal copy and insufficient bottom clearance. One bounded edit made the legal text two lines, improved its readability, and added a visible home-indicator area while retaining all content. The superseded first result remains in the generation ledger/cache but is not a final PNG here. The paywall is still a dense screen: implementation must permit scrolling and text expansion rather than shrinking text to force this exact raster fit.

## Source and build evidence

Read-only assertions confirmed `EXPO_PUBLIC_BETA_PREMIUM_UNLOCK=false` for production/development and `true` for beta/internal preview. The beta CTA is conditional in the source. TestFlight distribution does not itself select the copy, and no shipped binary was inspected. Production non-trial mockup prices use the configured USD examples, not a fetched live storefront. The compact renewal disclosure refers to the price directly on the selected plan card, avoiding repeated prices.

Original paywall top/scrolled screenshots were real image inputs (input count 2). The localized paywall correction used its generated result as input (count 1). Each other generation used its designated edit target (count 1). The old audit Markdown is missing; the original screenshots are present and were inspected. Rejected older concepts were not used.

## Verification and boundaries

- Actual output: four final PNGs; five exact generation prompts retained; all four copied hashes verified.
- Projection arithmetic was checked against current source rounding: the preserved 4×/week state gives ~13 first-month returns and roughly 3/week.
- `git diff --exit-code -- mobile/src mobile/eas.json mobile/tailwind.config.js`: passed, no app/config diff. The corresponding staged diff check also passed. Unrelated existing untracked task files were left alone.
- PNGs are covered by the repository's existing ignore rules. They exist locally; nothing was staged, committed, pushed, uploaded, or published. Ignore rules were not changed.
- Not run: app tests/builds, native rendering, VoiceOver, Dynamic Type, reduced motion, hardware checks, purchase/restore flows, live Store pricing or TestFlight checks. These are static image concepts, not implementation or App Review approval evidence.
- Exact physical touch-target sizes and text contrast ratios are not established by visual inspection of a raster. No numeric accessibility pass is claimed.
- Phone artifact/attachment delivery remains unverified. No local path or MEDIA marker is represented as a delivered phone attachment.
