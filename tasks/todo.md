# TEM-191 + TEM-193 Onboarding Rows

## Acceptance checklist

- [x] TEM-191: goal and distraction rows share one visual sizing system.
- [x] TEM-191: goal screen stays single-select.
- [x] TEM-191: distraction screen stays multi-select.
- [x] TEM-191: rows use mobile-comfort sizing: 68–72px min height, 12–14px radius, 32–36px icon box, 18–20px bold labels, 10–12px row gaps.
- [x] TEM-191: selected states remain obvious.
- [x] TEM-191: smaller screens keep CTA visible without clipping.
- [x] TEM-193: distraction primary CTA says `Continue →` in enabled and disabled states.
- [x] TEM-193: no `That’s mine` / `Those are mine` copy remains.
- [x] TEM-193: primary CTA uses shared `Button` sizing.
- [x] TEM-193: `Skip for now` has clear separation from primary CTA.
- [x] Verify: lint plus mobile web visual checks for goal, no route, one route, multiple routes, and small iPhone viewport.

## Plan

1. Extract a shared onboarding selection row component in `mobile/src/screens/OnboardingScreen.tsx` with explicit `selectionMode`.
2. Rebuild goal and escape route rows on top of the shared component, preserving single vs multi select handlers.
3. Update step 4 copy/spacing/CTA states for `Continue →` and `Skip for now` separation.
4. Run lint and Playwright visual/behavior verification at iPhone sizes.

## Review

- Added a shared `OnboardingSelectionRow` with explicit `single-select` / `multi-select` declaration, 68px min height, 14px radius, 36px icon box, 18px labels, and 12px row gaps.
- Preserved goal single-select by keeping `setFocusGoal` replacement behavior and preserved escape-route multi-select through `toggleEscapeRoute`.
- Updated the distraction CTA to shared `Button` sizing and `Continue →`, kept disabled state on no selection, and increased `Skip for now` separation.
- Verified with `npm run lint`, `npm test`, and `npx playwright test tests/verify-TEM-191-193.spec.ts`.
