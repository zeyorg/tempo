# Tempo UI Polish Grill — Execution-Ready Issue Specs

Date: 2026-06-28
Source: Zey's raw app feedback + screenshots + current Tempo repo inspection.
Purpose: turn the feedback into AI-executable issue specs with decisions already resolved, so implementation agents do not invent product/design direction.

## Repo-grounded context

- Active app surface: `mobile/` Expo / React Native app.
- Product language to preserve: `rep`, `urge`, `escape route`, `return`, `reset`, `Focus Tank`, `streak`.
- Bottom nav active icon wrapper currently uses an active ember background (`bg-ember/10`), which likely creates the selected oblong/pill behind icons.
- Shared `Button` currently uses `min-h-12`, `rounded-lg`, `px-4 py-3`, and `text-sm font-bold`, which can feel thin on mobile.
- Baseline loading already exists: `handleBaselineCTA` holds the calculating overlay for `1500ms`, advances under the overlay, then fades out for `300ms`. Total perceived beat is about `1.8s`.
- `CalculatingOverlay` already stages content: first row immediately, second row at `480ms`, final `Deriving your archetype...` at `900ms`.
- `PremiumAnalyticsPreview` already exists and uses colorful example analytics; this supports showing an example preview without implying hidden user data.

## Issue spec quality bar

Each issue should include:
- Problem: what looks/feels wrong now.
- Decision: the exact product/design direction chosen here.
- Acceptance criteria: concrete checks, not vibes.
- Non-goals: what the executor should not touch.
- Implementation notes: likely files/components when known.
- Visual QA: exact screens/states to screenshot or test.
- Risk notes: state, navigation, paywall, shared component, or layout side effects.

Depth standard:
- Tiny visual bugs: 5-7 acceptance criteria + file hint + screenshot QA.
- Shared component/style changes: define the token/standard and list affected surfaces.
- Ambiguous product states: include copy, hierarchy, empty/locked/error distinctions, and non-goals.
- Behavior bugs: include exact current behavior, expected behavior, and regression path.

## Recommended ticket split

Do not bundle all polish into one PR. Use separate tickets/PRs.

Recommended order:
1. Nav selected-state cleanup.
2. Shared primary CTA sizing + Save Rep typography.
3. Onboarding selection row sizing + `What pulls you out?` CTA spacing/copy.
4. Welcome screen visual richness.
5. Schedule screen vertical rebalance.
6. Baseline loading background/polish.
7. Focus archetype `How we calculated this` expansion behavior.
8. Free analytics empty + premium preview state.
9. Premium locked feature visual language.
10. Small/cramped explanatory copy pass.
11. Em-dash copy audit.
12. Paywall safe-area/cutoff polish.
13. Paywall exit sheet behavior/styling.

Issues 3 and 5 below can be executed together if desired because Save Rep typography is part of CTA standardization, but keep both acceptance areas explicit.

---

# Issue 1 — Remove selected navbar icon background on iOS

## Problem
On iOS, selected bottom navbar items show a weird oblong/pill background behind the icon. It makes the nav feel heavy and visually inconsistent. The selected state should be simpler: only the icon and label turn Tempo red.

## Decision
Remove the selected-state icon background. Keep the selected state as red icon + red label only.

## Acceptance criteria
- Selected nav item icon is Tempo red/ember.
- Selected nav item label is Tempo red/ember.
- No selected-state pill, oblong, or colored background appears behind the icon.
- Unselected nav items remain muted gray.
- Tab hit target, height, spacing, and press animation remain unchanged.
- Works on iOS/native-sized viewport.
- Other tab states remain unchanged.

## Non-goals
- Do not redesign the bottom nav.
- Do not change tab order or labels.
- Do not change app navigation behavior.

## Implementation notes
Likely file:
- `mobile/src/components/index.tsx`

Likely change:
- Bottom nav active icon wrapper currently uses `active ? 'bg-ember/10' : 'bg-transparent'`. Remove the active background and keep the icon/label color changes.

## Visual QA
- Open app on iPhone-sized viewport/device.
- Switch through Home, Reps/Log, Reset, You.
- Confirm each selected tab only changes icon + label color, no icon background.

