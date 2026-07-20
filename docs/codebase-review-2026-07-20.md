# Tempo Codebase Review — All Screens

**Date:** 2026-07-20 · **Branch:** `main` @ `3fd8ec2` · **Scope:** every file in `mobile/src/screens/`, `mobile/src/app/AppRoot.tsx`, and the shared libs they call into (`notifications.ts`, `sounds.ts`, `dateTime.ts`, etc.). ~14,400 lines read in full.

Severity scale:
- **P1** — user-visible breakage or silently broken feature. Fix now.
- **P2** — real bug with a narrower trigger, or dead code that misleads.
- **P3** — inconsistency, stale UI, or hygiene issue. Fix when touching the area.

---

## P1 — User-visible bugs

### 1. "See reps" from the Focus Tank Sheet never lands on the right day

**Files:** `mobile/src/screens/LogScreen.tsx:129`, `mobile/src/app/AppRoot.tsx:1249`

**Correction (2026-07-20):** Tapping a Training Load bar in Analytics opening the `FocusTankSheet` for that day is **intentional, working-as-designed behavior** — that sheet is where the day's load breakdown lives, and it renders correctly today. That part is not a bug and does not need fixing.

**What's actually broken:** Inside that sheet, the "See reps" button calls `onNavigateToLog(dayOffset)`, which sets `logInitialDayView` in AppRoot and switches to the Log tab as a *further drill-down* past the sheet. The Log always opens on **Today** instead of the day the sheet was showing.

**Why:** `LogView` receives the offset as the `initialDayView` prop and seeds it once:

```tsx
const [dayView, setDayView] = useState<LogDayView>(initialDayView);
```

But since the horizontal tab pager landed, all four tab screens (including `logTab`) are **permanently mounted** in AppRoot's pager (`AppRoot.tsx:1287–1300`). `useState(initialValue)` only reads its argument on first mount, and there is no `useEffect` syncing later prop changes into `dayView`. So every `logInitialDayView` update AppRoot makes — including its reset-to-0 when you leave the Log tab (`AppRoot.tsx:491–493`) — is silently ignored.

**Impact:** The entire Analytics → day drill-down flow is broken. The day-offset plumbing (`tankDayOffset`, `onSeeReps`, `onNavigateToLog`, `logInitialDayView`) is all dead weight in practice.

**Fix:** Add an effect in `LogView`:

```tsx
useEffect(() => { setDayView(initialDayView); }, [initialDayView]);
```

(or lift `dayView` into AppRoot entirely). Note the AppRoot reset effect sets it back to 0 whenever `screen !== 'log'`, so the effect approach composes with the existing reset logic.

---

### 2. Rep edit form is gated on `editGoal !== ''`

**File:** `mobile/src/screens/LogScreen.tsx:285`

**What happens:** In the rep detail view, the entire edit card renders only when the goal text state is non-empty:

```tsx
{editGoal !== '' && (
  <Card className="mb-5">
    <StatLabel>Edit rep</StatLabel>
    ...
```

`startEdit()` populates `editGoal` from `selected.goal`. Two failure modes:

1. **A rep with an empty goal cannot be edited.** `startEdit` sets `editGoal = ''`, the condition stays false, and tapping **Edit** does nothing visible.
2. **Clearing the goal field mid-edit destroys the session.** Select-all → delete in the "What were you doing?" field sets `editGoal` to `''`, which instantly unmounts the whole edit card — discarding any pending changes to actual time, target time, and status with no confirmation.

**Impact:** Data-loss-adjacent UX bug; editing is unreachable for unnamed reps.

**Fix:** Replace the string sentinel with a real `const [isEditing, setIsEditing] = useState(false)`; `startEdit` sets it true, `cancelEdit`/`saveEdit` set it false. `editGoal` becomes just a field.

---

### 3. Recovery "Custom…" duration button is a no-op on iOS/Android

**File:** `mobile/src/screens/RecoveryScreen.tsx:105–120`

**What happens:** `handleCustomDuration` only has a web path:

```tsx
if (typeof window !== 'undefined' && window.prompt) {
  const input = window.prompt('Custom reset length in minutes (1-180)', ...);
  ...
}
```

On native, `window` exists (RN global) but `window.prompt` is `undefined`, so the guard fails and the function returns without doing anything. Every other screen with a custom-duration prompt (Dashboard `FirstRunBanner`, PlanSession, Settings) tries `Alert.prompt` first; Recovery is the one screen that doesn't.

