# TEM-274 Reps Calendar Implementation Plan

> For Hermes: use subagent-driven-development with test-first behavior slices and independent spec/quality review. Do not commit, push, publish, change Linear, or write to hosted services.

**Goal:** Implement the approved six-screen Tempo calendar concept and all TEM-274 behavior in an isolated branch.
**Architecture:** Pure local-calendar/occurrence helpers; first-class PlannedRep records with per-record edit/deletion clocks; durable plan references on sessions and active timer snapshots. AppRoot coordinates existing local-first storage, sync, notifications, navigation and start/save handlers. Keep existing recurring premium access and history filter semantics.
**Tech stack:** Existing Expo SDK 57, React Native/NativeWind, date-fns, AsyncStorage and Supabase integration. No dependency changes unless necessary.

## Scope and visual source
- Approved boards: C:/Users/ZEY/AppData/Local/hermes/profiles/developer/outputs/tempo-tem274/{01-day-and-week,02-month-and-filters,03-planning-and-unfinished}.png.
- Preserve live tokens: paper #f8f2e6, paper-lift #fdf8f0, ink #1e1714, ember #a33028, sage #5c8567, clay #a37a4f, rule #ddd4c4. Source Serif 4 for rep titles, system sans for controls.
- 375x812 baseline, 20pt content gutters, 44pt targets, 12-16pt card radii. No decorative shadows or side stripes. Retain HOME / REPS / RESET / YOU navigation.
- Mockup 'Focus' is a user-facing type, not a new SessionMode. Preserve Intense/Moderate/Light/Recovery domain values and current mappings. Reflection options must remain actual current options, not invented sample tags.

## 1. Record/calendar foundation (test-first)
Files: mobile/src/shared/types.ts; new mobile/src/shared/lib/plannedReps.ts; mobile/tests/plannedReps.test.ts; mobile/src/storage/userStateStore.ts; relevant storage and sync tests.
1. Test one-off validation and CRUD/tombstones, observe failure, implement pure helpers.
2. Test Monday-Sunday exact week stepping, month grid, local day keys across month/year/DST/timezones, then implement.
3. Test timed-before-untimed ordering, recurring dated occurrences, neutral unfinished state, then implement.
4. Test idempotent countable completion links scoped to kind/source/day; sub-60s, abandoned, emergency/manual entries do not falsely complete. Recurring templates stay unchanged.
5. Add strict storage validation for records/references, legacy compatibility and snapshot continuity.
6. Add LWW record merge, deletion ties win, clocks/tombstones retained; serialization and cloud mapping round trips. Use local schema migrations only if required, never apply hosted migrations. Preserve account isolation. Run full tests + lint + test typecheck.

## 2. Runtime integration (test-first)
Files: mobile/src/app/AppRoot.tsx; session setup/snapshot helpers; mobile/src/modules/notifications.ts and notification planning/reconciliation helpers; DashboardScreen.
1. Wire one-off create/edit/reschedule/remove through functional state updates and persistence with visible failure handling.
2. Carry occurrence reference through plan setup, ritual, timer, recovery/relaunch, rate and save. Rejected starts must not retain deferred intent. Use existing ownership/generation guards.
3. Complete only saved countable matching occurrence. Saved rep detail is reachable; links survive sync/relaunch.
4. Reconcile one free timed one-off reminder; cancel/reschedule on edit, delete, completion, account boundary and timezone/permission changes. Never duplicate recurring/daily reminders.
5. Dashboard presents only next due plan (one-off or recurring), prefills normal flow, does not gate one-off starts behind Pro.
6. Recurring edits go to existing series editor; recurrence creation remains premium. Tests cover async owner changes and notification failure/retry.

## 3. Calendar and plan UI (behavior tests first)
Files: LogScreen plus focused screens/components under mobile/src; new PlannedRepScreen and calendar/agenda components; existing recurring editor wiring.
1. Replace backward day-only control with seven-day strip, +/- one week, Today and Day/Week scope. Honor Analytics initial exact-day links.
2. Month sheet: Monday-first grid, previous/next month, Today, selected date, sage completed and clay planned dots. Selection closes sheet and opens Day on selected week.
3. Agenda separates Planned/Completed per date. All six existing history filters and badge apply unchanged to history only. Independent Show planned reps enabled by default.
4. One-off full-screen editor: goal, date, optional time, duration, intensity/depth, category, predicted escape route, timed reminder. Free access, validated fields, keyboard-safe CTA, save pending/error handling.
5. Planned rows show time/Any time, fields, Start and menu. Past plans say Not completed with Start now/Reschedule/Remove. Today/future allow Plan rep. No punitive scoring or automatic rollover.
6. Read approved PNGs via vision tools, compare actual 375x812 screenshots and correct visual differences. Large text and safe area review, selected/accessibility labels include both marker types. Preserve existing detail/editor/filters.

## 4. Verification and review
- Baseline on origin/main e17f2c9014e2f90f8b6cbb34f608503750b252bb: 1554 tests passed, 0 failed.
- Commands from mobile: npm run lint; npm run typecheck:tests; npm test; PLAYWRIGHT_PORT=8173 npm run test:e2e (after stop conflicting server).
- Add reusable tests/verify-reps-calendar.spec.ts. Exercise create timed/untimed, edit/reschedule/remove, week/month/day, all filters and independent plans, recurring premium behavior, start + real saved completion, sub-60s failure, relaunch persistence. Seed only local fixture state, no real accounts or live writes.
- Run Expo web unique port and verify branch-only symbol in served bundle (dependency links can resolve main checkout). Current setup copies expo and .bin, junctions remaining dependencies; replace with physical copy if needed.
- Independent read-only spec review then code/security review of tracked diff AND all new source/test files. Fix findings with regression tests and rerun reviews.
- No claim of pixel-perfect native parity from web alone. Physical iPhone notification delivery, haptics and multi-device live sync remain owner QA unless actually exercised with permission. Distinguish any unapplied local migration from deployment.

## Non-goals
No external Calendar sync, drag/drop, recurrence builder, task notes, automatic rollover, punitive missed streaks, analytics redesign, premium access changes, implementation outside selected worktree, or external publication.