## Risk notes
Low risk. Pure visual nav style change.

---

# Issue 2 — Clarify empty analytics state for free users with no data

## Problem
When a free-plan user opens the You/Analytics area with no data yet, the app must communicate two things at once:
1. They do not have analytics data yet.
2. Premium analytics can be unlocked.

A locked/blurred analytics preview can be confusing if it looks like Tempo is hiding the user's own data when none exists yet.

## Decision
Use a two-layer state:
1. Primary empty state explains there is no personal data yet and tells the user how to create it.
2. Secondary premium preview shows colorful example analytics, clearly labeled as example/preview data.

Do not use the phrase `Sample insight`. It feels too SaaS-demo-ish. Use more Tempo-native language.

## Recommended copy/hierarchy
Top empty state:
- Title: `No analytics yet`
- Body: `Finish a few reps and Tempo will start showing your return loop, escape routes, and urge timing.`
- Primary action: `Start a rep`

Premium preview section:
- Section title: `What Tempo can show you`
- Label: `Preview based on example reps`
- Alternate acceptable label: `Example analytics preview`
- CTA: `Unlock deeper analytics`

## Acceptance criteria
- Free user with no data sees a clear empty state first.
- Empty state explains what action creates analytics data.
- Premium preview is present but visually secondary to the empty state.
- Premium preview is colorful/desirable enough to communicate value.
- Preview copy clearly indicates the analytics are example/preview data, not hidden user data.
- Premium CTA is present but not threatening/aggressive.
- User is not misled into thinking personal analytics already exist.

## Non-goals
- Do not hide the existence of premium analytics.
- Do not show fake analytics without labeling them as example/preview.
- Do not redesign the entire Analytics/You page.
- Do not change premium entitlement logic.

## Implementation notes
Likely components/files:
- `mobile/src/screens/AnalyticsScreen.tsx`
- `mobile/src/shared/components/PremiumAnalyticsPreview.tsx`

Existing `PremiumAnalyticsPreview` already supports colorful preview analytics. Reuse rather than building a new preview from scratch if possible.

## Visual QA
Test at least:
- Free user, zero countable reps/data.
- Free user, some data but premium locked.
- Paid user or premium-enabled state if available.

Screenshot the zero-data free state and verify empty state comes before preview.

## Risk notes
Medium product clarity risk. Main risk is implying hidden user data exists. Copy and hierarchy are the key acceptance points.

---

# Issue 3 — Standardize primary CTA sizing and iOS-friendly button shape

## Problem
Several primary buttons feel too thin/small on mobile, especially in onboarding and continuation flows. They do not feel like confident iOS CTAs.

Examples called out:
- Onboarding continue buttons.
- `That’s mine` button / future `Continue →` button.
- `Continue` button on the UK/back-style screen.
- Focus archetype continue button.
- Save Rep button after completing a rep.

## Decision
Change the shared primary `Button` default. This is a design-system issue, not a one-screen override.

## Resolved CTA standard
- Normal primary CTA visible height: `56px`.
- Compact minimum: `52px`, only when a screen is genuinely constrained.
- Default radius: about `12px`.
- Shape: rounded rectangle.
- Avoid sharp boxes.
- Avoid full pill CTAs for normal primary buttons unless a specific component intentionally uses a pill as its own design language.
- Text: bold sans for normal utility actions.
- Serif can be used only for named hero/paywall variants, not default utility CTAs.
- Arrow (`→`) should appear when the action is forward navigation, not for every action.

## Acceptance criteria
- Shared primary `Button` default is taller across the app.
- Primary CTAs are 56px tall in normal layouts.
- Primary CTAs never drop below 52px unless explicitly justified for compact secondary controls.
- Primary CTA radius is around 12px.
- Buttons feel comfortable to tap on iOS.
- Onboarding `Next`, `Continue →`, Focus Archetype `Continue →`, and Save Rep/Save Reset share the same height system.
- Secondary/ghost buttons may stay lighter but have intentional spacing from primary CTAs.
- Disabled primary buttons keep the same shape/height and do not look broken.