**Impact:** Tapping "Custom..." on a real device does nothing — reads as a broken button.

**Fix:** Mirror the `Alert.prompt` branch used in `PlanSessionScreen.openCustomDuration` (lines 325–358).

---

### 4. `notifications.ts` hides its `expo-notifications` import from Metro — the module never loads at all

**File:** `mobile/src/shared/lib/notifications.ts:5–22`

**Correction (2026-07-20):** This supersedes the original write-up of #4. The `type`-field theory below is a real secondary issue but turns out to be moot — see why.

**Root cause, confirmed:** `getNotifs()` loads the module via:

```ts
cached = await (Function('return import("expo-notifications")') as () => Promise<any>)();
```

This is the exact same hidden-import trick that was just fixed in `sounds.ts` (commit `3fd8ec2`, "fix(sounds): fix expo-audio never actually loading") — `sounds.ts` used to load `expo-audio` the identical way and has since been switched to a real `await import('expo-audio')`. `notifications.ts` still has the broken pattern.

**Why it breaks:** Metro's static dependency collector only registers real `import()`/`require()` AST nodes. A string handed to the `Function()` constructor is invisible to it, so `expo-notifications` is never bundled. The dynamic import throws at runtime on every call, is swallowed by the `catch { cached = false; }`, and that `false` is memoized — permanently. Every exported function in this file (`requestNotificationPermission`, `scheduleDailyReminders`, `scheduleRepReminders`, `scheduleIdleWrapUpNudge`, `cancelIdleWrapUpNudge`, `cancelAllReminders`, `checkNotificationPermissionGranted`) calls `getNotifs()` first and no-ops if it returns `null` — meaning **none of them have ever actually run** on device.

**Relationship to the original #4 finding:** The missing `type` field on the daily/weekly triggers (documented below, kept for the record) is a real, separate defect — but it can never be reached, since `scheduleNotificationAsync` is never called in the first place while `getNotifs()` returns `null`.

<details>
<summary>Original finding (secondary, still valid once the import is fixed)</summary>

`dailyReminderRequests()` and the scheduled-rep loop pass legacy-shape triggers:

```ts
trigger: { hour: 9, minute: 0, repeats: true }              // daily
trigger: { weekday: 1, hour: 19, minute: 0, repeats: true } // weekly recap
trigger: { weekday: day + 1, hour: rep.hour, minute: rep.minute, repeats: true }
```

`expo-notifications ~57.0.3` expects scheduled trigger inputs as a **discriminated union on `type`** (`SchedulableTriggerInputTypes.DAILY` / `WEEKLY` / `CALENDAR` / `TIME_INTERVAL` / `DATE`). The idle wrap-up nudge in the same file (line 132) correctly passes `type: N.SchedulableTriggerInputTypes.TIME_INTERVAL`; these calls don't.

</details>

**Impact:** Daily nudges (9:00 / 15:00 / 21:00), the Sunday weekly recap, all scheduled-rep reminders, the notification permission primer, and the idle wrap-up nudge have plausibly never fired on any device, ever — silently, with zero trace, since the failure mode is a swallowed exception on first call.

**Fix:** Replace the hidden import with a real `await import('expo-notifications')`, same pattern as the `sounds.ts` fix. Then fix the `type` field on the daily/weekly triggers (the secondary issue above) so scheduling actually succeeds once the module loads. Verify on a physical device with `getAllScheduledNotificationsAsync()` after toggling notifications on.

---

## P2 — Real bugs, narrower blast radius

### 5. Reminder schedulers cancel *all* pending notifications, including the live rep's idle nudge

**Files:** `mobile/src/shared/lib/notifications.ts:76, 100`, `mobile/src/app/AppRoot.tsx:687–699, 782–799, 1360–1363`

**What happens:** Both `scheduleDailyReminders` and `scheduleRepReminders` begin with `cancelAllScheduledNotificationsAsync()`. Two collateral hits:

1. **The idle wrap-up nudge gets wiped.** If a rep is running with an idle nudge scheduled (`TimerScreen` effect → `scheduleIdleWrapUpNudge`) and anything triggers a reschedule — any Settings pref change while notifications are on, or the post-first-rep silent scheduling path — the nudge for the in-progress rep is cancelled and never rescheduled (TimerScreen only reschedules on `state`/`targetMinutes` changes).
2. **`scheduleDailyReminders` drops scheduled-rep reminders.** It cancels everything and re-adds only the four daily/weekly requests. It's called from the post-first-rep path (`AppRoot.tsx:691`) and the NotificationPrimer accept path (`AppRoot.tsx:1362`). A user who already created scheduled reps loses their per-rep reminders at that moment.

