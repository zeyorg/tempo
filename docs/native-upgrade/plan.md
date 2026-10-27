# Historical Native Upgrade Plan: Expo SDK 54 → 56 (Superseded)

> Current source baseline `de39ee2` uses Expo `~57.0.31` and React Native `0.86.3`; the inline native modules already exist. This file preserves the earlier upgrade plan, not current setup instructions. Do not run its SDK 54/55/56 steps or assume its build cost/availability claims are current. Use `mobile/package.json`, `mobile/eas.json`, the release-readiness checkpoint and the owner device checklist. A cloud build requires explicit owner approval.

**Goal:** Upgrade Tempo from Expo SDK 54 to SDK 56, then use SDK 56's inline native module system to build Live Activities (lock-screen timer) and rich CoreHaptics patterns — two features that are out of reach in pure React Native.

**Current state:** Expo SDK 54.0.34, RN 0.81.5, React 19.1.0. No expo-router. No @expo/vector-icons. Custom navigation via `AppRoot.tsx`. Haptics via `expo-haptics` (limited to three system feedback types).

---

## Shared decisions (read before any task)

### Dev build is required for Phases 3–5
Inline native modules and Live Activities **cannot run in Expo Go**. You will need either:
- **EAS Build** (recommended): run `eas build --profile development --platform ios` to get a dev client `.ipa` you install on your phone. Free tier is fine for this.
- **Local Xcode build**: `npx expo run:ios` — needs a Mac with Xcode installed.

This is a one-time setup. After the dev client is installed, hot reload still works normally — you only rebuild when native code changes.

### Upgrade is incremental: 54 → 55 → 56
Do not jump two versions in one shot. Run `npx expo install --fix` after each version bump to let Expo resolve compatible dependency versions.

### Expo UI is deferred
Expo UI components (BottomSheet, Switch, etc.) have their own styling model that conflicts with NativeWind. Evaluating them is out of scope until the SDK upgrade lands and stabilises. It's flagged here so it doesn't get forgotten, but it is not a prerequisite for anything.

---

## Task 1 — Upgrade SDK 54 → 55

**Goal:** Get the app running on Expo SDK 55 with all existing features intact.

**Context:** SDK 55 dropped Legacy Architecture entirely (New Arch only) and bumped React Native. The two biggest breaking changes for most apps (expo-router codemod, @expo/vector-icons removal) do not apply to Tempo. Tempo uses `lucide-react-native` for icons and custom navigation. The main risk is dependency version drift.

**Relevant files:**
- `mobile/package.json` — current deps
- `mobile/app.json` — Expo config (SDK version field)

**Approach:**
1. In `mobile/`, run: `npx expo install expo@^55`
2. Run: `npx expo install --fix` — let it resolve all peer deps
3. Run `npm run lint` and fix any TypeScript errors
4. Run `npm test`
5. Boot in Expo Go: `npx expo start` — confirm dashboard, timer, and rep-complete celebration all work

**Acceptance criteria:**
- `expo` version in `package.json` is `^55.x`
- `npm run lint` passes with no new errors
- `npm test` passes
- App loads in Expo Go: dashboard visible, starting a rep works, completing a rep shows celebration

**Out of scope:** No logic or UI changes. Only version bumps.

---

## Task 2 — Upgrade SDK 55 → 56

**Goal:** Get the app running on Expo SDK 56 with all existing features intact.

**Context:** SDK 56 ships Hermes V1 as default (faster startup), inline native modules, and the decoupled Expo Router (irrelevant to us). The breaking changes that matter:
- **iOS 15 dropped** — SDK 56 requires iOS 16+. This affects iPhone 7 and older.
- **Hermes V1 default** — can be opted out via `expo-build-properties` if issues arise.
- **react-native-reanimated** may need a version bump to match the new RN version.

**Relevant files:**
- `mobile/package.json`
- `mobile/app.json`

**Approach:**
1. In `mobile/`, run: `npx expo install expo@^56`
2. Run: `npx expo install --fix`
3. Run `npm run lint` and `npm test`
4. If Reanimated throws during startup, bump it: `npx expo install react-native-reanimated`
5. Boot in Expo Go and confirm all screens

**Acceptance criteria:**
- `expo` version in `package.json` is `^56.x`
- `npm run lint` passes
- `npm test` passes
- App loads in Expo Go: all screens navigate correctly, haptics fire on rep start/complete