## Non-goals
- Do not redesign every small chip/pill/filter control as a large CTA.
- Do not force full-pill buttons across the app.
- Do not change button actions or navigation flow.
- Do not introduce per-screen height hacks when a shared component fix works.

## Implementation notes
Likely file:
- `mobile/src/components/index.tsx`

Current shared `Button` appears to use `min-h-12`, `rounded-lg`, `px-4 py-3`, `text-sm font-bold`. Adjust shared primary defaults carefully and check secondary/ghost variants.

Potential approach:
- Add sizing classes/styles that create 56px visible height.
- Preserve secondary/ghost visual hierarchy.
- Consider a named `hero`/`paywall` variant only if existing paywall button needs different typography.

## Visual QA
Screenshot/check:
- Onboarding welcome CTA.
- Goal selection Continue/Next.
- Training frequency Continue.
- What pulls you out Continue.
- Focus archetype Continue.
- Save Rep / Save Reset.
- A normal app primary button outside onboarding.

## Risk notes
Medium risk because shared Button affects many screens. Verify no compact controls accidentally become too large.

---

# Issue 4 — Improve locked premium feature treatment

## Problem
Premium features currently use gray lock icons and feel flat/low-value. The user does not feel the weight or desirability of premium.

Examples:
- Rep categories and other premium-gated buttons.
- Gray lock-only icon treatment.

## Decision
Create a consistent premium visual language using a red/ember spark-star treatment. Do not use crown as the default. Avoid gray lock-only styling except where a literal disabled control needs a lock.

## Resolved visual pattern
- Use a small spark/star icon in Tempo red/ember.
- Use red/ember border around premium rows/cards where appropriate.
- Use a soft ember-tinted background, not a gray disabled background.
- Copy should communicate what value unlocks, not just `Upgrade`.
- Locked state should feel aspirational, not hostile.

## Acceptance criteria
- Premium uses spark/star icon, not crown.
- Premium visual language is more red/ember than gray.
- Premium rows/cards use a visible ember/red border where appropriate.
- Locked state remains clear.
- Premium feels desirable/important, not bureaucratic.
- Style is reusable across analytics, categories, scheduled reps, and future premium controls.
- Gray lock-only treatment is removed from key premium upsell surfaces.

## Copy examples
Good:
- `Premium`
- `Unlock pattern`
- `See this trend`
- `Unlock deeper analytics`
- `Train with deeper feedback`

Avoid:
- Gray lock with no value explanation.
- Threatening/paywall-heavy copy like `Blocked` or `Unavailable`.

## Non-goals
- Do not make premium states look like errors/warnings.
- Do not use crown as default premium language.
- Do not remove clarity that the feature is locked.
- Do not change entitlement/business logic.

## Implementation notes
Likely files/components:
- `mobile/src/screens/AnalyticsScreen.tsx`
- shared premium/locked components if present
- premium-gated category/rep controls

Prefer one reusable premium badge/locked-row pattern over one-off styles.

## Visual QA
Screenshot/check:
- Rep categories or premium-gated controls.
- Locked premium analytics cards.
- Any scheduled-rep/export/depth premium gate if visible.

## Risk notes
Medium design-system risk. Keep visual language consistent but do not over-style every small premium mention.

---

# Issue 5 — Fix inconsistent Save Rep / Save Reset button typography

## Problem
After a user finishes a rep, the Save Rep button uses a weird thick font/treatment that does not match the app’s CTA system.

## Decision
Save Rep / Save Reset should use the same primary CTA typography, height, radius, and spacing as the rest of Tempo’s primary CTAs.

## Acceptance criteria
- Save Rep button matches shared primary CTA height system.
- Save Reset button matches shared primary CTA height system.
- Font weight, size, and spacing are consistent with other primary CTAs.
- No one-off thick font remains.
- Button still feels prominent as the final logging action.

## Non-goals
- Do not redesign the entire rating/logging screen.
- Do not change save behavior.
- Do not change rep/session persistence.

## Implementation notes
Likely file:
- `mobile/src/screens/RateSessionScreen.tsx`

This can be executed with Issue 3 if the shared Button change automatically fixes it. Still verify it explicitly.

## Visual QA
- Complete a rep.
- View rating/logging screen.
- Confirm Save Rep/Save Reset matches the CTA system.