**Fix:** Make cancellation targeted (track scheduled IDs, or cancel by identifier), or have `scheduleDailyReminders` delegate to `scheduleRepReminders(currentReps, trainedRange)` so the full set is always rebuilt together. The idle nudge should be excluded from bulk cancels entirely (schedule it with a known identifier and skip it).

---

### 6. `lastSavedReward` is dead state threaded through the whole app

**Files:** `mobile/src/app/AppRoot.tsx:168` + ~10 call sites, `mobile/src/screens/DashboardScreen.tsx:140,155`, `mobile/src/screens/types.ts` (`LastSavedReward`)

**What happens:** AppRoot maintains `lastSavedReward` — built by `buildLastSavedReward()` on every save, cleared in eight separate handlers (`handleStartSession`, every dashboard CTA, dev tools, delete account…) — and passes it to `Dashboard`. `Dashboard` destructures the prop **and never references it again**. Nothing else consumes it.

Extra weirdness it drags along:

- `handleCompleteEmergencyUrge` (`AppRoot.tsx:757`) fabricates `durationMinutes: 5` for a 30-second emergency surf — a fake value that's never displayed anywhere.
- `lastSavedReward` sits in the `content` useMemo dependency array (`AppRoot.tsx:1181`) even though `content` doesn't use it, forcing pointless recomputes on every save/clear.
- `buildLastSavedReward`, `getSavedDurationMinutes`, and the `LastSavedReward` type exist only to feed it.

**Impact:** No user-facing effect — pure dead weight that misleads readers (it looks like a rendered reward card) and adds churn to every handler.

**Fix:** Delete the state, the two builder functions, the type, the prop, and all `setLastSavedReward` calls. Mechanical, low-risk cleanup PR on its own.

---

### 7. `customDurations` preference is read but never written

**Files:** `mobile/src/screens/PlanSessionScreen.tsx:137–146, 325–332`, `mobile/src/shared/types.ts:107`

**What happens:** PlanSession seeds its local chip list from `userState.preferences?.customDurations`, and `openCustomDuration` adds new values via `setCustomDurations` — **local state only**. A repo-wide grep confirms no code path ever writes `preferences.customDurations`. RecoveryScreen has the same local-only pattern (with no pref read at all).

**Impact:** A custom duration works for the current visit, then vanishes. The pref key in `UserPreferences` is a phantom: it suggests persistence that doesn't exist (and cloud sync will happily sync its permanent emptiness).

**Fix:** Either (a) add an `onAddCustomDuration` callback up to AppRoot that patches preferences (matching how `customReflectionTags` is persisted from RateSession via `onAddCustomTag`), or (b) delete the pref key and accept session-local custom durations deliberately. (a) matches the type's clear intent.

---

### 8. Extending the target after passing it replays the completion chime + haptic

**File:** `mobile/src/screens/TimerScreen.tsx:697–703, 975–981`

**What happens:** `addMinute` unconditionally resets the latch:

```tsx
const addMinute = () => {
  const next = targetMinutes + 1;
  setTargetMinutes(next);
  setTargetReached(false);   // ← unconditional
  ...
```

The target-reached effect then re-evaluates `if (target > 0 && !targetReached && elapsed >= target)` → fires `fireHaptic('complete')` + `playSound('targetReached')` again. Concretely: 25 m target, you're at 31 m overtime, tap "+1 min" → new target 26 m is *still* in the past → the full "target hit" celebration replays instantly. `subtractMinute` handles its direction correctly (it *sets* `targetReached` when the cut lands behind `elapsed`); `addMinute` is the asymmetric one.

**Fix:** `setTargetReached(elapsed >= next * 60)` in `addMinute` — only clear the latch when the new target is genuinely ahead of the clock.

---

### 9. Impure `setUserState` updaters run side effects (double-fire under StrictMode)

**File:** `mobile/src/app/AppRoot.tsx:406–414, 620–641`

**What happens:** Two updaters perform side effects inside the `setUserState(prev => ...)` callback, which React is allowed to (and in dev StrictMode *does*) invoke twice:

1. `handleSignedIn` — inside the updater: mutates `ownerIdRef.current`, calls `saveUserState(next, userId)`, and kicks off `pushState(next)` (a network push). Double-invoke = double push after sign-in.
2. `handleSaveRating` — inside the updater: schedules a `setTimeout` that fires a haptic, plays a sound, and sets the challenge celebration. Double-invoke = the challenge-complete celebration and sound fire twice, 2.5 s after saving.

