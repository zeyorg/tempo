# TEM-201 Visuals & Imagery Checklist

## Acceptance Checklist

- [x] TEM-212: Add one shared Focus Tank capacity fill helper in `focusTankBreakdown.ts` that returns tier + color for 60/30 thresholds.
- [x] TEM-212: Route DashboardScreen, RecoveryScreen, and FocusTankSheet through the shared helper.
- [x] TEM-212: Prove 59%, 60%, 29%, 30%, and 0% boundaries still return the existing colors.
- [x] TEM-213: Trigger LevelUpCelebration through the dev fast path and record/inspect the full 375x812 sequence.
- [x] TEM-213: Trim only if bloom, burst, rise, or pulse rings read as excessive; preserve reduced-motion behavior.
- [x] TEM-214: Trigger RepCompleteCelebration and LevelUpCelebration; verify text contrast during fade-in, hold, and fade-out.
- [x] TEM-214: Adjust only backdrop opacity ramp if any moving frame dips below readable contrast.

## Verification

- [x] `npm run lint`
- [x] `npm test`
- [x] Playwright/video proof for level-up visual density and celebration contrast.

## Liquid Glass Floating Nav (Phase B)

- [x] Add the iOS 26+ inline native SwiftUI navigation view with Liquid Glass and native accessibility.
- [x] Add the guarded React Native bridge and use it from `AppRoot` without changing navigation or fallback behavior.
- [x] Add a focused platform-selection test and verify web fallback in the browser.
- [x] Run local native-discovery/prebuild checks, lint, tests, and open a draft PR with physical-device steps.
- [ ] Complete EAS native compilation and iOS 26 physical-device verification after provisioning is configured.

## Liquid Glass Navigation Revision

- [x] Replace the tinted custom selection with SwiftUI's shared Liquid Glass selection effect.
- [x] Restore Tempo's existing Home, Reps, Reset, and You icon geometry in the native view.
- [x] Place the iOS-native bar as a bottom overlay so content continues beneath the glass and the safe area has no empty band.
- [x] Verify the unchanged React Native fallback at 375×812.
- [ ] Compile the revised iOS native module in EAS and verify it on an iOS 26 device.

## On-device Liquid Glass Correction

- [x] Give every selected tab a unique glass identity and animate the native state change.
- [x] Replace the muddy clear-on-glass selection with a lightly tinted regular glass lens.
- [x] Move the bar closer to the screen edge while retaining home-indicator clearance.
- [ ] Compile and verify the correction in a new preview build.

## Native System Tabs Replacement

- [x] Replace the custom SwiftUI glass overlay with React Navigation Native Bottom Tabs.
- [x] Keep Tempo state in `AppRoot` and synchronize native tab selection with programmatic navigation.
- [x] Preserve the existing pager and bottom navigation outside iOS.
- [x] Remove the obsolete custom `FloatingNavBar` native module and bridge.
- [x] Compile the real iOS 26 `UITabBarController` preview build.
- [ ] Verify the system tab appearance and navigation flows on the provisioned iPhone.

## Native Bar With Directional Pager

- [x] Restore Tempo's original horizontal pager on iOS.
- [x] Replace `UITabBarController` with a standalone native `UITabBar` that only controls selection.
- [x] Keep matching outline and filled Home geometry in the native bar.
- [x] Remove the React Navigation native-tabs dependencies and obsolete image assets.
- [x] Pass TypeScript, unit tests, Expo Doctor, and web tab verification.
- [ ] Compile and verify on iPhone in the user's next grouped preview build.

## Review

- `expo-doctor`, TypeScript, unit tests, and the 375×812 Playwright web fallback pass.
- The native bar no longer owns screen navigation; Tempo's pager owns directional screen movement on every platform.
- Native compilation and iOS 26 device verification are intentionally deferred to the user's next grouped preview build.

## Codebase Review 2026-07-20

- [x] Confirm every review finding against the current call path and add focused regression coverage.
- [x] Fix notification trigger shapes and isolate reminder cancellation from idle nudges.
- [x] Fix Log, Recovery, Timer, auth, onboarding, planning, settings, dashboard, and analytics findings.
- [x] Remove dead reward and push-permission state/routes; keep AppRoot updaters pure.
- [x] Run TypeScript/lint, unit tests, Expo Doctor/build smoke, and 375x812 browser QA.
- [x] Debug and repair any newly exposed in-scope failures, then re-run the full verification matrix.

### Review

- All actionable findings in `docs/codebase-review-2026-07-20.md` are fixed with focused regression coverage.
- Final integrated verification passed: `npm test`, `npm run lint`, `git diff --check`, and `npx expo export --platform web`.
- Expo Doctor passed 20/20 checks after aligning all SDK 57 package versions with `npx expo install --fix`.
- Completed a 375x812 live browser journey through onboarding, first rep, urge surf, return, paywall/downsell, dashboard, Log, Recovery, and You with no runtime errors.
- Independent combined-diff QA found no additional actionable defects.
- Android device-lock-state implementation and physical native notification verification remain deferred until the corresponding native release/device work.
