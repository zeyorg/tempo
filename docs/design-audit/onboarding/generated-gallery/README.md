# Tempo onboarding image collection

Open **index.html** in a browser to browse the actual generated PNGs, then click any image to view it full-size.

- `current/`: 8 numbered current visual states. Uses the centered return, shorter Mind-Wanderer and production paywall selected by Zey. The reminder picker is a second state of Training rhythm, not a new onboarding step.
- `history/`: 45 earlier/alternative renders from this chat, preserved separately. Open `history/index.html` to browse them. Old beta/paywall claims are historical only, not current production references.
- `REVIEW.md`: taste + Apple design critique and recommendations. Findings are not silently applied to approved images.
- `MANIFEST.json`: exact source paths, dimensions and SHA-256 hashes for all 53 copied PNGs, plus the reference JPEG.
- `GENERATION-PROMPTS.json`: exact prompts from the 53 successful native Hermes image generations in this chat, including corrective edits.

## Current images

1. `01-welcome.png`
2. `02-focus-goal.png`
3. `03-training-rhythm.png`
4. `04-reminder-picker.png`
5. `05-escape-routes.png`
6. `06-return-centered.png`
7. `07-mind-wanderer.png`
8. `08-paywall-production.png`

These are separate original raster outputs; the HTML is only a gallery, not a replacement mockup or reconstruction. After the collection was assembled, Zey requested the reviewed fixes: the current picker, centered return and paywall now use revised native-generated images. Four additional generation calls produced those three finals plus one superseded paywall draft. Previous versions are preserved in history. No cropping, app-code or build-config changes were made. The unselected routes image and later selected archetype are different example states, not a literal unbroken walkthrough.

Production/development disable beta unlock; beta/internal preview enable it in the current local build config. No shipped binary or live storefront was checked. Pricing in the mockup is illustrative configured USD, not live Store pricing. Gallery opening is local; phone delivery is not implied.

## Onboarding reference

`reference/03-schedule-reference.jpg` is the in-app "A muscle grows on a schedule" screen, copied from `docs/design-audit/onboarding/screenshots/03-schedule.jpg`. Zey chose it as the visual reference for onboarding images. Use its sage icon circle, serif headline and ember CTA language. Do not copy its controls, progress bar, back button or copy.

## Latest revision (2026-10-27)

- Return ("You came back."): recomposed larger with a sage return icon, the Returned label and the same copy. No content was added. The leveling sentence stays removed.
- Paywall "When urges hit": bars restored. 10 AM is the solid ember bar, with the source-format readout `10 AM · 6 urges`. Axis labels were removed because generated bar positions were not hour-accurate. Bar spacing is illustrative.

## Latest return refinement

The current return image uses a smaller thin circular arrow and removes the redundant Returned label. The same headline, practice explanation and bottom Continue remain. Prior hero-badge version is archived. Paywall and all other current images are unchanged.