**Impact:** Invisible in production today (no StrictMode double-invoke in release), but it's a landmine: enabling StrictMode, React Compiler, or any future concurrent re-execution surfaces it as phantom double celebrations and duplicate sync pushes.

**Fix:** Compute `next` outside the updater, or move the side effects into a `useEffect` keyed on the result. For `handleSignedIn`, the merge result can be computed before `setUserState` (it starts from a fetched `remote` + current state); do save/push after.

---

### 10. Sign-in/Sign-up OAuth buttons have no loading guard

**Files:** `mobile/src/screens/SignInScreen.tsx:54–63` (same pattern in `SignUpScreen.tsx`)

**What happens:** `handleSignIn` (email) guards with `if (loading) return` and disables the button; `handleOAuth` doesn't touch `loading` at all. A double-tap on "Continue using Apple/Google" starts two concurrent native OAuth flows; each success then runs `onSuccess()` → `handleSignedIn`, racing the reconciliation logic. AppRoot defends with `signInTokenRef` so data damage is contained — but the doubled native sheet is still user-visible jank.

**Fix:** Set/check `loading` in `handleOAuth` like the email path.

---

## P3 — Weird stuff, inconsistencies, hygiene

### 11. Premium gate bypass: "Make scheduled rep" on Plan Session is ungated

**Files:** `mobile/src/screens/PlanSessionScreen.tsx:230–251, 692–701` vs `mobile/src/screens/SettingsScreen.tsx:508–523`

Settings paywalls "Add scheduled rep" behind `isPremiumUser` (non-premium tap → paywall sheet). Plan Session's "Make scheduled rep" panel calls `onScheduleRep` with no premium check, and AppRoot's handler (`AppRoot.tsx:927`) appends to `preferences.scheduledReps` unconditionally. Free users can create scheduled reps through this side door. The *template picker* on the same screen IS correctly premium-gated (`canUseScheduledRepTemplates`), which makes the omission look accidental rather than intentional.

**Fix:** Gate the panel the same way, or decide creation is free and un-gate Settings — just make it consistent.

### 12. Dashboard "due rep" / "Now" / "In Xm" chips go stale

**File:** `mobile/src/screens/DashboardScreen.tsx:38–50, 581–593`

`getDueScheduledRep` and `ScheduledRepPreview.repStatus` call `new Date()` during render, with no interval or minute-tick re-render. The dashboard only re-renders when app state changes, so: a scheduled rep that becomes due while the user is sitting on the dashboard never flips the CTA to "Start ⟨X⟩ rep"; a "Now" badge can persist past its 60-minute window; "In 4m" doesn't count down.

**Fix:** a 30–60 s interval tick in the Dashboard (state counter), or recompute on AppState-active/tab-focus.

### 13. `push-permission` screen is unreachable dead code — and a trap if ever reached

**Files:** `mobile/src/screens/PushPermissionScreen.tsx`, `mobile/src/app/AppRoot.tsx:876–891`

Nothing navigates to `'push-permission'` anymore (the v4 onboarding comment at `AppRoot.tsx:484` confirms it was deliberately skipped in favor of the post-first-rep primer). Two latent problems if it's ever wired back in: its `onDone` handler in AppRoot only patches preferences and **never navigates away**, so the user would be stuck on the screen; and `requestNativeNotificationPermission` has un-gated `console.log`s (lines 28, 46).

**Fix:** Delete the screen + route, or fix the exit navigation before reuse.

### 14. Every Settings change (while notifications are on) re-requests permission and reschedules everything

**File:** `mobile/src/app/AppRoot.tsx:782–799`

`handleUpdatePreferences` branches on `next.notificationsEnabled === true` for **every** preference save — toggling Sound, editing escape routes, changing training days each trigger `requestNotificationPermission()` + a full `scheduleRepReminders` rebuild. Granted-permission requests resolve silently so it works, but it's wasteful, hammers the scheduler (see #5's collateral), and one day a permission state change will surface mid-toggle in a confusing place.

**Fix:** Only run the notification block when `notificationsEnabled` or `scheduledReps` actually changed.

### 15. Settings custom escape-route TextField saves on every keystroke

**File:** `mobile/src/screens/SettingsScreen.tsx:405–418`

