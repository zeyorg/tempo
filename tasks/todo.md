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
