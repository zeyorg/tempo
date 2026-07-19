# Animated Launch Intro — Design

## Problem

The native iOS launch screen was misconfigured (fixed separately: `resizeMode: cover`, navy bg). Separately, the JS-side loading state in `AppRoot.tsx` is a bare `ActivityIndicator` on a cream background — functional but has no brand presence and no continuity with the native splash.

## Goal

Replace both the native splash content and the JS loading spinner with a single continuous animated sequence: logo alone → logo shifts left as "Tempo" wordmark reveals in next to it → settles into the same lockup used in the dashboard header → holds until real data is ready → fades into the dashboard.

Reference: user-supplied video of a comparable app (AppBlock) doing logo-centered → shift-left + text-reveal → settle.

## Scope

- Only affects the cold-start launch path. Background→foreground resume never touches this (existing `loading` state in `AppRoot.tsx` already only runs once per process).
- Two artifacts change:
  1. `mobile/assets/splash.png` — replaced with an icon-only mark on cream (`#f8f2e6`), no baked-in text. `app.json`'s `expo-splash-screen` plugin config updates `backgroundColor` back to cream (`#f8f2e6` instead of the navy `#020617` from the earlier fix) since the new asset is icon-only, not full-bleed.
  2. `mobile/src/app/AppRoot.tsx` — the `if (loading || !fontsLoaded)` branch renders a new `LaunchIntro` component instead of a bare spinner.

## Component: `LaunchIntro`

New file: `mobile/src/shared/components/LaunchIntro.tsx`.

**Visual sequence:**
1. `TempoLogo` (existing SVG component, size 36, matching dashboard header) renders centered alone on cream background.
2. After ~350ms, two things animate together over ~550ms:
   - Logo translates left into its final lockup position (same offsets as `DashboardScreen.tsx`'s header: 68×68 box, `marginLeft: -8`).
   - "Tempo" text reveals left-to-right via an animated width/overflow mask (not per-letter typewriter) — text styled identically to the dashboard header (`DISPLAY_FONT`, `ink`, `body24Loose`).
3. Once settled, the assembled lockup holds static — no further motion — until the parent signals real loading is complete.
4. Parent (`AppRoot.tsx`) cross-fades (~220ms) from `LaunchIntro` to the dashboard/onboarding content once `loading` is false and fonts are loaded.

**Props:**
```ts
interface LaunchIntroProps {
  ready: boolean; // true once loading+fonts are done; triggers fade-out
  onFadeOutComplete: () => void; // parent unmounts LaunchIntro after this fires
}
```

**Animation implementation:**
- Reanimated shared values for logo translateX and text-reveal width, driven by `withTiming` (ease-out, per `entrance-animations`/`emil-design-eng` guidance — no bounce).
- Text reveal: an `Animated.View` with `overflow: hidden` and animated `width` (from 0 to measured text width), containing the static "Tempo" text — equivalent to a left-to-right wipe/mask.
- `useReducedMotionPreference` (already used elsewhere in this codebase, e.g. `DashboardScreen.tsx`) gates the animation: if reduced motion is on, skip straight to the fully-assembled static lockup, no shift/wipe.
- Fade-out on `ready` also respects reduced motion (crossfade duration unaffected either way — fades are fine under reduced motion, only position/scale motion is skipped).

## AppRoot.tsx integration

Current:
```tsx
if (loading || !fontsLoaded) {
  return (
    <View className="flex-1 items-center justify-center bg-paper">
      <ActivityIndicator color="#c75a2c" />
    </View>
  );
}
```

New: render `LaunchIntro` with `ready={!loading && fontsLoaded}`, and only fully switch to real content in `onFadeOutComplete`. Exact wiring (local state to track "intro finished" vs. relying on conditional render) is an implementation detail for the plan step, not fixed here.

## Out of scope

- No changes to `OnboardingScreen.tsx` or `PaywallView.tsx`'s existing `TempoLogo` usage.
- No Android-specific splash handling beyond what `expo-splash-screen`'s plugin already does uniformly.
- No new asset/animation library — Reanimated (already a dependency, per `animating-react-native-expo` skill) is sufficient.
