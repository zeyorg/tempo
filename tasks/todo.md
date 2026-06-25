# Todo

- [x] Read TEM-178 and confirm no child issues or blockers
- [x] Create isolated branch/worktree from `origin/main`
- [x] Keep daily training reminders working for free and premium users
- [x] Gate new scheduled specific reps behind Premium
- [x] Let premium scheduled reps specify duration, depth mode, category, and start time
- [x] Make scheduled-rep notification copy rep-specific
- [x] Preserve viewing of existing scheduled reps for free users
- [x] Keep `expo-notifications` behind dynamic import
- [x] Reuse the existing premium/paywall entry design
- [x] Run lint, tests, and UI verification
- [x] Open draft PR and move TEM-178 to In Review

## Review

- Added Premium gating for new scheduled reps while preserving existing scheduled-rep rows for free users.
- Scheduled reps now save duration, depth mode, category, and start time.
- Rep notifications now include duration and mode; scheduled-rep updates preserve daily reminders when notifications are enabled.
- Verified with `npm run lint`, `npm test`, and `npx playwright test tests/verify-TEM-178.spec.ts`.