## Risk notes
Low/medium. Visual only unless code currently uses a custom button. Verify save still works.

---

# Issue 6 — Reduce excessive em dashes across app copy

## Problem
There are too many em dashes in app copy. In the current AI-app culture, excessive em dashes can make the product feel vibe-coded or lower quality.

## Decision
Remove most em dashes from user-facing copy. Keep an em dash only when it clearly improves rhythm or meaning. Otherwise split into shorter sentences.

## Acceptance criteria
- Most em dashes in user-facing app copy are removed or rewritten.
- Any remaining em dash is intentional and easy to justify.
- Copy still sounds like Tempo.
- No awkward robotic rewrites.
- High-impact screens checked: onboarding, focus archetype, reset, analytics, paywall.
- Tests/lint still pass.

## Rewrite rule
Prefer short human sentences over dash chains.

Example:
- Before: `Most urges arrive in the first 6 min — phone-driven exits are your signature escape route.`
- After: `Most urges arrive in the first 6 minutes. Phone is your signature escape route.`

## Non-goals
- Do not remove em dashes from developer comments unless they are shown to users.
- Do not make copy flat or robotic.
- Do not rewrite product vocabulary.

## Implementation notes
Search user-facing strings in:
- `mobile/src/screens/`
- `mobile/src/shared/components/`
- possibly `mobile/src/shared/lib/` only if strings surface in UI.

Use careful manual rewrites, not blind find/replace.

## Visual QA
Spot check major screens after copy changes to ensure line breaks and text wrapping still look good.

## Risk notes
Low code risk, medium product voice risk. Avoid over-sanitizing Tempo’s voice.

---

# Issue 7 — Improve small/cramped explanatory copy readability

## Problem
Some explanatory copy is too small, dense, or unclear, especially around the Reset screen and Focus Tank-related widgets.

Examples:
- Reset screen: `30% cap opens after Focus Strain. This reset still counts` feels too small/cramped.
- Focus Tank widget has too much text packed into a small area.
- `Safe feature` wording/meaning is unclear.

## Decision
Prioritize copy simplification first, then layout expansion only where simplification is not enough. Explanatory areas should teach one idea at a time.

## Recommended treatment
- Rewrite cramped helper copy into shorter, clearer sentences.
- Avoid stacking multiple system rules in one tiny line.
- Increase text size/line-height only when simplified copy still feels hard to read.
- Give Focus Tank explanations enough room, but do not bloat the whole widget if a copy rewrite solves it.
- Clarify or remove ambiguous `safe` wording.

## Acceptance criteria
- Small explanatory text is readable on mobile.
- Reset screen microcopy no longer feels cramped or cryptic.
- Focus Tank widget copy feels less crowded.
- Ambiguous `safe` wording is clarified or removed.
- Layout changes are minimal unless needed after copy simplification.
- Text hierarchy feels intentional.

## Non-goals
- Do not redesign the full Reset screen unless required for readability.
- Do not change Focus Tank calculation or rules.
- Do not remove important safety/system information; rewrite it clearly.

## Implementation notes
Likely files:
- `mobile/src/screens/RecoveryScreen.tsx`
- `mobile/src/screens/PlanSessionScreen.tsx`
- `mobile/src/shared/components/FocusTankSheet.tsx`
- `mobile/src/shared/components/FocusTankInfoModal.tsx`
- `mobile/src/screens/AnalyticsScreen.tsx` for Focus Tank widget copy

## Visual QA
Check on iPhone-sized viewport:
- Reset/Recovery screen.
- Focus Tank widget/card.
- Focus Tank info/sheet if applicable.

## Risk notes
Low/medium. Copy changes can change line wrapping; visually verify.

---

# Issue 8 — Add visual richness to onboarding welcome screen

## Problem
The onboarding welcome page feels too plain, like a mostly white/plain screen. The animations are already nice, but the first screen needs more Tempo atmosphere.

## Decision
Add soft ember/red glow fields in different parts of the welcome screen, similar to the provided reference. Make the logo circle and logo inside it larger. Preserve existing animations.

