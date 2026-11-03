# Taste + Apple design review

## Scope and method

Review of all 8 current raster states, using design-taste-frontend's app-screen rules and Apple design's clarity, purpose, familiarity, hierarchy and restraint. Existing Tempo identity is protected: warm gradient/ring on welcome, paper/ember elsewhere, Source Serif 4-style display type and system body. A gallery is not an app implementation, and raster inspection cannot establish native hit targets, measured contrast, Dynamic Type, VoiceOver, interaction or motion quality.

## Screen-by-screen parent review

| Current screen | Disposition | Further change worth making |
| --- | --- | --- |
| Welcome | Keep | The protected gradient/ring has a clear focal point and the copy/action remain recognizably Tempo. No rebrand or extra decoration. Standardize system-bar/export treatment only when producing the final implementation reference set. |
| Focus goal | Keep | Plain choice rows, readable unselected radios, disabled Next with an explanatory hint, and Skip are coherent. The hint and disabled label still need actual contrast/accessibility testing in implementation; do not infer a numeric pass from this PNG. |
| Training rhythm | Keep | Seven visible choices, selected 4, explicit 4×/week and Not set are clear. Adjacent choices are compact; real native touch-area/separation checks are more important than another stylistic redraw. |
| Reminder picker | Corrected after approval | Visible minute rows now read 30 / 45 / 00 / 15 / 30, with 00 selected. The duplicated AM above the selected row is removed. Unsaved 9:00 AM, underlying Not set, 4×/week, and Cancel/Save/No reminder remain intact. Actual native wheel behavior is still unverified. |
| Escape routes | Keep; optional helper | All seven routes and Other are visible, unselected state is honest, and Skip remains available. Current source disables Continue with no selection (OnboardingScreen.tsx:800); a short helper like the goal screen's would explain the disabled state consistently. This is a proposed copy addition, not silently applied. |
| Centered return | Updated; selected composition retained | The detached leveling sentence has been removed. The centered Returned cue, headline, practice-only explanation, bottom Continue and home indicator remain. No replacement copy or decoration was added. |
| Mind-Wanderer | Keep accepted version | The new single sentence retains fatigue/anxiety context without the previous two-sentence burden. Selected answers, a qualified target, Level 1 and zero returns stay honest. The ~13 target is an assumption-based goal, not a measured personal prediction; its disclaimer must stay close. Dense profile details should scroll rather than shrink under large text. |
| Production paywall | Preview clarified; structure retained | Weekly return rate now has its definition, source-backed five weekly sample values and four-weeks-ago/this-week labels. The tiny hourly plot is simplified to Peak urge hour / 10am / Time of day. Longest clean rep / 42 min replaces ambiguous best streak +3. All remain sample data. Annual/monthly, pricing, purchase CTA, renewal disclosure and Restore/Terms/Privacy remain unchanged. Native text-scaling and touch checks are still needed. |

## Cross-screen consistency

- Earlier and latest renders differ in status-bar battery values, background rendering, bottom home indicators, CTA heights and small typography details. These are generated-reference inconsistencies, not evidence of app runtime defects. Normalize them in the final implementation/export pass without altering the protected welcome gradient.
- Keep current production reference and historical beta renders separate, as this collection does.
- The route-selection image is an empty example; the archetype shows a later selected example. The gallery labels this rather than inventing selections to fake a continuous walkthrough.

## Independent review before the requested revisions

A second read-only taste + Apple critique of the centered return, archetype and production paywall completed. It independently agreed with keeping all three selected compositions and the shorter archetype sentence.

Reconciled findings:

1. **Return: simplify the bottom copy, not the celebration.** The detached left-aligned leveling sentence makes the center-to-footer gap feel less deliberate and can blur the practice-versus-real-training distinction. Prefer removing that sentence and letting the next archetype/profile screen introduce the level. Do not add another qualification rule or fake reward to compensate. Keep the centered acknowledgement, subordinate Returned cue, current practice explanation, and anchored Continue. Moving the leveling sentence closer to the main message is an alternative only if the product still needs it there.
2. **Archetype: retain the close caveat.** The large ~13 target has more visual weight than its caveat. Keep “A target, not a promise” immediately associated with it; this is assumed schedule-based targeting, not observed personal progress. No new number or prediction is proposed.
3. **Paywall: clarify what the preview measures.** “Return trend 72%” needs a named measure/window, the urge bars need an intelligible time scale, and “best streak +3” needs an unambiguous meaning. These are source-preview content problems, not invented defects in the generated layout. Resolve them against the real analytics model before adding labels; do not invent a seven-day window, axis times or a streak unit for this mockup. Simplifying a preview item is safer than giving it fabricated precision.
4. **Paywall prices are mockup examples.** Keep localized store-provided prices in production implementation. The displayed configured USD examples are not live-store evidence or a reason to alter the current illustration silently.

