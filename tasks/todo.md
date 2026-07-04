# TEM-205 Motion & Reduced Motion Checklist

## Acceptance Checklist

- [x] TEM-236: Route `TimerScreen.tsx` matching durations/easings through `motion.ts`; extract unmatched durations/easings as local named constants; preserve timing.
- [x] TEM-237: Route matching hardcoded durations through `motion.ts` in Dashboard, Analytics, RepCompleteCelebration, NotificationPrimer, PaywallView, ScreenTransition, MotionPressable, Charts, and EmergencyUrgeSheet; keep 500ms/2000ms as named local constants.
- [x] TEM-238: Extract `LevelUpCelebration` bespoke timeline values into a commented local constant object without changing timing.
- [x] TEM-239: Add reduced-motion coverage to TimerScreen breathing/return pulse and Dashboard tank fill while preserving normal-motion behavior.
- [x] TEM-240: Add reduced-motion coverage to LogScreen, AnalyticsScreen, and RateSessionScreen for listed animations.
- [x] TEM-241: Add reduced-motion coverage to PushPermissionScreen and NotificationPrimer for listed animations.

## Verification

- [x] `npm run lint`
- [x] `npm test`
- [x] Web preview / Playwright reduced-motion smoke for core screens where feasible.