## Resolved treatment
- Multiple diffuse ember/red glow areas in different parts of the screen.
- Glows should be blurry, soft, warm, and partially off-screen.
- Use multiple subtle glows rather than one obvious spotlight.
- Keep background warm Tempo paper, not pure white.
- Make the logo circle visibly larger.
- Make the Tempo logo inside the circle visibly larger.
- Preserve current welcome animations.

## Acceptance criteria
- Welcome screen feels less plain and more premium.
- Soft red/ember glow areas appear in multiple parts of the screen.
- Glows are subtle and do not reduce text readability.
- Logo circle is larger.
- Logo inside circle is larger.
- Existing animations remain intact.
- No illustration-heavy redesign.
- Still feels calm and Tempo-like.

## Non-goals
- Do not replace the welcome screen concept.
- Do not add noisy illustrations.
- Do not remove current animations.
- Do not make the screen look like a generic meditation app.

## Implementation notes
Likely file:
- `mobile/src/screens/OnboardingScreen.tsx`

Use absolute positioned blurred/soft shapes if that matches current RN styling. Check performance on native; avoid heavy blur if it causes jank.

## Visual QA
- iPhone-sized screenshot of welcome screen.
- Verify text contrast and logo prominence.
- Verify animation still runs smoothly.

## Risk notes
Medium visual/performance risk if using blur. Prefer simple translucent large shapes if native blur is expensive.

---

# Issue 9 — Make onboarding selection rows larger on mobile

## Problem
Onboarding selection rows feel compressed on mobile. In web review they appear taller, but on mobile they become too short. This leaves empty space below and makes taps feel less confident.

Examples:
- `Why are you training focus?`
- Deep work
- Studying
- Less doom scrolling
- Build a habit
- `What pulls you out?` selections

## Decision
Create a shared onboarding selection row pattern, but preserve each screen’s selection behavior.

## Resolved row standard
- Row min height: `68–72px`.
- Border radius: `12–14px`.
- Icon box: `32–36px`.
- Label: `18–20px` bold.
- Optional helper text: `12–13px`, only if it does not make the row cramped.
- Vertical gap between rows: `10–12px`.
- Active state: obvious ember border/background and check/selected state.

## Selection behavior
- Goal screen / `Why are you training focus?`: single-select only. Selecting a new goal replaces the previous one.
- Distraction screen / `What pulls you out?`: multi-select. User can select multiple escape routes.
- Future onboarding row screens must explicitly declare `single-select` or `multi-select`.

## Acceptance criteria
- Onboarding rows share the same visual sizing system.
- Goal screen remains single-select.
- Distraction screen remains multi-select.
- Rows feel comfortable to tap on iPhone.
- Empty lower screen space is reduced.
- Layout still fits smaller screens without clipping CTA.
- Selected state remains obvious for both single-select and multi-select rows.

## Non-goals
- Do not change onboarding question order.
- Do not change selected values/data model unless necessary.
- Do not make rows so tall that smaller screens clip the CTA.

## Implementation notes
Likely file:
- `mobile/src/screens/OnboardingScreen.tsx`

Consider extracting a small shared onboarding row component if current row implementations are duplicated.

## Visual QA
Screenshot/check:
- Goal selection screen.
- What pulls you out screen with no selection.
- What pulls you out screen with multiple selections.
- Small iPhone viewport if feasible.

## Risk notes
Medium layout risk on shorter screens. Verify CTA visibility.

---

# Issue 10 — Rebalance `A muscle grows on a schedule` onboarding screen

## Problem
The `A muscle grows on a schedule` screen has icon/text stacked vertically. The text below the icon takes too much vertical space and pushes the time selector too low, making the screen feel oddly balanced.

## Decision
Put the icon and main header text on the same horizontal level instead of stacking icon above text. This compresses the header and lets the time selector move higher naturally.

## Acceptance criteria
- Icon and main header text sit in the same row / same visual level.
- Header section takes less vertical height than the current stacked icon-above-text layout.
- Time selector moves higher after header compression.
- Existing concept/copy remains the same unless minor line-break changes are needed.
- Screen feels better vertically balanced.
- Screen still feels calm, not cramped.

## Non-goals
- Do not rewrite the screen concept.
- Do not remove the schedule/time selector.
- Do not change saved training time behavior.