The review itself was read-only. Zey subsequently authorized the three image-only corrections, which are now applied as described below. The other screens were not regenerated.

## Applied revisions and source evidence

- Centered return: removed only the detached leveling sentence; kept the exact practice explanation and existing selected composition.
- Reminder picker: corrected the minute sequence and duplicated meridiem label without changing draft/saved state.
- Paywall: `AnalyticsScreen.tsx:116–122` supplies the five weekly example values (42%, 52%, 61%, 66%, 72%) at offsets of 28, 21, 14, 7 and 0 days. `urgeInsights.ts:86–91` defines return rate using returns and urge attempts. The current mockup therefore labels the measure and relative weekly window rather than inventing calendar dates.
- `AnalyticsScreen.tsx:139–143` supplies the sample hourly distribution and peak hour 10am. A first revised draft attempted to draw those hourly counts, but the generated bar heights were not faithful enough; one localized corrective edit replaced that tiny graph with the simpler, source-backed peak-hour summary. The superseded draft is archived, not promoted.
- `AnalyticsScreen.tsx:167–170` supplies the Longest clean rep example of 42m. This replaces the ambiguous streak claim without inventing a streak unit or gain.
- Four native generation calls produced the three requested final revisions plus one superseded paywall draft. Every input-image count was 1. Exact prompts/tool results are preserved in GENERATION-PROMPTS.json. Prior current versions are archived, and the five untouched current PNGs are preserved.

## Verification

- Fresh Playwright CLI run exercised the updated real file-based gallery at 375×812 and 1440×900: 8 current images loaded, 40 historical images listed, full-size image link opened, history/back navigation passed, every index link existed, no horizontal overflow and no page errors.
- The first gallery screenshot exposed too much explanatory prose above the images. The header was shortened; the final browser run passed again. Browser proof is in the Hermes scratch directory, not promoted as a new onboarding mockup.
- Exact file/hash check passed: 8 current + 40 history = 48 separate PNGs; all 48 hashes match their source manifest, and all 48 generation records reconcile to those files. No raster was cropped or reconstructed.
- Fresh tracked and staged `git diff --exit-code -- mobile/src mobile/eas.json mobile/tailwind.config.js` checks passed with no app/config changes. No uploads, commits or pushes were made.
- Native behavior, store pricing/purchases, accessibility measurements and phone delivery remain unverified; the checks above prove the local browsing artifact, not the app itself.

Only the owner-requested image revisions were applied. Recommendations in this review do not authorize unrelated app-code or build-config changes.

## Revision 2026-10-27 (Zey request)

- Reference: `reference/03-schedule-reference.jpg` (the in-app "A muscle grows on a schedule" screen) is the onboarding visual reference. Its icon, headline and CTA language were applied to the return screen. Its controls and copy were not copied.
- Return: judged too empty, yes. The screen now has a larger sage return icon, the Returned label, a larger headline and the same subhead and Continue. Adding the removed "levels you up" card would be the only source-backed filler, but it would reverse an approved removal, so it was not restored.
- Paywall: the When urges hit bars are restored. 10 AM is shown as the solid ember bar with the readout `10 AM · 6 urges` (source format). The header "Peak 10 AM" text was removed. Generated bars landed at the wrong hours across attempts, so the axis labels were removed rather than shown wrong.
- Checked visually: copy, palette, CTA, renewal and legal lines, sample labels, no beta or free-trial wording. Not checked: native rendering, Dynamic Type, hit targets, contrast measurements.

## Return refinement after taste critique

Owner approved replacing the oversized undo badge with a smaller thin circular-return symbol, removing Returned, and rebalancing the acknowledgement. Native image tool used the existing return as edit target plus the saved schedule reference (2 image inputs). Visual check: circular rather than U-turn geometry, no redundant label or leveling sentence, exact headline and practice explanation, no copied gear/controls, CTA/status/home indicator intact. This remains generated raster artwork, not proof of exact Lucide vector geometry or native accessibility. Paywall unchanged.