**Out of scope:** No logic changes. SDK bump only.

---

## Task 3 — Set Up EAS Dev Build

**Goal:** Install a development client on the test device so the app can run inline native modules. This replaces Expo Go for all future native work.

**Context:** Expo Go sandboxes native code. Any inline Swift/Kotlin module (Tasks 4 and 5) requires a build that includes those modules. EAS Build produces a `.ipa` (iOS) or `.apk` (Android) dev client with full native access and hot reload.

**Relevant files:**
- `mobile/app.json` — needs `expo-dev-client` plugin added
- `eas.json` — EAS build config (create if it doesn't exist)

**Approach:**
1. Install dev client: `npx expo install expo-dev-client`
2. Add to `app.json` plugins array: `"expo-dev-client"`
3. Run `eas build:configure` to generate `eas.json`
4. In `eas.json`, create a `development` profile:
   ```json
   {
     "build": {
       "development": {
         "developmentClient": true,
         "distribution": "internal"
       }
     }
   }
   ```
5. Run: `eas build --profile development --platform ios`
6. Install the resulting `.ipa` on the test device via the EAS dashboard link
7. Start the dev server: `npx expo start --dev-client`
8. Open the app from the dev client and confirm it connects

**Acceptance criteria:**
- `expo-dev-client` in `package.json`
- Dev client `.ipa` installs on device without error
- App connects to local dev server via the dev client
- Dashboard loads and a rep can be started

**Out of scope:** Android dev build is optional at this stage but follows the same flow with `--platform android`.

---

## Task 4 — CoreHaptics Inline Native Module (Rich Haptic Patterns)

**Goal:** Replace `expo-haptics` with a custom Swift/Kotlin inline module that plays tuned haptic sequences for Tempo's key moments — rep start, urge logged, surf complete, rep complete, and the return celebration.

**Context:** The current haptic layer lives in `mobile/src/shared/lib/haptics.ts` and maps five moments (`start`, `urge`, `surfComplete`, `complete`, `return`) to three system feedback types via `expo-haptics`. These are blunt — the same `notificationAsync(Success)` fires for both `surfComplete` and `return`, even though return is the most meaningful moment in the product.

CoreHaptics (iOS) allows custom waveform sequences with tuned intensity, sharpness, and timing. On Android, Jetpack Compose's `VibratorManager` with `VibrationEffect.createWaveform` provides equivalent control.

**Relevant files:**
- `mobile/src/shared/lib/haptics.ts` — current haptic dispatch; will be updated to call the native module
- `mobile/src/app/AppRoot.tsx` — calls `fireHaptic()` at lines ~258, 333, 334, 339, 359, 370, 429

**Approach:**

1. Create `mobile/modules/HapticEngine.swift`:
   - Implement `CHHapticEngine` setup and a `play(pattern:)` method
   - Define named patterns: `repStart` (light tap), `urge` (double medium), `surfComplete` (ascending trio), `repComplete` (heavy single), `return` (ascending then heavy — the signature moment)
2. Create `mobile/modules/HapticEngine.kt`:
   - Equivalent patterns using `VibrationEffect.createWaveform`
3. Create `mobile/modules/HapticEngine.ts` (auto-generated or hand-written bridge):
   - Expose `playHaptic(moment: HapticMoment): void`
4. Update `mobile/src/shared/lib/haptics.ts`:
   - Replace `expo-haptics` calls with `playHaptic()` from the native module
   - Keep the `Platform.OS === 'web'` guard
5. Build a new dev client (Task 3 must be done) and test each moment manually

**Acceptance criteria:**
- Starting a rep fires a distinct, lighter haptic than completing one
- The `return` moment produces a noticeably different (richer, longer) pattern than `complete`
- No haptics fire on web (`Platform.OS === 'web'` still returns early)
- `npm run lint` and `npm test` pass
- The old `expo-haptics` import is removed from `haptics.ts`

**Requires:** Tasks 1, 2, and 3 complete. Must run on device (dev client), not simulator (CoreHaptics doesn't fire on simulator).

---

## Task 5 — Live Activity: Lock Screen & Dynamic Island Timer

**Goal:** When a rep is active, show a Live Activity on the iOS lock screen and in the Dynamic Island displaying the elapsed time, rep number, and a one-tap "end rep" deep link.

**Context:** This is the most significant native feature in this plan and the one impossible to replicate in pure RN. Apple's ActivityKit framework lets an app push real-time updates to a persistent lock-screen widget and the Dynamic Island that persist even when the app is backgrounded.

For Tempo, this means the user can lock their phone during a rep and see the timer running — a strong signal that Tempo is a serious tool, not another app that disappears when you put the phone down.

**Relevant files:**
- `mobile/src/screens/TimerScreen.tsx` — where the rep is active; this is where Live Activity start/update/end calls originate
- `mobile/src/app/AppRoot.tsx` — `handleSaveRating` ends the session; Live Activity must end here too
- `mobile/src/shared/types.ts` — `SessionData` type; Live Activity needs `startTime`, `targetDurationMinutes`, `goal`

**Approach:**

1. **Define the Activity attributes** in a new Swift file `mobile/modules/TempoLiveActivity/TempoLiveActivityAttributes.swift`:
   - `ContentState`: `elapsedSeconds: Int`, `repNumber: Int`
   - Static attributes: `goal: String`, `targetMinutes: Int`

2. **Create the Activity widget extension** — this is an Xcode target (a separate mini-app that renders the lock screen UI). It uses SwiftUI:
   - Lock screen: elapsed time (large tabular font), goal truncated to one line, rep number
   - Dynamic Island compact: elapsed timer on leading side
   - Dynamic Island expanded: full layout with goal and timer

3. **Create the JS bridge** as an inline native module `mobile/modules/LiveActivity/`:
   - `startActivity(goal, targetMinutes, repNumber, startTime)` → returns `activityId`
   - `updateActivity(activityId, elapsedSeconds)` → push update
   - `endActivity(activityId)` → end and dismiss

4. **Wire into TimerScreen**: on mount, call `startActivity`. Set up a `setInterval` every 30s that calls `updateActivity` (ActivityKit throttles more frequent pushes anyway).

5. **Wire into AppRoot**: in `handleSaveRating` and the auto-end flow, call `endActivity`.

6. **Handle permissions**: ActivityKit requires `NSSupportsLiveActivities: true` in `Info.plist`. Add via `app.json` extra config or the module's `podspec`.

**Acceptance criteria:**
- Starting a rep from the dashboard causes a Live Activity to appear on the lock screen within 2 seconds
- The elapsed time updates at least every 60 seconds while the phone is locked
- Ending or rating a rep causes the Live Activity to disappear within 5 seconds
- The Dynamic Island shows the timer in compact view when another app is open
- No crash or error when Live Activities permission is denied (graceful no-op)
- Android is unaffected (the module is iOS-only; Android path is a no-op)

**Requires:** Tasks 1, 2, and 3 complete. Needs Xcode to build the widget extension target. `eas build` handles this automatically when the extension is configured in `app.json`.

**Note on testing:** Live Activities do not appear on the iOS Simulator — must test on a physical device running iOS 16.2+.

---

## Task 6 — Expo UI Evaluation (Deferred, No Build Yet)

**Goal:** Evaluate whether any Expo UI components are worth adopting for Tempo and document the decision.

**Context:** Expo UI (`@expo/ui`) is stable in SDK 56 and provides native BottomSheet, Switch, and other controls. The main risk for Tempo is styling: NativeWind classes don't apply to Expo UI components, so any adoption requires accepting platform-default styles or wrapping in custom styled containers.

**Candidates in Tempo:**
- `EmergencyUrgeSheet` (`mobile/src/shared/components/EmergencyUrgeSheet.tsx`) — currently a custom modal, could use Expo's native `BottomSheet`
- Settings toggles in `SettingsScreen.tsx` — could use `Switch`

**Approach:**
1. Install `@expo/ui`: `npx expo install @expo/ui`
2. In a throwaway branch, replace `EmergencyUrgeSheet`'s modal with `<BottomSheet>`
3. Run on device. Check: does it feel more native? Does the animation match Tempo's design?
4. If yes, adopt. If the styling gap is too large, document and close this task as "evaluated, deferred."

**Acceptance criteria:**
- A documented decision exists (comment in this file or a short Notion note) on whether Expo UI is adopted for any component
- If adopted: the replaced component passes existing behaviour with no visual regressions
- If deferred: a note explains why (styling model incompatibility, etc.)

**Requires:** Task 2 complete.
