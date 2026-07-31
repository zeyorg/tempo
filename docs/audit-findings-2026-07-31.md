# Full-app audit — 2026-07-31

Branch `main` @ `ed671e6`, plus the Dev Tools removal described below.

> **Platform caveat — read this first.** The whole audit was driven against the Expo **web** build
> (`npx expo start --web --port 8099`). Tempo ships on **iOS**. Several findings below are artifacts
> of React Native Web and do not affect the shipped app; each is labelled. Only findings marked
> **iOS** are user-facing.

## Results

| Layer | Command | Result |
|---|---|---|
| Unit suite | `npm test` | **369 passed**, 0 failed |
| Typecheck | `npm run lint` | **clean**, exit 0 |
| Full-app audit | `npx playwright test tests/audit-full-app.spec.ts` | **13 passed** |
| Deep audit | `npx playwright test tests/audit-deep.spec.ts` | **13 passed** |
| Stamina ring regression | `npx playwright test tests/verify-stamina-ring-spacing.spec.ts` | **1 passed** |

Unit count moved 373 → 369: `tests/devTools.test.ts` (8 cases) was deleted with the Dev Tools
screen, and 4 CSV-export cases were added with the finding-3 fix.

**Status:** findings 3 and the iOS half of 1 are fixed. Findings 2 and 5 are web-only and left
as-is; finding 4 was withdrawn as a false positive.

Both audit specs install a guard that fails on any uncaught exception or console error, so a
control that throws is caught even when the UI still looks correct. Controls are enumerated by
hit-testing with `elementFromPoint` — all four tabs stay mounted in `AppRoot`'s pager, so a bare
role query also returns offscreen panes.

---

## Changes made this pass

Beyond the two fixes recorded under findings 1 and 3:

### Dev Tools removed

The in-app Dev Tools screen was removed at the user's request. Deleted:
`src/screens/DevToolsScreen.tsx`, `src/shared/lib/devTools.ts`, `src/shared/lib/devSeed.ts`,
`tests/devTools.test.ts`. Unwired from `screens/types.ts` (the `'devtools'` member of `AppScreen`),
`screens/AppScreens.tsx`, `app/AppRoot.tsx`, and `screens/DashboardScreen.tsx` (the 5-tap logo
gesture and its timer state).

Two things depended on it and were rebased rather than lost:

- The rep-building helpers were **not** dev-only — `sharedLogic.test.ts` and `verify-TEM-170.spec.ts`
  used them as fixtures. They now live at `tests/fixtures/repFixtures.ts`, test-only; nothing under
  `src/` imports them.
- `verify-stamina-ring-spacing.spec.ts` drove Dev Tools to walk levels 1-9. It now seeds each level
  straight into storage with the same `buildStateAtLevel` builder, one browser context per level.

The timer's `Dev · finish now` panel was **kept** — both audit suites use it to finish a rep on
demand instead of waiting 15 real minutes.

---

## Findings

### 1 — Invalid nested `<button>` on the You screen · **web-only** · iOS half **FIXED**

`mobile/src/screens/AnalyticsScreen.tsx:1112`

`LockedPremiumAnalyticsSection` wraps its decorative preview in a `MotionPressable` with
`accessibilityRole="button"`. The preview's own cards render their own Pressables, so RN-web emits
`<button>` inside `<button>` — invalid HTML, logged on essentially every render for a free account
(38 times in the first audit run).

**On iOS the nesting is a non-issue**: the preview subtree sits inside a `pointerEvents="none"` view
and nested Pressables are legal. Left as-is.

**The iOS half — FIXED.** That subtree was hidden from assistive tech with only
`importantForAccessibility="no-hide-descendants"`, which is **Android-only**, so VoiceOver on iOS
could still reach the decorative fake charts. `accessibilityElementsHidden` (the iOS equivalent) now
sits alongside it. Both props are required; neither covers both platforms.

> Not verified on a device. The prop semantics are documented behaviour, but whether VoiceOver was
> actually reaching those elements — and now no longer does — deserves a 30-second check on a real
> phone.

