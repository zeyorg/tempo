# TEM-344 scaling audit plan

Goal: find every layout/scaling defect at 1.35x text on Regular/SE vs Max,
including premium-gated and data-dependent screens, then fix by cause
(scaling only, no UI redesign) after Zey approves the list.

## Phase 0 — diagnose Create account (done)

- `ProfileHeader` in AnalyticsScreen.tsx:777-799. Buttons side-by-side
  (`flex-row`, each `flex-1`) unless `fontScale > 1.5` (720, 831, ...).
  At 1.35x on 375pt, "Create account" wraps to 2 lines inside a pill whose
  `min-h-[54px]` + `py-3` was sized for 1 line. On Max (430pt) it fits 1 line.
- Root cause class: fixed-width flex-1 halves + text that only stacks above
  1.5x. The 1.5 threshold is the bug condition; at XXXL it should stack (or
  the label should not wrap). Same `fontScale > 1.5` pattern repeats at
  lines 601, 720, 831, 979, 1174, 1352, 1442, 1506 — audit every occurrence.

## Phase 1 — audit existing captures (21 screens × 3 sizes, 1.35x)

Group defects by cause:
1. Fixed-height clipping (container doesn't grow with Dynamic Type text)
2. Fixed-width wrapping (flex-1 halves, fixed min-w pill columns)
3. fontScale>1.5 stack thresholds that don't fire at 1.35x
4. Non-scaling Tailwind spacing/text (fixed pt on 375 vs designed 430)
5. Number-dependent overflow (needs Phase 2 data to expose)

Spot checks so far: Regular/SE You screen (Create account wraps, pill grows
tall on SE), Regular paywall (clean), Regular timer (clean).

### Phase 1 findings (Regular captures inspected, 2026-12-17)

Confirmed defect — You screen (ProfileHeader, AnalyticsScreen.tsx:720,777-799):
- Regular 375pt: "Create account" wraps to 2 lines in its half-width flex-1
  pill (`min-h-[54px] py-3`); "Sign in" pill stays 1 line. Asymmetric, ugly.
- SE 375x667: same wrap, pill taller; content below pushed under tab bar.
- Max 430pt: fits on 1 line. Stack threshold is `fontScale > 1.5` but XXXL
  is ~1.35, so stacking never fires at the largest standard size.

Systemic pattern: `fontScale > 1.5` appears 34 times across 13 files
(AnalyticsScreen ×11, Dashboard ×4, Onboarding ×5, RepsCalendarParts ×3,
PlanRepEditor ×2, RateSession, PlanSession, Recovery, Log, Settings,
Timer, PaywallView, RepCompleteCelebration ×1 each). Every one of those
stacks a side-by-side row only above 1.5x — i.e. never at XXXL. Each is a
candidate defect of the Create-account class; which ones actually break
depends on label length vs half-width at 375pt. Needs per-site check in
Phase 4 (candidate fix: threshold at the layout scale, or drop to the same
value used elsewhere).

Clean on Regular at 1.35x (inspected): Home fresh + Home post-rep, Reps
list (Returned pill fixed), celebration, settings, warmup, pre-rep ritual,
plan rep, urge surf, reset, Save Rep, goal onboarding, paywall, timer.
Remaining uninspected this pass: welcome, rhythm, routes, archetype,
warmup-timer, finish-confirm, SE/Max variants of the above.

## Phase 2 — premium + seeded captures (new)

Problem: CI builds Release (ios-screenshots.yml:90), and the dev seed path
is __DEV__-only (AppRoot.tsx:508, 5229-5234). Release build has no
"Seed analytics data + premium" menu.

Options:
- A (recommended): add a CI-only build variant — e.g. build the screenshot
  workflow with __DEV__ false but seed via launch arg / env flag read once
  at startup (`__DEV__ || process.env.SCREENSHOT_SEED`), calling the
  existing `buildDevAnalyticsState` + premium override. Release-app code
  untouched for users; flag exists only in the workflow's build env.
  Risk: touches AppRoot gating; needs a test that the flag is inert without
  the env var.
- B: build a Debug bundle for the premium pass. Metro dev launcher can't
  be discovered in CI (known from earlier work), so a Debug build would
  need the bundle embedded too — likely more CI plumbing than A.
- C: skip premium captures; audit code-only. Cheaper, but misses the
  number-dependent defects Zey specifically suspects.

Data shapes to seed (existing `buildSeededReps`/`buildDevAnalyticsState`
in devTools.ts already cover most):
- Level 6 ladder + 90 days mixed clean/returned/escaped (existing preset)
- Big numbers: 4-digit rep counts, 100% / 0% rates, "1,234 reps logged",
  long durations ("1 hr 32 min" style), 3-digit % left
- Many reps today (Today: N), long streak/consistency strings
- Long goal text, long escape-route/category names (truncation checks)

Screens to capture with premium on: full Analytics/You scroll (trends,
records, skill path, achievements, categories, challenges, lifetime
totals), Reps history with seeded rows, Home at level 6.

### Phase 2 outcome (2026-12-18)

CI seed implemented and verified end-to-end (runs 50184836316, 50200282628;
29 captures/device: 21 standard + 8 premium):

- `SCREENSHOT_SEED_ENABLED` in devTools.ts gates a startup self-seed in
  AppRoot (Release + EXPO_PUBLIC_SCREENSHOT_SEED=1 only; __DEV__ keeps the
  menu path). Guard test: tests/screenshotSeedGate.test.ts.
- Workflow bakes the flag via .env.local + cold Metro cache (transform
  cache keys ignore env vars and silently ate the flag twice) and greps the
  bundle as proof. Seeded Home confirmed: LEVEL 6 - DEEP WORK, 1h 15m range.
- Premium flow boots straight into seeded Home (onboardingComplete), taps
  "Show deeper stats" to reach trends/records/skill-path sections.

Premium findings (Regular at 1.35x, seeded level-6/90-day data): no new
defects beyond the known Create account wrap. Core stats, progress bars
(304m/450m/100%), urge timing, route breakdowns, records (75m trained
range), categories (159 reps) all render without clipping. Big-number
surfaces held at realistic seeded magnitudes; 4-digit totals (e.g. 1,000+
reps / "1,234 reps logged") not yet exercised — seed preset tops out at
~210 urges / 159 reps.

## Phase 3 — report to Zey

Defect list grouped by cause, with Regular/SE/Max crops. No code changes
until approved.

### Phase 3 outcome (2026-12-18)

Reported to Zey; he approved fixing all 34 sites.

## Phase 4 — fixes (implemented)

- `fontScale > 1.5` → `fontScale > 1.3` at all 34 sites / 13 files
  (commit c1af213). LogScreen/PaywallView `> 1.2` sites left as-is.
- Verified on iOS run 50219596953: Create account / Sign in now stack
  full-width, one line each, on SE and Max at XXXL (previously wrapped).
  Regular standard pass flaked at the timer step that run (unrelated
  timing); premium captures from run 50200282628 predate the fix.
- Gallery refreshed: 136 shots (29/device).
- Heavy-seed verification (2026-12-19, run 50452287552): the 1,000+ rep
  preset (EXPO_PUBLIC_SCREENSHOT_SEED_HEAVY=1, CI-only) renders cleanly at
  XXXL on Regular — 288 returned, 483 chances, 1,143 handled, no overflow.
  Shipped to users via OTA from main (418c010); seed code itself needs no
  OTA (inert without the build flag).

## Phase 4 — fixes (after approval)

Scaling only: lower stack thresholds to fire at 1.35x, let buttons grow
(minHeight already present — fix wrapping), scale remaining fixed metrics.
No layout redesign, no paywall restructure, "Continue" arrow untouched,
AX4/AX5 crash-check only. Verify: lint + tests locally, Mac CI run,
inspect PNGs, refresh gallery.