## Implementation notes
Likely file:
- `mobile/src/screens/OnboardingScreen.tsx`

Find the training schedule/frequency/time step and adjust header layout from stacked to horizontal.

## Visual QA
- Screenshot schedule screen before/after.
- Verify time selector is no longer awkwardly low.
- Verify smaller screen still fits.

## Risk notes
Low/medium. Mostly layout, but check dynamic text wrapping.

---

# Issue 11 — Improve `What pulls you out?` onboarding spacing and CTA copy

## Problem
The `What pulls you out?` screen has short/compact selector rows, a lot of empty space below, and the secondary `Skip for now` button is too close to the primary button. The old `That’s mine`/`Those are mine` CTA adds unnecessary thinking.

## Decision
Use the shared larger onboarding row pattern from Issue 9 and change the primary CTA to `Continue →`, copying the continue button treatment from the other onboarding page.

## Resolved copy
- Primary CTA: `Continue →`
- Disabled state when no route is selected: disabled `Continue →`
- Secondary CTA: `Skip for now`

## Acceptance criteria
- Selector rows are taller and match the shared onboarding row sizing system.
- Screen remains multi-select.
- Primary CTA says `Continue →`.
- No `That’s mine` or `Those are mine` copy remains.
- Primary CTA uses shared primary button sizing.
- `Skip for now` has proper separation from the primary CTA.
- Empty space below options is reduced.
- Layout still fits smaller screens.

## Non-goals
- Do not make the distraction screen single-select.
- Do not change escape-route data behavior.
- Do not remove Skip for now.

## Implementation notes
Likely file:
- `mobile/src/screens/OnboardingScreen.tsx`

This likely overlaps with Issues 3 and 9. The executor should coordinate to avoid duplicate styling.

## Visual QA
- Screenshot with no selected routes.
- Screenshot with one selected route.
- Screenshot with multiple selected routes.
- Verify Skip spacing.

## Risk notes
Medium layout/state risk because multi-select state and CTA disabled behavior must remain correct.

---

# Issue 12 — Fix `Building your Focus Baseline` background/loading polish

## Problem
The `Building your Focus Baseline` overlay has a weird white-ish background while the edges show the normal Tempo color. It feels inconsistent and less polished.

## Repo check
Current code already has intentional loading timing:
- `handleBaselineCTA` holds overlay for `1500ms`.
- Then advances to reveal under the opaque overlay.
- Then fades out for `300ms`.
- Total perceived beat is about `1.8s`.
- `CalculatingOverlay` stages content: row 1 immediately, row 2 at `480ms`, final line at `900ms`.

## Decision
Keep the intentional fake/significance-building loading beat. The issue is not missing loading. The issue is the background mismatch and overall polish.

## Recommended treatment
- Keep hold around `1.5s`, with current `300ms` fade-out.
- Acceptable range: `1.5–2.0s` total hold before reveal if animation timing needs slight adjustment.
- Use the same Tempo paper background as the rest of onboarding.
- Keep staged calculation feel: frequency, escape route/profile, deriving archetype.
- Add/refine subtle breathing/dot indicator only if it improves polish.
- Copy can feel like a meaningful calculation. It is okay if the pause is partly theatrical.

## Acceptance criteria
- Calculating overlay stays visible long enough to feel intentional, target `1.5–2.0s` before reveal.
- Existing staged row timing remains or is improved, not removed.
- No white center / colored edge mismatch.
- Background matches the normal Tempo paper/screen background.
- Loading state feels intentional and premium.
- Reduced-motion path still works.

## Non-goals
- Do not remove the loading beat.
- Do not make the transition instant.
- Do not change archetype calculation logic.
- Do not introduce a long wait above 2s unless explicitly approved.

## Implementation notes
Likely file:
- `mobile/src/screens/OnboardingScreen.tsx`

Look at `isCalculating`, `calculatingOverlayStyle`, `handleBaselineCTA`, and `CalculatingOverlay`.

## Visual QA
- Trigger the guided rep/baseline calculation flow.
- Verify background is continuous Tempo paper to all edges.
- Verify reveal feels smooth after loading.