**Test status:** the web nesting error stays bucketed as `KNOWN_NESTED_BUTTON` in both specs so it
does not mask other errors.

---

### 2 — Deleting a rep does nothing · **web-only**

`mobile/src/screens/LogScreen.tsx:348`

Delete confirms through a multi-button `Alert.alert`, which RN-web renders as a no-op. The rep
detail sheet opens and the Delete button is enabled, but the tap never reaches `onDeleteSession` —
verified, session count stays at 5. Same applies to the edit-validation alert at line 294.

**Native iOS is unaffected**; `Alert.alert` works properly there. This only makes the web build
unusable for verifying delete behaviour. `DevToolsScreen` used to work around exactly this with a
`window.confirm` fallback.

**Test status:** `audit-deep.spec.ts` asserts the count is *unchanged*, and goes red if a web
fallback ever lands.

---

### 3 — CSV export omitted the rep goal · **iOS** (platform-independent) · **FIXED**

`mobile/src/shared/lib/exportHistory.ts`

The header was `date,duration_minutes,urges,returns,outcome,category` — no column for the rep's
goal, so an exported CSV could not say what any rep was for. This was the one finding that genuinely
affected shipped users.

Now `date,goal,duration_minutes,urges,returns,outcome,category`. `goal` sits second because it is
the column a human scans first. JSON export was already complete and is unchanged.

`goal` is free text the user types, so it is a spreadsheet-formula injection vector like `category`
already was; it runs through the same `csvEscape` (leading `=+-@` neutralized, quotes/commas/newlines
quoted).

**Test status:** four new cases in `tests/exportHistory.test.ts` cover the column's presence, the
empty-history header, comma/quote escaping, and formula neutralization in the goal field.
`audit-deep.spec.ts` now asserts the full new header on a real downloaded file and that both formats
carry the goal.

---

### 4 — ~~Dev Tools screen has no entry point~~ · **withdrawn, was a false positive**

I originally reported Dev Tools as unreachable. It was reachable — `DashboardScreen.tsx:295-306`
opened it on **five taps of the Tempo logo within 1.5s**. The audit sweep clicks each control once,
so it could never fire a 5-tap gesture. That was a limitation of my harness, not a defect.

Moot now: the screen has been removed entirely (see above).

---

### 5 — Settings toggles are inoperable in the web build · **web-only**

`mobile/src/screens/SettingsScreen.tsx:84-100`

The four preference toggles are built on `@expo/ui`'s `Host` + `Switch`, not React Native's
`Switch`. On web each renders as a **0×0 `<input role="switch">` with `pointer-events: none`** —
measured, not inferred. The control is not merely awkward to automate; it cannot be operated at all
in a browser. Affected: `soundEnabled`, `notificationsEnabled`, `idleReminderEnabled`,
`leaveMirrorEnabled` (lines 434/441/448/455).

**Native iOS renders the real SwiftUI switch and is unaffected.**

This finding also corrects an earlier error in this document. A previous revision claimed *"settings
with every switch toggled both ways."* That was false: the test looped over `getByRole('switch')`
behind an `isVisible()` guard with every click error swallowed, so it exercised nothing and still
passed, because its only assertion was `controls.length > 3`. The toggles' behaviour has **never**
been verified by this audit and cannot be from a browser.

**Test status:** `audit-full-app.spec.ts` now asserts the four switches exist and are 0×0 /
`pointer-events: none`, so it goes red the day `@expo/ui` renders a real web control — which is the
signal to write behavioural toggle assertions.

---

## Verified working

**First audit pass:** onboarding (all 5 steps incl. scripted urge and return); every dashboard
control clicked individually from a fresh boot; all four tabs; plan session (goal gating, duration
chips, effort/depth); ritual → timer → rate → save; in-rep pause/resume, urge → escape route →
resume, target ±1m, park a thought; emergency urge sheet; recovery screen; log day/week paging, all
9 filter facets, reflection tags, apply and clear; analytics with 13 seeded reps (charts, records,
level progression, Focus Tank); Settings rendering all four toggle labels; shutdown; sign-up and
sign-in; paywall.

