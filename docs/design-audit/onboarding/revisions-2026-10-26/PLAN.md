# Tempo onboarding — scoped mockup revision

## Scope

Generate four separate portrait PNGs using Hermes `image_generate`, then inspect every result. No app-code/config changes, builds, uploads, purchases, commits, or pushes. Preserve the existing welcome, goal, rhythm, picker, and route screens. Do not use the rejected `mockups/` concepts.

## Verified mode boundary

- `mobile/eas.json`: production and development set `EXPO_PUBLIC_BETA_PREMIUM_UNLOCK=false`; beta and internal preview set it to `true`.
- `mobile/src/shared/constants/paywall.ts:58`: the beta CTA is guarded by `betaUnlock`.
- TestFlight is a distribution channel, not the condition used by the copy function. No shipped TestFlight binary was checked.
- Use production **non-trial** copy for these mockups. No eligibility, live Store price, or successful purchase is claimed. Configured USD prices are illustrative, not live storefront evidence.

## Art direction

Retain actual source tokens: paper `#f8f2e6`, paper-lift `#fdf8f0`, ink `#1e1714`, ember `#a33028`, sage `#5c8567`, rule `#ddd4c4`. Source Serif 4-style display headings; system sans body and buttons. The old DESIGN.md values are stale relative to current source, so source wins. Match existing final image status bars and portrait proportions. No phone frame, collage, gear overlay, fake progress, ornamental glow, or new brand direction.

## Outputs and acceptance checks

- [x] `06-return-anchored.png`: left-aligned content in the upper third, a plain return-arrow/Returned outcome cue instead of a generic check badge, and bottom-safe Continue.
- [x] `06-return-centered.png`: centered upper-middle content using the same copy/outcome cue and same bottom-safe Continue. Change composition only for a fair comparison.
- [x] `07-archetype.png`: existing Mind-Wanderer state, shortened to: **Fatigue or anxiety can make your focus drift.** Preserve Task switching + Anxiety, 4×/week, ~13 returns (a target), roughly 3/week, Level 1, zero returns, and all outcome definitions. This is proposed copy, not an implemented change.
- [x] `08-paywall-production.png`: preserve the paywall's structure, full source analytics preview marked sample data, the two current feature groups, annual selected and monthly visible, weekly behind View all plans, Restore/Terms/Privacy, renewal disclosure, and Continue to purchase. No beta wording and no unverified free trial. Show each price once; place disclosure next to the selected price/action. Allow realistic scrolling instead of shrinking text or covering content.
- [x] Inspect each PNG for exact text, state, hierarchy, safe areas, accidental extra content, and clipping. Record any bounded corrective edit.
- [x] Save generated PNGs, full generation prompts, and actual QA findings here. Check final git diff to confirm no app code/config was changed. See REVIEW.md for the actual check results and raster limitations.

## Return A/B copy (identical in both)

- Returned
- You came back.
- That’s the loop. We’ll count the real one when you start training.
- A training rep you finish, or come back to, levels you up.
- Continue

No XP, saved rep, count increase, duration, or streak is added to the practice return.

## Paywall content

- Train your focus with better insights.
- See what pulls you away and how often you come back.
- Locked analytics preview; sample data
- Return trend 72%; Urge timing / Peak 9pm; Top route / 38% / Phone; Records / best streak +3; History / 42 reps logged — all explicitly sample values from PremiumAnalyticsPreview.tsx.
- Return trends — See whether coming back is getting easier.
- Urge patterns — Learn when and where escapes usually begin.
- Annual plan / Billed annually / $39.99/year / Best value (selected)
- Monthly plan / Billed monthly / $7.99/month
- View all plans
- Billed today. Renews automatically. Cancel anytime in Apple settings. (Price sits on the selected card; this compact disclosure avoids a duplicate price.)
- Continue to purchase
- Restore purchases · Terms · Privacy

## Limits

The historical AUDIT.md is missing, but the original screenshots still exist. The original paywall top/scrolled screenshots were inspected and supplied as real image inputs, alongside current source, the original user brief and the prior final PNGs. Static raster QA does not verify Dynamic Type, VoiceOver, interaction, actual purchases, native feel, numerical touch-target sizes, or phone attachment delivery. Return A/B were generated at 935×1683 and 935×1682; the archetype/paywall remain 853×1844. They were not cropped or stretched to fake identical dimensions.