## Risk notes
Low/medium. Timing/animation changes can make onboarding feel slower or janky; preserve existing smoothness.

---

# Issue 13 — Fix `How we calculated this` expansion behavior

## Problem
On the focus archetype screen, tapping `How we calculated this` is hard because it sits close to the fixed Continue button. When it expands, the content appears lower down but the screen does not scroll/reposition, so it can look like nothing happened except the arrow changing direction.

The archetype screen itself is already good. The issue is only the disclosure interaction.

## Decision
Keep the archetype screen/card design intact. Only improve the `How we calculated this` disclosure interaction, spacing, and reveal behavior.

## Recommended behavior
- Add a larger tap target around the disclosure row.
- Add more spacing between the disclosure and the fixed Continue CTA.
- On expand, scroll/reposition content so the newly revealed explanation card is visible.
- Continue remains usable and fixed if that is the current pattern.
- Do not redesign the archetype result, projection card, training profile card, or overall density.

## Acceptance criteria
- `How we calculated this` is easy to tap.
- It is not too close to the Continue button.
- Tapping it visibly reveals explanation content.
- If expansion would open below the fold, the screen scrolls or repositions so the content is visible.
- Continue button remains usable and does not overlap/interfere with expanded content.
- Continue button uses shared primary CTA sizing from Issue 3.
- Existing archetype screen layout, cards, copy hierarchy, and visual direction remain otherwise unchanged.

## Non-goals
- Do not simplify/redesign the archetype screen.
- Do not remove the training profile card.
- Do not change archetype calculation logic.
- Do not change onboarding step order.

## Implementation notes
Likely file:
- `mobile/src/screens/OnboardingScreen.tsx`

Likely area:
- `FocusBaselineReveal`
- `showCalc` state
- disclosure `MotionPressable`
- surrounding ScrollView/fixed CTA layout

May need a ScrollView ref and `scrollToEnd` / measured scroll behavior after expand.

## Visual QA
- Go to archetype screen.
- Tap disclosure near bottom.
- Verify expanded content becomes visible without manual hunting.
- Verify Continue is not accidentally tapped.

## Risk notes
Medium interaction/layout risk. Avoid breaking the fixed CTA or scroll behavior.

---

# Issue 14 — Review/paywall top-bottom cutoffs and safe-area polish

## Problem
The paywall has sharp-looking cutoffs at top/bottom. Similar weird cutoffs may appear across the app where top/bottom safe-area regions show white strips or unstyled edges.

## iOS convention
This is not a required decorative iOS feature. iOS apps normally respect safe areas for interactive content, but background/backdrop layers should extend behind the status bar and home indicator so edges look intentional.

- Full-screen screens should feel continuous to device edges.
- Content should avoid notches/status/home indicator via safe-area padding.
- Sheets/modals can have rounded corners and shadows.
- Sheet/backdrop/dim layers should cover the whole screen, including status-bar/safe-area regions.

## Decision
Treat this as a paywall safe-area polish issue, with a small adjacent audit for similar top/bottom cutoff patterns.

## Acceptance criteria
- Paywall top and bottom edges feel polished on iOS.
- No sharp or accidental-looking cutoffs.
- No random white strips at status bar or home indicator.
- Full-screen paywall background/backdrop extends to device edges.
- Interactive content still respects safe areas.
- If a rounded sheet/modal treatment is appropriate, apply it consistently and only to the sheet, not as a random cutoff.
- Premium screen keeps its current strong overall design.

## Non-goals
- Do not redesign the paywall content/layout wholesale.
- Do not change pricing/trial copy unless required by layout.
- Do not add fake rounded edges to full-screen surfaces just to hide a background bug.

## Implementation notes
Likely file:
- `mobile/src/screens/OnboardingScreen.tsx`
- any paywall/sheet components inside onboarding
- app screen/safe-area wrappers if cutoff is broader

Likely root cause to inspect:
- SafeAreaView applied to entire background instead of content.
- Overlay/backdrop not covering `StyleSheet.absoluteFillObject` / top safe-area.
- Status bar background not matching modal/screen background.