**Deep pass:** password-reset deep-link routing (via the `tempo:simulate-deeplink` dev hook);
CSV and JSON export producing real files with all 5 rows; category add persisting to storage; rep
detail sheet opening; scheduled rep creation persisting; recovery reset run to completion and
recorded with `mode: 'Recovery'`; shutdown saving `tomorrowsTask`, `shutdownNotes` and
`lastShutdownDate`; a genuine level-up firing "Range expanded" plus the milestone sheet; a genuine
challenge completion recorded in `completedChallenges`; the achievements grid and badge detail
sheet; **crash recovery** — an in-progress rep persists to `tempo_active_rep` and fully resumes with
all controls after a reload; the local-day boundary re-keying Today without NaN or Invalid Date;
sign-up rejecting a malformed email and short password locally.

---

## Not covered

**Requires a physical device:** haptics, lock-screen Live Activity, push notifications and reminder
scheduling, sounds, Sign in with Apple / Google, the App Store rating prompt, Android-specific
behaviour, **and the four Settings toggles** (finding 5).

**Requires real credentials — deliberately not run:** creating an account, authenticating with a
real password, deleting an account, and live cloud sync including the second-account data-mixing
guard (TEM-243). These would write to the production Supabase project. Their logic is covered by the
unit suite — `tests/cloudSync.test.ts`, `tests/auth.test.ts` — which passes.

**Structural limitation:** a web-driven audit cannot validate an iOS app's native layer. Findings 1,
2 and 5 all turned out to be RN-Web artifacts. Treat this suite as coverage of *product logic and
screen wiring*, not of iOS behaviour.

---

## Notes for future test authors

- Gesture-gated entry points exist (Dev Tools was 5 taps on the logo). A sweep that clicks each
  control once will never find them, and their absence is not evidence they do not exist.
- `@expo/ui` `Host`+`Switch` renders 0×0 / `pointer-events:none` on web. `getByRole('switch')` finds
  it, but `isVisible()` is false and clicks fail — so a loop guarded by `isVisible()` with
  `.catch(() => null)` passes while testing nothing. Never let that shape be the only coverage.
- `context.addInitScript` re-runs on **every** navigation, so seeding new state into a live context
  and reloading is silently overwritten. Use one context per seeded scenario.
- The urge flow requires picking an escape route **before** the return control appears.
- That control is **"Resume timer" / "Return to task"** — `"I'm back"` is onboarding-only.
- Target adjust buttons are **"Extend/Shorten target by 1 minute"**.
- Recovery uses its own one-item ritual (**"Take one settling breath"**) and re-uses the
  **"Start Reset"** CTA, not the four-item focus checklist.
- The recovery rating CTA is **"Save Reset"**, not "Save Rep".
- Achievement badges are labelled `"<title>. <category>. <Logged|n/m progress>. View details."`.
- `getByRole('button', { name: 'Filters' })` also matches **"Clear filters"**; anchor with `/^Filters/`.
- The log filter sheet is a dialog above a still-mounted Log that keeps its own copy of every
  control — scope with `getByRole('dialog')`.
- Specs pin their own ports (`verify-TEM-170.spec.ts` uses 8170). Running one against the wrong
  server yields `ERR_CONNECTION_REFUSED`, not a real failure.
- The CSV header is asserted verbatim in three places — `tests/exportHistory.test.ts`,
  `tests/sharedLogic.test.ts`, and `tests/audit-deep.spec.ts`. Changing a column means updating all
  three.

## Files

- `mobile/tests/audit-full-app.spec.ts` — screens and controls sweep
- `mobile/tests/audit-deep.spec.ts` — persistence, exports, celebrations, crash recovery
- `mobile/tests/audit-discovery.spec.ts` — enumerates the interactive surface; re-run when UI changes
- `mobile/tests/fixtures/repFixtures.ts` — rep-history builders (formerly `src/shared/lib/devTools.ts`)
- Screenshots: `mobile/tests/__screenshots__/full-audit/` and `.../deep-audit/`