`onChangeText` calls `updatePref` per character — each one triggering #14's full reschedule and resetting the "Saved" toast timer. Typing "YouTube" = 7 preference writes + 7 notification reschedules.

**Fix:** Debounce or save on blur.

### 16. Permanently-mounted tabs recompute heavyweight analytics on every render

**Files:** `mobile/src/screens/DashboardScreen.tsx:169–181`, `mobile/src/screens/AnalyticsScreen.tsx:215–230`

Dashboard and Analytics call `getRecommendedSession`, `getStaminaTracking`, `getTodaySummary`, `getUrgeInsights`, `buildFocusTankBreakdown`, etc. as plain top-of-render calls (no `useMemo`), and all four tabs are permanently mounted in the pager — so every AppRoot state change re-runs the full session-history scan four screens wide. Fine at 50 sessions; will show up in profiles at 5,000.

**Fix:** Not urgent — memoize on `userState.sessions` when convenient. Flagged so the cost is a known decision, not an accident.

### 17. Duplicate day-key helper

**File:** `mobile/src/screens/DashboardScreen.tsx:974–977`

`todayKeyLocal()` reimplements the `todayKey()` already exported from `shared/lib/dateTime` (and re-exported through `AppScreens.tsx`). Two implementations of "today's date key" is exactly the kind of thing that eventually drifts (UTC vs local).

**Fix:** Delete the local copy, import the shared one.

### 18. `trackPaywallEvent` logs to console in production

**File:** `mobile/src/screens/OnboardingScreen.tsx:239–249`

`console.info('[tempo.paywall]', payload)` runs in release builds for every paywall interaction.

**Fix:** Gate the `console.info` on `__DEV__`. The `window.__tempoPaywallEvents` test hook can stay — Playwright uses it and it's harmless.

### 19. Leave-mirror is silently iOS-only in effect

**Files:** `mobile/src/screens/TimerScreen.tsx:539–543`, `mobile/src/modules/deviceLockState.ts`

`isDeviceLocked()` has no Kotlin implementation, so Android always reports "not locked" → every sufficiently long backgrounding on Android is treated as an unlocked leave (potential leave-mirror false positives). Already acknowledged with a `ponytail:` comment in the code (add `DeviceLockState.kt` if the Android false-positive rate matters). Recorded for completeness — no action needed until Android ships.

### 20. Minor Timer / miscellaneous notes (no urgent action)

- **`logPastUrge` pulse skips the reduce-motion guard** (`TimerScreen.tsx:915`) — the only pulse animation in the file not gated on `reduceMotion`.
- **Urge countdown interval churn** (`TimerScreen.tsx:628–632`) — the `[state, urgeLeft]` dep array tears down and recreates the `setInterval` every second. Works, but `urgeLeft` in deps is unnecessary; `[state]` + a functional updater is the idiomatic shape.
- **Dashboard `devTapTimer` never cleared on unmount** (`DashboardScreen.tsx:221`) — harmless (dev-only 1.5 s timeout), just untidy.
- **`UrgeInsightsCard` selected-hour seeds once** (`AnalyticsScreen.tsx:2043`) — `useState(insights.peakHour)` won't follow a shifted peak while mounted; cosmetic.
- **`CategoryManagementView` seeds `draft` from props once** (`CategoryManagementScreen.tsx:43`) — fine today because it saves-through on every change, but a cloud-sync category update arriving while the screen is open would be clobbered by the next local edit.
- **Sign-in OAuth error surfacing** — `handleForgotPassword` shares the same `loading` flag as sign-in, so a slow reset email blocks the Sign In button; acceptable, noting only.

---

## Suggested fix order

| Batch | Items | Why together |
|---|---|---|
| 1 | #4, #5 | One file (`notifications.ts`) + AppRoot call sites; restores the whole reminder system. Needs one device verification. |
| 2 | #1, #2, #3 | Three small screen fixes, each independently testable in the web preview (`initialDayView` sync, `isEditing` flag, `Alert.prompt` branch). |
| 3 | #6, #7, #17 | Dead-code cleanup: delete `lastSavedReward` end-to-end, resolve `customDurations` (persist or delete), drop `todayKeyLocal`. |
| 4 | #8, #9, #10, #11 | Timer chime latch, pure updaters, OAuth guard, premium-gate consistency. |
| 5 | #12–#16, #18 | Polish/hygiene as the areas get touched. |

Nothing here touches storage shape or AppRoot state contracts except #6 (pure deletion) — no migration risk in any fix.