## Visual QA
- Screenshot paywall on iPhone-sized viewport/device.
- Check top status bar area.
- Check bottom home indicator area.
- Check adjacent onboarding screens for same white/cutoff pattern.

## Risk notes
Medium risk. Safe-area changes can affect many screens. Scope carefully and screenshot key screens.

---

# Issue 15 — Fix paywall exit sheet behavior and styling

## Problem
When pressing X on the paywall, an exit sheet appears but it does not behave like the app’s refined sheets.

Problems called out:
- Status/time bar area shows a weird white bar/line.
- Sheet does not feel like a proper iOS sheet.
- Tapping outside the sheet or back on the paywall exits onboarding and sends the user into the app/free plan.
- Expected behavior: outside tap dismisses only the sheet and returns to the paywall.
- Sheet text margins are too close to the edge.

## Decision
Make the paywall exit sheet behave like a normal dismissible sheet. Outside-tap only closes the sheet. Entering free plan must require the existing explicit intentional button inside the sheet.

## Resolved behavior
- Pressing X opens the exit sheet.
- Tapping outside the sheet dismisses the sheet only.
- User returns to the paywall after outside tap.
- Outside tap never advances the user into the app/free plan.
- The existing explicit Continue Free-style button remains the only way to enter the free plan from this sheet.

## Acceptance criteria
- Pressing X opens the exit sheet.
- Tapping outside dismisses only the exit sheet.
- User remains on the paywall after dismissing the sheet.
- User is not accidentally sent into the app/free plan.
- Existing intentional free-plan button remains the only way to continue free from this sheet.
- Status bar/safe-area background matches other refined app sheets.
- Weird white bar/line in the iPhone status bar area is removed.
- Dim/shadow/backdrop treatment covers the top safe-area/status-bar region cleanly.
- Sheet text has comfortable margins and is not too close to the edge.
- Sheet feels consistent with other Tempo sheets.

## Non-goals
- Do not remove the explicit free-plan button.
- Do not change paid plan purchase flow.
- Do not change paywall copy/pricing unless needed for spacing.
- Do not make outside tap a hidden Continue Free action.

## Implementation notes
Likely file:
- `mobile/src/screens/OnboardingScreen.tsx`
- `PaywallExitDrawer` / paywall sheet code
- shared `DraggableSheet` if the exit drawer should match it

Compare with other refined app sheets and reuse their backdrop/safe-area/margin patterns where possible.

## Visual QA
- Open paywall.
- Press X.
- Tap outside sheet. Confirm sheet closes and paywall remains.
- Press X again.
- Tap explicit Continue Free. Confirm app/free plan starts only then.
- Screenshot status bar/top safe-area with sheet open.
- Screenshot sheet text margins.

## Risk notes
High behavior risk because it touches onboarding completion/free-plan flow. Must test full paywall exit flow.

---

# Resolved grill decisions

1. Free analytics with no data can show colorful example analytics, but label as `Preview based on example reps` / `Example analytics preview`, not `Sample insight`.
2. `What pulls you out?` CTA should be `Continue →`, matching other onboarding Continue buttons.
3. Premium gating should use a red/ember spark-star treatment with red/ember borders, not crown and not gray lock-only.
4. Shared primary `Button` default should be taller: 56px normal, 52px compact minimum, 12px rounded-rectangle radius.
5. Onboarding rows should share visual sizing; goals are single-select and distractions are multi-select.
6. Archetype screen should not be redesigned; only fix `How we calculated this` expansion behavior.
7. Paywall exit outside-tap should only dismiss the sheet and return to paywall. Explicit button is required to continue free.
8. Baseline loading should keep intentional 1.5-2.0s perceived beat; fix background/polish.
9. Welcome screen should use multi-area soft ember glows, larger logo circle, and larger logo.
10. Schedule screen should put icon and header text on the same horizontal level.
11. Cramped explanatory copy should be simplified first; layout expansion second.
12. Remove most em dashes, but keep rare justified ones.
13. Remaining onboarding/paywall polish should be split into separate tickets, not bundled.

# Remaining uncertainty

No major product decision remains open from the listed feedback. The only implementation-time decisions should be small engineering choices: exact component extraction, exact class names/styles, and exact safe-area/backdrop implementation.
