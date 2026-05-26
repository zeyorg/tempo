# Tempo Animation Audit

Reference note for refining animations in `mobile/src` using the `emil-design-eng` skill.

## Intent

Inventory every place that currently animates or should animate:

- Navigation
- Buttons and pressables
- Modals, sheets, and drawers
- List and disclosure changes
- Loading states
- Feedback and reward moments
- Gestures

## Current Motion Inventory

| Area | Current motion | Should animate? |
| --- | --- | --- |
| App loading | `mobile/src/app/AppRoot.tsx` shows a plain `ActivityIndicator`. | Fine as-is. Consider branded loading only if startup feels long. |
| Screen navigation | `AppRoot.tsx` swaps `screen` state instantly with `setScreen(...)`. | Yes, but subtle. Main tab switches can be instant or use a 120-160ms fade. Timer/rate transitions deserve more care. |
| Bottom tabs | `mobile/src/components/index.tsx` `BottomNav` has opacity press feedback only. | Yes. Add small active indicator movement/fade and maybe icon scale on press. |
| Shared buttons | `mobile/src/components/index.tsx` `Button` uses opacity plus `scale(0.98)`. | Already a good baseline. Standardize other buttons to this. |
| Icon buttons | `IconButton` has opacity only. | Yes. Add `scale(0.97)` press feedback. |
| Dashboard CTA | `DashboardScreen.tsx` main CTA uses opacity plus `scale(0.985)`. | Good, but the primary CTA can use stronger `0.97`. |
| Dashboard streak | `DashboardScreen.tsx` `StreakChip` pops to `1.15` then back over 600ms. | Yes, but reduce. Use around `1.08` and faster timing. |
| Stamina ring | `StaminaRing.tsx` is static SVG. | Yes. Ring progress and tank changes should animate when values change. |
| Timer breathing orb | `TimerScreen.tsx` loops scale `1 -> 1.22` over 4s. | Yes. Purposeful and domain-aligned. |
| Timer intro overlay | `TimerScreen.tsx` fades and springs from `scale(0.8)`. | Yes, but `0.8` is too theatrical. Start closer to `0.94`. |
| Timer urge surf | `TimerScreen.tsx` loops breathing circle and fades copy. | Good. One of the strongest motion areas. |
| Timer return pulse | `TimerScreen.tsx` pulses clock over about 1s. | Good intent, slightly long for feedback. |
| Emergency sheet | `EmergencyUrgeSheet.tsx` appears/disappears instantly; breath circle animates. | Sheet should slide/fade in. Breath animation is good. |
| Celebration overlay | `RepCompleteCelebration.tsx` fades, springs icon from `scale(0.4)`, staggers lines. | Yes, but `scale(0.4)` violates the never-from-zero rule. Use `0.92-0.96` plus opacity. |
| Skill stage modal | `SkillStageModal.tsx` uses native `Modal` fade only. | Yes. Add content scale/translate from `0.96` and backdrop fade. |
| Plan more options | `PlanSessionScreen.tsx` expands instantly. | Yes. Animate reveal opacity/height or at least fade/translate. |
| Rate add reflection / escape routes | `RateSessionScreen.tsx` sections appear instantly. | Yes. Occasional disclosure; small reveal animation helps. |
| Recovery history | `RecoveryScreen.tsx` appears instantly. | Yes, low priority. |
| Settings add reminder | `SettingsScreen.tsx` swaps form instantly. | Yes. Clear drawer/form reveal candidate. |
| Toggles | `SettingsScreen.tsx` thumb jumps instantly. | Yes. Toggle thumb should slide. |
| Pills/chips | Local `Pill` components in onboarding, plan, rate, settings, and emergency sheet. | Yes, but tiny. Add press feedback and selected-state color transition where feasible. |
| Lists/cards | Rep log, badges, analytics cards render instantly. | Optional. Use only for rare entry/empty states; avoid animating routine list browsing. |
| Gestures/drawers | No `gesture-handler`, `PanResponder`, swipe, or drag gestures found. | No current gesture surface. Future bottom sheet could use drag-to-dismiss. |

## Before / After Opportunities

| Before | After | Why |
| --- | --- | --- |
| Celebration icon starts at `scale = 0.4` in `RepCompleteCelebration.tsx`. | Start around `0.94` with opacity fade, then spring subtly to `1`. | Nothing should appear from almost nothing; it feels more physical and premium. |
| Emergency sheet mounts instantly in `EmergencyUrgeSheet.tsx`. | Slide up from bottom with backdrop fade; exit faster than enter. | It is visually a sheet; the motion should match the spatial model. |
| Screen changes are direct `setScreen(...)` swaps in `AppRoot.tsx`. | Add a small transition layer for non-tab flows like dashboard -> timer -> rate. | These are major mental-mode changes and currently feel abrupt. |
| Toggles jump between `self-start` and `self-end` in `SettingsScreen.tsx`. | Animate thumb translate and track color. | Toggles are physical controls; the thumb should move, not teleport. |
| Disclosure sections mount instantly in plan, rate, recovery, and settings screens. | Fade/translate or height reveal at 150-220ms. | These are occasional interactions where animation explains what changed. |
| Many chips/pills have no press style. | Standardize pill press to `scale(0.97)` plus slight opacity. | Pressables should feel like they heard the user. |
| Stamina/progress bars update width instantly. | Animate changed progress values. | Progress is central to the app's training metaphor; smooth changes make it feel earned. |

## Recommended Implementation Order

1. Shared interaction primitives:
   - `Button`
   - `IconButton`
   - reusable pill/chip pattern
   - toggles
   - bottom nav

2. Major moments:
   - emergency urge sheet
   - rep celebration overlay
   - timer intro, return pulse, and timer-to-rate flow

3. Disclosure and form reveals:
   - plan more options
   - rate reflection / escape routes
   - recovery history
   - settings add reminder

4. Progress and data surfaces:
   - stamina ring
   - focus tank
   - analytics progress bars
   - badges and skill path

## Motion Principles For This App

- High-frequency actions should feel immediate. Use little or no animation for routine navigation and repeated controls.
- Pressables should have tactile feedback: usually `scale(0.97-0.98)` plus a small opacity change.
- Do not animate from `scale(0)` or near-zero values. Prefer `0.92-0.96` plus opacity.
- UI animations should mostly stay under 300ms.
- Use exit animations faster than enter animations where possible.
- Breathing animations are appropriate in timer and urge-surf contexts because they support the product's purpose.
- Prefer transform and opacity for performance.
- Add reduced-motion handling before broadening motion across the app.

## Key Files

- `mobile/src/app/AppRoot.tsx`
- `mobile/src/components/index.tsx`
- `mobile/src/screens/DashboardScreen.tsx`
- `mobile/src/screens/TimerScreen.tsx`
- `mobile/src/screens/PlanSessionScreen.tsx`
- `mobile/src/screens/RateSessionScreen.tsx`
- `mobile/src/screens/RecoveryScreen.tsx`
- `mobile/src/screens/SettingsScreen.tsx`
- `mobile/src/shared/components/EmergencyUrgeSheet.tsx`
- `mobile/src/shared/components/RepCompleteCelebration.tsx`
- `mobile/src/shared/components/SkillStageModal.tsx`
- `mobile/src/shared/components/StaminaRing.tsx`
- `mobile/src/shared/components/RepCard.tsx`
