# Tempo Persistent Bughunt — 2026-09-02

Branch: `codex/bughunt-2026-09-02`  
Baseline: `d2b17b488cc59e7c0cf1a8fd28c2059b06c0dfa4` (`origin/main` at audit start)

## Scope

- Core app function only; payments / purchase integration intentionally excluded.
- **Audit-only constraint:** no application code, config, dependencies, database/schema, or runtime behavior will be modified during this bughunt. The only persistent edits are to this audit ledger and its audit checklist.
- Primary domains: accounts/auth, persistence/sync, rep/timer lifecycle, urge/return behaviors, notifications, analytics/history, navigation/state, native bridges, destructive/reset flows, and cross-screen consistency.
- Evidence standard: a bug is recorded as confirmed only with a reproducible runtime/test failure or a source-backed logic path that deterministically violates intended behavior.
- Native-only findings remain explicitly marked as needing device verification when web/unit evidence cannot prove physical-device behavior.
- Prior audit reports are used only to detect duplicates; every current finding must be re-verified against this baseline.

## Audit Passes

### Pass 1 — completed read-only

- TypeScript (`npm run lint`): **PASS**.
- Full custom test harness (`npm test`): **PASS**; all emitted tests passed.
- Dependency audit (`npm audit`): **6 high-severity advisories** in `browserslist` / `image-size` and their Metro dependency chain. These are recorded separately below because the current evidence is dependency/toolchain risk, not a confirmed user-facing Tempo functional bug.
- Expo Doctor (`npx expo-doctor@1.20.4`): **20/21 checks passed; 1 SDK dependency-alignment check failed**. Fifteen packages are behind the patch versions Expo SDK 57 currently expects. Recorded under dependency/toolchain findings rather than as a confirmed app-function bug.
- Accounts/auth/sync pass: **completed read-only**. Current account-isolation guards prevent ordinary same-owner/different-owner blending, but the pass found two new integration failures (F-009/F-010) around post-sign-in hook state and auth changes while a foreground reconciliation is in flight.
- Timer/behavior/lifecycle specialist pass: **completed read-only**. It independently confirmed F-001 and found F-003/F-004 below. Its targeted lifecycle checks reported 77 passes / 0 failures plus 22 prior-ledger regression checks / 0 failures; the bugs are integration/contract gaps not exercised by those existing tests.
- Analytics/history/navigation/notifications specialist pass: **completed read-only**. It independently rechecked the ledger through F-016 and found the challenge/progression/history inconsistencies now recorded as F-018–F-022. Its `npm test` run exited 0, so these integration/contract gaps currently escape the suite.
- Category/reference-integrity follow-up: **completed for rename behavior**. A production-helper probe confirmed that renaming `Work` to `Client Work` removes `Work` from the active category set while live scheduled reps still store the old name string; F-017 records the future-rep integrity failure caused by that stale reference. Historical session labels are intentionally snapshot-like in the current type contract, so F-017 is scoped to still-live scheduled rep configuration rather than retroactive historical renaming.
- Expo web browser pass: **completed for the documented web target**. NativeWind utilities are absent from the active web stylesheets and primary tab controls are clipped out of the fixed preview frame (F-015). The old nested-button hydration warning also still reproduces but remains a prior-audit duplicate rather than a new finding.

### Pass 2 — in progress

- Three independent `chatgpt-web/high` / high-reasoning read-only convergence agents are auditing destructive/onboarding/navigation state, auth/reset-password/active-rep ownership, and native/timer/notification lifecycle edges.
- Local convergence is re-verifying every agent candidate against production helpers/source and checking old audit documents before anything is promoted.

## Confirmed Bugs

## Plain-language index (all 146 confirmed findings)

This is the short version. Each ID corresponds to detailed evidence and reproduction notes later in this ledger. “Could” means the path is confirmed in code but may still need a physical-device reproduction.

### Focus sessions, timer, and recovery

- **F-001:** An iPhone lock-screen action can corrupt recovered focus time if the app has been killed.
- **F-002:** On Android, simply locking the phone can be recorded as abandoning a rep.
- **F-003:** Finishing early can be shown as a return, then later scored as an escape.
- **F-030:** Opening a password-reset link during a rep can leave the rep stranded and easy to overwrite.
- **F-031:** Undo Shutdown only hides its own marker; the shutdown task and note remain saved.
- **F-032:** Backing out of the rating screen can erase earlier parked thoughts.
- **F-037:** Reopening a paused or urge-surf rep can restart its lock-screen timer as if it were running.
- **F-038:** Relaunching the app can schedule duplicate idle reminders for one active rep.
- **F-039:** If the app dies while the user is away, away time can be credited as focus time.
- **F-040:** Relaunching after a rep has gone overtime can replay the target-reached sound and haptic.
- **F-041:** Idle wrap-up reminders become later and later once a rep has passed its target.
- **F-042:** The “only once per rep” away-event safeguard resets after the Timer remounts.
- **F-043:** Force-quitting during urge surf can lose the escape route the user already picked.
- **F-044:** A rep crossing midnight can finish with the celebration saying “Today: 0 reps.”
- **F-045:** Editing a rep’s real duration can leave its saved start/end times disagreeing with that duration.
- **F-053:** Starting a Tomorrow task removes it before the rep truly starts; backing out loses the task.
- **F-066:** Editing duration after a rep can leave impossible pause/urge times in its history.
- **F-067:** Reopening an old urge surf can wrongly replay its completion haptic.
- **F-080:** Fast pause/resume/urge-surf changes can leave the iPhone lock-screen timer showing the wrong state.
- **F-085:** Backgrounding during the celebration sequence can silently consume the reward screens.
- **F-086:** The 30-second emergency urge-surf timer does not correctly account for time while the app is backgrounded.
- **F-087:** Saving a recovered rep can skip challenge updates.
- **F-089:** Double-tapping Save Rep can repeat side effects such as haptics, sound, and reminder scheduling.
- **F-136:** Discarding or reviewing an old abandoned rep can leave its idle reminder scheduled.
- **F-143:** A completed rep can be treated as saved before the phone has safely committed it to local storage.
- **F-144:** Pausing an iPhone rep does not update its server deadline, so it can appear to resume or go overtime early.
- **F-146:** One signed-in account can run two independent reps on two devices; Tempo later counts both as real training.
- **F-147:** The live timer can say a later return is still in progress while final scoring correctly treats the same rep as Returned after an earlier meaningful return.

### Accounts, sign-in, password links, and local data

- **F-009:** Signing in while the app is already open can leave cloud syncing disabled.
- **F-010:** A delayed sync can cross an account switch and merge data into the wrong account.
- **F-020:** A previous account’s session detail can remain visible after the account is replaced.
- **F-033:** A password-reset link is not tied firmly enough to the verified account and can affect a different account.
- **F-034:** A temporary local-storage read failure can become permanent local data loss.
- **F-035:** Delete Account can remove the server account before the local wipe is durable, allowing deleted data to reappear on the phone.
- **F-036:** Tempo can report sign-in success even if ownership cleanup failed, then lose reps made before retry.
- **F-047:** Work created while signed out can remain tied to the old account and be lost after switching accounts.
- **F-050:** Signing out leaves old cloud-sync permission alive; a failed re-login can later delete newer cloud work.
- **F-058:** Old ownerless local caches can be attached to the wrong account after an upgrade.
- **F-094:** Fast double-tapping Sign in or Sign up can send duplicate requests.
- **F-095:** Network or rate-limit sign-in failures are incorrectly shown as “Incorrect email or password.”
- **F-096:** An unexpected sign-in error can leave the Sign in/Sign up button loading forever.
- **F-097:** Invalid email addresses are sent to the network instead of being caught immediately.
- **F-132:** Corrupted saved data can make the app’s recovery screen loop forever while promising a restart will fix it.
- **F-133:** Email-confirmation and email-change links do nothing in the app.

### Cloud sync and multi-device safety

- **F-024:** An older device can bring back a rep that was deleted elsewhere.
- **F-028:** An older device can overwrite newer settings and Tomorrow-task state.
- **F-029:** A challenge can end up marked both active and completed after device merging.
- **F-056:** A continuously signed-in old device can delete sessions newly made on another device.
- **F-057:** Two overlapping uploads can allow the older upload to delete a session added by the newer one.
- **F-078:** After a failed download, Tempo still trusts stale local data and can use it for destructive cleanup on a later upload.
- **F-079:** Sync failures are never shown to the user, and one partial upload failure does not stop later steps.
- **F-083:** Editing a custom escape-route label can overwrite a newer synced label with an old local value.
- **F-142:** Normal cloud sync can strip categories from reps and turn them into “Uncategorised.”

### Notifications and scheduled reps

- **F-004:** A scheduled rep’s 60-minute due window breaks around midnight.
- **F-005:** The weekly recap is set for Sunday although the app says Monday.
- **F-006:** Daily reminder wording can keep an old training range after the user progresses.
- **F-011:** Changing or deleting an account does not clean up that account’s phone notifications.
- **F-012:** The first qualifying rep can turn notifications back on after the user turned them off.
- **F-013:** The first-rep notification flow can enable notifications without scheduling reminders for existing reps.
- **F-014:** Turning off notification permission in phone Settings can still appear enabled inside Tempo.
- **F-016:** Creating or editing a scheduled rep outside Settings can skip reminder updates.
- **F-027:** A completed scheduled rep can remain due and be started again in the same hour.
- **F-051:** Removing the last selected training day becomes “Every day” and rebuilds all daily reminders.
- **F-052:** Web schedule controls can wrap minutes without carrying the hour (for example, 9:58 plus five minutes becomes 9:03).
- **F-054:** Dashboard editing can save a recurring rep with no days selected.
- **F-055:** A rep due now can disappear from Dashboard’s two-item upcoming preview.
- **F-061:** Changing training time would not reschedule reminders because that setting is not tracked for changes.
- **F-062:** Onboarding asks for training frequency but never applies it, so reminders default to all seven days.
- **F-063:** Resetting history can leave old training text in scheduled notifications and disable the first-rep reminder primer.
- **F-071:** The first-rep notification primer can be dropped or badly timed if permission checking finishes late.
- **F-111:** Weekly recap notifications never contain actual weekly results despite promising a personal summary.
- **F-134:** Android notifications all use one generic channel, with no separate importance or sound controls by reminder type.
- **F-145:** Notifications can still fire after Settings successfully says they are off if cancellation fails.

### Categories, planning, and recommendation quality

- **F-017:** Renaming a category can leave scheduled reps pointing to the old name and save future work as Uncategorised.
- **F-059:** Renaming the category selected in a Plan Session clears that draft’s category.
- **F-064:** Deleting a category and later reusing its name can relabel old history as the new, unrelated category.
- **F-081:** The emergency urge screen can show the literal word “Other” instead of the user’s custom escape route.
- **F-092:** Plan Session goal text has no length limit.
- **F-093:** Deleting a category used by a scheduled-rep template breaks its applied/restoration state.
- **F-102:** Onboarding’s guided rep also shows “Other” rather than a real escape-route name.
- **F-106:** New categories can easily have identical colors, making them hard to distinguish.
- **F-125:** Analytics formats scheduled-rep days/times separately from the rest of the app, and the format already visibly differs.
- **F-139:** One declared escape type (“Zoned out”) can never be recorded and is folded into another label.
- **F-140:** Dashboard’s main Start Rep button ignores the safer recommendation after a difficult recent rep.
- **F-141:** Recommendation copy can claim a duration matches the user’s pattern even when safety logic substantially cut it.

### Challenges, progression, scores, and analytics

- **F-018:** A missed timed challenge never expires, permanently blocking challenge rotation.
- **F-019:** Editing a rep can visually complete a challenge without correctly updating its saved lifecycle.
- **F-021:** An explicitly escaped rep can count as the longest clean rep and unlock Endurance.
- **F-022:** Focus Tank recovery preview can use sessions that the real tank excludes, so its message is wrong.
- **F-023:** Challenges that become eligible later are not added automatically.
- **F-065:** Focus Tank rows can overstate restored points when the recovery cap applies.
- **F-098:** Dashboard’s urges total uses different counting rules from the reps and returns beside it.
- **F-099:** “Latest milestone” can show the highest-ranked milestone rather than the one most recently earned.
- **F-103:** Changing the current weekly training target rewrites historical consistent-week streaks.
- **F-104:** Trend direction is based on one noisy week instead of the six-week pattern the app already calculates.
- **F-107:** Recovery preview displays the text “-&gt;” instead of an arrow.
- **F-109:** A completed challenge can be started again, producing duplicate completion records and celebrations.
- **F-110:** Duplicate challenge-definition IDs are silently resolved to the first one instead of failing clearly.
- **F-129:** Manually backfilled reps can complete challenges intended only for real-time training.
- **F-130:** Manually backfilled reps can create a personal best and live celebration for training that did not happen today.
- **F-137:** A dormant weekly-load calculation fails to exclude non-countable reps and will be wrong when used.

### History, exports, charts, and dates

- **F-007:** CSV exports use UTC dates while Tempo shows local calendar dates, shifting some sessions by a day.
- **F-008:** Several day-based analytics assume every day lasts exactly 24 hours, which breaks at daylight-saving changes.
- **F-026:** Closing a newer day with open loops can later re-show an older “Tomorrow’s first task.”
- **F-046:** Recovered stale urges are saved with invented exact times that Log presents as real.
- **F-077:** Native CSV/JSON export shares raw text instead of creating an actual file.
- **F-112:** Pinned-day navigation lets users keep moving before the first log day or into the future.
- **F-113:** Fast taps on the Log day arrows can silently ignore one tap.
- **F-114:** Charts can treat missing data as zero or render broken values instead of handling it safely.
- **F-115:** A bad total can make a segmented progress ring disappear entirely.
- **F-116:** Log cards invent a target and “100% hit” rate for reps that had no target.
- **F-126:** The central “today” helper cannot accept a test clock unlike the other date helpers.
- **F-127:** Invalid date keys are silently misread or produce broken numbers instead of being rejected.
- **F-128:** Negative durations are shown as nonsensical labels.
- **F-135:** Rounded fractional seconds can display impossible values such as “60s.”

### Accessibility, sheets, and visual behavior

- **F-015:** The current web build fails to apply utility styling correctly, clipping the bottom navigation.
- **F-025:** A stuck font load can leave the launch screen stuck forever.
- **F-048:** On iPhone, Focus Tank information can open beneath its parent sheet.
- **F-049:** Full-screen celebration and primer screens leave underlying controls exposed to screen readers.
- **F-060:** Changing sound preference during a level-up can replay its whole sound/haptic/animation sequence.
- **F-068:** Sheets opened from one tab can stay visible above a different tab after switching (iPhone).
- **F-069:** Reduced Motion users can get repeated completion animations, double haptics, and restarted dismissal timing.
- **F-070:** The notification primer has the same visible double-animation issue for Reduced Motion users.
- **F-072:** Reduced Motion can make the launch splash hang forever.
- **F-073:** Dashboard and stats charts visibly snap/restart as Reduced Motion setting resolves.
- **F-074:** The emergency countdown can restart mid-second during that same preference resolution.
- **F-075:** Undo Shutdown never expires and can be used after the day boundary.
- **F-076:** Scheduled-rep selectors communicate choice only by color, not to VoiceOver or TalkBack.
- **F-084:** Swiping an iPhone sheet down can desync its state and make it impossible to reopen.
- **F-088:** A pause note containing only spaces is saved as meaningful text.
- **F-105:** The final onboarding baseline step has no Back option to correct an earlier answer.
- **F-108:** Recovery text has incorrect grammar for a one-minute custom duration.
- **F-117:** Dragging a sheet during its animation makes it snap to an old position.
- **F-118:** After swipe-dismiss, an invisible overlay can block taps briefly.

### Sound, haptics, native capabilities, and reliability

- **F-082:** Tapping “I want to escape” from the iPhone lock screen does not foreground Tempo.
- **F-090:** There is no haptics preference; haptics always play even if the user wants sound-like control.
- **F-091:** The native duration picker can silently alter old custom durations on a simple Done tap.
- **F-119:** Repeating the same sound quickly may not restart it from the beginning.
- **F-120:** Simultaneous first sound requests can set audio mode twice.
- **F-121:** One temporary audio-loading failure can permanently disable sound until app restart.
- **F-122:** In Expo Go, urge-surf-complete and return haptics feel identical despite representing different moments.
- **F-123:** If the native haptics engine fails, Tempo cannot fall back to the Expo haptics system.
- **F-124:** Rapid haptics feel materially different by platform: iPhone stacks them while Android restarts them.
- **F-131:** Tempo has no crash reporting, and most production failures are invisible to the team.
- **F-138:** The app asks for unused background-audio/recording permissions, including Android microphone access without a user-facing reason.

### Subscription and trial wording

- **F-100:** Paywall text hardcodes a seven-day trial and can drift from the real configured trial length.
- **F-101:** In beta mode, the trial-confirmation header still talks about trial/billing even when billing is off.

### F-001 — iOS Live Activity actions while JS is dead can corrupt recovered focus time

- **Severity:** Medium (data-integrity bug; narrow iOS 17+ / Live Activity / terminated-process path).
- **Status:** Confirmed by current source/data-flow analysis. Native-device reproduction is still required for closure-grade proof.
- **Affected code:**
  - `mobile/modules/inline/LiveActivity.swift:96-107, 147-159, 203-210`
  - `mobile/src/app/AppRoot.tsx:325-367`
  - `mobile/tests/activeRepPersistence.test.ts` has elapsed/resume math tests but no terminated-process lock-screen Pause timestamp case.
- **Repro condition A — false extra time:** Start a rep on iOS 17+, terminate the Tempo app process while the rep is still recorded as `running`, tap **Pause** on the Live Activity, leave it paused for a meaningful interval, then relaunch Tempo before the persisted rep becomes stale. Example: native pause at T+300s, relaunch at T+600s; recovery can credit ~600s instead of ~300s.
- **Repro condition B — lost focus time:** Persist the rep as `paused`, terminate the app, tap **Resume** on the Live Activity, focus for several minutes, then relaunch. The native widget resumes, but JS still has `runStartMs: null`; recovery keeps only the old banked duration and starts the resumed running segment at relaunch, losing the focus time between the native Resume tap and relaunch.
- **Why it fails:** Native Pause/Resume update ActivityKit state correctly, but `recordPendingAction` persists only one scalar action string plus activity ID. It stores neither action timestamp nor authoritative elapsed value/history. On relaunch, `AppRoot` computes elapsed from the last JS snapshot before it can reconstruct when a native action happened, then merely flips `repState`. A Pause can therefore be treated as having happened at relaunch, while a Resume can be treated as starting at relaunch. Multiple native actions before JS returns can also collapse into the single last stored action.
- **User impact:** A rep can gain false focus minutes or lose real ones. The contaminated duration can flow into the saved session, analytics/load summaries, personal-best/progression calculations, and any downstream logic that trusts session duration.
- **Why current tests miss it:** Existing persistence tests exercise running-vs-paused resume math using a supplied `now`, and Live Activity cleanup tests only verify cleanup call behavior. No test supplies a native Pause action with an earlier action-time than relaunch because the native bridge does not expose that time at all.
- **Verification limit:** The code path is deterministic, but the real ActivityKit/AppIntent terminated-process behavior still needs an iOS device/dev-build reproduction before calling the platform repro physically verified.

### F-002 — Android phone locking is misclassified as leaving the rep

- **Severity:** Low-Medium (false behavioral prompt / incorrect context detection; Android only).
- **Status:** Re-confirmed in current source; this is a previously known July audit finding that remains present.
- **Affected code:**
  - `mobile/src/modules/deviceLockState.ts:10-27`
  - `mobile/src/screens/TimerScreen.tsx:572-575, 586-654`
- **Repro condition:** On Android, keep the leave-mirror preference enabled (default), run a normal focus rep, lock/background the phone for at least 60 seconds, then return.
- **Why it fails:** `deviceLockState.ts` explicitly returns no native module on every non-iOS platform and falls back to `false` (`not locked`). `TimerScreen` starts leave-mirror tracking only when `!isDeviceLocked()`. Therefore Android cannot distinguish a real unlocked app-switch from a simple device lock: both are classified as leaving while unlocked. After 60 seconds, the user can receive the "You returned to the rep" prompt even though they only locked the phone and kept focusing.
- **User impact:** False urge/return prompts train the user to distrust the behavior detector and can lead to false urge logging if they accept the prompt.
- **Why current tests miss it:** The test suite covers leave/away timing helpers but does not have an Android-native lock-state implementation to exercise; web is intentionally gated out of the flow.
- **Verification limit:** Source behavior is explicit and deterministic. Physical Android verification is still useful to confirm exact AppState transitions on target OS/device versions.

### F-003 — “Finish this rep early” can promise Returned, then downstream scoring treats it as Escaped

- **Severity:** High (outcome/data-contract inconsistency affecting core return-loop analytics and UI).
- **Status:** Confirmed by current production helper composition; no code changed.
- **Affected code:**
  - `mobile/src/screens/TimerScreen.tsx:1512-1521`
  - `mobile/src/app/AppRoot.tsx:1243-1250`
  - `mobile/src/shared/lib/activeRepLifecycle.ts:26-38`
  - `mobile/src/screens/RateSessionScreen.tsx:142-180`
  - `mobile/src/shared/lib/trainingMetrics.ts:65-87, 105-113`
  - `mobile/tests/outcomeSelection.test.ts:166-188` covers only the first half of the contract.
- **Deterministic repro:** Start a targeted rep, log an urge, return, then use **Finish this rep early** before the normal meaningful-return bank window has elapsed. The finish sheet explicitly says **“You handled an urge and came back. Logs as Returned.”** `AppRoot` deliberately presets `outcome: 'returned'`, and `deriveLiveRepOutcome` explicitly trusts that preset. The Rate screen also preserves a non-manually-selected preset Returned. But `getRepStatus()` later revalidates every explicit `returned` through `hasMeaningfulReturn()` and converts it to `failed` when that normal bank window has not elapsed.
- **User impact:** The user is told the rep is Returned and can save it as Returned, yet downstream status-dependent surfaces can classify the same session as Escaped/failed. This can corrupt return-rate analytics, celebration/progression logic, history labels, and any aggregate based on `getRepStatus()`.
- **Why current tests miss it:** The existing deliberate-finish regression asserts `deriveLiveRepOutcome(session) === 'returned'` when `hasMeaningfulReturn(session) === false`, but it does not pass that exact session through final `getRepStatus()`. Other `getRepStatus` tests use sessions that already satisfy the meaningful-return threshold.
- **Verification limit:** This is source/helper deterministic. A UI end-to-end reproduction would further prove exactly which rendered history/analytics surfaces expose the contradiction.

### F-004 — Scheduled rep’s documented 60-minute due window breaks at midnight

- **Severity:** Medium (scheduled-rep CTA disappears early around day rollover).
- **Status:** Confirmed by current date/time logic; no mutation required.
- **Affected code:** `mobile/src/screens/DashboardScreen.tsx:37-47, 242-256`.
- **Deterministic repro:** Schedule a rep for Sunday 23:30. At Monday 00:15 it is only 45 minutes late, which is inside the helper's stated `0–60 min window`, but `getDueScheduledRep` first requires `rep.daysOfWeek.includes(now.getDay())`. Monday's weekday no longer matches Sunday, so the rep is immediately treated as not due after midnight.
- **Why it fails:** The helper compares weekday and minutes-since-midnight separately instead of comparing `now` with the actual scheduled occurrence timestamp. A window that should cross midnight is therefore hard-clipped at the calendar-day boundary.
- **User impact:** Late-night scheduled reps can lose their prominent Start CTA up to an hour earlier than the product's own due-window rule says they should.
- **Why current tests miss it:** Existing scheduled-rep regression tests check recommendation/category propagation, not due-window calculation across weekday/month/day boundaries; the due helper is private inside `DashboardScreen`.
- **Verification limit:** Deterministic from pure date/time logic; browser/native UI verification would only confirm the visible CTA disappearance.

### F-005 — Weekly recap notification is configured for Sunday while the code says Monday

- **Severity:** Low-Medium (wrong notification day; deterministic scheduling bug).
- **Status:** Confirmed from the current Expo trigger mapping; no app changes made.
- **Affected code:** `mobile/src/shared/lib/notifications.ts:97-109`; tests in `mobile/tests/notifications.test.ts:71-149` do not assert the recap weekday.
- **Deterministic repro:** Enable Tempo notifications and inspect the scheduled `tempo-daily-weekly` request. The surrounding code correctly documents Expo weekly weekdays as `1 = Sunday ... 7 = Saturday`, and converts app weekdays with `day + 1`. Immediately below, the recap comment says it stays on a fixed **Monday** slot, but the trigger uses `weekday: 1`, which is **Sunday**, at 19:00.
- **User impact:** The weekly recap fires one calendar day earlier than the source's stated product schedule.
- **Why current tests miss it:** Notification tests verify request counts, weekly trigger type, training-day mapping, cancellation families, and scheduled-rep preservation, but they filter the recap out when checking weekday mappings and never assert the recap's own `weekday`.
- **Verification limit:** Pure trigger configuration is deterministic. Physical-device scheduling can still be checked later for OS delivery semantics, but it is not needed to establish the off-by-one weekday value.

### F-006 — “Trained range” text in daily reminders becomes stale after progression

- **Severity:** Low (incorrect reminder copy after the user's training range changes).
- **Status:** Confirmed by scheduler/caller data flow; no mutation performed.
- **Affected code:**
  - `mobile/src/shared/lib/notifications.ts:55-72, 88-110, 123-138`
  - `mobile/src/app/AppRoot.tsx:823-838, 913-942, 1538-1543`
- **Deterministic condition:** The morning reminder body is materialized at scheduling time as `Your trained range is ${trainedRange}m`. AppRoot schedules/rebuilds the daily family when notification permission is first granted or when notification settings/scheduled reps/training days change. It does **not** rebuild that family merely because later completed sessions advance `getStaminaTracking(...).currentDurationTarget`.
- **User impact:** After a level/training-range increase, previously scheduled morning notifications can continue telling the user an old trained-range value indefinitely until some unrelated notification-setting change happens to rebuild them.
- **Why current tests miss it:** The notification unit tests validate scheduling mechanics using a fixed `trainedRange` argument. There is no integration test that changes session-derived stamina after reminders are already scheduled and verifies that the notification family is rebuilt with the new value.
- **Verification limit:** Source wiring establishes the stale-data path. A device check would confirm the actual delivered stale string after progression, but no platform-specific behavior is required for the underlying bug.

### F-007 — CSV export uses UTC dates while Tempo's in-app history uses local calendar dates

- **Severity:** Low-Medium (exported history can show the wrong calendar date; especially visible in positive UTC offsets such as Manila).
- **Status:** Confirmed by deterministic date conversion and current source.
- **Affected code:**
  - `mobile/src/shared/lib/exportHistory.ts:25`
  - `mobile/src/app/AppRoot.tsx:944-952` also uses a UTC date stamp for export filenames.
  - In contrast, `mobile/src/shared/lib/logFilters.ts:216-292` buckets sessions with local `todayKeyFromTime(...)`.
- **Deterministic repro:** In Asia/Manila, create a rep at **2026-09-03 00:30 PHT**. Its UTC instant is **2026-09-02 16:30Z**. Tempo's in-app Log correctly groups that session under local September 3, but CSV serialization calls `new Date(startTime).toISOString().slice(0, 10)`, producing `2026-09-02`. Exporting shortly after local midnight can likewise name the file with the previous UTC date.
- **User impact:** The same rep can appear under one date inside Tempo and a different date in the exported CSV. This makes spreadsheet review, reconciliation, and day-by-day analysis inaccurate around local midnight.
- **Why current tests miss it:** Export fixtures use `Date.UTC(..., 00:00)` and assert the UTC date, so they never exercise a local-date/UTC-date split. The date-navigation tests separately validate local-day behavior, but no integration test requires export dates to match the Log's local day key.
- **Verification limit:** Pure timestamp/date conversion is deterministic; no platform runtime is needed to prove the mismatch.

### F-008 — Several calendar-day analytics assume every local day is exactly 24 hours

- **Severity:** Low-Medium (analytics/history range errors in DST-observing timezones; not triggered while the device remains in Asia/Manila, which has no DST).
- **Status:** Confirmed with deterministic `America/New_York` timestamp examples against the current arithmetic; no source edits made.
- **Affected code:**
  - `mobile/src/shared/lib/focusTankBreakdown.ts:7, 110` (`dayEnd = dayStart + 24h`, inside `getFocusLoadSessionsForDay`; corrected 2026-09-06 re-verification pass — original citation of 117-123 pointed at `buildFocusTankBreakdownForDay`'s capacity/remaining-percent calc a few lines further down, not the `dayEnd` line itself)
  - `mobile/src/shared/lib/premiumAnalytics.ts:6-7, 48-86` (fixed `DAY_MS` / `WEEK_MS` window and offset arithmetic)
  - `mobile/src/shared/lib/heatmap.ts:28-35` (cell count from elapsed milliseconds divided by 24h)
- **Concrete failures:**
  - **Spring forward:** New York local day **2026-03-08** is 23 hours. `dayStart + 24h` lands at **2026-03-09 01:00**, so a past-day Focus Tank query can include the first hour of the next calendar day.
  - **Fall back:** New York local day **2026-11-01** is 25 hours. `dayStart + 24h` lands at **2026-11-01 23:00**, so the last hour of that same local day can be omitted.
  - `getEarliestSessionDayOffset` floors a millisecond difference by 24h. Across a 23-hour spring-forward day, an earliest session on the previous local calendar day can produce offset `0` instead of `1`, prematurely limiting historical navigation.
  - The heatmap derives `totalDays` from elapsed milliseconds / 24h but generates cells with calendar `setDate`. Across the 2026 fall-back boundary, a 14-week example produces one extra cell dated **the day after today**.
- **User impact:** Users in DST-observing locations can see a rep in the wrong Focus Tank day, lose access to the earliest day in analytics navigation, or see an extra/shifted heatmap day around clock-change weeks.
- **Why current tests miss it:** DST-specific coverage exists for `dateTime.ts` and `weeklyConsistency.ts`, both of which use safer local-calendar operations. The affected Focus Tank / premium analytics / heatmap helpers do not have equivalent DST boundary tests and still use fixed-duration millisecond constants for calendar-day semantics.
- **Verification limit:** Confirmed at date-arithmetic level. It does not affect Manila unless the device timezone changes to a DST-observing region.

### F-009 — Signing in during an already-running app session can leave background cloud pushes disabled

- **Severity:** Medium (cloud-sync liveness gap; local data remains safe, but later edits may not reach the cloud during the same foreground session).
- **Status:** Confirmed by hook lifecycle / caller wiring; no app changes made.
- **Affected code:**
  - `mobile/src/supabase/useCloudSync.ts:43-79`
  - `mobile/src/app/AppRoot.tsx:472-505`
  - `mobile/tests/cloudSyncHook.test.ts` checks that ownership gates exist, but not that an external successful sign-in unlocks the hook's private gate.
- **Deterministic repro:** Launch Tempo signed out. The hook's one-time initial reconciliation runs, cannot verify an account, and still sets `initialPullSettledRef.current = true` while `ownershipVerifiedRef.current` remains `false`. Sign in successfully without restarting the app. `handleSignedIn()` performs its own successful `fetchAccountReconciliation`, updates `ownerIdRef`, saves the merged state, and may do one immediate `pushState(next)`, but it has no way to set the hook's private `ownershipVerifiedRef` to `true`. Make another local change (for example complete another rep) while staying in the same foreground app session. The hook's debounced effect exits at `if (!ownershipVerifiedRef.current) return;`, so that later edit is not background-pushed.
- **Why it fails:** Account verification is duplicated in two places. `handleSignedIn()` can prove ownership successfully, but the persistent push gate lives only inside `useCloudSync` and is changed only by the hook's own initial/foreground reconciliations. A successful sign-in does not synchronize those two verification states.
- **User impact:** The first post-sign-in snapshot can reach cloud, while subsequent edits made in the same foreground session silently remain local until a later background→foreground reconciliation or relaunch. Another device can therefore show stale history/settings even though the user is visibly signed in and cloud sync is expected to be active.
- **Why current tests miss it:** Existing hook tests assert that unverified pushes are blocked (the safety half of the contract), but there is no lifecycle test for `signed-out initial pull → successful AppRoot sign-in → later userState change` proving that pushes become enabled without requiring an AppState cycle.
- **Verification limit:** Deterministic from React hook state ownership. A live Supabase test would only demonstrate the visible stale second-device state; it is not required to establish that the push effect remains gated.

### F-010 — A stale foreground reconciliation can cross an account switch and merge the wrong account's data

- **Severity:** High (cross-account data-isolation / state-corruption race).
- **Status:** Confirmed from async ordering and missing auth-generation validation; production two-account reproduction remains a deferred destructive/live-cloud verification.
- **Affected code:**
  - `mobile/src/supabase/useCloudSync.ts:88-113`
  - `mobile/src/supabase/sync.ts:155-185`
  - `mobile/src/app/AppRoot.tsx:426-431, 466-505, 507-518`
- **Deterministic race:** Start signed into account A with verified local ownership. Returning to the foreground starts `reconcileForegroundState(ownerIdRef.current)` for A. Before that request resolves, sign out A and sign into account B; `handleSignedIn()` can successfully adopt B's cloud state and set `ownerIdRef.current = B`. If the older A foreground reconciliation resolves afterward, the hook never re-checks that its result's `userId` is still the currently authenticated user and has no auth-generation/token guard. It sets `ownerIdRef.current` back to A and calls `setUserState(prev => resolveForegroundState(prev, resultA))`. Because `resultA.sameOwner` was decided against the A owner captured when the request started, `resolveForegroundState` can merge the latest B React state with A's remote state.
- **Additional race surface:** `fetchAccountReconciliation()` independently starts `pullState()` (which resolves its own sync user id) and a second `getSyncUserId()` in `Promise.all`. There is no invariant check that the remote snapshot and returned `userId` were produced for the same auth generation if the session changes mid-request.
- **User impact:** In a sufficiently slow foreground pull plus fast account switch, reps/preferences/categories from two accounts can be combined in memory and then persisted under whichever owner/auth state subsequent effects observe. The ownership callback also reads `supabase.auth.getUser()` at callback time instead of binding the email to the reconciliation result, so a stale A result can coexist with B's current email in the UI.
- **Why current tests miss it:** The tests cover functional-state merging during a foreground pull and a generation guard inside `pushState`'s delete reconciliation, but there is no test that changes authenticated user while `reconcileForegroundState()` is unresolved. `signInTokenRef` guards only competing `handleSignedIn()` calls; it does not cancel or supersede the hook's foreground reconciliation.
- **Verification limit:** The ordering bug is source-deterministic. Final closure should use two non-production/test accounts with an intentionally delayed A pull, then switch to B before resolving A, because exercising the actual auth/cloud path writes account data.

### F-011 — Account replacement/deletion does not reconcile OS notifications, so prior-account reminders can keep firing

- **Severity:** High (cross-account privacy + behavior leak; scheduled notification titles can contain the prior account's task label/category).
- **Status:** Confirmed by current state-replacement and notification-scheduler wiring; no app changes made.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:472-505` replaces the full local state after sign-in/account reconciliation without cancelling or rebuilding scheduled notifications.
  - `mobile/src/supabase/useCloudSync.ts:50-67, 91-114` can likewise replace/merge `userState` during initial or foreground reconciliation without any notification reconciliation side effect.
  - `mobile/src/app/AppRoot.tsx:520-540` resets the deleted account to `EMPTY_STATE` but never calls `cancelAllReminders()`.
  - `mobile/src/app/AppRoot.tsx:913-942` is the only ordinary settings path that cancels/rebuilds the daily/rep families, so direct account/cloud state replacement bypasses it.
  - `mobile/src/shared/lib/notifications.ts:114-186, 215-223` owns cancellation/rebuild, while `getScheduledRepNotificationContent()` at `141-148` can embed `rep.label` or `rep.category` into the OS-visible title.
- **Deterministic repro A — account switch:** Account A enables notifications and has a scheduled rep such as `Private client notes`. The OS now holds `tempo-daily-*` / `tempo-rep-*` requests for A. Sign into a different account B whose cloud state has notifications disabled or different scheduled reps. `handleSignedIn()` adopts B's remote state with `setUserState(next)`, but it does not cancel A's requests or schedule B's requests. A's already-materialized OS notifications therefore remain eligible to fire while B is the active account.
- **Deterministic repro B — account deletion:** With reminders already scheduled, delete the account. `handleDeleteAccount()` resets local data/preferences to fresh-install `EMPTY_STATE` and clears auth, but never calls `cancelAllReminders()`. The old account's daily and scheduled-rep requests remain registered with the OS after the account and its local data are gone.
- **Why it fails:** Notification state is treated as a side effect of `handleUpdatePreferences()` rather than as derived external state that must be reconciled whenever authoritative `userState.preferences` changes. Cloud/account reconciliation and deletion mutate/replace that state directly, bypassing the only scheduler/cancellation path.
- **User impact:** The wrong account can receive stale reminders, a user who deleted their account can continue receiving Tempo reminders, and lock-screen/banner text can expose a prior account's scheduled-rep label/category after an account switch or deletion. The inverse also occurs: B's expected reminders may never be scheduled if B's cloud preferences enable them but the local OS schedule still reflects A.
- **Why current tests miss it:** `mobile/tests/notifications.test.ts` tests the notification helper families in isolation, but no integration/lifecycle test asserts `account A scheduled notifications → adopt account B state` or `delete account → zero Tempo daily/rep requests`. Auth/cloud tests verify state ownership and merge behavior, not OS notification reconciliation.
- **Verification limit:** The mismatch is source-deterministic because Expo scheduled requests persist independently of React state until explicitly cancelled/rebuilt. A native-device test is still appropriate to capture the exact delivered lock-screen/banner behavior and platform persistence semantics.

### F-012 — The first qualifying rep can silently turn notifications back on after the user explicitly disabled them

- **Severity:** Medium (explicit user opt-out is reversed and reminders can restart without another opt-in action).
- **Status:** Confirmed by the current first-rep bootstrap and Settings preference flow; no app changes made.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:823-838`
  - `mobile/src/app/AppRoot.tsx:913-942`
  - `mobile/src/screens/SettingsScreen.tsx:441-445`
  - `mobile/src/shared/lib/notifications.ts:230-239`
- **Deterministic repro:** Before completing the first qualifying rep, enable Tempo notifications and grant the OS permission. Then disable Tempo notifications in Settings. Tempo correctly sets `notificationsEnabled: false` and cancels its reminder families, but disabling the in-app preference does not and should not revoke the OS permission. Complete the first qualifying rep. `checkNotificationPermissionGranted()` still returns true because system permission remains granted, and the first-rep branch unconditionally calls `scheduleDailyReminders(...)` and writes `notificationsEnabled: true` again.
- **Why it fails:** The first-rep bootstrap conflates two different states: **system permission is available** and **the user currently wants Tempo reminders enabled**. It never checks whether the user deliberately turned the product preference off after permission had previously been granted.
- **User impact:** A user who explicitly opted out can begin receiving Tempo reminders again, and the Settings toggle silently flips itself back on after the first qualifying rep.
- **Why current tests miss it:** Notification helper tests cover scheduling/cancellation mechanics, but there is no integration lifecycle test for `grant permission → turn Tempo notifications off → complete first qualifying rep`. The existing AppRoot regression checks do not exercise that state sequence.
- **Verification limit:** The preference reversal and rescheduling call are source-deterministic. A native device would additionally prove the eventual delivered notification, but is not required to establish that Tempo re-enables its own reminder state.

### F-013 — Enabling notifications through the first-rep flow can leave existing scheduled reps with no OS reminder

- **Severity:** Medium (enabled scheduled reps can silently have no actual reminder while Notifications is shown as on).
- **Status:** Confirmed by comparing the first-rep enablement paths with the complete Settings scheduler path; no app changes made.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:823-838` (already-authorized first-rep path)
  - `mobile/src/app/AppRoot.tsx:1528-1547` (Notification Primer enable path)
  - `mobile/src/app/AppRoot.tsx:913-942` (complete Settings enable path for comparison)
  - `mobile/src/screens/SettingsScreen.tsx:229-249`
  - `mobile/src/shared/lib/notifications.ts:123-186`
- **Deterministic repro:** With notifications disabled, create an enabled scheduled rep in Settings before the first qualifying rep. The preference is persisted, but `handleUpdatePreferences()` correctly avoids scheduling while notifications are off. Complete the first qualifying rep and enable reminders through the primer (or enter the first-rep `alreadyGranted` branch). Both first-rep paths call only `scheduleDailyReminders(...)`; neither calls `scheduleRepReminders(...)`. Therefore the already-configured rep still has no `tempo-rep-<repId>-<day>` OS request even though `notificationsEnabled` becomes true. By contrast, enabling Notifications from Settings calls `scheduleRepReminders(...)`, which rebuilds both daily and rep families.
- **Why it fails:** Notification enablement is implemented in multiple entry points, but only the Settings toggle performs full external-state reconciliation. The first-rep paths initialize the daily family only and assume scheduled-rep requests already exist.
- **User impact:** Tempo can show Notifications on and an enabled scheduled rep at the same time while that rep will never produce its expected OS reminder. It remains missing until some later preference edit happens to rebuild the rep family.
- **Why current tests miss it:** `mobile/tests/notifications.test.ts` proves the helper families work in isolation and that a daily-only rebuild preserves rep reminders that **already exist**. It does not test `scheduled rep saved while notifications off → first-rep enablement`, where the rep reminder has never been scheduled in the first place.
- **Verification limit:** Deterministic from the call graph. Native inspection of `getAllScheduledNotificationsAsync()` can later provide platform proof that the expected `tempo-rep-*` identifier is absent.

### F-014 — Revoking notification permission in system Settings leaves Tempo falsely showing Notifications as enabled

- **Severity:** Low-Medium (persistent false state; reminders become silently non-functional).
- **Status:** Confirmed by the current preference/UI and foreground lifecycle wiring; no app changes made.
- **Affected code:**
  - `mobile/src/screens/SettingsScreen.tsx:441-445`
  - `mobile/src/shared/lib/notifications.ts:230-239`
  - `mobile/src/app/AppRoot.tsx:823-838`
  - `mobile/src/supabase/useCloudSync.ts:91-114`
- **Deterministic repro:** Enable Tempo notifications and grant system permission so `notificationsEnabled` is true. Revoke Tempo's notification permission directly in iOS/Android system Settings, then return to or relaunch Tempo. The app has a helper that can read current permission via `getPermissionsAsync()`, but no startup/foreground path reconciles that external change. Settings continues rendering its toggle from the persisted `prefs.notificationsEnabled === true` even though the OS is no longer authorized to display the reminders.
- **Why it fails:** `notificationsEnabled` is being used both as the user's desired product preference and as the UI's representation of whether reminders are actually operational. External OS permission changes are never synchronized back into that displayed state or surfaced separately.
- **User impact:** Tempo can tell the user notifications are enabled when no Tempo notification can actually be delivered, including scheduled-rep reminders. The user can miss expected reminders without any in-app indication that permission was revoked externally.
- **Why current tests miss it:** Existing tests mock notification scheduling helpers but do not simulate `OS permission granted → app backgrounded → permission revoked in system Settings → app foregrounded`. No startup/foreground permission reconciliation test exists.
- **Verification limit:** The stale persisted/UI state is source-deterministic. A native test should still verify the exact system-Settings round trip and delivery behavior on each target platform.

### F-015 — The current Expo web runtime is not applying NativeWind utility styles, which clips the bottom navigation out of the app frame

- **Severity:** Medium (web-only functional break; normal tab navigation is unreachable and the browser verification surface is materially broken). Tempo's native iOS styling is not proven affected by this finding.
- **Status:** Confirmed in the current baseline with a fresh `npx expo start --web --port 8099` runtime and Playwright at both 375×812 and desktop viewports; no source/config changes made.
- **Affected code/config:**
  - `mobile/src/app/AppRoot.tsx:1` imports `global.css`.
  - `mobile/src/app/AppRoot.tsx:1562-1611` wraps web in a fixed 390×844 preview frame with `overflow: 'hidden'`.
  - `mobile/src/components/index.tsx:186-250` relies on NativeWind utilities such as `flex-row`, `items-center`, `justify-around`, and `flex-1` for the non-iOS bottom navigation.
  - `mobile/metro.config.js` wraps Expo Metro with `withNativeWind(config, { input: './global.css' })`.
  - `mobile/tailwind.config.js` includes `./src/**/*.{js,jsx,ts,tsx}` and the NativeWind preset.
- **Runtime repro:** Start the documented web preview and load an onboarded state. In the rendered DOM, elements still carry raw utility classes such as `flex-row`, `items-center`, `justify-around`, `bg-paper`, etc., but computed styles do not reflect them. For example, the bottom-nav row computes to `flex-direction: column`, `align-items: stretch`, and its four tab items each occupy the full width. Elements carrying `bg-paper` compute to transparent. A stylesheet inspection finds no `.flex-row`, `.items-center`, `.justify-around`, or `.bg-paper` utility rules in the active page stylesheets.
- **Concrete navigation failure:** With an empty onboarded account at 375×812, the fixed preview frame is 390×844 and ends at approximately y=868, but the four bottom tabs render around y=1213–1377. With a small seeded history they can render around y=3594–3758. The fixed `appFrame` uses `overflow: hidden`, so those tab controls are clipped and cannot be reached by scrolling the outer preview. Playwright's normal click on the Reps tab times out because the control is outside the visible/hit-testable frame. Reset/You could only be exercised in the audit by programmatic state/navigation workarounds, not through the normal bottom bar.
- **Why this is not a Tailwind content-scan omission:** Running the repository's Tailwind CLI against the same `global.css`/config generates `.flex-row`, `.bg-paper`, `.items-center`, and `.justify-around` successfully. The failure is in the current Expo/NativeWind web bundling/application path, not that those utilities are absent from source or Tailwind's content set.
- **User impact:** Any current web use sees substantially unstyled/incorrectly stacked content, and the primary Home/Reps/Reset/You navigation is clipped outside the phone preview. More importantly for this repository's required workflow, browser-based functional/visual verification can produce false negatives/positives because the web layout no longer approximates the native app.
- **Duplicate check:** The July web audit documented a separate nested-`<button>` issue in `LockedPremiumAnalyticsSection` and noted that all pager tabs remain mounted offscreen, but it did **not** report the utility stylesheet failing globally or the bottom navigation being clipped outside the frame. The nested-button console error still reproduces today and remains a historical duplicate, not this finding.
- **Why current tests miss it:** Unit tests do not render CSS. Existing browser tests query behavior and often seed/navigate around the mounted pager; none currently asserts a representative NativeWind utility's computed style or that all four bottom tabs are inside the 390×844 preview frame and hit-testable.
- **Verification limit:** Confirmed for the Expo web target only. A separate native-device visual pass is still required for iOS/Android layout correctness and should not infer a native styling failure from this web-specific runtime defect.

### F-016 — Creating/editing scheduled reps outside Settings bypasses reminder reconciliation

- **Severity:** Medium (scheduled-rep state and the OS reminder schedule can deterministically diverge).
- **Status:** Confirmed by enumerating every `scheduledReps` mutation in production; no app changes made.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:1093-1104` appends a rep created from Plan Session directly with `setUserState(...)`.
  - `mobile/src/app/AppRoot.tsx:1375-1386` saves Dashboard scheduled-rep edits directly with `setUserState(...)`.
  - `mobile/src/app/AppRoot.tsx:913-942` is the only shared preference path that notices `scheduledRepsChanged` and calls `scheduleRepReminders(...)` when notifications are enabled.
  - `mobile/src/screens/PlanSessionScreen.tsx:223-260, 721-739` exposes the Premium `Make scheduled rep` flow that calls `onScheduleRep`.
  - `mobile/src/screens/DashboardScreen.tsx:672-696, 718-812` exposes the Dashboard `Edit scheduled rep` flow and lets native users change time, days, duration, label, and intensity.
- **Deterministic repro A — missing reminder on create:** Enable Tempo notifications first. In Plan Session, use **Make scheduled rep** and save a new schedule. `AppRoot` appends it directly to `preferences.scheduledReps` but never invokes `handleUpdatePreferences()` or `scheduleRepReminders()`. The new schedule appears in app state/UI but no matching `tempo-rep-<id>-<day>` OS requests are created.
- **Deterministic repro B — stale reminder on edit:** Start with an already-scheduled rep whose OS reminders exist. Edit it from the Dashboard and change its day/time/name. `AppRoot` replaces the rep object directly in `userState`; the previously scheduled OS request remains at the old day/time and still contains the old materialized title/body. The new reminder definition is not created until some unrelated Settings change later rebuilds the family.
- **Why it fails:** Scheduled-rep notification reconciliation is coupled to one UI-specific handler (`handleUpdatePreferences`) instead of to the authoritative scheduled-rep state. Settings goes through that handler; Plan Session and Dashboard mutate the same preference field directly and therefore bypass the side effect.
- **User impact:** Users can create a scheduled rep that never reminds them, or edit an existing rep and still receive its old reminder at the wrong time/day with stale label text. The app UI and OS schedule can disagree indefinitely.
- **Why current tests miss it:** Scheduled-rep tests cover pure deletion/state helpers and notification-family helpers, but there is no cross-surface integration test requiring every production `scheduledReps` mutation path to reconcile OS requests. The current test suite therefore passes while the Plan Session and Dashboard paths bypass scheduling entirely.
- **Verification limit:** Source-deterministic. Native `getAllScheduledNotificationsAsync()` inspection can later provide platform proof for both the absent-new-request and stale-old-request scenarios.

### F-017 — Renaming a category leaves live scheduled reps pointing at the old name, so future reps can be saved as Uncategorised

- **Severity:** Medium (live plan/reference integrity bug; a rename can silently detach future scheduled work from its category).
- **Status:** Confirmed with a production-helper probe plus the exact Category Management → Dashboard → saved-session data flow; no app changes made.
- **Affected code:**
  - `mobile/src/screens/CategoryManagementScreen.tsx:137-148` renames only the `RepCategory.name` on the category record.
  - `mobile/src/app/AppRoot.tsx:1215-1222` persists only `repCategories` for Category Management edits; it does not rewrite `preferences.scheduledReps`.
  - `mobile/src/shared/types.ts:143-154` stores a scheduled rep's category as a plain name string (`category?: string`) rather than the category's stable ID.
  - `mobile/src/screens/DashboardScreen.tsx:38-47, 241-255` considers a scheduled rep due without validating that its category name still exists and then passes the stored raw `dueRep.category` into the session recommendation.
  - `mobile/src/app/AppRoot.tsx:598-660` snapshots that raw category name into the new session.
  - `mobile/src/shared/lib/categories.ts:103-109` resolves any session category name no longer present in the active category list as `Uncategorised`.
- **Deterministic repro:** Create an enabled scheduled rep in category `Work`. Rename the category to `Client Work` in Category Management. The category record keeps the same stable ID but its only active name is now `Client Work`; the scheduled rep still contains `category: 'Work'`. When that schedule becomes due, Dashboard starts it with `category: 'Work'`. After saving, the session also contains `Work`, but `resolveSessionCategoryLabel()` cannot find that name and returns `Uncategorised`.
- **Production-helper proof:** Applying the real `applyCategoryListEdit()` to rename `Work` → `Client Work` produced an active category set of only `['Client Work']`; resolving an otherwise valid session still carrying `category: 'Work'` returned `Uncategorised`.
- **Why it fails:** Category records have stable IDs, but scheduled reps reference categories by mutable display name. The rename path updates only the category record and never migrates live scheduled-rep references. Dashboard then faithfully propagates the stale string into future sessions.
- **User impact:** A user can rename a category and continue seeing/starting an existing scheduled rep that appears to belong to the old category, but every future rep started from it lands in the Uncategorised bucket. Category analytics and filtering for those new reps are therefore wrong until the schedule itself is repaired/recreated.
- **Duplicate/intent boundary:** Current `SessionData.category` is explicitly documented as a forward-only name snapshot, so this finding does **not** assume historical sessions must be retroactively renamed. The bug is the still-live scheduled rep configuration retaining a dead reference and creating new orphaned sessions after the rename. Prior July audit material did not record this rename→scheduled-rep path.
- **Why current tests miss it:** Category tests validate rename-name rules and orphan fallback behavior separately, while scheduled-rep tests validate due/start propagation separately. No integration test renames a category that an existing schedule references and then starts that schedule.
- **Verification limit:** The stored/reference failure is deterministic from production code and helpers. A native UI replay would only provide presentation proof of the same stale name flow.

### F-018 — Timed challenges never expire, so a missed challenge can permanently deadlock challenge rotation

- **Severity:** Medium (progression deadlock; an impossible challenge can remain active indefinitely).
- **Status:** Confirmed by production-helper execution and source tracing; no app changes made.
- **Affected code:**
  - `mobile/src/shared/lib/challenges.ts:14-30` uses `durationDays` only to bound which sessions count toward progress.
  - `mobile/src/shared/lib/challenges.ts:132-160` has only two lifecycle outcomes: completed or still active; there is no expired state/removal path.
  - `mobile/src/app/AppRoot.tsx:587-596` seeds a replacement only when `activeChallenges.length === 0`.
- **Deterministic repro:** Start `starter-3day` on `2026-08-01` with progress `0/3`, then inspect it after its three-day window has long passed. `syncChallengeProgress()` still returns the challenge in `activeChallenges`, and `getActiveChallengeViews()` still reports `progress: 0`, `isComplete: false`.
- **Production-helper proof:** The current production helpers were executed against exactly that expired state; the challenge remained active unchanged even on September 3.
- **Why it fails:** The time window stops future sessions from contributing once the deadline passes, but nothing transitions an incomplete challenge out of the active list. The challenge therefore becomes both impossible to finish and permanently present.
- **User impact:** A missed 3-, 7-, or 30-day challenge can freeze automatic challenge rotation on an unwinnable challenge until another unrelated reset removes it.
- **Why current tests miss it:** Existing challenge tests cover ordinary progress/completion and completed-challenge suggestion exclusion, but no test advances past `durationDays` with an incomplete challenge.
- **Verification limit:** Pure deterministic helper/state behavior; no device clock simulation is required to establish the dead state.

### F-019 — Editing a rep can complete a challenge in derived UI without transitioning the persisted challenge lifecycle

- **Severity:** Medium (cross-screen progression/state inconsistency and challenge-rotation block).
- **Status:** Confirmed by production-helper execution plus the Log/AppRoot save wiring; no app changes made.
- **Affected code:**
  - `mobile/src/screens/LogScreen.tsx:284-299` applies and submits rep edits.
  - `mobile/src/app/AppRoot.tsx:1390-1400` replaces the edited session in `userState` but does not call `syncChallengeProgress()`.
  - `mobile/src/shared/lib/challenges.ts:88-103` dynamically recomputes active challenge views from current sessions.
  - `mobile/src/shared/lib/challenges.ts:132-160` is the lifecycle transition that would move completed active challenges into `completedChallenges`.
- **Deterministic repro:** Keep an active `deep-cut` challenge and a completed 30-minute rep. Edit that rep in Log to 45 minutes. The edited session now satisfies Deep Cut. `getActiveChallengeViews()` recomputes it as `progress: 1`, `isComplete: true`, but the persisted challenge object remains in `activeChallenges` at progress 0 because the edit path never runs lifecycle sync.
- **Production-helper proof:** With a 45-minute completed rep and active `deep-cut`, the real derived view returned `1/1 complete`; calling `syncChallengeProgress()` on the same state would correctly remove it from active and add it to completed, demonstrating that the missing transition is specifically the editor integration path.
- **User impact:** Dashboard can hide the challenge because its derived view is complete while Analytics still treats the persisted record as active. The challenge does not enter completed milestones/celebration state and its stale presence can block a replacement challenge.
- **Why current tests miss it:** Rep-editor tests verify edited session fields; challenge tests verify normal completion; there is no editor→challenge lifecycle integration test.
- **Verification limit:** Confirmed from production helpers and exact wiring without mutating a real account.

### F-020 — Log can retain and reveal a detached prior-account session detail after authoritative state replacement

- **Severity:** High (presentation-layer account isolation/privacy failure).
- **Status:** Confirmed from mounted-tab topology and deterministic component state behavior; no live cross-account write/sign-in was performed.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:479-504` can correctly replace the entire `userState` with a different account's authoritative remote state.
  - `mobile/src/app/AppRoot.tsx:1463-1478` keeps all four pager tabs, including Log, mounted while switching which one receives pointer events.
  - `mobile/src/screens/LogScreen.tsx:258-264` refreshes `selected` only when the selected ID still exists; when it disappears, there is no `else setSelected(null)`.
- **Deterministic repro:** On account A, open a specific rep detail in Log. Navigate away, then sign into/reconcile account B whose authoritative `sessions` array does not contain that ID. AppRoot correctly replaces state with B's data, but the mounted Log component retains its local `selected` object. Its refresh effect finds no matching B session and does nothing. Return to Log and `if (selected)` still renders the detached A-session object.
- **Why it fails:** The tab remains mounted across account replacement, and the selected-detail refresh handles only the “still exists” branch. Correct authoritative removal is therefore not propagated into the component's local selection state.
- **User impact:** Goal text, timestamps, reflection, category, urge history, and other detail from a session no longer belonging to the current account can remain visible after a correct account switch. The same stale-object path can occur after any authoritative reconciliation that removes the selected session.
- **Not F-010:** F-010 is a reconciliation race that can merge wrong-account state. F-020 still occurs when reconciliation behaves correctly and fully replaces account A with account B.
- **Why current tests miss it:** Log tests cover filtering/date navigation/editing, not a mounted detail followed by authoritative session removal/account replacement.
- **Verification limit:** Source/component-state behavior is deterministic. A live two-account UI replay is still appropriate as final privacy-path proof before shipping a fix.

### F-021 — An explicitly Escaped rep can count as the “longest clean rep” and unlock Endurance progression

- **Severity:** Medium (progression correctness contradiction across Analytics/Log/Personal Records).
- **Status:** Confirmed by direct production-helper execution; no app changes made.
- **Affected code:**
  - `mobile/src/shared/lib/trainingMetrics.ts:142-151` defines `cleanReps` only as zero urges + zero valid pauses and does not require `getRepStatus(session) === 'completed'`.
  - `mobile/src/shared/lib/achievements.ts:78-81, 127-149` uses `metrics.longestCleanRep` to unlock/progress Endurance.
  - `mobile/src/shared/lib/personalBests.ts:24` and `mobile/src/shared/lib/logFilters.ts:119-126` use the stricter completed-status definition, creating the cross-surface contradiction.
- **Deterministic repro / production proof:** Execute the production helpers with one 25-minute countable focus rep, `outcome: 'failed'`, no urges, and no pauses. `getRepStatus()` returns `failed`, `failedReps` is 1, but `longestCleanRep` is 25. `getSkillStages()` reports Endurance unlocked with `25/25m longest clean rep`.
- **Why it fails:** The core metrics helper treats “clean” as merely “no urge/pause events,” independent of whether the user explicitly rated the rep Escaped. Other Tempo surfaces correctly require a completed outcome before calling a rep Clean.
- **User impact:** An escaped rep can advance/unlock clean-focus progression while Log and Personal Records simultaneously say it was not Clean.
- **Not F-003:** F-003 is a Returned early-finish path later downgraded by status logic. F-021 starts with an unambiguous explicit `outcome: 'failed'` and still grants clean progression.
- **Why current tests miss it:** `sharedLogic.test.ts` already asserts the explicit failed rep increments `failedReps`, but it never asserts that the same rep must leave `longestCleanRep` at zero.
- **Verification limit:** Pure production-helper mismatch; no UI assumption required.

### F-022 — Recovery preview computes recovery-cap messaging from sessions the real Focus Tank excludes

- **Severity:** Low-Medium (preview/copy correctness; the Reset sheet can claim recovery capacity the actual tank will not restore).
- **Status:** Confirmed by production load math and source tracing; no app changes made.
- **Affected code:**
  - `mobile/src/shared/lib/load.ts:33-40, 119-121` defines countable load and correctly excludes non-recovery sub-60s/emergency sessions from `calculateDailyLoad()`.
  - `mobile/src/screens/RecoveryScreen.tsx:43-95` computes `usedPts`/`afterUsedPts` through `calculateDailyLoad()`, but computes `positiveLoad` and `existingRecovery` by iterating every session since midnight directly through `calculateSessionLoad()`.
- **Deterministic repro / production proof:** Use four 59-second Intense reps today. Their raw per-session load totals about `5.9`, but the real `calculateDailyLoad()` is `0` because all four are non-countable. The Recovery preview's raw-positive calculation therefore produces a rounded 30% cap of `2` points, while adding a 5-minute Recovery session still leaves the actual Focus Tank at `0` used / `0` restored because there was no countable positive load to offset.
- **Why it fails:** The preview mixes two different inclusion rules: the displayed before/after tank totals use the app-wide countable-session filter, while the cap-state copy uses all raw session load regardless of countability.
- **User impact:** The Recovery sheet can show “Recovery cap applied” or remaining recovery capacity inconsistent with the Dashboard/Focus Tank and with the preview's actual restored-points result.
- **Why current tests miss it:** Load tests already prove sub-60s and emergency sessions are excluded from Daily Load and weekly/tank rows, but no RecoveryScreen preview test asserts its cap-message inputs use the same countable set.
- **Verification limit:** The math and branch inputs are deterministic; native rendering is not needed to establish the mismatch, though a UI replay can confirm exact copy shown.

### F-023 — Challenge auto-seeding does not rerun when later activity makes a previously-ineligible challenge eligible

- **Severity:** Medium (challenge progression can silently disappear even though a valid next challenge exists).
- **Status:** Confirmed by production-helper execution plus the current React effect dependency list; no app changes made.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:585-596` calls `getSuggestedChallenge(userState)` only from an effect whose dependencies are `loading`, `onboardingComplete`, and `activeChallenges`.
  - `mobile/src/shared/lib/challenges.ts:106-121` determines later eligibility from session-derived metrics such as handled urges and total reps.
- **Deterministic repro A — Return Trio:** Complete `starter-3day` with three ordinary clean reps and no handled urges. Immediately afterward there is no active challenge and `getSuggestedChallenge()` returns `null`. Later complete a rep with a meaningful returned urge. The same helper now returns `return-trio`, but `activeChallenges` is still the same empty array and none of the auto-seed effect's dependencies changed, so React does not rerun the suggestion step and no challenge starts.
- **Deterministic repro B — Deep Cut:** In the same no-active state, later grow from fewer than 10 total reps to 10+ reps. `getSuggestedChallenge()` becomes eligible to return `deep-cut`, but the auto-seed effect still does not rerun because session changes are absent from its dependency list.
- **Production-helper proof:** With `starter-3day` already completed, the real suggestion helper returned `null` for three clean reps, then `return-trio` after adding a returned-urge rep, and `deep-cut` after reaching ten clean reps. The source effect that owns automatic selection does not observe either session transition.
- **Why it fails:** The July lifecycle fix correctly removed the old `noCompleted` guard, but the repaired effect still treats challenge availability as dependent only on active-challenge state. In reality, eligibility is also derived from mutable session metrics. If the first post-completion suggestion attempt returns `null`, there is no dependency change to trigger another attempt when eligibility later becomes true.
- **User impact:** After finishing an early challenge, Tempo can show no active challenge indefinitely even after the user has clearly earned eligibility for Return Trio or Deep Cut. This breaks the product contract to automatically select the next eligible challenge and leaves challenge progression apparently exhausted.
- **Not the prior July bug:** The July issue was that any non-empty `completedChallenges` list permanently blocked seeding. Current code fixed that exact condition. F-023 is a residual, different root cause: the effect now allows completed history but fails to observe the session data that controls future eligibility.
- **Why current tests miss it:** Existing regression coverage checks the helper's completed-ID exclusion and the old lifecycle condition, but there is no mounted/effect-level test for `no suggestion now → sessions change eligibility later → next challenge auto-starts`.
- **Verification limit:** The eligibility transitions were reproduced directly with production helpers, and the missing React dependency is source-explicit. No live account mutation was required.

### F-024 — A stale second device can resurrect a rep that was already deleted from the same account

- **Severity:** High (cross-device account data-integrity / deletion-semantics failure).
- **Status:** Confirmed by direct production-helper execution plus the current pull→merge→push wiring; no live account or cloud data was mutated.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:1391-1400` deletes a rep by removing it from the local `sessions` array; there is no session tombstone retained locally.
  - `mobile/src/shared/types.ts:49-70` gives `SessionData` an `updatedAt` edit clock but no `deletedAt` field. By contrast, `RepCategory` explicitly has `deletedAt` at `mobile/src/shared/types.ts:40-47`.
  - `mobile/src/supabase/merge.ts:28-37, 121-135` unions same-account local and remote sessions by ID. If a session exists only on the local device, it is always retained; absence from the pulled cloud state cannot represent a deletion.
  - `mobile/src/supabase/sync.ts:95-143` upserts every local session and implements deletion only as destructive cloud replace-semantics after a successful pull. The source itself notes that true multi-device use needs soft-delete tombstones.
  - `mobile/src/supabase/sync.ts:180-185` and `mobile/src/supabase/useCloudSync.ts:50-85, 87-114` merge a same-owner pull into the device's latest local state and then allow that merged state to flow into the ordinary debounced push.
- **Deterministic repro:** Sign the same account into devices A and B while rep `rep-x` exists on both. On A, delete `rep-x`; after A's normal verified push, delete-reconciliation removes it from the cloud. Later foreground or relaunch B. The cloud pull correctly contains no `rep-x`, but B's local cache still does. Because `mergeState(B, cloud)` unions sessions, `rep-x` remains in B's post-pull state. The ordinary verified sync path then upserts B's sessions, recreating `rep-x` in the cloud. A later pull on device A can make the deleted rep reappear there too.
- **Production-helper proof:** Executing the real `mergeState()` with cloud sessions `[]` and a stale device-B local session `['rep-x']` produced post-pull sessions `['rep-x']`; the merged state therefore still contains the exact row that `pushState()` will upsert on the next normal sync.
- **Why it fails:** Tempo has last-write-wins clocks for edits but no durable deletion record for sessions. A physical row deletion in the cloud is indistinguishable from "this other device simply has a local-only row that should be uploaded." The merge consequently treats a stale copy as new/local data instead of honoring the deletion made elsewhere.
- **User impact:** Deleting a rep is not durable across devices. Old focus history, goals, reflections, urge details, ratings, and analytics contribution can come back after the user explicitly deleted them. The same underlying absence-of-tombstones also means a whole-history reset on one device can be undone by stale session copies on another device.
- **Not F-009/F-010:** F-009 is a post-sign-in push-enable lifecycle bug and F-010 is an account-switch reconciliation race. F-024 occurs with one correctly verified account, no race, and successful cloud reads/writes; the failure is the merge model's inability to carry a session deletion across devices.
- **Prior-audit duplicate check:** The July codebase report covered custom-category cloud-sync and cross-device restore, but did not record rep-deletion resurrection. Categories now have tombstones specifically to avoid resurrection; sessions still do not.
- **Why current tests miss it:** `mobile/tests/cloudSync.test.ts` covers row edit clocks, chronological merging, category tombstones, foreground reconciliation, and stale delete-reconcile generations. It also intentionally verifies that local-only sessions survive a merge, but has no two-device contract test for `remote deletion + stale local copy → deletion must remain deleted`.
- **Verification limit:** The merge and re-upload inputs are deterministic and were exercised with the production helper. A physical two-device/live-Supabase replay remains appropriate before closing a future fix, but is not required to establish the source-level resurrection path.

### F-025 — The font-load timeout cannot actually recover a cold start from a hung/failed font load

- **Severity:** High (startup availability; the intended fallback failure path can leave the app unusable).
- **Status:** Source-confirmed by tracing the timeout through `LaunchIntro` and the dashboard render gate; no app changes made.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:175-188` sets `fontsTimedOut = true` after four seconds specifically so Tempo can fall back to the system font when `useFonts()` never succeeds.
  - `mobile/src/app/AppRoot.tsx:987-995, 1336` passes `fontsLoaded || fontsTimedOut` into `LaunchIntro.ready`, but the surrounding `content` `useMemo()` does **not** include `fontsTimedOut` in its dependency list.
  - `mobile/src/shared/components/LaunchIntro.tsx:49-54` can only fade out and call `onFadeOutComplete` after its `ready` prop becomes true.
  - `mobile/src/app/AppRoot.tsx:1338, 1463-1487` separately requires `fontsLoaded` — not `fontsLoaded || fontsTimedOut` — before mounting the four-tab pager.
- **Deterministic repro:** Start an already-onboarded install in a condition where local state finishes loading but Expo font loading hangs or fails and `fontsLoaded` remains false. After four seconds `fontsTimedOut` flips true. Because `fontsTimedOut` is absent from the `content` memo dependencies, the already-created `LaunchIntro` element can keep its previous `ready={false}` prop and never run its fade-out completion. Even if some unrelated dependency later forces that memo to rebuild and the intro receives `ready={true}`, `isDashboardReady` still remains false because it requires `fontsLoaded`, so the dashboard/log/recovery/profile pager is never mounted.
- **Why it fails:** The fallback signal was wired into only one expression. The timeout state is omitted from the memo invalidation that feeds `LaunchIntro`, and the primary app-readiness gate ignores the fallback entirely. The source comment promises a system-font escape hatch, but both downstream gates still depend on successful custom-font loading.
- **User impact:** On the exact device/runtime condition the timeout was added to handle, the launch experience can remain stuck on the intro or transition to a blank shell/tab bar instead of entering Tempo with system fonts. Relaunching does not guarantee recovery if the font loader keeps failing.
- **Prior-audit duplicate check:** The July animated-launch design documents the normal `loading + fontsLoaded` handoff but contains no font-failure fallback finding, and the persistent ledger had no prior `fontsTimedOut`/font-load bug.
- **Why current tests miss it:** No current test references `fontsTimedOut`, `isDashboardReady`, or the `LaunchIntro` ready transition. There is no cold-start regression case with `loading=false`, `fontsLoaded=false`, then timeout=true.
- **Verification limit:** The contradictory state gates are source-explicit. A native/dev replay with a mocked or deliberately failing font loader would be the appropriate end-to-end closure test for a future fix.

### F-026 — Closing a newer day with only open loops can preserve and later re-show an older “Tomorrow’s first task”

- **Severity:** Medium (stale planning state can be presented as the user's current next action).
- **Status:** Source-confirmed from the shutdown state transition and Dashboard display rule; no app changes made.
- **Affected code:**
  - `mobile/src/screens/ShutdownScreen.tsx:29-30, 79-87` allows the ritual to close when **either** Tomorrow's first task or Open loops is non-empty, so a valid completion can intentionally submit `firstTask === ''`.
  - `mobile/src/app/AppRoot.tsx:855-870` writes a new `tomorrowsTask` only when the submitted first task is non-empty; otherwise it carries forward `prev.tomorrowsTask` unchanged even though a newer shutdown was just completed.
  - `mobile/src/screens/DashboardScreen.tsx:201-202, 584-590` shows any stored task whose `shutdownDate` is earlier than today; it does not require the task to come from the most recent shutdown.
- **Deterministic repro:** On Monday, close the day with Tomorrow's first task `Draft outline`; this stores a task dated Monday. On Tuesday, do not start or dismiss that card, then perform a new end-of-day ritual with the first-task field blank but `Open loops` filled in. Tuesday's shutdown succeeds, but AppRoot preserves Monday's `tomorrowsTask`. On Wednesday, `Monday < Wednesday` still satisfies `showTomorrow`, so Dashboard again presents `Draft outline` as the current tomorrow-task even though Tuesday's newer shutdown supplied no such task.
- **Why it fails:** `tomorrowsTask` is treated like a value to preserve when the new field is blank instead of a derived result of the latest shutdown. The state transition updates `lastShutdownDate` to the newer day but leaves the old task's own `shutdownDate` untouched, allowing two generations of shutdown state to disagree.
- **User impact:** A user can intentionally leave the new first-task field blank and still be prompted with an older, potentially obsolete task the following day. The card looks current and offers `Start this`, so stale planning state can directly seed a new rep.
- **Prior-audit duplicate check:** The July audit exercised successful shutdown persistence but did not report the `older task + newer open-loops-only shutdown` carry-forward path. No existing F-001–F-025 finding covers shutdown-derived task freshness.
- **Why current tests miss it:** `mobile/tests/shutdownClose.test.ts` verifies controller timing/cancel/completion behavior only. There is no AppRoot state-transition test for consecutive shutdown days where the newer submission has open loops but no first task.
- **Verification limit:** The reachable input condition and resulting stale state are explicit in source. A UI replay across synthetic day keys would be useful closure coverage for a future fix but is not required to establish the persistence contradiction.

### F-027 — A completed scheduled occurrence stays due and can be started again during the same 60-minute window

- **Severity:** Medium-High (recurring schedule semantics / duplicate-rep behavior; a user can be prompted to repeat an occurrence they already completed).
- **Status:** Confirmed by end-to-end source/data-flow tracing through Dashboard → AppRoot session creation → rating/save → Dashboard; no app changes made.
- **Affected code:**
  - `mobile/src/screens/DashboardScreen.tsx:37-47` declares a scheduled rep due solely from `enabled`, current weekday, and whether the current clock is 0–60 minutes after the configured time. It does not consult session history or any per-occurrence completion state.
  - `mobile/src/screens/DashboardScreen.tsx:241-258, 483-534` converts that due schedule into the primary “Start … rep” CTA, but the recommendation passed to `onStartRep` contains only goal/type/mode/depth/duration/category/reason — not the scheduled-rep ID or occurrence date.
  - `mobile/src/app/AppRoot.tsx:598-661` converts the recommendation into a fresh session with a new local ID and ordinary session fields. There is no schedule/occurrence identifier carried into `activeSession`.
  - `mobile/src/shared/types.ts:49-83, 143-155` confirms the data model has no `scheduledRepId`, occurrence key, `lastRun`, `lastCompleted`, or equivalent link on either `SessionData` or `ScheduledRep`.
  - `mobile/src/app/AppRoot.tsx:671-725, 847-853` saves the completed/rated session into `userState.sessions` and returns to Dashboard without mutating `preferences.scheduledReps`.
- **Deterministic repro:** Create an enabled recurring scheduled rep for today at 9:00. Open Dashboard at 9:05; Tempo correctly promotes it as due. Start it, finish/rate/save it by 9:25, and return to Dashboard. The schedule is still enabled, the weekday is unchanged, and 9:25 is still within the 9:00–10:00 due window, so `getDueScheduledRep()` selects the same schedule again and the primary CTA again offers `Start <label> rep`. The user can repeat this cycle multiple times before 10:00 even though there is only one configured occurrence for that day/time.
- **Why it fails:** The schedule system models only recurring templates, not individual occurrences. Starting a schedule is intentionally flattened into an ordinary session, but because no schedule ID/date is persisted with that session and no occurrence-consumed state is written back to the schedule, Dashboard has no evidence that today’s instance already ran.
- **User impact:** A completed scheduled rep can immediately look unfinished, causing duplicate starts/log entries and making the Home screen’s main recommendation contradict the user’s just-completed action. For longer schedules, the duplicate CTA can reappear as soon as the celebration/rating flow returns to Home while the due window is still open.
- **Not F-004/F-016/F-017:** F-004 is the midnight cutoff in the due-window calculation; F-016 is reminder reconciliation being bypassed by Plan/Dashboard mutations; F-017 is category rename leaving scheduled reps with an orphaned category. F-027 occurs with a valid unchanged schedule, same calendar day, correct reminder state, and a normal successful completion — the missing concept is occurrence consumption.
- **Prior-audit duplicate check:** Searching the persistent ledger, July audit material, tests, and source for scheduled occurrence/repeat/consumption metadata found no prior finding covering `completed occurrence → same occurrence offered again`.
- **Why current tests miss it:** Existing scheduled-rep regression coverage checks premium gating, field/category preservation, reminder reconciliation, deletion confirmation, and due-window behavior, but there is no stateful test for `due schedule → start/save session → same time window → schedule must no longer be due today`.
- **Verification limit:** The failure path is source-explicit because every state transition is visible and the schema has no place to store consumption. A synthetic-clock UI replay would be useful closure evidence for a future fix, but is not required to establish the deterministic state contradiction.

### F-028 — An established stale device can overwrite newer cloud settings and Tomorrow-task state

- **Severity:** High (cross-device state convergence / user-settings integrity; newer changes made on one device can be silently reversed by another correctly signed-in device).
- **Status:** Confirmed with the production `mergeState()` and `stateToProfile()` helpers plus the normal foreground merge→debounced-push wiring; no live account/cloud mutation performed.
- **Affected code:**
  - `mobile/src/supabase/merge.ts:101-117` merges preferences by `{ ...remote, ...local }`, so whenever both devices have a value for the same preference key the local device wins regardless of which value is newer. `UserPreferences` has no per-field edit timestamps.
  - `mobile/src/supabase/merge.ts:120-136` similarly resolves `tomorrowsTask` and `lastShutdownDate` by `local ?? remote`, and `unionById()` gives local records unconditional precedence for profile arrays such as shutdown/challenge state. These profile-backed fields have no general cross-device semantic edit clock comparable to sessions/categories.
  - `mobile/src/supabase/sync.ts:168-185` feeds a verified same-owner foreground pull through `mergeState(latestLocal, result.remote)`.
  - `mobile/src/supabase/useCloudSync.ts` then treats the merged React state as the next local source and its ordinary verified debounced path calls `pushState(...)`.
  - `mobile/src/supabase/mapper.ts:117-143` serializes the merged `preferences` and `tomorrowsTask` wholesale into the profile row, so stale local winners are eligible to replace the newer cloud profile on that push.
- **Deterministic repro:** Use the same account on devices A and B, with B already initialized so its relevant preference keys are defined. On A, change Notifications from off→on, change training days, replace/create a scheduled rep, and set a newer Tomorrow task; allow A to sync successfully. Bring stale B to foreground. B pulls A's newer profile, but `mergePreferences(remote, local)` keeps B's old values for every overlapping key, while `local.tomorrowsTask ?? remote.tomorrowsTask` keeps B's old Tomorrow task. B therefore displays its stale settings/task instead of A's newer values. The next normal verified push serializes those stale winners back into the cloud, after which A can pull the reverted state too.
- **Production-helper proof:** Running the real `mergeState()` with B-local `{ notificationsEnabled:false, trainingDays:[1,3], scheduledReps:[old], tomorrowsTask:'Old task' }` and newer cloud `{ notificationsEnabled:true, trainingDays:[2,4], scheduledReps:[new], tomorrowsTask:'New task' }` returned all four stale B-local values. Passing that result through the real `stateToProfile()` emitted those same stale values in `preferences`/`tomorrows_task`, exactly the payload shape `pushState()` upserts.
- **Why it fails:** Sessions and categories have semantic edit clocks / LWW handling, but most profile state does not. “Local wins” is deterministic, not “latest write wins”: once a second device has initialized a field, there is no metadata with which to distinguish its stale copy from a genuinely newer offline edit. A normal pull therefore cannot propagate a newer same-key value onto that device.
- **User impact:** Scheduled-rep definitions, notification preference, training cadence/time, custom duration/tag preferences, reminder behavior inputs, Tomorrow-task planning state, and other profile-backed settings can fail to sync across established devices and can be rolled backward. This can also indirectly produce stale OS-reminder behavior once the reverted preferences are reconciled locally.
- **Not F-009/F-010/F-024:** F-009 is a same-session post-sign-in push gate, F-010 is an auth-generation race crossing different accounts, and F-024 is session deletion resurrection caused by missing session tombstones. F-028 requires only one correctly verified account, successful ordered pulls/pushes, and conflicting same-key profile values on two devices; the defect is the absence of conflict/version semantics for profile state.
- **Prior-audit duplicate check:** Existing cloud-sync tests explicitly assert local preference precedence and field-level merging, and prior ledgers discuss account isolation, category/session LWW, and deletion resurrection, but no prior finding records `newer remote profile field → stale established local field wins → stale value pushed back`.
- **Why current tests miss it:** `mobile/tests/cloudSync.test.ts` verifies that local values win and that remote-only preference fields are filled in, but it never models two established devices where the same preference key has different chronological versions. There is likewise no convergence test asserting that the device with the newer semantic edit eventually wins for `preferences` or `tomorrowsTask`.
- **Verification limit:** The merge and outgoing profile payload were reproduced directly with production helpers. A two-device/test-account replay would demonstrate the visible rollback across real Supabase round trips, but would write cloud state and is not necessary to establish the deterministic convergence failure.

### F-029 — Cross-device merge can put one challenge in both active and completed state

- **Severity:** Medium-High (challenge lifecycle corruption / progression deadlock across devices).
- **Status:** Confirmed with the production `mergeState()`, `getActiveChallengeViews()`, and `getSuggestedChallenge()` helpers; no account/cloud state was mutated.
- **Affected code:**
  - `mobile/src/shared/lib/challenges.ts:132-160` models completion as a **move**: a challenge is removed from `activeChallenges` and appended to `completedChallenges`.
  - `mobile/src/supabase/merge.ts:12-17, 120-135` merges `activeChallenges` and `completedChallenges` independently with set-union semantics. It has no cross-list exclusivity rule saying a completed ID must dominate/remove the same ID from active state.
  - `mobile/src/shared/lib/challenges.ts:88-103` treats every item left in `activeChallenges` as an active challenge view, while `getSuggestedChallenge()` at `106-121` excludes IDs found in either list.
  - `mobile/src/app/AppRoot.tsx:589-596` seeds a replacement challenge only when `activeChallenges.length === 0`, so a stale active copy can prevent rotation even when the same ID is already persisted as completed.
- **Deterministic repro:** Use one account on devices A and B with challenge `starter-3day` active on both. On A, complete it and sync; A's cloud profile now has no active `starter-3day` and has it in `completedChallenges`. Bring stale B online/foreground. B still has `starter-3day` in `activeChallenges`. Same-owner merge independently unions B's active list with cloud active and B's completed list with cloud completed, producing a state where `starter-3day` exists in **both** arrays. That impossible lifecycle state can then be persisted back to the profile.
- **Production-helper proof:** Running the real `mergeState()` with stale local `activeChallenges:[starter-3day]` / `completedChallenges:[]` and cloud `activeChallenges:[]` / `completedChallenges:[starter-3day]` returned the same ID in both arrays. The real `getSuggestedChallenge()` then returned no starter replacement because the ID is simultaneously active/completed; with an incomplete local session history, `getActiveChallengeViews()` also rendered the stale active challenge again at recomputed progress 0 despite its completed record existing.
- **Why it fails:** Completion is a mutually-exclusive state transition, but the sync representation is merged as two unrelated grow-only collections. Removing an ID from `activeChallenges` has no tombstone/version signal, and completed membership is not used to suppress an active copy from another device.
- **User impact:** A completed challenge can reappear as active or remain hidden-but-active, challenge cards/progress can contradict completed milestones, and the automatic next-challenge rotation can remain blocked. Subsequent pushes can spread the corrupted dual-state profile to the other device.
- **Not F-018/F-019/F-023/F-028:** F-018 is challenge expiry, F-019 is an edit path that skips lifecycle sync, F-023 is eligibility reseeding after later metric changes, and F-028 is broad same-key profile/preference conflict resolution. F-029 is specifically a **cross-list invariant violation** caused by merging the two halves of a challenge state transition independently; it can occur even when the completed record itself is pulled correctly.
- **Prior-audit duplicate check:** Earlier progression material documents the old one-time auto-seed bug and the persistent ledger covers expiry/edit/eligibility issues, but no prior finding records `same challenge ID in active + completed after same-account cross-device merge`.
- **Why current tests miss it:** Cloud-sync tests exercise unions and challenge logic separately but do not assert the invariant `completed challenge IDs must never remain active after merge`. There is no two-device test for `active on stale device + completed in cloud → completed-only`.
- **Verification limit:** The impossible merged state and downstream suggestion/view behavior were reproduced directly through production helpers. A real two-device account replay would only prove transport/presentation of the same state and is unnecessary to establish the merge defect.

### F-030 — A password-reset deep link can strand an in-progress rep outside the Timer and make it easy to overwrite

- **Severity:** Medium-High (active-rep continuity / recoverability; an external auth-navigation event can remove the only in-app control surface for a live rep, after which starting another rep can replace its durable recovery snapshot).
- **Status:** Source-confirmed from the password-reset router, Timer unmount cleanup, one-shot active-rep recovery, and new-session overwrite path; no account/cloud state or production app code was changed.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:546-568` handles every recognized password-reset link by awaiting `establishSessionFromUrl(...)` and then unconditionally calling `setScreen('resetPassword')`. It has no guard for `screen === 'timer'`, `activeSession`, or a persisted active rep.
  - `mobile/src/app/AppRoot.tsx:1206-1228` renders `ResetPasswordView` before the Timer branch, so changing `screen` immediately unmounts `TimerView` even while `activeSession` is still non-null.
  - `mobile/src/screens/TimerScreen.tsx:476-483` ends the current Live Activity on Timer unmount, and `515-519` cancels the idle wrap-up reminder. Those cleanup effects are correct for a real Timer exit, but here they also remove the external surfaces that might otherwise lead the user back to the interrupted rep.
  - `mobile/src/app/AppRoot.tsx:379-392` continuously persists the live rep through `saveActiveRep(...)`; the reset-link path never calls `saveActiveRep(null)` or converts the rep to a normal completion/rating state, so the recovery record remains present but detached from the current screen.
  - `mobile/src/app/AppRoot.tsx:284-377` attempts `loadActiveRep()` only once per AppRoot lifetime via `resumeAttemptedRef`. That cold-start recovery cannot automatically re-run after the reset screen is dismissed in the same process.
  - `mobile/src/app/AppRoot.tsx:1208-1210` sends both Reset Password Back and success to Profile rather than restoring the interrupted Timer.
  - `mobile/src/app/AppRoot.tsx:634-640` lets any later normal rep start replace `activeSession`; the new Timer then writes to the single `tempo_active_rep` slot, overwriting the stranded rep's durable snapshot.
- **Deterministic repro:** Start any normal rep so the Timer is running and its active-rep snapshot exists. While that rep is live, receive/open a valid Tempo/Supabase password-reset deep link. `handleUrl()` switches `screen` to `resetPassword`; `TimerView` unmounts, ending the Live Activity and idle nudge, but `activeSession` and `tempo_active_rep` are left intact. Press Back from Reset Password: AppRoot navigates to Profile, not Timer. Because the one-shot `loadActiveRep()` recovery already ran earlier in this process, nothing reopens the rep. If the user navigates Home and starts another rep before force-closing/reloading, the new `activeSession` and subsequent progress snapshot replace the old rep, making the interrupted work unrecoverable through the normal cold-start path too.
- **Why it fails:** AppRoot treats password-reset navigation as globally preemptive even though Timer owns durable in-progress state whose exit normally goes through explicit finish/leave/cancel transitions. The reset router changes only `screen`, so the UI lifecycle and active-rep lifecycle split: Timer side effects are torn down, but the session itself is neither completed, canceled, nor given a resumable route in the current runtime.
- **User impact:** A user can be pulled out of a focus rep by an auth link and land on Profile afterward with no Resume action. The rep remains hidden until a restart, and ordinary use can overwrite the only recovery snapshot before that restart. On iOS, the lock-screen/Dynamic Island activity is also ended when the Timer unmounts, so the user loses that recovery affordance at the same time.
- **Not F-001/F-020/F-024:** F-001 is recovery/Live Activity corruption on relaunch, F-020 is stale Log detail across account replacement, and F-024 is completed-session deletion resurrection. F-030 occurs in the same live process during an otherwise valid active rep and is caused by an unrelated deep-link screen transition bypassing Timer's explicit lifecycle exits.
- **Prior-audit duplicate check:** Searching the persistent ledger for password reset/deep-link navigation found no existing finding covering `active Timer → reset deep link → Timer unmounted while active rep remains detached`.
- **Why current tests miss it:** Password-reset tests cover auth/link parsing and active-rep tests cover cold-start recovery separately. There is no integration test that mounts an active Timer, dispatches the reset deep-link route, dismisses Reset Password, and asserts that the same rep is still directly resumable and cannot be overwritten by another start.
- **Verification limit:** A Playwright replay successfully loaded a seeded fresh active rep and reached the live Timer, but this isolated audit worktree intentionally has no `mobile/.env`, so `isSupabaseConfigured` disables the reset-link listener and the dev deep-link hook cannot fire here. The production control flow above is deterministic whenever Supabase is configured; a non-mutating configured preview or disposable test environment can provide UI-level confirmation later.

### F-031 — “Undo Shutdown” only hides its own marker; it leaves the shutdown task and note fully committed

- **Severity:** Low-Medium (misleading destructive/reversal control; the UI tells the user a shutdown was undone while every meaningful output of that shutdown remains saved).
- **Status:** Confirmed from the complete shutdown write path, Undo wiring, and repository-wide use of the affected fields; no app code changed.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:855-870` completes Shutdown by writing three pieces of state together: `lastShutdownDate`, an optional same-day `tomorrowsTask`, and a same-day `shutdownNotes` entry containing the first task/open loops.
  - `mobile/src/app/AppRoot.tsx:1365` wires **Undo Shutdown** to only `{ ...prev, lastShutdownDate: undefined }`. It does not remove/revert the task or same-day shutdown note created by the operation being undone.
  - `mobile/src/screens/DashboardScreen.tsx:610` renders the control solely from truthiness of `lastShutdownDate`; after the click, the most visible effect is therefore that the Undo button itself disappears.
  - `mobile/src/screens/DashboardScreen.tsx:201-202, 584-592` independently renders the saved `tomorrowsTask` on a later local day, so clearing `lastShutdownDate` does not prevent the supposedly-undone commitment from resurfacing as “Yesterday you committed to”.
  - `mobile/src/supabase/mapper.ts:122-126` serializes `shutdownNotes`, `tomorrowsTask`, and `lastShutdownDate` as separate profile fields, so the retained task/note remain durable/cloud-backed after the marker alone is cleared.
- **Deterministic repro:** Complete Close Day with Tomorrow's first task `Draft outline` and Open loops `Reply to Sam`. AppRoot stores the shutdown date, the Tomorrow task, and a shutdown note. Back on Home, tap **Undo Shutdown**. Only `lastShutdownDate` becomes undefined; `tomorrowsTask.text === 'Draft outline'` and the same-day shutdown note containing `Reply to Sam` remain. On the next day, the retained Tomorrow task still satisfies `shutdownDate < todayKey()` and is shown as the user's prior commitment despite the user having explicitly undone that shutdown.
- **Why it fails:** The ritual's committed state is multi-field, but Undo models only the boolean/date marker rather than reversing the transaction it labels as undone. There is no alternative cleanup/reversion path elsewhere in the repository.
- **User impact:** A user can reasonably believe they canceled a mistaken end-of-day commitment, yet the task can prompt them the next morning and the shutdown note remains in persisted/exported/cloud state. The control provides no indication that those outputs survived.
- **Not F-026:** F-026 is a different write-path bug: completing a *newer* open-loops-only shutdown preserves an *older* Tomorrow task. F-031 starts with one ordinary shutdown and then exercises the explicit **Undo Shutdown** action; the defect is that the reversal does not reverse the shutdown's own outputs.
- **Prior-audit / intent check:** `PRODUCT.md:65-67` defines Shutdown in terms of leaving work with a clear first task and fewer open loops—the task/loops are the feature's meaningful outputs. Repository search found no documented contract that “Undo Shutdown” means only “hide the completion marker,” and the July audit verified that all three shutdown fields are saved but did not exercise Undo.
- **Why current tests miss it:** `mobile/tests/shutdownClose.test.ts` verifies close/cancel timing before the shutdown is committed. No test completes a shutdown, invokes the Dashboard Undo handler, and requires the state written by that shutdown to be reverted consistently.
- **Verification limit:** Source/state-transition deterministic. A UI replay is unnecessary to establish that the handler mutates only one of the three committed shutdown fields; the current web styling defect in F-015 would also make that replay a poorer source of truth for control placement.

### F-032 — Backing out of Rate Session resets Timer's parked-thought working set, so parking one more thought can delete the earlier ones

- **Severity:** Medium (user-entered in-rep notes can be silently lost through a supported Back/resume flow).
- **Status:** Confirmed in source and reproduced end-to-end in the local Expo web runtime at 375×812; no production code changed.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:1243-1272` finishes a live rep by copying Timer's `parkedThoughts` into `finishedSession` and then routes to Rate Session.
  - `mobile/src/app/AppRoot.tsx:1316-1330` explicitly says timer-originated reps should “resume exactly where they left off” when the user presses Back from Rate. It clears `timerResumeState` before Rating and, on Back, returns to Timer with only `activeSession` (`sessionConfig`) carrying the prior parked thoughts.
  - `mobile/src/screens/TimerScreen.tsx:191` initializes Timer's editable `parkedThoughts` state solely from `resumeState?.parkedThoughts ?? []`; it does **not** fall back to `sessionConfig.parkedThoughts`, even though `sessionConfig.durationSeconds` and `sessionConfig.pauses` are explicitly used to restore other Rating→Timer state at `162-174`.
  - `mobile/src/screens/TimerScreen.tsx:562-565` immediately persists that reset local working set through `onProgressChange`, so the active-rep snapshot records `parkedThoughts: []` after Back even while `sessionConfig.parkedThoughts` still contains the old notes.
  - `mobile/src/screens/TimerScreen.tsx:799-800` appends newly parked notes to the now-empty local array. On the next finish, `AppRoot.tsx:1250` overwrites the old `activeSession.parkedThoughts` whenever the new local array is non-empty, leaving only the post-Back notes.
- **Deterministic repro:** During a rep, park `Thought A`, then finish and reach Rate Session. Rate correctly shows Thought A. Press Back to resume the Timer. The Timer's live parked-thought state has been reset to empty. Park `Thought B`, then finish again. The newly built session contains only Thought B; Thought A is gone.
- **Runtime proof:** A local 375×812 Playwright replay seeded a fresh active rep with Thought A, finished via the existing dev Timer control, confirmed Rate displayed Thought A, then invoked the supported Rate Back handler. `tempo_active_rep.parkedThoughts` became `[]`. Parking Thought B changed that snapshot to only `[{text:'Thought B', ...}]`; finishing again produced a Rate snapshot with only Thought B, with `RATE_A_COUNT 0` and `RATE_B_COUNT 1`.
- **Why it fails:** Rating→Timer is a warm in-process resume, but parked thoughts are restored only through the cold-relaunch `timerResumeState` path. Other warm-resume fields already use `sessionConfig` fallbacks; parked thoughts are the missing exception. Once the user adds any new note, the empty warm-resume working set becomes authoritative and overwrites the earlier list.
- **User impact:** A user who notices something on the rating screen, goes Back to continue focusing, and parks another thought can silently lose all thoughts parked before the first finish. Those notes are specifically meant to preserve ideas without task-switching, so silent loss undermines the feature's core promise.
- **Not F-001/F-030:** F-001 concerns native Live Activity/cold-recovery timing corruption, and F-030 concerns an auth deep link stranding an active rep outside Timer. F-032 uses the normal, intentional Rate Back path with no app restart, account event, or native dependency.
- **Prior-audit duplicate check:** Existing parked-thought tests cover serialization and active-rep snapshot merging, but repository/ledger search found no finding for `finish → Rate → Back → park another thought → old parked thoughts deleted`.
- **Why current tests miss it:** `parkedThoughts.test.ts` tests storage shape only, while active-rep tests exercise cold-resume snapshots. No integration test executes the Rating Back transition and asserts that Timer's local parked-thought collection is rehydrated from the finished session before another note is appended.

### F-033 — Password-recovery routing is not bound to a verified recovery identity, so Tempo can mutate/delete a different account than the one it shows

- **Severity:** High (account identity / credential and destructive-action binding).
- **Status:** Confirmed from current auth, deep-link, account-display, password-update, and delete-account paths. No live account was mutated during verification.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:548-551` recognizes a reset URL, awaits `establishSessionFromUrl(...)`, ignores whether that result succeeded or failed, and always routes to Reset Password.
  - `mobile/src/supabase/auth.ts:289-316` can replace the live Supabase session with the recovery-link account via OTP/code/session exchange; for a tokenless `reset-password` URL it explicitly returns success without establishing any recovery session.
  - `mobile/src/app/AppRoot.tsx:457-461` only clears displayed account state when auth becomes signed-out/anonymous. A permanent-user `PASSWORD_RECOVERY`/signed-in identity replacement does not reconcile `accountEmail`, `accountVerified`, `ownerIdRef`, or `userState` to that new session.
  - `mobile/src/screens/ResetPasswordScreen.tsx:25-36` calls `updatePassword()` with no independent check that the active session came from the recovery link; `mobile/src/supabase/auth.ts:107-111` therefore updates whichever Supabase user is currently authenticated.
  - `mobile/src/screens/SettingsScreen.tsx:684-738` labels Delete Account using Tempo's displayed `accountEmail`, but `mobile/src/supabase/auth.ts:125-129` invokes deletion with the live session JWT and `mobile/supabase/functions/delete-account/index.ts:25-38` deletes the user identified by that JWT.
- **Deterministic repro A — valid cross-account recovery:** Be signed into/verified as account B in Tempo. Open a valid password-recovery link for account A. Supabase establishes A's recovery session, but Tempo's displayed/cache owner can still be B because the auth listener does not reconcile permanent-user identity changes. Back/success from Reset Password routes to Profile. Open Settings: the destructive copy can still name B, while Delete Account authenticates with A's live JWT and therefore deletes A.
- **Deterministic repro B — invalid/tokenless recovery:** While normally signed into B, open `tempo://reset-password` or a recognized expired/invalid recovery URL. The tokenless branch returns success without proving recovery; failed token/code exchanges are ignored by AppRoot. Reset Password still opens, and `updatePassword()` operates on the already-authenticated B session. A reset screen reached through an unverified link can therefore change B's password.
- **Why it fails:** Reset navigation, Supabase session establishment, Tempo cache ownership, and destructive account UI are four separate state machines with no post-recovery identity reconciliation or invariant tying the displayed account to the JWT used for credential/deletion actions.
- **User impact:** The reset flow can change a password without a valid recovery proof for the displayed flow, or temporarily show one account while irreversible deletion targets another authenticated account. The latter is especially dangerous because the confirmation explicitly names the stale displayed email.
- **Not F-010/F-030:** F-010 requires an overlapping stale foreground reconciliation race. F-030 is the Timer being preempted by reset navigation. F-033 needs neither: it is the reset flow's account-identity binding itself.
- **Prior-audit duplicate check:** The July audit exercised reset deep-link routing, but the persistent ledger contained no finding for `recovery session identity != Tempo displayed/cache identity` or for ignored recovery-establishment failure followed by credential mutation.
- **Why current tests miss it:** Existing auth/reset tests validate link parsing and individual auth helpers. There is no two-account integration test for `verified B → recovery A → Settings/delete`, nor an invalid/expired-link test that asserts Reset Password cannot call `updateUser` unless that exact recovery session was verified and reconciled.
- **Verification limit:** Source path is deterministic, but a live two-account replay would mutate credentials/account state. It was deliberately not performed in this read-only audit.

### F-034 — A transient startup storage-read failure can turn into permanent local data loss

- **Severity:** Medium-High (local history/preferences can be overwritten after a one-time storage read error).
- **Status:** Confirmed from current startup and persistence effects; no fault was injected into the user's real AsyncStorage.
- **Affected code:**
  - `mobile/src/storage/index.ts:68-74` lets native `AsyncStorage.getItem('tempo_user_state')` rejection propagate from `loadUserState()`.
  - `mobile/src/app/AppRoot.tsx:396-415` catches that rejection by replacing in-memory state with `EMPTY_STATE` plus default categories and setting `loading=false`.
  - `mobile/src/app/AppRoot.tsx:418-420` immediately persists the rendered `userState` whenever `loading` is false, with no distinction between “storage successfully returned no data” and “storage could not be read.”
  - `mobile/src/storage/index.ts:76-85` writes back to the same `tempo_user_state` key, so a subsequent successful write can replace the unread valid cache with the empty fallback.
- **Deterministic repro:** Put valid local Tempo history/preferences in AsyncStorage. Make exactly the next `getItem('tempo_user_state')` reject while allowing the following `setItem` to succeed. AppRoot catches the read failure, renders empty/default state, flips `loading` false, and the persistence effect writes that fallback over the original key. Relaunch with normal storage: the original data is now gone rather than merely unavailable for one launch.
- **Why it fails:** The startup error path is treated as a valid empty-state load and is allowed to enter the ordinary autosave pipeline. Read failure needs a write barrier/recovery state; currently it removes the only distinction between “empty” and “unknown/unreadable.”
- **User impact:** A transient native storage error can permanently erase local-only reps, urges/reflections, settings, categories, challenges, and onboarding state. Signed-out/local-only users have no cloud source to restore it from.
- **Not F-025:** F-025 is a font-load timeout that cannot unblock startup. F-034 is persistence destruction after the app *does* recover from a storage read failure.
- **Prior-audit duplicate check:** No existing persistent-ledger item covers `loadUserState rejection → EMPTY_STATE → autosave over unread cache`.
- **Why current tests miss it:** Storage tests cover valid/invalid serialized values, and startup regression tests cover render-state behavior, but there is no fault-injection test with a pre-existing valid key where `getItem` rejects once and the test asserts that startup fallback must not write until storage ownership/content has been successfully read.

### F-035 — Delete Account destroys the server account before the local wipe is durable, so interruption can resurrect “permanently deleted” data on-device

- **Severity:** High (destructive-action durability / privacy guarantee).
- **Status:** Confirmed from operation ordering and restart behavior; no account deletion was performed during the audit.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:520-525` first awaits `deleteAccount()` and returns only if the server operation failed.
  - `mobile/supabase/functions/delete-account/index.ts:25-38` authenticates the JWT and irreversibly calls `admin.auth.admin.deleteUser(...)` before returning success.
  - Only after server success does `AppRoot.tsx:526-531` clear the owner/in-memory state and `await saveUserState(EMPTY_STATE, null)`; persisted auth cleanup is later still at `532-539`.
  - `mobile/src/storage/index.ts:68-74` will load whatever old `tempo_user_state` remains on the next launch, independent of whether that account still exists server-side.
  - `mobile/src/screens/SettingsScreen.tsx:691-738` promises the account and all its data are permanently deleted and “There is no way to recover it,” which makes retained local resurrection user-visible contract breakage rather than only an implementation detail.
- **Deterministic repro:** Delete an account whose local cache contains history. After the edge function returns success but before the local `saveUserState(EMPTY_STATE, null)` completes, terminate the process; equivalently, make that local write fail after server deletion. The cloud/auth user is already gone, but the previous `tempo_user_state` can remain on disk. Relaunch: startup can load and display that supposedly permanently deleted local history again.
- **Why it fails:** The irreversible remote delete and local durable wipe are ordered as two independent commits with no pre-delete quarantine/tombstone or restart cleanup marker. A process/storage failure in the gap leaves the app unable to know on restart that the old local cache belongs to a deleted account.
- **User impact:** Sensitive reps, goals, reflections, urges, settings, and challenge state can reappear on the device after the user completed a double-confirmed permanent account deletion. A local-write failure can also prevent later persisted-session cleanup.
- **Not F-011/F-024:** F-011 is stale OS reminders after account deletion. F-024 is one session resurrected by another device while the account still exists. F-035 is whole-account deletion durability on the deleting device after the server identity is already gone.
- **Prior-audit duplicate check:** Existing deletion coverage checks server cleanup and F-011 checks notifications; no ledger finding covers the crash/write-failure window between remote deletion and durable local wipe.
- **Why current tests miss it:** There is no delete-account lifecycle test that injects process interruption or `saveUserState` failure after confirmed server success and then performs a simulated restart against the old local key.
- **Verification limit:** Reproducing the exact server-success interruption with a real account would be destructive. The ordering and restart load path are deterministic from source and sufficient for this audit-only finding.

### F-036 — Tempo reports a new account sign-in as successful even when ownership reconciliation failed, then can discard reps made before the retry succeeds

- **Severity:** High (silent data loss during a normal offline/failed-sync account-switch window).
- **Status:** Confirmed from current sign-in, persistence, sync-gating, and foreground-reconciliation paths; no cloud data was mutated.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:479-486` treats a successful auth but unverified `fetchAccountReconciliation()` as a completed sign-in: it alerts **Signed in**, says syncing will finish later, navigates away, and deliberately leaves the previous `ownerIdRef`/`userState` untouched.
  - `mobile/src/app/AppRoot.tsx:418-420` keeps autosaving any subsequent local edits under that still-previous owner ID.
  - `mobile/src/supabase/useCloudSync.ts:69-85` correctly blocks cloud pushes when the owner ID does not match the live session, so the interim rep is not uploaded to the new account either.
  - `mobile/src/supabase/useCloudSync.ts:87-113` retries account reconciliation on a later foreground.
  - `mobile/src/supabase/sync.ts:163-165, 181-185` marks the newly verified account as `sameOwner=false` when the cache still carries the previous account ID, and `resolveForegroundState()` then returns the new account's remote state verbatim instead of merging the latest local edits.
- **Deterministic repro:** Start with device cache owned by A, sign out A, then authenticate as B while B's initial profile/session pull fails or is offline. Tempo displays a **Signed in** success message and remains usable, while ownership is still A/unverified. Complete a new rep before connectivity returns. Later foreground the app with B reconciliation working. Because local owner is still A, the retry correctly treats it as a different-account cache and replaces the entire local state with B's remote copy—silently discarding the rep created after the app said sign-in succeeded.
- **Why it fails:** The account-isolation guard correctly refuses to merge an A-owned cache into B, but the UI is allowed to accept new user data in the unresolved interval without assigning it a quarantined/B-owned buffer. When ownership finally becomes knowable, the only safe existing rule is to discard the whole A-marked cache, which also discards those post-sign-in edits.
- **User impact:** Focus reps, urge/return data, reflections, and settings created during a temporary sign-in sync failure can disappear the next time the app foregrounds. The user has little reason to avoid using the app because the sign-in flow explicitly presents the authentication as successful and promises only that syncing will finish later.
- **Not F-009/F-010:** F-009 follows a *verified/successful* sign-in reconciliation but leaves background pushing gated; its edits remain local. F-010 is an overlapping stale-request race. F-036 is serial and starts specifically from **unverified reconciliation**: auth B succeeds → reconcile fails → user edits → later B reconcile succeeds → edit is intentionally replaced.
- **Prior-audit duplicate check:** TEM-243 comments explicitly describe retrying unverified ownership and blocking unsafe pushes, but no persistent finding covers user edits created *during* that retry window being discarded on the eventual safe account replacement.
- **Why current tests miss it:** Current account-isolation tests assert that different-account leftovers are not merged/pushed. They do not model `A-owned cache → B auth success + reconcile failure → new local mutation → later verified B foreground reconciliation` and require the mutation created after the success message to survive.

### F-037 — A cold-resumed paused or urge-surf rep can recreate its Live Activity as actively running

- **Severity:** Medium (lock-screen state contradicts the in-app timer after a normal cold recovery).
- **Status:** Source-confirmed across the persisted resume path, JS Live Activity bridge, and native ActivityKit start state; physical-device replay remains a closure step.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:337-367` correctly restores the persisted `paused`/`urge` state into `TimerView` after a non-stale cold relaunch.
  - `mobile/src/screens/TimerScreen.tsx:438-467` starts a replacement Live Activity asynchronously and stores the returned ID only after startup completes.
  - `mobile/src/screens/TimerScreen.tsx:533-542` is the state→native synchronization effect. It returns while the activity ID is still null and depends only on `state` and `targetMinutes`, so the later ID resolution does not retrigger the corrective update.
  - `mobile/src/modules/liveActivity.ts:32-43` exposes no paused/running argument on `startLiveActivity()`.
  - `mobile/modules/inline/LiveActivity.swift:228-239` hard-codes every newly started activity to `isPaused: false` even when `initialElapsedSeconds` came from a paused/urge recovery.
- **Deterministic repro:** Start a rep, pause it (or enter urge surf), allow the state to persist, then force-quit and relaunch within the ten-hour resumable window. AppRoot restores the Timer itself as paused/urge, ends the old activity, and TimerScreen creates a replacement. The native start payload says `isPaused: false`. The normal sync effect already ran before the asynchronous activity ID existed, and assigning the ID does not change either dependency, so the replacement lock-screen activity remains running until some later state/target transition happens to update it.
- **Why it fails:** Initial elapsed time was made recovery-aware, but initial paused state was not. The only mechanism that can correct `isPaused` is an update requiring an already-known activity ID; ActivityKit startup resolves after that first effect has already returned.
- **User impact:** Tempo can show a paused/urge rep inside the app while the lock screen/Dynamic Island continues ticking and presents the controls for a running rep. That can mislead the user about whether focus time is being counted and invite an incorrect lock-screen action.
- **Not F-001:** F-001 requires a user to perform a Live Activity action while JS is dead and concerns lost native timing information. F-037 needs no lock-screen action at all; the replacement activity itself is born in the wrong state.
- **Why current tests miss it:** `mobile/tests/activeRepPersistence.test.ts` verifies that a late Live Activity ID is merged into the latest persisted snapshot, but there is no test that couples asynchronous ID resolution to the restored paused/urge native state.
- **Verification limit:** ActivityKit cannot be physically exercised in this Windows audit environment. The contradictory start payload and missing post-ID state sync are deterministic in source.

### F-038 — Cold relaunch can schedule a second idle wrap-up notification for the same still-active rep

- **Severity:** Low (duplicate OS notifications from one rep).
- **Status:** Source-confirmed from the notification lifecycle and active-rep persistence schema; no device notification state was mutated during the audit.
- **Affected code:**
  - `mobile/src/screens/TimerScreen.tsx:397, 491-520` stores the scheduled idle-notification identifier only in process-local `idleNudgeIdRef`, schedules on each qualifying mount/running-state entry, and can cancel only the ID currently held by that ref.
  - `mobile/src/shared/lib/notifications.ts:191-214` lets the OS return a generated request ID and requires that exact ID to cancel the request.
  - `mobile/src/shared/lib/activeRepPersistence.ts:59-71` persists timer state, target, thoughts, and Live Activity ID but no idle-notification ID or equivalent durable scheduled flag.
- **Deterministic repro:** Enable the idle reminder, start a targeted rep, and let TimerScreen schedule idle nudge A. Force-quit Tempo before A fires, then cold-resume the still-valid rep. The OS still owns A, but the new process starts with `idleNudgeIdRef.current === null`, so the remounted effect schedules nudge B and has no way to cancel A.
- **Why it fails:** The notification is durable OS state while its cancellation handle is only process memory. Active-rep recovery reconstructs the timer but not the already-scheduled notification request associated with it.
- **User impact:** One rep can produce multiple “Your rep is still running” notifications, making the opt-in reminder feel noisy/unreliable precisely after a force-quit or process eviction.
- **Not F-011–F-016:** Those findings concern daily/scheduled-rep reminder reconciliation and account/settings transitions. F-038 is a per-active-rep idle request duplicated solely by process death and recovery.
- **Why current tests miss it:** Notification tests exercise the persistent daily/scheduled reminder families and preservation rules, but do not mount→kill/recover the timer with an outstanding `scheduleIdleWrapUpNudge()` request.
- **Verification limit:** Source establishes the lost identifier and unconditional rescheduling path. A native notification-center replay is appropriate when fixing it.

### F-039 — If Tempo dies while the user is genuinely away in another app, the away interval can become credited focus time

- **Severity:** Medium (focus-duration integrity; a known interruption is converted into focused work after process death).
- **Status:** Source-confirmed from AppState leave tracking and cold-resume elapsed reconstruction; no native process kill was performed in this Windows audit.
- **Affected code:**
  - `mobile/src/screens/TimerScreen.tsx:576-595` records an unlocked-background departure only in `leaveStartRef` process memory.
  - `mobile/src/screens/TimerScreen.tsx:639-653` can calculate the away duration and offer the leave-mirror only if that ref survives until the process returns active.
  - `mobile/src/screens/TimerScreen.tsx:899-930` shows that when the user confirms **Log it**, Tempo explicitly subtracts the away interval from elapsed focus time before recording it as an urge pause.
  - `mobile/src/shared/lib/activeRepPersistence.ts:59-71` has no `leaveStart` field.
  - `mobile/src/shared/lib/activeRepPersistence.ts:12-29` plus `mobile/src/app/AppRoot.tsx:325-363` reconstruct a still-running, non-stale rep from wall-clock `now - runStartMs`, so a killed process has no surviving signal with which to carve the away period back out.
- **Deterministic repro:** On native, run a rep for five minutes, switch to another app while the phone remains unlocked, stay away long enough to qualify for the leave mirror, and have Tempo be killed before it receives the matching foreground event. Relaunch within the resumable window. `leaveStartRef` is gone, so no return check can represent the departure, while the resumed running elapsed includes the wall-clock gap as focus.
- **Why it fails:** Tempo intentionally keeps the rep running during backgrounding so benign phone-down focus still counts, and relies on an in-memory departure timestamp to ask about genuine app switching afterward. Process death destroys the only evidence needed to distinguish and subtract that interval.
- **User impact:** Logged rep duration, target completion, progression/load, and downstream analytics can all receive minutes the user actually spent away from Tempo after an app switch.
- **Not F-002:** F-002 is the opposite classification problem on Android—locking the phone can be falsely treated as an unlocked leave. F-039 is a real unlocked leave whose evidence disappears across process death.
- **Why current tests miss it:** Existing tests cover cold elapsed reconstruction and leave-time subtraction separately; none kills/recreates the Timer between the background and foreground halves of the leave-mirror lifecycle.
- **Verification limit:** The state-loss and wall-clock reconstruction are source-deterministic. Native process-death replay is still the best closure test for a future fix.

### F-040 — Cold-resuming an already-overtime rep replays the target-reached sound and haptic

- **Severity:** Low (duplicate completion feedback on recovery).
- **Status:** Confirmed by the JS initialization/effect path; no persistent state mutation was needed.
- **Affected code:**
  - `mobile/src/screens/TimerScreen.tsx:165,190` restores elapsed duration but initializes `targetReached` to `false` on every mount.
  - `mobile/src/screens/TimerScreen.tsx:730-736` immediately fires the completion haptic and `targetReached` sound whenever restored elapsed is at/past target and the latch is false.
  - `mobile/src/screens/TimerScreen.tsx:117-126` and `mobile/src/shared/lib/activeRepPersistence.ts:59-71` have no persisted target-reached latch.
- **Deterministic repro:** Reach a 25-minute target normally and hear/feel the target cue, keep working into overtime, then force-quit and cold-resume the rep. The resumed elapsed is still ≥25 minutes, but the component's fresh `targetReached=false` satisfies the completion effect and replays the cue. Repeating a cold relaunch can replay it again.
- **Why it fails:** The target-crossing fact is treated as ephemeral component state even though elapsed/target survive process death. Recovery therefore cannot distinguish “just crossed target” from “crossed it ten minutes ago in the previous process.”
- **User impact:** Completion feedback fires at the wrong moment and can repeatedly interrupt a user who intentionally continued past target.
- **Prior-audit distinction:** The July regression about `+1 minute` concerned resetting the latch during the same mounted timer. F-040 is a remount/recovery failure with no target edit.
- **Why current tests miss it:** Current timer regression coverage checks latch behavior while mounted; it never remounts an already-overtime persisted rep and asserts no second feedback event.

### F-041 — Idle wrap-up notification timing becomes increasingly late once a rep is already past target

- **Severity:** Low (the optional long-idle nudge fires later than the product threshold it claims to represent).
- **Status:** Confirmed by direct timing arithmetic in the production scheduling effect.
- **Affected code:**
  - `mobile/src/shared/lib/activeRepLifecycle.ts:4-7` defines the idle threshold as target plus a 15-minute buffer.
  - `mobile/src/screens/TimerScreen.tsx:487-505` computes notification delay as `max(0, targetSeconds - elapsed) + buffer`.
  - `mobile/modules/inline/LiveActivity.swift:254-260` independently models the intended wrap-up point as `targetSeconds + wrapUpBufferSeconds` and subtracts initial elapsed from that absolute threshold.
- **Deterministic repro:** With a 25-minute target and 15-minute buffer, the wrap-up threshold is 40:00. Re-enter running state or cold-resume at elapsed 30:00. Only 10 minutes remain until 40:00, but the JS notification formula evaluates `max(0, 1500-1800)+900 = 900`, so it schedules for 45:00. Re-enter at 41:00 and it still schedules another 15 minutes out instead of treating the threshold as already reached.
- **Why it fails:** The code clamps the “time until target” to zero **before** adding the buffer. It should calculate remaining time to the combined `target + buffer` threshold.
- **User impact:** A user who opted into the idle reminder can receive the nudge five, ten, or many more minutes later than intended, particularly after pausing/resuming or recovering an overtime rep.
- **Not F-038:** F-038 duplicates notification requests across process death. F-041 produces the wrong fire time even when exactly one current request exists.
- **Why current tests miss it:** There is no production-helper test around idle-wrap scheduling arithmetic for elapsed values before/at/after target.

### F-042 — The leave mirror’s explicit “at most once per rep” guard resets after a Timer remount

- **Severity:** Low (same rep can repeatedly prompt the user about leaving after recovery/remount).
- **Status:** Source-confirmed from the guard lifetime and persisted schema.
- **Affected code:**
  - `mobile/src/screens/TimerScreen.tsx:567-577` documents “Fires at most once per rep” but implements the guard as `useRef(false)`.
  - `mobile/src/screens/TimerScreen.tsx:639-646` sets that ref to true only in the current component instance.
  - `mobile/src/screens/TimerScreen.tsx:117-126` and `mobile/src/shared/lib/activeRepPersistence.ts:59-71` do not persist whether the mirror already fired.
- **Deterministic repro:** During one rep, leave Tempo unlocked for >60 seconds, return, and receive/dismiss or log the leave mirror. Continue the same rep, force-quit, and cold-resume it. The new Timer instance recreates `leaveMirrorShownRef=false`; another qualifying unlocked leave in that same rep can show the prompt again.
- **Why it fails:** The “once per rep” semantic spans the full durable rep lifecycle, while its suppression state spans only one React mount.
- **User impact:** Long reps that survive a process restart can nag the user multiple times with a prompt explicitly designed to appear once.
- **Not F-039:** F-039 loses an in-flight leave interval and can inflate focus time. F-042 loses only the already-fired suppression latch after a completed leave-mirror cycle.
- **Why current tests miss it:** No test recreates TimerScreen for the same persisted rep after the leave mirror has already fired.

### F-043 — Force-quitting during an urge surf can erase the escape-route category the user already selected

- **Severity:** Medium (silent loss of user-entered urge classification during supported active-rep recovery).
- **Status:** Source-confirmed from Timer state, snapshot construction, and recovery schema.
- **Affected code:**
  - `mobile/src/screens/TimerScreen.tsx:176` initializes `selectedCategory` only as local component state; it is not seeded from `resumeState`.
  - `mobile/src/screens/TimerScreen.tsx:1412-1426` lets the user select an escape-route category during an active urge surf.
  - `mobile/src/screens/TimerScreen.tsx:813-830` copies that category into the eventual urge `PauseBlock` only when **Return** is completed.
  - `mobile/src/screens/TimerScreen.tsx:117-126, 360-395, 562-565` excludes the in-progress selected category from `TimerProgressSnapshot` and from the persistence dependencies.
  - `mobile/src/shared/lib/activeRepPersistence.ts:59-71` has no corresponding field to restore it after process death.
- **Deterministic repro:** Start an urge surf, choose an escape route such as **Phone**, and force-quit before completing the Return action. Relaunch the still-fresh rep. The `urge` state, pause start, and elapsed state can recover, but the selected category returns as null. Complete Return and the new urge pause is stored without the category the user had already chosen.
- **Why it fails:** The category is held in a pre-commit UI buffer until Return finalizes the pause, but active-rep persistence captures the rest of that in-progress urge state without capturing this buffer.
- **User impact:** Escape-route analytics and the user's urge history silently lose a classification they explicitly entered, making recovery less faithful than the UI suggests.
- **Not F-017/F-032:** F-017 is scheduled-rep category rename integrity; F-032 is parked-thought loss on Rate→Back. F-043 concerns a different mid-urge field lost specifically across process death.
- **Why current tests miss it:** Active-rep persistence tests cover paused/urge state, pause timing, parked thoughts, target edits, and late Live Activity IDs but never include a selected in-progress urge category.
- **Verification limit:** The omission is deterministic in the JS snapshot/recovery schema. A force-quit device replay is useful future regression coverage, not necessary to establish the data-loss path.

### F-044 — A rep that crosses midnight can immediately celebrate with “Today: 0 reps”

- **Severity:** Low-Medium (the post-rep receipt can directly contradict the rep the user just completed).
- **Status:** Source-confirmed from the save/summary/celebration path and independently reproduced by the analytics audit agent with the production helper.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:1243-1250` keeps the rep's original `startTime` when it finishes after midnight.
  - `mobile/src/shared/lib/todaySummary.ts:6-9` assigns a rep to Today strictly by `todayKeyFromTime(session.startTime)`.
  - `mobile/src/app/AppRoot.tsx:736-737` immediately computes the completion receipt from `getTodaySummary([...userState.sessions, savedSession])` using the current calendar day.
  - `mobile/src/app/AppRoot.tsx:115-131` formats that count as `Today: N reps` for the celebration.
- **Deterministic repro:** With no September 4 reps, start a qualifying rep at September 3, 11:50 PM local time and finish/save it at September 4, 12:20 AM. The saved rep remains bucketed under September 3 because of its `startTime`; the completion flow now asks for September 4's summary, so the receipt can render `Today: 0 reps` immediately after the user completed that rep.
- **Why it fails:** Session day ownership uses the start day, but the completion copy uses the wall-clock day at save time without accounting for an overnight session.
- **User impact:** The strongest immediate feedback after a long late-night rep can tell the user they have completed zero reps today. Dashboard Today also excludes the rep while Log consistently places it under the prior day, making the receipt especially confusing.
- **Not F-004/F-007/F-008:** F-004 is a scheduled-rep due-window midnight bug, F-007 is CSV UTC dating, and F-008 covers 24-hour/DST arithmetic. F-044 is a live rep crossing a normal local-midnight boundary and producing a contradictory post-completion count.
- **Why current tests miss it:** There is no Timer→Rate/save test whose start and finish timestamps land on different local calendar days and which asserts the celebration's `todayCountLabel`.

### F-045 — Editing actual duration in Rate can save a session whose timestamps describe a different duration

- **Severity:** Low-Medium (stored session fields can become internally contradictory before they reach history/export/cloud sync).
- **Status:** Source-confirmed; the analytics audit agent reproduced a 600-second timestamp span stored alongside `durationSeconds=300` without mutating any live account.
- **Affected code:**
  - `mobile/src/screens/RateSessionScreen.tsx:94-108,263-298` exposes actual-duration editing in Rate and sends the edited `durationSeconds` through `onSave`.
  - `mobile/src/app/AppRoot.tsx:688-699` merges that edited scalar into the saved session but recomputes `endTime` only when `activeSession.recoveredFromStaleRep` is true.
  - Ordinary Timer-originated and manual sessions therefore retain their old `endTime` even after Rate changes their duration.
  - `mobile/src/shared/lib/repEditor.ts:30-37` demonstrates the intended invariant elsewhere: the Log editor updates `endTime = startTime + durationSeconds * 1000`; `mobile/tests/repEditor.test.ts:24-38` explicitly asserts it.
- **Deterministic repro:** Create a manual ten-minute Recovery (for example 11:55 PM→12:05 AM), reach Rate, change actual duration to five minutes, and save. Rate supplies `durationSeconds=300`; because this is not a stale-recovery session, AppRoot retains the original ten-minute `endTime`, yielding a 600-second timestamp span beside a 300-second duration. The same invariant break is possible for ordinary completed reps when their actual time is edited in Rate.
- **Why it fails:** The Rate-save composition treats actual duration as an independently editable scalar, unlike the Log editor, instead of keeping the stored time interval coherent with that edit.
- **User impact:** Consumers that trust timestamps and consumers that trust `durationSeconds` can disagree about the same rep. The inconsistency leaks into JSON/cloud records and creates ambiguous behavior for future logic that uses end time, day boundaries, ordering, or elapsed duration.
- **Not F-007/F-022/F-032:** Those cover export timezone, Recovery-cap preview, and Rate→Back parked thoughts respectively; none is a core `startTime/endTime/durationSeconds` invariant violation caused by Rate editing.
- **Why current tests miss it:** Rate tests exercise edited duration/outcome behavior but do not assert `endTime - startTime === durationSeconds * 1000` after save. The equivalent invariant is tested only for the separate Log editor.

### F-046 — Recalled stale-recovery urges are persisted with invented exact times that Log later presents as factual

- **Severity:** Low-Medium (reconstructed history can claim precise event timing the user never supplied and internally contradict itself).
- **Status:** Source-confirmed from recovered-Rate synthesis through persisted pause rendering; the production formulas were deterministically probed by the audit agent.
- **Affected code:**
  - `mobile/src/screens/RateSessionScreen.tsx:510-535` tells the user only to adjust the number of urges they remember from a stale recovered rep.
  - `mobile/src/screens/RateSessionScreen.tsx:241-254` synthesizes each added urge with a plausible `pausedAtElapsedSeconds`, but assigns `startTime` as merely `sessionStart + 1ms`, `+2ms`, etc., and sets `durationSeconds: 0`.
  - `mobile/src/screens/RateSessionScreen.tsx:263-289` persists those synthesized pause objects when the recalled session is saved.
  - `mobile/src/shared/components/RepTimeline.tsx:24-39,75-80` uses `pausedAtElapsedSeconds` to place/name the event within the rep but separately formats the fabricated wall-clock `startTime` as an exact “Urge fired at …” time and can display a returned duration of `0s`.
- **Deterministic repro:** Recover a stale 30-minute rep that began at 10:00 PM and add one remembered urge. Rate places the reconstructed urge around 15 minutes into the rep via `pausedAtElapsedSeconds`, but its `startTime` becomes approximately 10:00 PM plus 1 ms. Save and open the Log timeline: the same row can represent the urge as `15m in` while its expanded detail says it fired at roughly `10:00 PM` rather than ~`10:15 PM`; a recalled Returned urge can also read as returning after zero seconds.
- **Why it fails:** Fields needed as unique placeholders during reconstruction are populated with real-looking timestamps/durations, and the downstream timeline has no marker distinguishing reconstructed/unknown timing from measured timing.
- **User impact:** Tempo converts “I remember there was an urge” into false precision in the user's permanent history, degrading trust in urge-timing analytics and detailed Log views.
- **Not F-001/S-001:** F-001 concerns native Live Activity actions corrupting recovered focus duration, while S-001 concerns which real urge determines meaningful-return scoring. F-046 is fabricated historical event timing introduced by the manual stale-recovery editor itself.
- **Why current tests miss it:** Recovery tests verify the editor exposes adjustable urge count, but do not carry a synthesized urge through to `RepTimeline` and assert that unknown timing is not rendered as an observed exact clock time/duration.

### F-047 — Work created while signed out can remain owned by the previous account and be lost on a later account switch

- **Severity:** High (silent loss/misattribution of normal local work across a successful sign-out → local use → sign-in flow).
- **Status:** Source-confirmed from sign-out, local autosave ownership, and successful reconciliation behavior; a live two-account replay was intentionally avoided.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:507-518` completes sign-out by clearing visible account state while intentionally preserving local `userState`; it does not transition `ownerIdRef.current` to local-only ownership.
  - `mobile/src/app/AppRoot.tsx:418-420` persists every later `userState` change with the current `ownerIdRef.current`, so signed-out edits inherit the previous account ID.
  - `mobile/src/storage/index.ts:76-85` writes that owner ID durably beside the local state.
  - `mobile/src/supabase/sync.ts:160-165` marks a later sign-in to a different account as `sameOwner: false` when the cache is still tagged with the previous account ID.
  - `mobile/src/app/AppRoot.tsx:497-500` adopts the new account's remote state verbatim when `sameOwner` is false rather than merging the local cache.
- **Deterministic repro:** Sign into account A and let ownership verification complete. Sign out. While Tempo visibly operates signed out, complete a rep or make another state change. Autosave writes that new state with A's still-live owner ID. Now sign into account B and let reconciliation succeed normally. Because the local cache says it belongs to A, Tempo treats it as another account's leftovers and replaces it with B's remote state; the work created after sign-out disappears. Signing back into A has the inverse problem: signed-out work can be treated as A-owned and merged/uploaded to A even though it was created after the user left that account.
- **Why it fails:** Authentication state transitions to signed-out/local use, but storage ownership does not. Tempo therefore has no representation for “this mutation happened after A signed out and is local-only.”
- **User impact:** Reps, urges/reflections, preferences, shutdown state, and other normal offline/local changes made after signing out can be silently lost on a clean later sign-in to another account or wrongly flow back into the old account.
- **Not F-036/F-009/F-010:** F-036 requires a failed new-account reconciliation and later retry; F-009 concerns the background push gate; F-010 is a stale foreground race. F-047 occurs before the next sign-in and still loses data when account B's reconciliation succeeds without error or race.
- **Why current tests miss it:** There is no lifecycle test for `A-owned cache → successful sign-out → local mutation → successful B sign-in` that asserts post-sign-out work is preserved/quarantined as local-only.
- **Verification limit:** The owner-tag transition and replacement branch are deterministic in source. Reproducing against two real Supabase accounts would mutate user/cloud state and was outside this audit-only verification boundary.

### F-048 — iOS Focus Tank info can open underneath its parent native sheet

- **Severity:** Medium (a visible in-sheet control can appear to do nothing because the requested explanation is rendered behind the sheet that launched it).
- **Status:** Source-confirmed from the component/render hierarchy and React Native native-modal boundary; physical iOS reproduction remains deferred.
- **Affected code:**
  - `mobile/src/shared/components/FocusTankSheet.tsx:45-50,66-70` renders `FocusTankInfoModal` as a React sibling immediately before `DraggableSheet`, and the info button only flips the local `showInfo` state.
  - `mobile/src/shared/components/FocusTankInfoModal.tsx:16-25` renders the explanation as an absolutely positioned React `View` with `zIndex: 200`; it is not a native `Modal`.
  - `mobile/src/shared/components/DraggableSheet.tsx:183-190` explicitly promotes every iOS sheet into a React Native `Modal` because the native tab bar is a native sibling that local React z-index cannot cover.
- **Deterministic repro:** On iOS, open the Focus Tank sheet, then tap its info icon. `setShowInfo(true)` mounts the explanation in the original React tree, while the still-open `DraggableSheet` remains in a separate native modal layer above that tree. The explanation therefore cannot visually rise above the sheet with React `zIndex`; dismissing the parent sheet can reveal the already-mounted explanation afterward.
- **Why it fails:** The child explanation is modeled as if it shared one React stacking context with the sheet, but iOS `DraggableSheet` deliberately crosses into a native modal layer. React z-index cannot reorder a sibling that remains outside that native modal above the modal window itself.
- **User impact:** The Focus Tank's “how is this calculated?” action can be functionally inaccessible while the sheet is open, making a real control appear broken and potentially leaving an unexpected explanation visible only after the user closes the sheet.
- **Not F-015/F-049:** F-015 is the Expo web/NativeWind bottom-navigation clipping issue. F-049 concerns VoiceOver isolation for full-screen takeovers. F-048 is specifically nested modal-layer ordering on iOS.
- **Why current tests miss it:** Component/unit tests do not exercise native iOS modal-window stacking, and a web preview keeps both elements in the same DOM/React stacking world.
- **Verification limit:** The native-modal hierarchy is deterministic from source, but this audit did not run a physical-device/simulator tap replay for the visual symptom.

### F-049 — Full-screen celebration/primer takeovers do not isolate VoiceOver from underlying controls

- **Severity:** Medium (screen-reader users can navigate into controls that are visually blocked by a full-screen takeover).
- **Status:** Source-confirmed accessibility-navigation defect from the mounted sibling hierarchy plus current React Native iOS accessibility semantics; physical VoiceOver replay remains deferred.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:1463-1492` keeps all four tab views mounted inside the pager and also keeps the shell navigation mounted as a sibling whenever a shell screen is active.
  - `mobile/src/app/AppRoot.tsx:1499-1531` mounts `RepCompleteCelebration`, `LevelUpCelebration`, and `NotificationPrimer` as later siblings over that still-mounted shell.
  - `mobile/src/shared/components/RepCompleteCelebration.tsx:209-220` uses a full-screen absolutely positioned React `Animated.View`, but does not mark the takeover with `accessibilityViewIsModal`/`aria-modal` or hide underlying siblings from accessibility.
  - `mobile/src/shared/components/LevelUpCelebration.tsx:288-307` likewise renders a visually blocking absolute takeover without an accessibility-modal boundary.
  - `mobile/src/shared/components/NotificationPrimer.tsx:75-87` does the same for the notification primer.
- **Deterministic repro:** On iOS with VoiceOver enabled, trigger one of these full-screen takeovers and continue swiping through accessibility elements. React Native documents `accessibilityViewIsModal` (and iOS `aria-modal`) as the mechanism that causes VoiceOver to ignore sibling views. These takeover roots leave that behavior at its default false state while the Dashboard/pager/navigation siblings remain mounted, so underlying controls remain eligible for VoiceOver traversal even though they are visually covered.
- **Why it fails:** Visual z-index/pointer interception is being used as if it also defined the accessibility focus boundary. On iOS it does not: sibling accessibility elements must be explicitly excluded or the active view marked modal for VoiceOver.
- **User impact:** A VoiceOver user can hear/focus visually unavailable Dashboard or navigation controls, lose spatial context, and potentially activate controls that sighted users cannot see while the celebration/primer is supposed to own the app.
- **Not the unverified native-tab visual-leak suspicion:** This finding does not claim the native tab bar visibly or touch-wise draws above these overlays. It concerns VoiceOver sibling traversal, whose required isolation semantics are explicit in React Native's iOS accessibility API.
- **Why current tests miss it:** Existing visual/interaction checks focus on pointer behavior and rendered overlays; they do not run iOS VoiceOver traversal assertions or inspect accessibility-modal boundaries.
- **Verification limit:** Source plus documented React Native semantics are sufficient to establish the missing isolation path. A real iOS VoiceOver session would still be valuable to capture the exact traversal order and spoken elements.

### F-050 — Sign-out leaves stale cloud-sync authorization alive, so a failed same-account re-login pull can later delete newer cloud sessions

- **Severity:** High (cross-device cloud data loss: sessions created on another device can be deleted by a stale device after a normal sign-out/re-login sequence).
- **Status:** Source-confirmed from hook/module lifetime and the destructive session delete-reconciliation gate; a live two-device replay was intentionally avoided.
- **Affected code:**
  - `mobile/src/supabase/useCloudSync.ts:41-49,69-85` stores `initialPullSettledRef` and `ownershipVerifiedRef` for the lifetime of the mounted hook. Once a successful pull sets `ownershipVerifiedRef.current = true`, there is no auth/sign-out path that resets it.
  - `mobile/src/app/AppRoot.tsx:507-518` handles sign-out only by clearing account display state; it preserves `userState` and does not reset the cloud-sync hook's private verification refs.
  - `mobile/src/supabase/sync.ts:42-53,56-84` keeps `hasPulledUserId` as module state after a successful pull. A later failed pull increments `generation` but does not clear the old `hasPulledUserId`.
  - `mobile/src/app/AppRoot.tsx:479-486` treats a same-account re-login whose fresh reconciliation fails as signed in and leaves the prior owner/cache untouched.
  - `mobile/src/supabase/sync.ts:95-143` allows `pushState()` to perform destructive delete reconciliation whenever `hasPulledUserId === userId` and no newer pull changed `generation`; it does not require that the successful pull which set `hasPulledUserId` belong to the current auth session.
- **Deterministic repro:** In one uninterrupted app process, sign into account A and complete a successful cloud pull so the hook is ownership-verified and `hasPulledUserId === A`. Sign out A. While this device is signed out, create a new session for A on another device and sync it. Sign back into A, but make the first fresh cloud pull fail once (for example a transient read error) while authentication itself succeeds. Tempo leaves the old A-owned local cache in place and reports sign-in success. Because the hook's old `ownershipVerifiedRef` is still `true`, make any local state change after the read failure; the normal debounce is allowed to call `pushState()`. If connectivity/read service is healthy again by that push, the stale local session list is upserted and then the delete-reconcile condition still passes because `hasPulledUserId` is the old A value and `generation` matches the failed pull's generation. Every cloud session absent from the stale device list — including the session created on the other device while signed out — is eligible for deletion.
- **Why it fails:** “This account was successfully pulled sometime earlier in this process” is being used as authorization for destructive replace semantics after an auth boundary. The verification latch and `hasPulledUserId` are not scoped to the current signed-in session, so sign-out does not invalidate them. A failed fresh reconciliation therefore does not actually return the system to an unverified/non-destructive state for the same user ID.
- **User impact:** A user can sign out, use the same account elsewhere, return to the original device, hit one transient pull failure, and then erase newer cloud-only reps merely by continuing to use Tempo. The loss can propagate to the other device on its next pull.
- **Not F-009/F-024/F-028/F-036/F-047:** F-009 is the opposite stale-latch direction (`false` remains false after a successful in-process sign-in, so later pushes are missing). F-024 is stale-device resurrection of a deleted session. F-028 is profile/settings conflict resolution. F-036 loses edits created during a failed *different-account* reconciliation window. F-047 misattributes signed-out local work. F-050 requires the **same account ID** before and after sign-out and turns stale prior verification into permission for a destructive cloud delete after the fresh pull failed.
- **Why current tests miss it:** `mobile/tests/cloudSyncHook.test.ts` only asserts that the ownership gate exists and blocks when false; it does not mount a lifecycle across `verified A → sign out → failed A re-login pull` and assert that the gate is reset. Sync tests cover generation supersession during overlapping pulls, but do not assert that `hasPulledUserId` is invalidated by an auth/sign-out boundary before replace-style deletion can run again.
- **Verification limit:** The stale authorization and delete condition are deterministic in source. A full replay should use two disposable test accounts/devices or mocked Supabase faults because proving the final DELETE against production cloud state would itself be destructive.

### F-051 — Deselecting the last training day flips the setting to “Every day” and can rebuild daily nudges for all seven days

- **Severity:** Medium (a direct scheduling preference reverses the user's action and can materially increase notification frequency).
- **Status:** Source-confirmed end to end; the notification layer's empty-array behavior is also explicitly locked in by an existing unit test.
- **Affected code:**
  - `mobile/src/screens/SettingsScreen.tsx:178-190` interprets both unset and empty `trainingDays` as all seven weekdays, yet `toggleTrainingDay()` allows removing the last active day and saves the resulting empty array without a guard or distinct “none” representation.
  - `mobile/src/screens/SettingsScreen.tsx:366-392` presents the seven days as independently toggleable selected-state buttons and describes them as the days the user wants Tempo to nudge; after the last-day tap, the next render therefore marks every day selected and labels the setting “Every day.”
  - `mobile/src/app/AppRoot.tsx:913-941` treats any `trainingDays` change as a notification-settings change and, when notifications are enabled, rebuilds the reminder family using the newly saved array.
  - `mobile/src/shared/lib/notifications.ts:48-52,88-103,151-168` deliberately normalizes an empty array to `ALL_WEEKDAYS`; the rebuilt daily family therefore schedules every daily nudge on every weekday.
  - `mobile/tests/notifications.test.ts:132-139` explicitly verifies that `scheduleDailyReminders(..., [])` creates 21 daily nudges spanning all seven weekdays, confirming this is the current runtime contract rather than a speculative interpretation.
- **Deterministic repro:** In Settings, leave exactly one training day selected and keep Notifications enabled. Tap that final selected day to turn it off. `toggleTrainingDay()` passes `trainingDays: []` to preferences. On the next render, Settings' fallback converts the empty preference to `[0,1,2,3,4,5,6]`, so all seven chips appear selected and the label reads **Every day**. Because AppRoot detected the preference change, it calls `scheduleRepReminders(..., [])`; notification normalization also expands the empty array to all seven weekdays, yielding three daily nudges per day (21 total) plus the fixed weekly recap.
- **Why it fails:** One serialized value, `[]`, is overloaded to mean both “the user deselected every day” at the UI boundary and “no explicit preference exists, use the every-day default” in readers. The toggle UI permits producing the sentinel value even though readers assign it the opposite semantic meaning.
- **User impact:** A user trying to remove their final training day cannot reach a zero-day state; the control immediately appears to undo their action. If notifications are on, the same tap can change a one-day reminder cadence into an every-day cadence, potentially producing reminders on six days the user just tried not to select.
- **Not F-005/F-006/F-012/F-013/F-028:** F-005 is the weekly-recap weekday mismatch, F-006 is stale trained-range reminder copy, F-012/F-013 concern first-rep notification enablement/reconciliation, and F-028 is stale cross-device preference conflict. F-051 occurs entirely on one device through the ordinary Settings toggle and the deliberate empty-array fallback.
- **Why current tests miss it:** Notification tests verify the empty-array fallback itself, but there is no Settings integration/control test for `one selected day → tap it off`. No test asserts that the resulting persisted value and rendered selection preserve the user's intended cadence rather than invoking the default sentinel.
- **Verification limit:** The state transition and generated-notification count are deterministic from source and existing tests. A device replay would only demonstrate the visible chip flip and OS requests, not establish additional logic.

### F-052 — Plan Session’s web ±5-minute schedule controls wrap minutes without carrying the hour

- **Severity:** Low-Medium (a user can save a scheduled rep at a time 55 minutes away from the time the control appears to be adjusting toward).
- **Status:** Source-confirmed from the web-only control handlers and save path; the exact arithmetic was also probed directly without mutating app state.
- **Affected code:**
  - `mobile/src/screens/PlanSessionScreen.tsx:224-225` stores the scheduled hour and minute as independent state values.
  - `mobile/src/screens/PlanSessionScreen.tsx:739-769` implements web hour changes and minute changes separately. The minute buttons use `((m - 5 + 60) % 60)` and `(m + 5) % 60`, so crossing `:00`/`:55` never adjusts `schedHour`.
  - `mobile/src/screens/PlanSessionScreen.tsx:235-257` saves the resulting `schedHour`/`schedMinute` pair directly into the new `ScheduledRep`.
  - `mobile/src/screens/SettingsScreen.tsx:202-210` already contains the correct carry/borrow behavior for the equivalent web schedule editor, showing the intended invariant elsewhere in the product.
- **Deterministic repro:** On web, open **Plan session → Make scheduled rep**. At the default `09:00`, tap **−5** once. The handler computes minute `55` while leaving hour `9`, so the control becomes `09:55` instead of `08:55`. Likewise, from `09:55`, tapping **+5** yields `09:00` instead of `10:00`. A direct probe of the production formulas produced exactly `09:00 minus 5 => 09:55` and `09:55 plus 5 => 09:00`. Saving then persists that wrong pair unchanged.
- **Why it fails:** The web Plan Session editor treats minutes as a circular field independent of the hour, while clock arithmetic requires a borrow/carry at the boundary.
- **User impact:** A user scheduling near an hour boundary can accidentally create a recurring rep almost an hour later/earlier than intended. Downstream due-state and reminder logic then operate on the wrong saved timestamp.
- **Not F-004/F-016:** F-004 is the due-window crossing-midnight bug after a schedule already exists. F-016 is missing reminder reconciliation after create/edit outside Settings. F-052 corrupts the schedule time at the Plan Session input boundary itself.
- **Why current tests miss it:** `planningSettingsRegression.test.ts` checks premium gating and custom-duration persistence but never exercises the web time controls or hour-boundary arithmetic.
- **Verification limit:** The local Playwright replay attempt was blocked by the runtime approval filter before browser interaction. The state transition is still deterministic from source and was separately arithmetic-probed; a future browser regression should assert `09:00 → −5 = 08:55` and `09:55 → +5 = 10:00`.

### F-053 — Starting a saved “Tomorrow” task deletes it before the rep actually starts, so backing out can lose the commitment

- **Severity:** Medium (durable user-authored planning data can disappear even though no rep was started or saved).
- **Status:** Source-confirmed across Dashboard action, AppRoot autosave, Ritual back-navigation, and Plan Session cancellation.
- **Affected code:**
  - `mobile/src/screens/DashboardScreen.tsx:584-591` renders the saved prior-day commitment with **Start this** and **Dismiss** as distinct actions.
  - `mobile/src/app/AppRoot.tsx:663-669` handles **Start this** by clearing `tomorrowsTask` immediately, then calling `handleStartSession(...)`.
  - `mobile/src/app/AppRoot.tsx:634-639` routes that normal live rep to the Ritual screen first; Timer has not started yet.
  - `mobile/src/app/AppRoot.tsx:419` durably autosaves every `userState` change, so the early deletion is persisted before the user completes the Ritual.
  - `mobile/src/app/AppRoot.tsx:1140-1159` lets the user back out of Ritual into the editable Plan Session draft without restoring `tomorrowsTask`.
  - `mobile/src/app/AppRoot.tsx:1073` then lets the user cancel Plan Session back to Dashboard, again without restoring the deleted task.
- **Deterministic repro:** Have a prior-day Tomorrow task such as `Draft outline` visible on Dashboard. Tap **Start this**. Tempo immediately removes `tomorrowsTask` and autosaves the deletion, then opens the Ritual. Tap Back to return to Plan Session, then Back/Cancel to Dashboard without starting the timer. No session was created, but the `Draft outline` card is gone because the task was consumed before the start actually committed.
- **Why it fails:** The flow treats tapping **Start this** as if the task has already been consumed, while the product still presents two reversible setup steps before the rep actually begins.
- **User impact:** A user who opens a saved commitment to inspect/edit it and then changes their mind can silently lose the only stored copy of that task.
- **Not F-026/F-031:** F-026 preserves an older Tomorrow task when a newer Shutdown intentionally leaves the field blank. F-031 leaves task/note data behind after **Undo Shutdown**. F-053 is the opposite failure: a valid saved task is deleted too early during the start flow and is lost when the user aborts before Timer.
- **Why current tests miss it:** There is no test covering `saved Tomorrow task → Start this → Ritual Back → Plan Session Cancel` and asserting the task remains until a rep actually begins or the user explicitly chooses Dismiss.
- **Verification limit:** The state transitions and autosave ordering are deterministic in source. A UI replay would add presentation proof but is not required to establish the durable deletion path.

### F-054 — Dashboard schedule editing can save an enabled recurring rep with zero selected days

- **Severity:** Medium (an apparently enabled schedule can become permanently non-occurring through a normal edit flow).
- **Status:** Source-confirmed from the Dashboard editor, schedule consumers, and notification scheduler.
- **Affected code:**
  - `mobile/src/screens/DashboardScreen.tsx:726-729` saves the Dashboard edit draft without validating `daysOfWeek`.
  - `mobile/src/screens/DashboardScreen.tsx:766-776` allows every selected weekday to be toggled off, including the final remaining day.
  - `mobile/src/screens/SettingsScreen.tsx:230-232` and `mobile/src/screens/PlanSessionScreen.tsx:235-243` both explicitly reject zero-day schedules, so Dashboard is the inconsistent entry point.
  - `mobile/src/screens/DashboardScreen.tsx:43-45` can never mark a zero-day rep due because no current weekday can match; `mobile/src/screens/DashboardScreen.tsx:125` pushes an empty-day rep to `Number.MAX_SAFE_INTEGER` in upcoming-order calculations.
  - `mobile/src/shared/lib/notifications.ts:169-177` schedules one weekly OS reminder per `rep.daysOfWeek` entry, so an empty-day schedule produces no reminder requests when reminder reconciliation eventually runs.
- **Deterministic repro:** Start with any enabled scheduled rep that has one selected day. Open its Dashboard **Edit scheduled rep** sheet, tap that final day off, and press **Save**. Unlike both creation flows, Dashboard accepts `daysOfWeek: []`. The rep remains `enabled: true`, but `getDueScheduledRep()` can never return it and reminder scheduling has no weekday to schedule.
- **Why it fails:** The Dashboard editor reuses the raw draft save path but omits the creation-time invariant that every recurring schedule must contain at least one weekday.
- **User impact:** A user can unknowingly turn an active recurring rep into a silent dead schedule while it still looks like an enabled saved schedule. If F-016 is also present, stale OS reminders may temporarily make the mismatch even more confusing, but the zero-day invalid state exists independently.
- **Not F-016/F-027/F-051:** F-016 is stale/missing OS reminder reconciliation, F-027 is repeat-starting one valid occurrence inside its due window, and F-051 concerns the separate training-day preference sentinel. F-054 is an invalid `ScheduledRep.daysOfWeek` state created specifically by the Dashboard editor.
- **Why current tests miss it:** Existing scheduled-rep tests cover deletion, notification copy, category preservation, and due behavior, but none drives the Dashboard editor down to zero selected days and asserts Save must be blocked.
- **Verification limit:** The invalid state and downstream no-occurrence behavior are deterministic in source. A browser/native edit replay would mainly confirm the visible control sequence.

### F-055 — A scheduled rep can be due right now but disappear from Dashboard’s two-item upcoming preview

- **Severity:** Low-Medium (Dashboard can simultaneously tell the user to start a due rep while hiding that same schedule from the nearby preview/edit list).
- **Status:** Source-confirmed from due detection versus upcoming-sort arithmetic; the concrete offsets were independently probed.
- **Affected code:**
  - `mobile/src/screens/DashboardScreen.tsx:38-45` treats a same-day rep as currently due for 0–60 minutes after its configured time.
  - `mobile/src/screens/DashboardScreen.tsx:118-130` sorts scheduled reps by their next occurrence, but any same-day time `<= now` is always shifted by a full seven days, even when it is still inside the active due window.
  - `mobile/src/screens/DashboardScreen.tsx:241-242` independently slices the sorted schedule list to two items and computes `dueRep` separately, allowing the CTA and preview to disagree.
  - `mobile/src/screens/DashboardScreen.tsx:647-650` explicitly knows how to label a surviving due preview row as `Now`, so hiding the due row is not an intentional lack of a due-state presentation.
- **Deterministic repro:** On Monday at 09:30, configure A for Monday 09:00, B for Tuesday 08:00, and C for Wednesday 08:00. A is correctly considered due because only 30 minutes have elapsed. But `nextRepOffset()` shifts A to next week: the direct production-arithmetic probe yielded A=`10050` minutes, B=`1350`, C=`2790`. The preview slices B and C, while the primary CTA still promotes A as the due rep.
- **Why it fails:** Due detection models the configured occurrence as active for one hour after start, while the upcoming sorter treats any occurrence whose clock time has passed as completely over and jumps directly to next week.
- **User impact:** With three or more schedules, the rep Tempo most wants the user to start can vanish from the schedule preview and lose its immediate edit affordance, producing contradictory Home information.
- **Not F-004/F-027/F-054:** F-004 is the due window breaking across midnight, F-027 is a completed occurrence remaining due, and F-054 is an invalid zero-day schedule. F-055 reproduces on an ordinary same-day, never-started valid occurrence because two Dashboard helpers disagree about whether the current occurrence is still active.
- **Why current tests miss it:** Existing Dashboard/scheduled-rep tests do not combine a currently due rep with two nearer *future* schedules and assert that the due row remains in the sliced preview.
- **Verification limit:** The mismatch is deterministic from source and the offset probe. A rendered Dashboard replay would only demonstrate the contradictory CTA/preview presentation.

### F-056 — A continuously signed-in stale device can delete sessions newly created on another device

- **Severity:** High (normal multi-device use can permanently delete newer cloud-only reps).
- **Status:** Source-confirmed from the successful-pull latch and replace-style delete reconciliation; a destructive live two-device replay was intentionally avoided.
- **Affected code:**
  - `mobile/src/supabase/sync.ts:42-53,56-84` records only the user ID that most recently completed a successful pull plus a pull `generation`; neither value expires merely because another device later writes new cloud rows.
  - `mobile/src/supabase/sync.ts:95-143` lets any later push for that user perform replace-style deletion when `hasPulledUserId === userId` and no newer local pull changed `generation`.
  - `mobile/src/supabase/useCloudSync.ts:69-85` debounces ordinary local changes into `pushState(userState)` after ownership has been verified; it does not require a fresh pull immediately before destructive reconciliation.
- **Deterministic repro:** Device A signs into account U and completes a successful pull. Device B later creates and syncs session B1. Leave A running/signed in without another pull, so its local session list still lacks B1. Make any ordinary local change on A. A's push still satisfies the old successful-pull authorization and deletes cloud sessions absent from its stale local list, including B1.
- **Why it fails:** “This device successfully pulled U at some earlier point” is treated as sufficient authority for current replace semantics. There is no freshness/tombstone/transaction rule protecting cloud rows created after that snapshot by another device.
- **User impact:** A user can lose a rep created on another device simply by continuing to use an older still-signed-in device. The deletion can then propagate on later pulls.
- **Not F-024/F-050:** F-024 is the inverse multi-device problem, where a stale local row can resurrect a cloud-deleted rep after merge. F-050 requires sign-out, same-account re-login, and a failed fresh pull. F-056 needs none of those: authentication is uninterrupted and the earlier pull was healthy; the cloud simply advanced elsewhere afterward.
- **Why current tests miss it:** `mobile/tests/cloudSync.test.ts:352-360` proves that a **newer pull** invalidates an in-flight stale delete. It does not model `successful pull → another device adds a row → stale device pushes without another pull`.
- **Verification limit:** The delete eligibility is deterministic in source. End-to-end proof should use a mocked backend or disposable accounts because the final action is intentionally destructive.

### F-057 — Two overlapping pushes can let the older push delete a session already inserted by the newer push

- **Severity:** High (same-device sync races can remove newer local work from the cloud immediately after it was uploaded).
- **Status:** Source-confirmed from push scheduling and generation semantics; this path is mock-reproducible without touching a real account.
- **Affected code:**
  - `mobile/src/supabase/useCloudSync.ts:69-85` debounces pending timers but has no push-in-flight mutex/sequence. Once one `pushState()` call has started, a later user-state change can schedule and start another push while the first awaits network work.
  - `mobile/src/supabase/sync.ts:48-53,97-100` snapshots `generation` at push start, but `generation` changes only when a pull begins.
  - `mobile/src/supabase/sync.ts:128-143` therefore lets two overlapping pushes from the same pull generation both pass the destructive delete guard even if they carry different session snapshots.
- **Deterministic repro:** After one verified pull, start Push 1 with sessions `[A]` and delay its session upsert. While it is still in flight, local state becomes `[A,B]`; let the later debounce start Push 2. Allow Push 2 to finish first, inserting B and reconciling cloud to `[A,B]`. Resume Push 1. Both calls captured the same pull generation, so Push 1 can still reconcile from its older `[A]` snapshot and delete B.
- **Why it fails:** The generation token only orders pushes relative to pulls. It does not order one push relative to another, while the hook prevents overlapping timers but not overlapping asynchronous requests.
- **User impact:** A newly created rep can successfully upload and then be removed by an older request from the same device. Other devices subsequently see incomplete history; if the originating local cache is lost before another push, the cloud copy stays gone.
- **Not F-056/F-024/F-050:** F-056 requires another device advancing the cloud between pulls. F-057 is a same-device request-order race. F-024 concerns resurrection after remote deletion, and F-050 concerns stale authorization across sign-out/re-login.
- **Why current tests miss it:** The existing race test in `mobile/tests/cloudSync.test.ts:352-360` explicitly inserts a newer **pull** while a push is in flight. `mobile/tests/cloudSyncHook.test.ts:21-23` only checks that debounced pushes pause during foreground reconciliation. There is no `Push 1 → Push 2 completes → Push 1 resumes` case.
- **Verification limit:** The concurrency path is deterministic from source and can be proven with the existing mocked Supabase test harness; no live-account mutation is necessary.

### F-058 — Legacy ownerless account caches can be merged into the wrong account after upgrading

- **Severity:** High (data from one historical signed-in account can cross into another account after an app upgrade).
- **Status:** Source-confirmed from the current storage reader plus repository history immediately before ownership tagging was added.
- **Affected code:**
  - `mobile/src/storage/index.ts:5-16,54-65` still uses storage version `1`, makes `ownerId` optional, and converts a missing owner field to `null`.
  - `mobile/src/supabase/sync.ts:160-165` interprets any falsey `localOwnerId` as `sameOwner: true`, i.e. safe local-only data to merge into the current account.
  - `mobile/src/app/AppRoot.tsx:479-503` merges and pushes that state when `sameOwner` is true.
  - Repository history verifies reachability: immediately before commit `2e29b5b` (`fix(sync): scope local cache to signed-in account (TEM-243)`), `mobile/src/storage/index.ts` used the same storage version `1` but serialized only `{ version, state }`; the pre-change `AppRoot.tsx` autosaved signed-in account state without ownership metadata and deliberately preserved local state on sign-out.
- **Deterministic repro:** Use an account-enabled build immediately before `2e29b5b`, sign into account A, sync A's data, sign out, and leave that v1 cache on disk. Upgrade directly to this baseline. The current reader sees no `ownerId` and returns `null`. Sign into account B. `fetchAccountReconciliation(null)` treats the legacy A cache as safe local-only state, merges it into B, then saves/pushes the merged result under B.
- **Why it fails:** Ownership tagging changed the meaning of the existing v1 storage shape without a version migration or separate “unknown legacy ownership” state. `null` now conflates genuinely never-linked local data with account-linked caches produced by older builds.
- **User impact:** Historical reps, reflections, preferences, categories, shutdown state, and other A data can be silently copied into B after an ordinary upgrade/sign-in sequence.
- **Not F-047/F-036:** F-047 concerns the **current** owner tag remaining A after sign-out and misclassifying work created afterward. F-036 concerns a failed different-account reconciliation window. F-058 specifically requires a pre-ownership v1 cache whose missing owner metadata is reinterpreted by the newer build.
- **Why current tests miss it:** Current tests legitimately use `ownerId: null` to represent never-linked local state. There is no migration test that feeds the current reader a v1 cache produced by an older account-enabled build and then signs into a different account.
- **Verification limit:** Current source plus `git show 2e29b5b^` make the upgrade path deterministic. A full installed-build replay would require a historical binary/cache and disposable accounts.

### F-059 — Renaming the category selected in an in-progress Plan Session silently clears that draft’s category

- **Severity:** Low-Medium (a normal “manage categories” detour can silently change what the user is about to start or schedule).
- **Status:** Source-confirmed from the Plan Session draft handoff, rename path, and return-time category validation.
- **Affected code:**
  - `mobile/src/screens/PlanSessionScreen.tsx:188-199` stores the selected category by mutable **name** and derives `activeSelectedCategory` only while that exact name still exists in the current category list.
  - `mobile/src/screens/PlanSessionScreen.tsx:683-689` passes that name into the parent when the user taps Manage.
  - `mobile/src/app/AppRoot.tsx:1064-1077` preserves the Plan draft, including only the category name string, before navigating to Category Management.
  - `mobile/src/screens/CategoryManagementScreen.tsx:137-148` renames the category record in place by stable ID, replacing its old display name.
  - `mobile/src/app/AppRoot.tsx:1215-1224` returns to Plan Session without translating the saved draft category to the renamed record; the restored `initialCategory` is therefore the dead old name.
  - `mobile/src/screens/PlanSessionScreen.tsx:192-199,362-370` then resolves that stale name to `null`, so starting/logging the rep omits the category. `:246-255` likewise omits it from a newly created scheduled rep.
- **Deterministic repro:** In Plan Session, choose category `Work`, enter a goal, then tap Manage categories. Rename the same category record from `Work` to `Client Work` and go Back. The preserved plan still carries `category: 'Work'`; because only `Client Work` now exists, the category picker returns with no active selection. Start the rep or make a schedule without noticing and it is saved without the intended category.
- **Why it fails:** The draft uses a mutable display name as its temporary foreign key even though Category Management edits the underlying record by stable ID. No rename mapping is carried back to the draft.
- **User impact:** The exact category a user was managing can disappear from the in-progress plan immediately after a rename, affecting the rep they start and category analytics downstream.
- **Not F-017:** F-017 is a **persisted scheduled rep** retaining an old category name after a later rename and creating future orphaned sessions. F-059 is an ephemeral but user-visible Plan Session draft losing its current selection during the built-in Manage → Rename → Back flow, before any schedule or session exists.
- **Why current tests miss it:** Category tests cover rename validation and orphan fallback, while Plan tests cover draft restoration and category selection separately. No integration test carries a selected category through Plan → Category Management rename → Plan and asserts the same stable category remains selected under its new name.
- **Verification limit:** The name mismatch and null fallback are deterministic in source. A UI replay would demonstrate the visible deselection but is not required to establish the data path.

### F-060 — Level-up celebration replays its whole timeline (sound, haptics, animation) if `soundEnabled` changes while it is on screen

- **Severity:** Medium (visible glitch/UX regression; can also delay the celebration's auto-dismiss).
- **Status:** Confirmed by direct source inspection of the effect body and dependency array; no app changes made.
- **Affected code:** `mobile/src/shared/components/LevelUpCelebration.tsx:222-274` (effect body and dependency array).
- **Deterministic repro:** While `LevelUpCelebration` is visible (`visible === true`), cause `userState.preferences.soundEnabled` to change value — for example a background Supabase preferences merge landing mid-celebration, per this app's real-account sync design. Because `soundEnabled` is in the effect's dependency array (`[visible, reduceMotion, onDone, soundEnabled, fade, ...]`) and the effect body has no "already fired" guard, the entire block re-executes: `fireHaptic('complete')` fires again, `playSound('levelUp', soundEnabled)` replays the chime, every `withTiming`/`withSpring` shared value resets to its start, and the `doneTimer` auto-dismiss timeout restarts from t=0.
- **Why it fails:** This is a regression against the codebase's own established safe pattern for this exact shape. `mobile/src/screens/TimerScreen.tsx:730-736` has the same "preference-in-deps, plays a sound" structure, but guards the body with `!targetReached` so a `soundEnabled`-driven re-run is a no-op after the sound already played once. `LevelUpCelebration`'s new effect (added in commit `d2b17b4`) has no equivalent guard.
- **User impact:** The celebration can visibly snap back to its opening frame and replay haptics/sound/timeline mid-display, and its dismissal is pushed out further each time this happens.
- **Why current tests miss it:** This repo's test suite is pure-logic (no React render harness); there is no test that mounts a celebration component and exercises effect re-runs across a prop change while `visible` stays `true`, so a dependency-array defect like this is invisible to the current test approach.
- **Verification limit:** Deterministic from source. A live render/replay would only additionally prove the exact visible glitch timing.

### F-061 — Preference change-detection ignores `trainingTime`, so a future training-time editor would silently fail to reschedule reminders

- **Severity:** Low (currently dormant/unreachable — no UI path sets `trainingTime` through `handleUpdatePreferences` today — but the code already threads `trainingTime` everywhere else as if it were a first-class editable preference).
- **Status:** Confirmed by source inspection; not currently exploitable through any existing UI.
- **Affected code:** `mobile/src/app/AppRoot.tsx:918-923` (`trainingDaysChanged`/`notificationSettingsChanged` computation feeding `scheduleRepReminders` at `937-941`).
- **Deterministic condition:** `notificationSettingsChanged` is derived from `enabledChanged || scheduledRepsChanged || trainingDaysChanged`; it never inspects `trainingTime`, even though `trainingTime` is one of the values threaded into `scheduleRepReminders` whenever a rebuild does happen. `trainingTime` is currently set exactly once, in `OnboardingScreen.tsx`'s `onComplete` via a separate `setUserState` call that bypasses `handleUpdatePreferences` entirely, so today no code path can trigger this gap.
- **Why it fails:** The change-detection gate was written to cover the preference fields that existing UI can edit, but `trainingTime` was never added to it even though the scheduler already treats it as a rebuild input. This is a distinct trigger surface from F-006 (which is about session-driven `trainedRange` progression never forcing a rebuild) — F-061 is about an editable-preference change simply not being checked at all.
- **User impact:** None today. The moment a Settings (or onboarding-redo) UI is added to let a user change their training time after onboarding — a natural, small follow-up feature — edits made through `handleUpdatePreferences` will silently fail to reschedule already-materialized reminders, with no error surfaced.
- **Why current tests miss it:** No existing test calls `handleUpdatePreferences` with a changed `trainingTime` and asserts a rebuild, because no production caller does that today either.
- **Verification limit:** Deterministic from source; there is nothing to reproduce at runtime until a training-time editing UI exists.

### F-062 — Onboarding collects a training-frequency count but never sets `trainingDays`, so daily reminders silently schedule for all 7 days regardless of the chosen cadence

- **Severity:** Medium (product-intent contradiction: onboarding promises a chosen training rhythm, reminders ignore it).
- **Status:** Confirmed by source inspection of the onboarding completion handler and the notification scheduler's fallback; no app changes made.
- **Affected code:**
  - `mobile/src/screens/OnboardingScreen.tsx:494-525` (Step 3 "Rhythm" collects `trainingFrequency` via `FrequencySlider` and `trainingTime` via `TrainingTimeSlider`; no day-of-week picker exists anywhere in onboarding).
  - `mobile/src/app/AppRoot.tsx:1042-1055` (`onComplete` persists `trainingFrequency`, `trainingTime`, `focusGoal`, etc., into `preferences` but never sets `trainingDays`).
  - `mobile/src/shared/lib/notifications.ts:48-52` (`normalizeTrainingDays()`/equivalent treats unset `trainingDays` as "every day").
- **Deterministic repro:** Complete onboarding picking "3x a week" on the frequency slider and a training time. `preferences.trainingFrequency = 3`, `preferences.trainingTime` is set, `preferences.trainingDays` is absent. Grant notification permission on the first qualifying rep. `scheduleDailyReminders(...)` is called with `trainingDays = undefined`, which schedules the morning/afternoon/evening nudge family for all 7 weekdays instead of the ~3 the user configured in onboarding.
- **Why it fails:** `trainingFrequency` (a count, feeding analytics/consistency targets) and `trainingDays` (specific weekdays, feeding the actual notification schedule) are two independent preference fields. Onboarding only ever writes the first.
- **User impact:** Users who deliberately choose a lighter training cadence during onboarding get daily reminders every single day — a direct contradiction of what onboarding's Rhythm step promised.
- **Why current tests miss it:** No test in `mobile/tests/authOnboardingRegression.test.ts` or `mobile/tests/notifications.test.ts` asserts a relationship between onboarding's `trainingFrequency` output and the `trainingDays` argument passed to `scheduleDailyReminders`/`scheduleRepReminders`; no test exercises the onboarding→AppRoot→notifications pipeline end-to-end.
- **Verification limit:** Deterministic from source; a device replay would only additionally prove the delivered daily cadence.

### F-063 — "Reset training history" leaves stale trained-range text in already-scheduled notifications and can permanently disable the first-rep notification primer

- **Severity:** Medium (notification copy drifts from actual state; a user can permanently lose their one path to the notification opt-in prompt).
- **Status:** Confirmed by source inspection of the reset handler versus the preference-rebuild and first-rep-bootstrap gates; no app changes made.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:978-985` (`handleClearData`, wired to Settings' "Reset training history" action) only resets `sessions`, `activeChallenges`, `completedChallenges`.
  - `mobile/src/shared/lib/notifications.ts:55-60,88-112` (`DAILY_NUDGES` morning body bakes `` `Your trained range is ${trainedRange}m...` `` in at schedule time, not recomputed at fire time).
  - `mobile/src/app/AppRoot.tsx:712-718,729,824-838` (`hasFirstRealReturn` gate that permanently disables the first-qualifying-rep notification bootstrap once it has fired once).
- **Deterministic repro A (stale copy):** Train enough reps to raise the stamina level (e.g. 45m trained range) with notifications enabled, so the morning nudge is scheduled with body text baked from that target. Reset training history via Settings. `sessions` is wiped to `[]` (a fresh calculation would now be Level 1 / 15m), but nothing calls `scheduleDailyReminders` with the new lower `trainedRange`, so the previously scheduled OS notification still reads the stale higher value next time it fires.
- **Deterministic repro B (primer disabled forever):** Complete a first qualifying rep so `preferences.hasFirstRealReturn` becomes `true`. Later reset training history — `handleClearData` does not clear `hasFirstRealReturn`. Do a brand-new "first" rep post-reset: the guard `!userState.preferences?.hasFirstRealReturn` never becomes true again even though `sessions` is now empty, so a user who reset before ever granting notification permission can never be re-offered the primer through this path again.
- **Why it fails:** The reset path treats notification scheduling and the first-rep bootstrap gate as untouched by a full training-history wipe, when both are derived from session history that the reset explicitly discards.
- **User impact:** Notification copy silently drifts from the user's actual (reset) trained range, and a user who reset before enabling notifications loses the one mechanism designed to prompt them again. Distinct from F-011, which is specifically about `cancelAllReminders()` missing from account deletion, not the separate reset-training-history action.
- **Why current tests miss it:** No test calls the `handleClearData` logic and asserts on notification rescheduling or on `hasFirstRealReturn` being reset; `notifications.test.ts` only tests notification-building functions in isolation, not their interaction with the reset/clear-data flow.
- **Verification limit:** Deterministic from source; a device replay would only additionally prove the exact delivered stale notification text.

### F-064 — Deleting a category then reusing its name silently reattributes the deleted category's historical reps to the new, unrelated category

- **Severity:** Medium (silent analytics corruption; contradicts the deletion-safety message shown to the user).
- **Status:** Confirmed by source inspection of the name-matching resolution path versus the tombstone-filtering validator; no app changes made.
- **Affected code:**
  - `mobile/src/shared/lib/categories.ts:87-101` (`validateCategoryName` — checks for duplicates only against the list it's given).
  - `mobile/src/shared/lib/categories.ts:104-110` (`resolveSessionCategoryLabel`/name-based session-to-category matching — matches by **name string only**, never by stable id).
  - `mobile/src/shared/lib/categories.ts:24-31` (`ensureRepCategories` filters out `deletedAt` tombstones before returning the active list).
  - `mobile/src/screens/CategoryManagementScreen.tsx:141,171` (`commitRename`/`addCategory` call `validateCategoryName` against a `draft` that is initialized from the already-filtered active `categories` prop).
  - `mobile/src/app/AppRoot.tsx:1217-1218` (`categories={ensureRepCategories(userState)}` confirms only active categories ever reach the validator).
- **Deterministic repro:** Log several reps tagged to category "Work". Delete "Work" (Settings → Rep categories → delete) — the app's own confirmation explicitly states reps tagged to it "stay in your log as Uncategorised", and they do, momentarily. Create a new category also named "Work" (or rename any other category to "Work"). `validateCategoryName('Work', draft)` returns no duplicate because `draft` excludes the tombstoned record. All the old reps that were showing as Uncategorised now resolve to the new "Work" category (different id, different color) — Log, Analytics category breakdown, and per-category return-rate stats silently include the old, unrelated reps as if they always belonged to the new category.
- **Why it fails:** Categories are matched to sessions purely by `name` string, never by stable `id`. Soft-deleting a category keeps its record (with its original name) as a tombstone, but the create/rename duplicate-check only ever sees the active (non-tombstoned) list, so a name can be "revived" by an unrelated new category without any collision warning.
- **User impact:** No warning or data-loss dialog appears — unlike deletion, which explicitly documents the Uncategorised fallback — yet the actual resulting behavior (silent reattribution to a new, unrelated category) directly contradicts that documented safety message.
- **Why current tests miss it:** `mobile/tests/categories.test.ts` covers rename-duplicate-detection only against currently-active categories and covers orphan-to-Uncategorised fallback separately, but has no test that tombstones a category and then re-creates/renames another one to the same name, so the "revival by name collision" path is entirely unexercised.
- **Verification limit:** Deterministic from source; a UI replay would only additionally demonstrate the visible Log/Analytics reattribution.

### F-065 — Focus Tank recovery rows overstate restored points when the 30% recovery cap actually binds, disagreeing with the header total

- **Severity:** Medium (breakdown transparency contradicts the app's own advertised 30% cap copy; three different numbers can appear for what should be one reconciled ledger).
- **Status:** Confirmed by source inspection of the row-building versus aggregate-capping formulas; no app changes made.
- **Affected code:**
  - `mobile/src/shared/lib/load.ts:84-96` (`calculateNetLoad`'s `cappedRecovery = Math.max(recoveryLoad, -positiveLoad * 0.3)`, applied only at the aggregate/`usedPoints` level).
  - `mobile/src/shared/lib/focusTankBreakdown.ts:56-90` (`buildBreakdownRows`'s Recovery row renders `restoredPoints` from the raw, uncapped `calculateSessionLoad(session)` — never applies the 30% cap).
  - Surfaced in `mobile/src/shared/components/FocusTankSheet.tsx:79-104` (both the live "Today's Focus Load" sheet and the historical day sheet).
  - `mobile/src/shared/components/FocusTankInfoModal.tsx:110` explicitly advertises "Recovery can restore up to 30% of today's spent points" — the row display does not honor that same statement it makes.
- **Deterministic repro:** One Deep/Intense rep, 240 min, no rating → `calculateSessionLoad` = 360 (positiveLoad). One Recovery session, 180 min → raw `recoveryLoad` = -135. `calculateNetLoad`: `cappedRecovery = max(-135, -360*0.3=-108) = -108`, so aggregate `usedPoints` = 360 - 108 = 252. Opening the Focus Tank sheet the same day shows a row reading "Recovery · -135 pts restored" — 27 points more credit than the header total (`{usedPoints}/{capacityPoints}` = 252/…) actually reflects. A user manually summing the visible rows (360 - 135 = 225) gets a third number that matches neither the capped 252 header total nor any other displayed figure.
- **Why it fails:** The 30% cap is applied only in the aggregate math (`calculateNetLoad`) and is never propagated into the per-row rendering formula (`buildBreakdownRows` uses the raw, uncapped `calculateSessionLoad` for Recovery rows). The filtering (which sessions count) is correct and consistent between row-building and aggregate — the cap itself is simply missing from one of the two paths.
- **Why current tests miss it:** `mobile/tests/focusTankBreakdown.test.ts`'s `'recovery'` case uses a 12-minute Recovery session against reps totaling far more positive load than the 30%-of-positive-load cap could ever bind on, so raw and capped recovery values coincide and the test cannot detect the divergence. No test constructs a Recovery session large enough (or positive load small enough) to make the cap actually clamp `recoveryLoad`.
- **User impact:** Users doing a long Recovery reset after a lighter work day (or several stacked Recovery sessions) can see a Focus Tank breakdown whose displayed recovery credit doesn't add up to the header's used/remaining numbers, undermining the "how is this calculated" transparency the sheet exists to provide.
- **Not F-022:** F-022 is about `RecoveryScreen`'s pre-start preview using raw (unfiltered) session load instead of countable-only load, producing a cap message inconsistent with the real `calculateDailyLoad`. F-065 is a different mechanism in a different component (the already-committed history breakdown, not the pre-start preview): filtering is correct in both paths here, but the cap itself is applied in the aggregate and silently dropped when rendering the individual row — a distinct missing-cap-propagation root cause, not a filtering mismatch.
- **Verification limit:** Deterministic from source; a UI replay would only additionally demonstrate the visible mismatched numbers in the sheet.

### F-066 — Editing a rep's actual duration in Log desyncs its `pauses` array, producing a session with impossible urge timing

- **Severity:** Medium (permanently corrupted, self-contradictory history entry; status pill can visually disagree with the same rep's own Timeline).
- **Status:** Confirmed by source inspection of `applyRepEdits` versus the urge/timeline rendering path; no app changes made.
- **Affected code:**
  - `mobile/src/shared/lib/repEditor.ts:29-42` (`applyRepEdits` recomputes `durationSeconds`/`endTime` correctly but copies `session.pauses` unchanged via plain object spread — no field is touched or validated against the new duration).
  - `mobile/src/screens/LogScreen.tsx:284-300` (`saveEdit`, re-renders the edited session in place via `setSelected(updated)`).
  - `mobile/src/shared/components/RepTimeline.tsx:24-28,171` (`elapsedSecondsOf`/dot placement clamps to `Math.min(100, ...)`, visually collapsing an out-of-range urge onto "End" instead of surfacing the inconsistency).
  - `mobile/src/shared/lib/trainingMetrics.ts:105-130` (`getRepStatus` ignores `pauses` entirely once `outcome` is already set, so the status pill doesn't reflect the corrupted timing either).
- **Deterministic repro:** Take a saved rep with `durationSeconds = 1800` (30 min) that includes an urge `PauseBlock` with `pausedAtElapsedSeconds: 1500` and `returnedToFocusAtElapsedSeconds: 1550`. In Log, open Edit, set Actual time to 5 minutes, keep outcome `completed`, Save. `applyRepEdits` recomputes `durationSeconds` (300) and `endTime` correctly, but leaves `pauses` untouched. The saved session now claims a 5-minute rep that "ended" before its own recorded urge (1500s) even started. Reopening the same rep's Timeline immediately shows the urge dot clamped to the right edge with a "Returned · 50s" label collapsed onto "End", while the status pill still reads "Completed rep" since `getRepStatus` never inspects `pauses`.
- **Why it fails:** `applyRepEdits` correctly maintains the `endTime = startTime + durationSeconds*1000` invariant (the same invariant F-045 flags as missing on the Rate-screen edit path), but has no equivalent invariant for `pauses`/urge timestamps, which can now exceed the edited session's own new bounds.
- **Not F-045/F-046:** F-045 is `RateSessionScreen`'s actual-duration edit leaving `endTime` inconsistent with `durationSeconds` — here `repEditor.ts` gets that specific invariant right; the bug is the un-touched `pauses` array becoming inconsistent with the now-correct `endTime`/`durationSeconds`. F-046 is about fabricated urge timestamps during stale-recovery recall, not a post-save edit of an ordinary rep's duration.
- **User impact:** A user shortening or lengthening actual time on a rep that already had urges gets a permanently corrupted, self-contradictory history entry — urges appear to fire after the rep "ended," and the rep's headline status can visually disagree with what its own Timeline shows for the same urge.
- **Why current tests miss it:** `mobile/tests/repEditor.test.ts:7-18` uses a fixture with no `pauses` field at all and only asserts `durationSeconds`/`endTime`/`targetDurationMinutes`/`outcome`/`updatedAt`. No test exercises `applyRepEdits` on a session that already has urge/pause data.
- **Verification limit:** Deterministic from source; a UI replay would only additionally demonstrate the visible clamped-dot/contradictory-pill presentation.

### F-067 — Cold-resuming into a stale urge surf replays the "surf complete" haptic on mount with no corresponding live event

- **Severity:** Medium (spurious sensory cue on cold-resume; compounds the already-known cold-resume urge-surf reliability gaps).
- **Status:** Confirmed by source inspection of the mount-time effect and its dependency handling; no app changes made.
- **Affected code:**
  - `mobile/src/screens/TimerScreen.tsx:180-185` (initial `urgeLeft` computed via `Math.max(0, 30 - elapsedSinceOpen)` on cold-resume into `resumeState.repState === 'urge'`).
  - `mobile/src/screens/TimerScreen.tsx:667-669` (`useEffect(() => { if (state === 'urge' && urgeLeft === 0) fireHaptic('surfComplete'); }, [state, urgeLeft])`).
- **Deterministic repro:** Start a rep, tap "I want to escape" to begin an urge surf, force-quit the app, wait more than 30 seconds, relaunch. `urgeLeft` is seeded at `0` on the very first render since the 30s countdown window has already elapsed. React does not skip an effect on initial mount just because a value "hasn't changed" from a prior render — it only skips on unchanged deps across re-renders — so the effect fires unconditionally on mount. The device buzzes the surf-complete haptic pattern and the UI simultaneously shows "Return moment," implying the surf "just" completed, when completion actually happened at an arbitrary point while the app was closed.
- **Why it fails:** The effect has no "already fired" / already-live guard analogous to the one that prevents F-040's `targetReached` sound/haptic from replaying on cold-resume (that path is guarded by a `targetReached` ref/state check) — this urge-surf-exhausted effect lacks the equivalent guard.
- **Not F-040:** F-040 is the `elapsed >= target` "complete" sound/haptic replaying on cold-resume via a different effect and a different moment (`complete`, not `surfComplete`).
- **User impact:** A haptic fires with no corresponding live event the user experienced; combined with F-037 (Live Activity showing running instead of paused/urge on cold-resume) and F-043 (lost escape-route category on force-quit), a cold-resumed urge surf is broadly unreliable, and this adds a spurious sensory cue on top.
- **Why current tests miss it:** No test in `mobile/tests/` mounts `TimerScreen` with a resumed `'urge'` state and an elapsed pause ≥30s and asserts on haptic calls; existing active-rep persistence tests cover state/category restoration only, not haptic side effects of that restoration.
- **Verification limit:** Deterministic from source; a device replay would only additionally confirm the exact felt haptic timing.

### F-068 — Modal-based sheets on any pager tab escape the tab-switch containment and float over the newly active tab (iOS)

- **Severity:** Medium-High (a background/stale tab's sheet can remain fully visible and interactive over a different tab the user just switched to, showing that tab's wrong data).
- **Status:** Confirmed by source inspection of the native-Modal-based sheet versus the pager's tab-containment mechanism; no app changes made.
- **Affected code:**
  - `mobile/src/shared/components/DraggableSheet.tsx:185-189` — on iOS (or when `presentInModal`), the sheet renders inside a native `<Modal transparent visible animationType="none" presentationStyle="overFullScreen">`, which portals above the entire RN view hierarchy independent of any parent `pointerEvents`/transform.
  - `mobile/src/app/AppRoot.tsx:1463-1478` hides inactive pager tabs only via `pointerEvents: 'none'` on a translated `View` — this only blocks touches on the underlying screen; it does nothing to a `Modal`, which isn't inside that transformed subtree in the native layer.
  - `mobile/src/screens/AnalyticsScreen.tsx:300-301,305,540-566` (`levelSheetOpen`, `focusTankSheetOpen`, `tankDayKey`/Achievement Detail sheet) and `mobile/src/screens/DashboardScreen.tsx:259-260,622-629` (`showLevelSheet`, `showFocusTankSheet`) each drive a `DraggableSheet`-based modal from local state that is never tied to `screen`/tab-active status, and nothing closes it on a tab switch.
- **Deterministic repro:** On iOS, go to the Profile ("You") tab, tap a training badge to open the Achievement Detail sheet. Without closing it, switch to the Dashboard tab (tab bar tap or pager swipe). The pager visually shows Dashboard underneath and the tab bar's active indicator now highlights Dashboard, but the Achievement Detail modal remains fully visible and interactive on top, still showing the Profile tab's data. The same reproduces with the Focus Tank sheet and Level Progression sheet from either Dashboard or Analytics.
- **Why it fails:** Sheet visibility state lives per-screen-component and is decoupled from which tab is "active" in the pager; the pager's containment mechanism (`pointerEvents: 'none'` + transform) has no effect on a native `Modal`, so an open sheet is not dismissed or hidden by a tab change.
- **Not F-020/F-036/F-030:** F-020 is stale non-modal detail state revealed only on *return* to a tab after an account swap. F-036 is z-index ordering *within* one already-open sheet stack. F-030 is the password-reset deep link forcing a screen switch. F-068 is a still-open modal surviving a tab switch and misrepresenting the currently active tab — it also demonstrates a tab-bar/mounted-screen desync: the active-tab indicator and the actually-visible content disagree.
- **Additional instance of F-020's root cause:** `AnalyticsScreen.tsx:281,305,520-526`'s `selectedAchievement` is set once by object reference at tap time and never re-derived from the current `achievements` array. Since Analytics (Profile tab) stays mounted across account replacement exactly like Log in F-020, a sheet opened for account A's achievement (especially if left open via the F-068 modal-escape mechanism above) can still render account A's frozen unlock status/date after an authoritative account swap — confirming F-020's mechanism also affects Analytics, not only Log.
- **User impact:** A user can be shown a modal from a tab they've already left, displaying data from the wrong tab/account context, and can interact with stale controls while the tab bar claims a different tab is active.
- **Why current tests miss it:** This repo's test suite is pure-logic (no React render harness) and cannot observe native `Modal` layering or pager-transform interaction; no existing browser/Playwright coverage drives a tab switch while a sheet is open.
- **Verification limit:** Deterministic from source (native `Modal` semantics are well-defined); a device/simulator replay would additionally confirm the exact visible overlap.

### F-069 — Rep-complete celebration replays its entrance animation and double-fires haptics/restarts auto-dismiss for every Reduce Motion user

- **Severity:** High (deterministic on every celebration for any user with Reduce Motion enabled, not a rare race; extends the celebration's lifetime and can double-fire a haptic).
- **Status:** Confirmed by source inspection of the effect dependency array versus the async reduce-motion detection hook; no app changes made.
- **Affected code:**
  - `mobile/src/shared/components/RepCompleteCelebration.tsx:139,153-200` (main effect and its dependency array, line 200).
  - `mobile/src/shared/lib/motion.ts:37-56` (`useReducedMotionPreference` always initializes `useState(false)` and only learns the true OS value asynchronously via `AccessibilityInfo.isReduceMotionEnabled().then(...)` after mount).
- **Deterministic repro:** For any user who has Reduce Motion enabled in OS settings, complete a rep. The component mounts with `reduceMotion === false` (the hook's initial state), so the effect runs the full animation branch and schedules `setTimeout(onDismiss, autoDismissMs)`. Shortly after, the async check resolves `true`, `reduceMotion` flips, and because it's in the effect's dependency array the effect tears down and re-runs: it resets all shared values and re-plays the "reduced" branch, and critically clears and restarts the dismiss timer (a fresh `setTimeout(onDismiss, autoDismissMs)`) and re-arms the `hasNewLevelSegment` haptic timeout a second time, so `fireHaptic('return')` can fire twice for one celebration.
- **Why it fails:** Same class of bug as F-060 (a preference/state value sits in a side-effect's dependency array with no guard against re-firing), but on a different, previously-uncovered component, triggered by the async-resolve-after-mount pattern of `useReducedMotionPreference` rather than a live settings toggle mid-session.
- **User impact:** Every Reduce-Motion user's rep-complete celebration visibly restarts mid-display, its dismissal is pushed out further, and a haptic can fire twice for a single event.
- **Why current tests miss it:** No React render harness exists in this repo's test suite; there's no way to assert on effect re-runs or timer resets, and `useReducedMotionPreference`'s async-then-flip shape isn't exercised anywhere.
- **Verification limit:** Deterministic from source; a device replay with Reduce Motion enabled would additionally confirm the exact visible/haptic double-fire.

### F-070 — Notification primer has the identical async Reduce-Motion replay defect (visible "double entrance" flash)

- **Severity:** Medium (same root cause as F-069, milder symptom since there's no auto-dismiss timer to restart).
- **Status:** Confirmed by source inspection; no app changes made.
- **Affected code:** `mobile/src/shared/components/NotificationPrimer.tsx:43,49-68` (dependency array line 68).
- **Deterministic repro:** For a Reduce-Motion user, trigger the notification primer. It mounts with `reduceMotion=false`, plays the full entrance (`fade`, `scale`, `lineA`, `lineB` staggered), then the async permission/motion check flips `reduceMotion` to `true` and the effect re-runs, snapping/replaying the entrance from scratch — a visible double-entrance flash.
- **Why it fails:** Identical root cause to F-069 — same hook (`useReducedMotionPreference`), same effect shape, same fix needed (guard the reduce-motion-driven reset so a later flip to `true` after the animation has already started doesn't restart it).
- **User impact:** A visible double-entrance flash on the notification primer for Reduce-Motion users.
- **Why current tests miss it:** No React render harness in this repo's test suite.
- **Verification limit:** Deterministic from source; a device replay with Reduce Motion enabled would confirm the visible flash.

### F-071 — The "first rep complete" notification primer can be silently dropped or badly mistimed if the permission check resolves after the celebration has already dismissed

- **Severity:** Medium (the notification opt-in prompt can attach itself to the wrong rep, or wait indefinitely for a later unrelated one — this is the user's very first cold `expo-notifications` import, the slowest possible case).
- **Status:** Confirmed by source inspection of the fire-and-forget trigger versus the single-read consumption point; no app changes made.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:824-838` (`checkNotificationPermissionGranted().then(...)` fired-and-forgotten inside `handleFinishRep`, in parallel with `setCelebration(...)` at line 807).
  - `mobile/src/app/AppRoot.tsx:1445-1448` (`notifPrimerPendingRef.current` is read exactly once, inside `handleCelebrationDismiss`, when the rep/challenge celebration finishes).
  - `mobile/src/shared/lib/notifications.ts:9-19,230-240` (`getNotifs()` does a lazy dynamic `import('expo-notifications')` with no preload; `checkNotificationPermissionGranted` awaits that import plus `getPermissionsAsync()`).
- **Deterministic repro:** On the user's first-ever qualifying rep (`isFirstQualifyingRep`), this is guaranteed to be the very first dynamic import of `expo-notifications` in the app session — no warm cache. On a slower device/cold JS bundle load this can plausibly take longer than the celebration's display window (`autoDismissMs` defaults to 3200ms, or 4200ms with a personal best). If `setNotifPrimerPending(true)` lands after `handleCelebrationDismiss` has already run and taken another branch, the primer is not shown at that moment — the flag sits in state until the next unrelated rep's celebration dismisses, at which point the primer pops up bearing the hardcoded copy "FIRST REP COMPLETE" attached to a rep that isn't actually the first one.
- **Why it fails:** The permission check and the celebration-dismiss consumption are two independent async/event flows with no ordering guarantee between them, and the pending flag has no expiry or re-validation against which rep triggered it.
- **User impact:** The primer can be misleadingly attached to the wrong rep, or in principle never surface if no later celebration ever dismisses before some other state change clears it.
- **Why current tests miss it:** No test file references `notifPrimerPending`, `NotificationPrimer`, or `checkNotificationPermissionGranted`; the repo's pure-logic test runner has no way to model a `setState` racing a component's own auto-dismiss timer.
- **Verification limit:** Deterministic race from source; a device replay on a slow/cold-start device would additionally confirm the exact mistimed primer.
- **Latent footgun (not itself a bug today):** the `if (notifPrimerPendingRef.current) {...} else if (levelUp) {...}` branch order in `handleCelebrationDismiss` means a simultaneous first-qualifying-rep + level-up could starve the level-up celebration entirely — but this cannot currently happen because leveling up from Level 1 requires `completionsRequired: 2` (`mobile/src/shared/lib/stamina.ts:12`), so a level-up cannot occur on a user's first-ever qualifying rep. Worth revisiting only if that threshold is ever dropped to 1.

### F-072 — Launch splash can hang indefinitely for any Reduce Motion user (async reduce-motion flip cancels the intro-done timer and never reschedules it)

- **Severity:** High (the app's own launch screen can appear to freeze/never proceed to the dashboard for a user with an OS accessibility setting enabled).
- **Status:** Confirmed by direct source inspection of the effect teardown/re-run sequence; no app changes made.
- **Affected code:** `mobile/src/shared/components/LaunchIntro.tsx:29-54` (entrance effect at 29-47, dependent completion-gate effect at 49-54).
- **Deterministic repro:** On a device with OS Reduce Motion enabled, launch Tempo. `LaunchIntro` mounts with `reduceMotion === false` (the hook's initial synchronous state before the async OS check resolves), so the entrance effect runs, starts the logo/text reveal animation, and schedules `setTimeout(() => setIntroDone(true), INTRO_TOTAL_DURATION)`. Shortly after, `AccessibilityInfo.isReduceMotionEnabled()` resolves `true`, `reduceMotion` flips, and because it's the effect's only dependency the effect tears down (clearing the pending timeout via cleanup) and re-runs — but the re-run hits `if (reduceMotion) return;` before it reaches the `setTimeout` line, so no replacement timer is ever scheduled. `introDone` therefore never becomes `true`, the completion-gate effect (`if (!ready || !introDone) return;`) never fires `onFadeOutComplete`, and the launch/splash screen hangs indefinitely.
- **Why it fails:** The early-return guard for the reduced-motion branch assumes it is only ever reached on the very first (already-reduced) run; it does not account for a mid-flight async flip arriving after the full-motion branch already scheduled work, and provides no equivalent completion path for that case.
- **User impact:** Any user with Reduce Motion enabled (a real, non-rare OS accessibility setting) can be stuck on Tempo's launch screen indefinitely.
- **Not the same bug as F-069/F-070:** those replay/restart a still-functioning celebration/primer; this is the more severe failure mode of the same architectural pattern — a hang, not a replay, because the reduced-motion branch has no timer of its own to reach completion.
- **Why current tests miss it:** No React render harness in this repo's test suite; nothing exercises the async-flip timing against this timer cancellation.
- **Verification limit:** Deterministic from source; a device replay with Reduce Motion enabled would additionally confirm the exact hang.

### F-073 — Chart entrance animations restart (visible snap/flash) when Reduce Motion resolves, across every dashboard/stats chart

- **Severity:** Medium (hits every chart built on the shared entrance hook — donut charts, progress arcs, segmented progress arcs, line charts — for any Reduce Motion user).
- **Status:** Confirmed by direct source inspection; no app changes made.
- **Affected code:** `mobile/src/shared/components/Charts.tsx:28-37` (`useChartEntrance`, dependency array `[delay, reduceMotion, entrance]`), consumed by `DonutChart` (line 60), `ProgressArc` (123), `SegmentedProgressArc` (178), and `LineChart` (238).
- **Deterministic repro:** A chart mounts with `reduceMotion=false`, entrance animation fades/scales in normally. The async Reduce-Motion check resolves `true` shortly after, the effect re-runs (since `reduceMotion` is in its deps), `entrance.value` is reset to `0` and re-driven to `1` via an instant `withTiming`, producing a visible snap/flash on every chart that used this hook.
- **Why it fails:** Same architectural pattern as F-060/F-069/F-070/F-072 (an async-resolving preference sits in an effect's dependency array with no guard against re-running already-completed animation work), applied here to the shared chart-entrance hook rather than a single celebration component.
- **User impact:** Any Reduce-Motion user sees a visible restart/flash on dashboard and stats charts.
- **Why current tests miss it:** No React render harness; effect re-execution on the async flip is untested.
- **Verification limit:** Deterministic from source; a device replay with Reduce Motion enabled would confirm the visible flash.

### F-074 — Emergency urge-surf countdown ticker restarts mid-tick on the same async Reduce-Motion flip, skewing the displayed countdown by up to ~1s

- **Severity:** Low (minor timing wobble, not a duplicated haptic/sound or a hang).
- **Status:** Confirmed by direct source inspection; no app changes made.
- **Affected code:** `mobile/src/shared/components/EmergencyUrgeSheet.tsx:40-60` (effect dependency array `[visible, initial, reduceMotion, breath]`).
- **Deterministic repro:** While the sheet is visible and its 1s countdown ticker is running, the async Reduce-Motion check flips `reduceMotion`, causing the effect to fully re-run: the old `setInterval` is cleared and a fresh one created. `seconds` state itself is not reset (only reset in the `!visible` branch), so there's no double-decrement, but the tick phase restarts, adding up to ~1s of skew to the visible countdown, and the already-started breathing animation is snapped back to scale 1 by the (correctly guarded) `if (reduceMotion)` branch.
- **Why it fails:** Same architectural pattern as F-072/F-073, applied to an interval-based ticker rather than a one-shot timer or animation.
- **User impact:** A minor countdown-timing wobble during urge surf for Reduce-Motion users; no duplicated sensory cue or hang.
- **Why current tests miss it:** No React render harness; effect re-execution on the async flip is untested.
- **Verification limit:** Deterministic from source; a device replay would confirm the exact skew magnitude.
- **Note:** `mobile/src/shared/components/DraggableSheet.tsx:75-99` was checked and found to already guard against this exact bug class (an explicit `eslint-disable-next-line react-hooks/exhaustive-deps` deliberately excludes `reduceMotion` from its show/hide effect's dependency array) — not a bug, cited here only as the correct pattern the other four components above should follow.

### F-075 — "Undo Shutdown" button has no day-boundary check and never expires

- **Severity:** Medium (a stale action button persists indefinitely and can be tapped on a day it has no meaningful effect for, with no user-visible indication of which day it would affect).
- **Status:** Confirmed by source inspection of the button's render condition versus the adjacent, correctly-gated Tomorrow-task card; no app changes made.
- **Affected code:** `mobile/src/screens/DashboardScreen.tsx:610` (`{userState.lastShutdownDate && <Button ... onPress={onUndoShutdownClick}>Undo Shutdown</Button>}`); `mobile/src/app/AppRoot.tsx:1365` (`onUndoShutdownClick` only clears `lastShutdownDate`, nothing else clears or re-derives it on day rollover).
- **Deterministic repro:** Shut down on Monday (`lastShutdownDate = 'Monday'`). Never tap Undo. Open the app on Tuesday, Wednesday, or any later day — "Undo Shutdown" is still rendered on the Dashboard every single day going forward, since the render condition is bare truthiness of `lastShutdownDate` with no comparison against `todayKey()`. Tapping it on, say, Thursday clears `lastShutdownDate` with no indication of which day's shutdown it just erased, even though Thursday never had a shutdown.
- **Why it fails:** Unlike the adjacent Tomorrow-task card (`DashboardScreen.tsx:202`), which correctly gates on `tomorrow.shutdownDate < todayKey()`, the Undo button's visibility condition has no day-boundary logic at all — it isn't merely off by an edge case at midnight (like F-004/F-055), it never had midnight-safe logic to begin with.
- **Not F-031:** F-031 is about the button's own effect being incomplete (leaves `tomorrowsTask`/`shutdownNotes` intact after Undo). F-075 is about the button's visibility condition being wrong — it persists indefinitely across days regardless of what Undo itself does.
- **User impact:** A user can see and tap a stale "Undo Shutdown" affordance days after actually shutting down, with confusing or no-op effect.
- **Why current tests miss it:** `mobile/tests/cloudSync.test.ts:69-75` only asserts that `lastShutdownDate` merges correctly across devices; no Dashboard-render test asserts the Undo button's visibility is scoped to the current day, and no test drives the app across a simulated day boundary with `lastShutdownDate` set to a past day.
- **Verification limit:** Deterministic from source; a UI replay across a day boundary would additionally confirm the exact stale-button presentation.

### F-076 — "Edit scheduled rep" sheet's day/duration/depth selectors expose selection only via color, invisible to VoiceOver/TalkBack

- **Severity:** Medium (a reachable, editable settings flow is functionally broken for screen-reader and colorblind users, and is an outlier against this codebase's own established pattern).
- **Status:** Confirmed by source inspection compared directly against correctly-wired sibling components in the same codebase; no app changes made.
- **Affected code:** `mobile/src/screens/DashboardScreen.tsx:766-778` (day-of-week multi-select), `:783-788` (duration presets), `:801-806` (depth-mode stops) — each renders a `MotionPressable` with `accessibilityRole="button"` but no `accessibilityState={{selected: ...}}` and no accompanying label/icon/text change indicating which options are currently chosen; the only signal is a background/border color swap (`border-ember bg-ember/15` vs. `border-rule bg-paper-lift`).
- **Deterministic repro/description:** Open the schedule-edit sheet via the pencil/edit action on a scheduled rep, with VoiceOver/TalkBack enabled. Every day, duration, and depth-mode option announces only as "button" with no selected/unselected state — a screen-reader user cannot tell which day(s), duration, or depth are currently active for the schedule they're editing.
- **Why it's a confirmed defect, not a style choice:** The same file has near-identical picker UI that does wire this up correctly — the first-run quick-duration picker at `DashboardScreen.tsx:962-966` sets `accessibilityState={{ selected: d === duration }}`, and `LogScreen.tsx`'s filter bars and `RecoveryScreen.tsx:148-159,238-253` all consistently pass `accessibilityState={{selected/checked}}`. The schedule-edit sheet is the one outlier.
- **Also a color-only affordance issue:** the selected state is conveyed purely by an ember-tint color swap with no accompanying check icon or text-weight change, unlike the rest of the app (e.g. `RecoveryScreen.tsx:153-158` pairs an active color with a check icon), making the selected state materially harder to perceive for colorblind users too.
- **User impact:** Screen-reader users cannot determine or reliably set a scheduled rep's days/duration/depth through this sheet; colorblind users have a weaker-than-usual visual cue for the same information.
- **Why current tests miss it:** No snapshot/unit test in this repo asserts `accessibilityState` on any Pressable (no accessibility-tree assertions exist at all), and sighted visual QA of the sheet looks correct since the color swap is visible.
- **Verification limit:** Deterministic from source; a VoiceOver/TalkBack device replay would additionally confirm the exact missing announcement.

### F-077 — Native CSV/JSON export never produces an actual file; the raw payload is shared as plain text, silently defeating the export

- **Severity:** High (a real, user-facing "export my data" feature does not do what it claims on native platforms; can also fail outright on large histories).
- **Status:** Confirmed by source inspection of the native export path and its imports; no app changes made.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:944-976` (`handleExportData`; native branch at line 972 calls `Share.share({ message: payload, title: ... })` using React Native's core `Share` API, imported from `'react-native'`, not `expo-sharing`).
  - `mobile/src/shared/lib/exportHistory.ts:20,44` (computes `fileName`/`mimeType`, which are then discarded — never passed to a file-writing or file-sharing API).
- **Deterministic repro:** On a real iOS or Android device (not web), log a handful of reps, then use Settings → export CSV. The native share sheet opens with the entire CSV text pasted as the shared "message" (React Native's core `Share` API only supports a `message` string or a `url`, and no `url` is ever passed). Choosing "Save to Files," AirDrop, or a spreadsheet app does not produce a `tempo-reps-<date>.csv` file — recipients get a plain-text blob; some targets (Notes/Messages) just paste the raw CSV text with commas/newlines intact, unusable as a spreadsheet import, and "Save to Files" isn't even offered for a text-only share.
- **Why it fails:** The function computes `fileName`/`mimeType` as if it intends to produce a real file, but never uses `expo-file-system`/`expo-sharing` (or any file-writing API) to actually materialize `payload` as a file and share that file's URI — it only ever shares the serialized string as message text.
- **Compounding risk:** because the whole serialized string goes through the OS's cross-process share intent (`ACTION_SEND`/`EXTRA_TEXT` on Android, a share-sheet item on iOS) rather than a file handle, a user with a long rep history can hit platform text-payload/binder-transaction size limits, causing the share sheet to fail or truncate with no file ever written and no size-based fallback in this code path.
- **User impact:** Users attempting to export their training history for spreadsheet analysis or backup get an unusable plain-text share instead of a real CSV/JSON file, with no visible error since the share sheet itself "succeeds" from the OS's perspective.
- **Why current tests miss it:** `mobile/tests/exportHistory.test.ts` only unit-tests `serializeToCSV` (formula-injection neutralization, comma/quote escaping, empty-session header) — it never touches `handleExportData` or the `Share.share` call, so nothing exercises whether the exported payload actually reaches the user as a file. There is no test file for `AppRoot.tsx`'s export handler.
- **Note:** The CSV serialization itself (`csvEscape` at `exportHistory.ts:49-55`) is correctly implemented and already covered by passing tests — this finding is about the delivery mechanism downstream, not the CSV generation, and is distinct from F-007 (which is about the UTC-vs-local date mismatch within the correctly-generated CSV content).
- **Verification limit:** Deterministic from source (RN `Share` API semantics are well-defined); a device replay would additionally confirm the exact unusable share-sheet presentation.

### F-078 — A failed pull never invalidates prior sync trust, so a later push can still run destructive delete-reconciliation against a stale local session list

- **Severity:** High (single-device, single-account, plain transient network failure can lead to real cloud data loss — no competing device/account required).
- **Status:** Confirmed by source inspection of the generation-counter and `hasPulledUserId` gating logic; no app changes made.
- **Affected code:** `mobile/src/supabase/sync.ts:56-93` (`pullState`), `:96-144` (`pushState`).
- **Deterministic repro:** In one running session: (1) sign in as `u1`, initial pull succeeds → `hasPulledUserId = 'u1'`, `generation = 1`. (2) App foregrounds later; a subsequent `pullState()` call fails (offline/500) → returns `null`, but `generation` was already unconditionally incremented to `2` *before* the network call (line 57, regardless of success/failure), and `hasPulledUserId` is left untouched at `'u1'` (the code's own comment claims this "keeps hasPulledOnce false," which is only true the very first pull ever — not true once a prior pull for the same user already succeeded once in this process lifetime). (3) A pending debounced `pushState()` from an earlier local edit now starts: it snapshots `myGeneration = 2` (the value already bumped by the failed pull) and checks `hasPulledUserId === userId` (true) `&& generation === myGeneration` (`2 === 2`, true). Both gates pass, so the destructive delete-reconcile block runs and deletes any cloud session rows not present in this device's current local list — even though the device's most recent pull actually failed and never re-verified it has seen the full authoritative cloud row set.
- **Why it fails:** The generation counter is bumped unconditionally on every pull *attempt*, not only on pull *success*, so a failed pull can still make a later push's staleness check pass as if a fresh pull had just succeeded.
- **Not the account-switch findings (F-009/F-024/etc.):** those require a competing device/account writing concurrently. F-078 fires with a single device and a single account, triggered purely by a transient offline/500 pull failure.
- **User impact:** A user can lose cloud-stored reps/urges/categories simply from an ordinary, transient network blip, with no competing device involved and no warning.
- **Why current tests miss it:** `mobile/tests/cloudSync.test.ts` only exercises the successful-pull-supersedes-push race; no test drives a pull error path through `pullState()` and then asserts on `pushState`'s delete-reconcile behavior afterward, so this "failed pull doesn't invalidate prior trust" gap is untested.
- **Verification limit:** Deterministic from source and mock-reproducible without touching a real account; a live-network test would only additionally demonstrate the exact timing window.

### F-079 — No sync failure is ever surfaced to the user; there is no offline/sync-error UI state anywhere, and a partial push failure doesn't stop later steps from running

- **Severity:** High (a real, silent, indefinite data-loss risk with zero user-facing signal — reps can silently stop reaching the cloud for days with no indication).
- **Status:** Confirmed by exhaustive grep for any sync-status UI state plus source inspection of the push function's error handling; no app changes made.
- **Affected code:**
  - `mobile/src/supabase/sync.ts:76,108,117,125,142` (every failure path only `console.warn`s).
  - `mobile/src/supabase/useCloudSync.ts:63,79,108` (`.catch(err => console.warn(...))`).
  - Grep across `mobile/src/` for `syncStatus`, `SyncState`, `lastSyncedAt`, `isSyncing`, `cloudSyncError` returns zero matches anywhere in the app; `SettingsScreen.tsx` has no sync-status text at all.
- **Deterministic repro:** Go offline (or point at a server that consistently 500s) and use the app normally for an extended period. Every push/pull failure is logged to console only; there is no persisted "last successful sync" timestamp, no retry scheduling for network/timeout errors (the only retry path, `runWithTransactionRetry`, matches only Postgres deadlock codes `40P01`/`40001`, never network/timeout errors), and no UI distinguishing "offline," "signed out," and "sync failed." The user sees literally the same UI as a fully-synced user.
- **Compounding issue:** in `pushState` (lines 103-126), if the profile upsert fails, the function only warns and continues to push sessions and categories anyway, and can still proceed to the delete-reconcile step — there is no early return on partial failure, so a single push can leave profile, sessions, and categories in inconsistent completion states with no way for the caller to know which parts actually landed.
- **User impact:** A user's data can silently stop reaching the cloud indefinitely with zero indication, until some other flow (e.g. the already-known F-024/F-047 sync-race findings) eventually surfaces a different, confusing symptom.
- **Why current tests miss it:** No test in `mobile/tests/` asserts on user-visible behavior after a network/timeout error from `pushState`/`pullState`; existing tests only check internal RPC call shapes and the deadlock-retry path.
- **Verification limit:** Deterministic from source; a live/mocked-offline test would only additionally demonstrate the exact silent UI.

### F-080 — Rapid pause/resume/urge-surf toggling can send out-of-order, unserialized Live Activity updates, leaving the lock-screen widget stuck on the wrong paused/running state

- **Severity:** Medium-High (native iOS-only; can make the lock screen/Dynamic Island actively lie about the app's real state and invite an incorrect lock-screen tap).
- **Status:** Confirmed by source inspection of the fire-and-forget native bridge call and the two independent effects that both invoke it; native-device replay would additionally confirm exact timing but the unserialized-call design is deterministic from source.
- **Affected code:**
  - `mobile/src/modules/liveActivity.ts:45-53` (`updateLiveActivity()` calls `getMod()?.updateActivity(...)` and discards the returned promise — no `await`, no `.catch()`, no sequence number).
  - `mobile/src/screens/TimerScreen.tsx:533-542` (state/target effect, fires on every `[state, targetMinutes]` change — every Pause/Resume/urge-surf transition) and `:547-555` (past-target effect, fires independently on `[elapsed, target, state, targetMinutes]`).
- **Deterministic repro:** On a physical iOS device with an active Live Activity, tap Pause, then within well under a second tap Resume, then Pause again. Each transition dispatches its own unawaited `updateActivity` call carrying a snapshot of `isPaused`/`elapsedSeconds` at that instant. Because the calls are unawaited and the native bridge gives no ordering guarantee for concurrent promise-returning calls, a later-dispatched-but-faster-resolving call can be overtaken by an earlier-dispatched-but-slower call resolving after it. The Live Activity can settle on a stale `isPaused` value that doesn't match the app's actual final state — e.g. stuck showing "Resume" (paused) after the user has actually resumed and is running again, or vice versa.
- **Why it fails:** No sequence number or cancellation token exists to let a stale in-flight `updateActivity` call be dropped once a newer one has been dispatched — unlike `startLiveActivity`'s effect (lines 476-484), which does use a `cancelled` guard.
- **Not F-037:** F-037 is about the *initial* `isPaused` value at Live Activity *startup* after a cold resume (a one-time race at mount). The TEM-253 fix referenced in this file's comments serialized the AppState foreground-listener race (lock-screen action vs. resync) but never touched ordering between these two separate render-effects that both call `updateLiveActivity` on ordinary in-app button taps.
- **User impact:** The lock screen/Dynamic Island can show "Resume" while the app is actually running (or "Pause" while actually paused), inviting an incorrect lock-screen tap that then routes through the pending-action bridge against a state that no longer matches what the user saw.
- **Why current tests miss it:** `mobile/tests/activeRepPersistence.test.ts` only tests `mergeLiveActivityId`/`recomputeResumedElapsedSeconds`/staleness math — nothing exercises `updateLiveActivity` call ordering or asserts on the sequence/values of consecutive calls across rapid state toggles.
- **Verification limit:** The unserialized fire-and-forget design is deterministic from source; a physical-device replay (or artificial latency injected into the native `updateActivity` implementation) would additionally confirm the exact out-of-order completion.

### F-081 — Emergency Urge Sheet never substitutes the user's custom "Other" escape-route label, showing the literal word "Other" at the highest-stakes moment

- **Severity:** Medium (UX correctness bug during an active urge — the one screen this data exists specifically to help with is the one place that drops it).
- **Status:** Confirmed by source inspection compared against three other surfaces that correctly substitute the same value; no app changes made.
- **Affected code:**
  - `mobile/src/shared/components/EmergencyUrgeSheet.tsx:102-106` (pill grid renders the raw enum literal `item` for every route including `'Other'`, never a substituted custom label).
  - `mobile/src/app/AppRoot.tsx:1493-1498` (passes only `defaultRoute={getDefaultEscapeRoutes(userState.preferences)[0]}` to the sheet — no `preferences`/custom-label prop at all, so the component has no way to know the user's custom text even if it wanted to).
  - Contrast — three other surfaces get this right: `RateSessionScreen.tsx:208,570,587` (`customOtherLabel = preferences?.customDefaultEscapeRoute?.trim() || 'Other'`), `DashboardScreen.tsx:227-233` (substitutes `customDefaultEscapeRoute` when `defaultRoute === 'Other'`), and `SettingsScreen.tsx:404` (displays the custom label in the "usual routes" summary).
- **Deterministic repro:** In Settings → "Usual escape routes," toggle on "Other" and type a custom label (e.g. "Reddit") into the custom text field, blur it (persists `preferences.customDefaultEscapeRoute = 'Reddit'`, `defaultEscapeRoutes = ['Other']`). Start a rep, trigger an urge, open the Emergency Urge Sheet. `defaultRoute` resolves to `'Other'` and is pre-selected, but the pill grid shows the literal word "Other," not "Reddit," even though the user specifically configured "Reddit" as their most common pull precisely so it would be recognizable in the moment.
- **Why it fails:** `EmergencyUrgeSheet` was never updated to accept/use `customDefaultEscapeRoute` when the `'Other'` label-substitution pattern was added to the other three surfaces (Settings/RateSessionScreen/DashboardScreen) — this component and its caller are the one holdout.
- **User impact:** The user's own configured escape-route label is silently dropped exactly during an active urge, the highest-stakes moment the feature exists for.
- **Why current tests miss it:** `mobile/tests/` has zero references to `EmergencyUrgeSheet` — no test file exists that would catch the missing label substitution or the inconsistency with the other three screens.
- **Verification limit:** Deterministic from source; a UI replay would only additionally demonstrate the visible mislabeled pill.

### F-082 — Widget-target `LogUrgeIntent` is missing `openAppWhenRun`, so tapping "I want to escape" from the lock screen/Dynamic Island won't foreground the app

- **Severity:** High (defeats the actual purpose of the button — the urge-surf screen can never appear because the app is never forced to the foreground).
- **Status:** Confirmed by direct field-by-field comparison of the widget-target intent struct against the real app-target copy; native-device/simulator confirmation of the resulting tap behavior is still the final proof, per this ledger's native-verification convention.
- **Affected code:**
  - `mobile/modules/TempoWidget/TempoLiveActivityIntents.swift:42-54` (widget-target `LogUrgeIntent` — only declares `title`, `@Parameter activityId`, and a no-op `perform()`; no `openAppWhenRun` property at all).
  - `mobile/modules/inline/LiveActivity.swift:163-183` (the real, main-app-target `LogUrgeIntent` explicitly declares `static var openAppWhenRun: Bool = true`, with a comment explaining this is required so tapping the button force-foregrounds Tempo, since the widget can't run the urge-surf breathing screen itself — the app must come forward so `consumePendingAction` can route into `triggerUrgeSurf()`).
- **Why it fails:** `ActivityKit`/`AppIntents` consults the static, compile-time `openAppWhenRun` property using the type actually referenced by the button that was tapped — i.e. the type declared in the widget extension's own compiled module (`TempoLiveActivityIntents.swift`), since that's what `LockScreenActionButtons` (`TempoWidgetExtension.swift:209`, `Button(intent: LogUrgeIntent(...))`) resolves to at compile time. Because that copy defaults `openAppWhenRun` to `false` (the `LiveActivityIntent` protocol's default), tapping "I want to escape" from the lock screen or Dynamic Island will not force Tempo to the foreground. This drifted because the file's own "keep these in sync" guidance (name, `@Parameter`, `title`) doesn't mention this property at all.
- **User impact:** The lock-screen/Dynamic-Island "I want to escape" button silently fails to do the one thing it exists for — bringing the user into the urge-surf screen — defeating the exact behavior the real copy's own comment describes.
- **Not a duplicate:** distinct from every existing Live Activity finding (F-001, F-030, F-037, F-038, F-041, F-048, F-080), all of which are about elapsed-time/state-sync timing, not this button-intent compile-time property.
- **Why current tests miss it:** This is a native Swift/widget-extension-only defect with no JS-side test surface; `mobile/tests/` cannot exercise `AppIntents`/`ActivityKit` button-tap routing at all.
- **Verification limit:** Static analysis confirms the divergent declarations deterministically; final proof that this changes actual tap behavior needs a device/simulator test tapping the escape button from a Live Activity while Tempo is backgrounded. The `TempoLiveActivityAttributes` struct itself was diffed field-by-field in the same pass and found identical between both files — the CLAUDE.md "must stay identical" invariant currently holds for that struct.

### F-083 — Custom escape-route text field caches a stale local copy and can silently clobber a newer synced value on blur

- **Severity:** Medium (a background sync merge's newer value can be silently overwritten by stale local UI state with no user action beyond an incidental blur).
- **Status:** Confirmed by source inspection of the field's initialization versus its save comparison; no app changes made.
- **Affected code:** `mobile/src/screens/SettingsScreen.tsx:143` (`const [customRoute, setCustomRoute] = useState(prefs.customDefaultEscapeRoute || '')`) and `:168-176` (`saveCustomRoute`).
- **Deterministic repro:** Set a custom escape route (e.g. "Reddit") on device A. On device B, set it to something else (e.g. "Discord") while device A's Settings screen is mounted and a sync merge lands, updating `userState.preferences.customDefaultEscapeRoute` to "Discord" without remounting the screen. Device A's TextField still displays "Reddit" (stale UI, since `customRoute` was seeded only once at mount via `useState`'s initializer — no effect re-syncs it when the prop changes later). Blur the field (tap elsewhere, or navigate away) without editing it. `saveCustomRoute` compares the stale `customRoute` ("Reddit") against the now-current `prefs.customDefaultEscapeRoute` ("Discord"), finds them unequal, and writes "Reddit" back over the newer synced value — silently clobbering the cross-device edit.
- **Why it fails:** `usualRoutes` (derived fresh every render via `getDefaultEscapeRoutes(prefs)`) stays correct, but the one piece of local `useState` seeded from a prop has no re-sync effect, unlike the pattern used elsewhere for prop-derived local state in this codebase.
- **User impact:** A user actively looking at Settings on one device can have a value they just set on another device silently reverted, with no error or indication.
- **Why current tests miss it:** No test mounts the Settings view, changes `userState.preferences.customDefaultEscapeRoute` via a rerender (simulating a sync merge) without touching the field, then fires blur and asserts the pref is unchanged.
- **Verification limit:** Deterministic from source; a live two-device replay would additionally demonstrate the exact clobbered value.

### F-084 — "Add/Edit scheduled rep" modal has no `onDismiss` handler, so an iOS swipe-to-dismiss desyncs JS state and the sheet can become permanently unopenable

- **Severity:** High (native iOS-only; the entire scheduled-rep add/edit flow can become stuck/unusable from a completely ordinary gesture).
- **Status:** Confirmed by source inspection of the `Modal` props against React Native's own documented `onRequestClose`/`onDismiss` distinction; a device replay would additionally confirm the exact stuck-UI presentation.
- **Affected code:** `mobile/src/screens/SettingsScreen.tsx:536-541` (`<Modal visible={showAdd} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { setShowAdd(false); resetDraftState(); }}>` — no `onDismiss` prop supplied).
- **Deterministic repro:** On iOS, open "Add scheduled rep," then swipe the sheet down to dismiss it (rather than tapping Cancel/Back). Tap "Add scheduled rep" again — the sheet fails to reopen, visually stuck, because `showAdd` never transitioned to `false` in JS. Editing an existing rep (`openEdit`) exhibits the same failure to reopen after a swipe-dismiss.
- **Why it fails:** `onRequestClose` fires only for the Android back button / Apple TV menu button. The user's own gesture — swiping a `pageSheet`-style modal down to dismiss it on iOS — is reported to JS exclusively via the `onDismiss` prop, which this `Modal` never supplies. When the user swipes it away, the native view controller is torn down while React's own `showAdd` state remains `true` (RN's `Modal` keeps its visible state true on iOS until a JS-driven `setState(false)` occurs); `resetDraftState()` is never called. The next tap on "Add scheduled rep" calls `setShowAdd(true)` — a no-op state update since `showAdd` is already `true` — so React bails out of the render and the sheet does not reappear.
- **User impact:** A completely ordinary iOS gesture (swipe-to-dismiss a sheet) can leave the scheduled-rep add/edit flow permanently unopenable until some other state change (e.g. navigating away and back) happens to reset `showAdd`.
- **Why current tests miss it:** No Playwright/RN test exercises the native swipe-to-dismiss gesture (it cannot be simulated in the web preview at all), and there's no unit test asserting the `Modal`'s `onDismiss` prop is wired, so this only surfaces in real device/native testing.
- **Verification limit:** The missing-prop/state-desync mechanism is deterministic from React Native's own documented `Modal` behavior; a device replay would confirm the exact stuck-sheet presentation.

### F-085 — The rep-complete/level-up/challenge/notification-primer celebration chain has no AppState awareness, so backgrounding mid-celebration can silently consume the whole reward sequence

- **Severity:** Medium (no data loss, but a core motivational feature — "return-first celebration," a stated current product priority — can be entirely missed by the user).
- **Status:** Confirmed by source inspection of every stage's timer versus the absence of any `AppState` subscription; no app changes made.
- **Affected code:**
  - `mobile/src/shared/components/RepCompleteCelebration.tsx:190-200` (`haptic`/`timer` plain `setTimeout`s, no `AppState` import/check).
  - `mobile/src/shared/components/LevelUpCelebration.tsx:242,243,268` (`hapticTimer`/`guardTimer`/`doneTimer`, same pattern).
  - `mobile/src/app/AppRoot.tsx:1429-1456` (`handleCelebrationDismiss`, the single chain driver that queues challenge celebration → level-up glow/milestone → `NotificationPrimer`, each with its own unguarded timer).
- **Deterministic repro:** Complete a rep that also finishes a challenge and/or triggers a level-up. The instant `RepCompleteCelebration` mounts, background the app. If the JS thread's background grace window covers the ~3.2s `autoDismissMs` (or longer, as is common on Android before Doze throttling), `onDismiss` fires while the screen isn't visible, cascading straight through the challenge celebration → level-up glow/milestone → `NotificationPrimer` becoming visible, all while backgrounded. When the user returns, they can land on `NotificationPrimer` (or nothing at all) having never seen the reward/level-up screens they just earned.
- **Why it fails:** None of these three components subscribes to `AppState`; the dismiss/haptic timers are pure wall-clock `setTimeout`s keyed only on mount/`visible`, with no branch that pauses on background and resumes/restarts on foreground.
- **Not F-069/F-070:** those are about a reduce-motion preference flip mid-celebration replaying/resetting animation state; F-085 is about backgrounding itself silently advancing or exhausting timers with no user ever seeing the content.
- **User impact:** A core motivational feature (the whole point of "return-first celebration" per the product direction) can be entirely missed by the user, undermining the reward loop the product is explicitly built around.
- **Why current tests miss it:** No test mounts these celebration components, backgrounds (mocks `AppState.currentState`/fires a `'background'` event or lets fake timers run) mid-`autoDismissMs`, then asserts the chain's next stage.
- **Verification limit:** Deterministic from source; a device replay across an actual background/foreground cycle would additionally confirm the exact skipped-stage presentation.

### F-086 — Emergency urge-surf 30s countdown is a naive tick interval with no wall-clock/AppState reconciliation, so backgrounding under-counts (or freezes) the surf instead of crediting real elapsed time

- **Severity:** Medium (behavioral/UX correctness bug in a named core-vocabulary feature — "urge surf" — no data corruption, but the reintroduction of a bug class the app already fixed elsewhere).
- **Status:** Confirmed by source inspection of the countdown mechanism versus `TimerScreen`'s already-correct wall-clock-anchored pattern; no app changes made.
- **Affected code:** `mobile/src/shared/components/EmergencyUrgeSheet.tsx:58-59` (`const id = setInterval(() => setSeconds(v => Math.max(0, v - 1)), 1000)` inside an effect keyed only on `visible`/`initial`/`reduceMotion`/`breath` — no `AppState` import anywhere in the file).
- **Deterministic repro:** Open the emergency urge sheet, let it start counting down from 30, then background the app for 2+ minutes (long enough that the JS thread is suspended and the interval stops advancing). Return to foreground: `seconds` is exactly where it was when backgrounded — none of the real elapsed time counts, so `surfReady` (`seconds === 0`) and the elapsed-based "Save urge · Ns" label both understate how long the user actually rode out the urge; the user is made to wait through an additional near-full 30s tick-down after returning, which reads as broken/frustrating rather than rewarding the return.
- **Why it fails:** Unlike `TimerScreen`'s countdown/elapsed logic (which reconstructs elapsed time from a wall-clock timestamp plus `AppState`), this component counts down purely by decrementing local state once per interval tick with no anchor timestamp (`Date.now()` at start) and no `AppState` listener to reconcile on resume — a structurally identical bug to one the app already fixed in `TimerScreen`, reintroduced in this separate, newer screen-level component.
- **Related, lower-severity instance of the same root cause:** `mobile/src/screens/OnboardingScreen.tsx:1556-1639` has the identical pattern (`elapsed`/`surfLeft` tick intervals with no AppState/timestamp anchor) in its guided-tutorial rep/urge simulation. Lower severity since it's onboarding-only and sessions are short, but worth fixing alongside this finding if a shared "backgrounded-aware countdown" hook is introduced.
- **User impact:** A user who steps away mid-urge (arguably the realistic, desired real-world outcome for this feature) is not credited for the elapsed real time, undermining the core mechanic of proving they rode out the urge.
- **Why current tests miss it:** No test simulates backgrounding during `EmergencyUrgeSheet`'s visible countdown; existing urge-surf timing coverage lives in the `TimerScreen`-specific suite, and this component is a distinct file the existing tests don't touch.
- **Verification limit:** Deterministic from source; a device replay across an actual background/foreground cycle would confirm the exact under-count.

### F-087 — Saving a recovered stale rep silently skips challenge lifecycle sync, a second instance of F-019's root cause on a different save path

- **Severity:** Medium (same active/completed challenge desync as F-019, triggered from RateSessionScreen's own primary save path rather than the Log editor).
- **Status:** Confirmed by direct source inspection of the recovery-branch ternary; no app changes made.
- **Affected code:** `mobile/src/app/AppRoot.tsx:720-723`:
  ```ts
  const withSession: UserState = { ...userState, sessions: [...userState.sessions, savedSession] };
  const { state: synced, newlyCompleted } = savedSession.recoveredFromStaleRep
    ? { state: withSession, newlyCompleted: [] }
    : syncChallengeProgress(withSession);
  ```
- **Deterministic repro:** Have an active challenge (e.g. `deep-cut`, needs one ≥45-min rep). Let a rep go stale and get recovered (`RateSessionScreen.tsx`'s recovered-rep "Save to history" flow, `activeSession.recoveredFromStaleRep === true`). Edit its actual duration to 45+ minutes and save. `handleSaveRating` takes the `recoveredFromStaleRep` ternary branch, which hardcodes `newlyCompleted: []` and never calls `syncChallengeProgress`. The challenge stays in `activeChallenges` at its old progress even though the recovered session objectively satisfies it.
- **Why it fails:** For non-recovered reps this same call site correctly runs `syncChallengeProgress` (the else-branch); the omission is scoped specifically and only to the recovery branch, with no comment explaining why recovered reps should be exempt from challenge progress.
- **Not F-019:** F-019 is triggered by editing a rep in the Log screen after the fact; F-087 is the same root-cause gap reached via RateSessionScreen's own primary save path for a recovered stale rep.
- **User impact:** A challenge that should visibly complete from a recovered session's actual duration silently doesn't, until some unrelated later action happens to run `syncChallengeProgress`.
- **Why current tests miss it:** Challenge tests exercise normal completion; recovery tests exercise the editor's exposed fields (F-045/F-046's focus) but never carry a recovered save through to challenge state.
- **Verification limit:** Confirmed by source; not run against a live account.

### F-088 — Per-urge pause "note" field saves whitespace-only text as if it were meaningful content, inconsistent with the same screen's own reflection/goal trimming

- **Severity:** Low-Medium (a blank annotation can be treated as present by any downstream consumer keyed on "has a note").
- **Status:** Confirmed by direct source inspection contrasting the per-urge note handler with two sibling fields in the same submit function; no app changes made.
- **Affected code:** `mobile/src/screens/RateSessionScreen.tsx:656-665` (untrimmed input handler), `:271-278` (submit merge, truthiness check on raw text: `...(edit.note ? { note: edit.note } : {})`), contrast `:288,290` (`reflectionNote: note.trim() || undefined`, `goal: repTitle.trim() || ...` — correctly trimmed).
- **Deterministic repro:** Open "Label N urges," type a single space into a per-urge note field, leave the category unset, and Save. `edit.note` is `" "`, which is truthy, so the pause is persisted with `note: " "` — a non-empty-looking annotation with no actual content — while the top-level reflection note field trims the identical input to nothing.
- **Why it fails:** The per-urge note handler never trims before storing or before the truthiness check used to decide whether to include the field, unlike the two sibling fields (`reflectionNote`, `goal`) in the same `submit()` function.
- **User impact:** Downstream consumers of `PauseBlock.note` (exports, cloud sync, any future Log/Timeline rendering keyed on "has a note") would treat a blank annotation as present.
- **Why current tests miss it:** No test file references `pauseEdits`/per-urge note persistence at all; existing Rate tests target outcome/duration, not the per-urge editor.
- **Verification limit:** Deterministic from source.

### F-089 — "Save Rep" button has no submit-guard; a rapid double-tap re-runs the full save handler and double-fires non-idempotent side effects (haptics, sound, notification scheduling)

- **Severity:** Medium (no duplicate session is persisted, but real user-facing side effects fire twice on every fast double-tap).
- **Status:** Confirmed by direct source inspection of the Save button and the handler's timer/scheduling calls; no app changes made.
- **Affected code:**
  - `mobile/src/screens/RateSessionScreen.tsx:397-404` (`<Button onPress={submit} ...>` — no `disabled` passed).
  - `mobile/src/components/index.tsx:48-59` (`Button`'s `disabled` defaults to `false`, caller-supplied only).
  - `mobile/src/shared/components/MotionPressable.tsx:80-91` (`onPress` passed straight through via `...props`, no debounce/lock).
  - `mobile/src/app/AppRoot.tsx:671` (`handleSaveRating`), specifically `fireHaptic('return'/'complete')` (703-704), the `setTimeout` weekly-consistency/personal-best haptics (709, 740), `playSound(...)` (821), and — for a first qualifying rep — `checkNotificationPermissionGranted().then(...)` (826) potentially calling `scheduleDailyReminders(...)` (829) or `setRatingPromptPending(true)` (843).
- **Deterministic repro:** Rate a session, double-tap "Save Rep" fast enough that both taps are handled before AppRoot's `screen`/`activeSession` state commits. Both taps call `submit()` → `onSave(rating, extras)` → `handleSaveRating`, and both executions read the same pre-update `activeSession`/`userState` closure since neither `setActiveSession(null)` nor `setUserState` has flushed a re-render yet. Because `setUserState`/`setActiveSession` are called with plain values rather than updater functions, the final committed `sessions` array does not end up with two duplicate entries — but everything else in the handler body runs twice for real: haptics, sound, and (for a first qualifying rep) notification-permission-check/scheduling calls all double-fire, producing an audible/haptic double-buzz and potentially double-scheduling reminders.
- **Why it fails:** No screen-level "already submitting" guard and no debounce in the shared `Button`/`MotionPressable` primitives used here.
- **User impact:** A fast double-tap produces a jarring audible/haptic double-buzz and can double-invoke notification scheduling logic, even though the saved session data itself is not duplicated.
- **Why current tests miss it:** No test simulates two rapid presses on Rate's Save button; the double-invocation only manifests as duplicated side effects (haptics/sound/scheduling calls), not as a duplicated visible session, so a naive "did the session save once?" check would pass.
- **Verification limit:** Deterministic from source (React closure/batching semantics are well-defined here); a device replay would additionally confirm the exact audible/haptic double-fire.

### F-090 — There is no haptics on/off preference anywhere in the app; `fireHaptic()` is unconditional at every call site, unlike the directly-analogous sound toggle

- **Severity:** Medium (a real, physically intrusive feedback channel has no user-facing off switch, while its close sibling — sound — does).
- **Status:** Confirmed by exhaustive grep for a haptics preference field plus verification that every `fireHaptic` call site is unconditional; no app changes made.
- **Affected code:**
  - `mobile/src/screens/SettingsScreen.tsx:432-461` (Feedback card has toggles for Sound, Notifications, Idle rep reminder, and Urge check on return, but no haptics row).
  - `mobile/src/shared/types.ts` (`UserPreferences` has `soundEnabled?`, `notificationsEnabled?`, `idleReminderEnabled?`, `leaveMirrorEnabled?` — no `hapticsEnabled` field at all).
  - `mobile/src/shared/lib/haptics.ts:6-9` (`fireHaptic` only gates on `Platform.OS === 'web'`, nothing else).
  - Every call site is unconditional: `AppRoot.tsx:612,703-709,740,894,1437`; ~10 sites in `TimerScreen.tsx`; `RitualScreen.tsx:90-235`; `OnboardingScreen.tsx:1508,1566`; `LevelUpCelebration.tsx:240-242`; `RepCompleteCelebration.tsx:192`.
- **Deterministic repro:** Grep the entire `mobile/src` tree for `hapticsEnabled`/`hapticEnabled` — zero matches anywhere. Every `fireHaptic(...)` call in the app fires with no preference check, on every rep start/return/urge/complete/level-up.
- **Why it fails:** Sound got a user-facing mute control (`soundEnabled`, wired consistently through `AppRoot.tsx`/`TimerScreen.tsx`/`LevelUpCelebration.tsx`) but haptics never got the equivalent preference plumbed through, even though it's the more physically intrusive of the two feedback channels — CoreHaptics ignores the iOS ringer/silent switch, unlike some sound-playback paths.
- **User impact:** A user who wants haptic feedback off (motion/vestibular sensitivity, a quiet setting where buzzing is worse than sound, or simple preference) has no way to do so anywhere in the app — the closest control (Sound toggle) does not touch haptics at all.
- **Why current tests miss it:** This is an absence, not a broken conditional — no test enumerates `UserPreferences` fields expecting a haptics one, and no test asserts `fireHaptic` respects a preference, so there's nothing to fail.
- **Verification limit:** Deterministic from an exhaustive source grep; nothing further to verify on-device since the gap is the total absence of the feature.

### F-091 — Native duration picker silently snaps/discards legacy custom durations that predate its 5-minute-step/5-minute-floor rule, with no warning, on a mere "Done" tap

- **Severity:** High (silently overwrites a previously valid, precisely-chosen duration with a different value the user never selected, on the most innocuous possible interaction).
- **Status:** Confirmed by source inspection comparing the new picker's stricter value space against the previously-valid, still-persistable data contract; no app changes made.
- **Affected code:**
  - `mobile/src/shared/lib/durationPicker.ts:1-3,11-15` (new constants `MIN_DURATION_MINUTES = 5`, `DURATION_MINUTE_STEP = 5`; `snapDurationMinutes()` rounds to the nearest 5 and clamps to `[5, 180]`).
  - `mobile/src/shared/lib/durationPicker.ts:31-33` (`openDurationPicker(initialMinutes)` runs every incoming value through `splitDurationMinutes` → `snapDurationMinutes` before the sheet ever renders).
  - `mobile/src/shared/components/DurationPickerSheet.tsx:23,25-27` (the draft is (re-)initialized this way on mount and every time `visible` flips true, so the displayed value is already snapped before the user touches anything).
  - Call sites feeding raw, previously-unconstrained values straight in: `mobile/src/screens/PlanSessionScreen.tsx:823`, `mobile/src/screens/SettingsScreen.tsx:853`, `mobile/src/screens/DashboardScreen.tsx` (first-run banner and `ScheduledRepEditModal`).
- **Deterministic repro:** Before this commit, custom-duration entry was a free-text `TextInputSheet` + `parseDurationMinutes` allowing any integer from 1 to 180 — no 5-minute step requirement. Values like a 1–4 minute rep, or any non-multiple-of-5 (7, 23, 47, …), are legitimately persisted today in `userState.preferences.customDurations`/`ScheduledRep.durationMinutes` and are still read/rendered as-is elsewhere. Seed (or already have) `customDurations = [7]` or a scheduled rep with `durationMinutes = 23`. Open the Custom duration control for that value. `openDurationPicker(7)` → `snapDurationMinutes(7) = 5`; the sheet renders "5m," not "7m." Tap Done immediately (a very plausible "just checking/confirming" interaction) — `onConfirm(5)` commits the snapped value, silently replacing the original `7` with `5` with no indication anything changed.
- **Why it fails:** The new wheel picker's minute-option lists only ever offer multiples of 5, so it cannot represent a legacy off-step value; `openDurationPicker` snaps on load rather than preserving the original value when unconfirmed, and confirming without touching either wheel still commits the (silently altered) snapped value.
- **Not F-052:** F-052 is the old web ±5-stepper failing to carry the hour when wrapping at :00/:55 — a UI-interaction bug in code this commit doesn't touch. F-091 is a data/contract mismatch introduced by the new picker's stricter value space versus previously-valid persisted data, specific to the new `durationPicker.ts`/`DurationPickerSheet.tsx` files this commit added.
- **User impact:** A user with any pre-existing non-5-multiple or sub-5-minute custom duration or scheduled-rep duration can have it silently altered the next time they merely open and confirm the edit sheet, with no warning that their chosen value changed.
- **Why current tests miss it:** `mobile/tests/durationPicker.test.ts` tests `snapDurationMinutes` as a generic utility but never exercises the round-trip scenario of opening the sheet on a pre-existing legacy value and asserting it's preserved when untouched; `verify-duration-picker.spec.ts` only ever opens the picker from fresh/default state and always actively selects new wheel values before confirming, so the silent-precision-loss path is never triggered by either test suite.
- **Verification limit:** Deterministic from source; a UI replay would only additionally confirm the exact silent-overwrite presentation.

### F-092 — Plan Session's goal text input has no length limit anywhere in the stack, unlike category names

- **Severity:** Low-Medium (unbounded user input can flow into storage/sync/analytics with no cap).
- **Status:** Confirmed by source inspection of `TextField`'s prop surface and the goal-submission path; no app changes made.
- **Affected code:**
  - `mobile/src/screens/PlanSessionScreen.tsx:664` (`<TextField value={goal} onChangeText={setGoal} placeholder="What are you working on?" multiline />`).
  - `mobile/src/components/index.tsx:112-145` (`TextField` has no `maxLength` prop in its type signature or on the underlying `TextInput`).
  - Contrast: `mobile/src/shared/lib/categories.ts:87-101` (`validateCategoryName` explicitly rejects anything over `CATEGORY_NAME_MAX_LENGTH` with a `'too_long'` code) — the goal string has no equivalent gate.
- **Deterministic repro:** Paste a 5,000-character string into the Goal field, tap Start. `handleStart` (line 362-371) passes `goal.trim()` straight through to `onStart` with zero truncation or validation.
- **Why it fails:** `TextField` was never given a `maxLength` prop/param, and `PlanSession` never validates length before calling `onStart`.
- **User impact:** Visually the collapsed "tap to edit" view clips to 2 lines, masking the problem until the value is persisted/synced/exported, where an unbounded string can reach storage, sync, and analytics surfaces with no cap.
- **Why current tests miss it:** No unit test exercises `TextField`'s prop surface or `handleStart` with adversarial input length.
- **Verification limit:** Deterministic from source; a full trace of any downstream database column limit was not performed, so whether a hard truncation point exists further downstream is unconfirmed.

### F-093 — Deleting a category referenced by a scheduled-rep template permanently breaks that template's "applied" detection and its draft-restore affordance

- **Severity:** Medium (a documented UI affordance — "tap again to restore your draft" — becomes silently unreachable, and the template can drop out of the visible list while still populating the form).
- **Status:** Confirmed by source inspection of the string-based "applied" comparison versus the category-resolution path used elsewhere on the same screen; no app changes made.
- **Affected code:**
  - `mobile/src/screens/PlanSessionScreen.tsx:285-325` (`applyScheduledRepTemplate` sets `selectedCategory` to `rep.category` verbatim).
  - `mobile/src/screens/PlanSessionScreen.tsx:192-199` (`activeSelectedCategory` nulls out any category name not in the live, non-deleted category list via `ensureRepCategories`, which filters `!category.deletedAt`).
  - `mobile/src/screens/PlanSessionScreen.tsx:201-208` (`isScheduledRepTemplateApplied` requires `activeSelectedCategory === (rep.category || null)`).
  - `mobile/src/screens/PlanSessionScreen.tsx:210-213,215-221` (`appliedTemplateId` and `visibleTemplateReps` both depend on `isScheduledRepTemplateApplied`).
- **Deterministic repro:** Create a category "Deep Work"; create a scheduled-rep template that uses it; delete/soft-delete "Deep Work" in Category Management; return to Plan Session and tap the template. Goal/duration/effort fields populate correctly, but the card never highlights as selected (no ember border/checkmark) because `activeSelectedCategory` becomes `null` while `rep.category` is still the now-hidden name string, making the equality permanently false. The "Tap the selected template again to restore your draft" copy is now unreachable — tapping the same template again just re-applies the same values instead of restoring the pre-template draft.
- **Why it fails:** `applyScheduledRepTemplate`/`isScheduledRepTemplateApplied` compare against the raw `rep.category` string instead of resolving it the same way `activeSelectedCategory` does, so a soft-deleted category desyncs the "is this template currently applied" check from the actual selected-category state. As a secondary effect, the template can also silently drop out of the visible top-3 template list even while its values are still populating the form.
- **Not F-059:** F-059 is a category renamed *during* an active Plan Session draft. F-093 is a category deleted *before* the screen even loads, via a stale reference on a persisted `ScheduledRep` template.
- **User impact:** A documented restore-draft interaction silently stops working, and a valid template can disappear from the visible list while still being the one populating the form.
- **Why current tests miss it:** Requires a specific two-step setup (create template with a category, then delete that category elsewhere) spanning both PlanSessionScreen and category-management state, which no existing test constructs.
- **Verification limit:** Deterministic from source; a UI replay would only additionally confirm the exact missing-highlight presentation.

### F-094 — Sign-in/sign-up email buttons have a stale-closure double-tap race that can fire duplicate auth requests despite a `loading`-state guard

- **Severity:** Medium (duplicate `signInWithPassword`/`signUp` calls, duplicate `onSuccess()` invocations — double pull→merge→push and double navigation).
- **Status:** Confirmed by source inspection comparing the vulnerable email-auth path against the codebase's own already-correct OAuth path in the same files; no app changes made.
- **Affected code:**
  - `mobile/src/screens/SignInScreen.tsx:36-53` (`handleSignIn`), `mobile/src/screens/SignUpScreen.tsx:32-56` (`handleSignUp`) — guard re-entrancy with `if (loading) return;` read from React state, and gate the button with `disabled={loading}`.
  - Contrast: `handleOAuth` in the same two files (`SignInScreen.tsx:55-72`, `SignUpScreen.tsx:58-74`) avoids this exact bug by gating on a synchronous `oauthLoadingRef` (a `useRef`, not state).
- **Deterministic repro:** Both the state read and the `disabled` prop only reflect `loading` after the `setLoading(true)` state update has been committed and re-rendered. Two touch events delivered in rapid succession (double-tap) before that re-render both close over the same pre-update render, where `loading` is still `false` — so both invocations pass the guard and both call `signInWithEmail`/`signUpOrLinkEmail` concurrently.
- **Why it fails:** Same bug class as F-089 (Save Rep button), previously unaudited for auth. The codebase already knows the fix pattern (a synchronous ref guard) — it's applied to `handleOAuth` in the same files but not to the plain email/password path.
- **User impact:** Duplicate sign-in/sign-up network calls and duplicate post-success side effects (sync pull/merge/push, navigation) from an ordinary fast double-tap.
- **Why current tests miss it:** No test simulates two `onPress` events dispatched from the same render before a state flush; the repo's logic tests don't touch React render timing at all.
- **Verification limit:** Deterministic from React closure/batching semantics.

### F-095 — Rate-limit and network failures during sign-in are shown to the user as "Incorrect email or password," misleading them into an unnecessary password reset

- **Severity:** Medium (a legitimate user with correct credentials is told their password is wrong).
- **Status:** Confirmed by source inspection of the error-mapping fallback; no app changes made.
- **Affected code:** `mobile/src/supabase/auth.ts:87-98` (`signInWithEmail`) — only `error.code === 'email_not_confirmed'` gets a distinct message; every other error (Supabase's `over_request_rate_limit`/`over_email_send_rate_limit` codes, a dropped network connection, a 5xx) falls through to `authError(error, 'Incorrect email or password.')`.
- **Deterministic repro:** Trigger a rate-limit (repeated sign-in attempts) or go offline, then attempt sign-in with correct credentials. The UI shows "Incorrect email or password" regardless.
- **Why it fails:** The error-mapping function has only one special case and a single generic fallback message that happens to name a specific (and often wrong) cause.
- **User impact:** A user who is correctly rate-limited or simply offline is misled into thinking their credentials are wrong, likely prompting a needless password reset, rather than being told to wait or check their connection.
- **Why current tests miss it:** No test exercises `signInWithEmail` with a non-credential error code and asserts the returned message differs from the credentials-wrong case.
- **Verification limit:** Deterministic from source.

### F-096 — Sign-in/sign-up handlers lack the try/catch/finally pattern used elsewhere in the same files, so an unexpected exception permanently strands the button in its loading state

- **Severity:** Medium (a rare but real hang with no error shown and no way to retry without restarting the app).
- **Status:** Confirmed by source inspection contrasting the vulnerable handlers with sibling handlers in the same files that already use the safe pattern; no app changes made.
- **Affected code:**
  - `mobile/src/screens/SignInScreen.tsx:36-53`, `mobile/src/screens/SignUpScreen.tsx:32-56` — manually call `setLoading(false)` on each explicit return branch, relying on `signInWithEmail`/`signUpOrLinkEmail` always resolving (never throwing).
  - Contrast: `handleOAuth` (both files) and `handleForgotPassword` (`SignInScreen.tsx:74-88`) wrap the same style of call in `try { ... } finally { setLoading(false); }`.
- **Why it fails:** This is a verifiable exception-safety inconsistency within the same files, independent of whether the current Supabase SDK happens to catch every failure mode internally — any future SDK change, unexpected `TypeError`, or JSON-parsing edge case that throws instead of returning `{ error }` will silently hang the button forever.
- **User impact:** An unexpected exception leaves the sign-in/sign-up button permanently stuck showing its loading state, with no error text and no way to retry without restarting the app.
- **Why current tests miss it:** No test mocks `signInWithEmail`/`signUpOrLinkEmail` to throw and asserts the loading flag resets.
- **Verification limit:** Deterministic from source; the failure mode itself requires a future SDK/runtime exception to actually trigger, but the missing safety net is confirmed today.

### F-097 — No client-side email-format validation before submit; malformed input reaches the network and the resulting server error is masked by a generic fallback

- **Severity:** Low-Medium (a typo'd email produces an unhelpful, non-actionable error message).
- **Status:** Confirmed by source inspection of the pre-submit checks and the sign-up/reset error-mapping fallbacks; no app changes made.
- **Affected code:**
  - `mobile/src/screens/SignInScreen.tsx:41`, `mobile/src/screens/SignUpScreen.tsx:37` — only check `!trimmedEmail` (empty string), no regex/format check, before calling the network.
  - `mobile/src/supabase/auth.ts:76-85` (`signUpOrLinkEmail`) only special-cases the "already taken" condition; every other error (including invalid-format) collapses to the generic `'Sign-up failed. Please try again.'`.
  - `mobile/src/supabase/auth.ts:100-105` (`sendPasswordReset`) — a typo'd email produces the same generic `'Could not send reset email. Please try again.'` rather than a hint that the format itself is wrong.
- **Deterministic repro:** Enter an obviously malformed (but non-empty) email on sign-up or forgot-password and submit. The generic failure message gives no indication that the email format itself is the problem.
- **Why it fails:** No client-side format check exists, and the server-side error-mapping functions don't distinguish an invalid-format response from any other failure.
- **User impact:** A user who mistypes their email gets an unhelpful, non-actionable error message instead of a hint pointing at the actual problem.
- **Why current tests miss it:** No test submits a malformed-but-non-empty email and asserts the surfaced error text is actionable.
- **Verification limit:** Deterministic from source.

### F-098 — Dashboard's "urges" quick-stat reimplements urge-counting from scratch with no sub-60s countable-rep gate, disagreeing with the reps/returns numbers in the same strip

- **Severity:** Medium (three numbers in one visual "N reps · N returns · N urges" strip are computed by two different, inconsistently-scoped pipelines, producing a visibly contradictory result).
- **Status:** Confirmed by source inspection comparing the local recomputation against the canonical helper it duplicates and the sibling numbers it's displayed alongside; no app changes made.
- **Affected code:**
  - `mobile/src/screens/DashboardScreen.tsx:92-107` (`getDashboardTodayStats`, specifically `todayUrges` at lines 98-101 — hand-copies `getUrgeCount`'s filter logic instead of calling it, and its source `todaysSessions` at line 94 is filtered only by day key, never by `isCountableFocusRep`).
  - `mobile/src/shared/lib/trainingMetrics.ts:16-18` (`getUrgeCount`, the canonical helper, consistently used by `LogScreen.tsx`, `RepCard.tsx`, `achievements.ts`, `personalBests.ts`, `progressTrend.ts`, `urgeInsights.ts`).
  - Contrast: `mobile/src/shared/lib/todaySummary.ts:9,29,31` (`getTodaySummary(sessions).focusCount`/`.returned`, which *do* filter through `isCountableFocusRep`) — feeding the "reps"/"returns" segments of the same `TodaySummaryStrip` (`DashboardScreen.tsx:841-869`).
- **Deterministic repro:** Start and abandon a Focus rep lasting under 60 seconds (non-emergency, non-Recovery) after recording at least one urge-type pause (reachable via the existing "quit early"/abort flow that still persists a session with `pauses`). On Dashboard, `today.focusCount`/`.returned` correctly show 0 for that session (matching "Sub-60s reps do not count"), but `todayUrges` (the local recompute, no countable-rep gate) still counts the urge pause from that same excluded session — rendering "0 reps · 0 returns · 1 urge": a countable-rep-count of zero next to a nonzero urge count for a rep the app's own convention says doesn't exist yet.
- **Why it fails:** Two compounding problems: (1) duplicated logic instead of a call to the shared `getUrgeCount` helper, so any future change to that helper's definition silently doesn't propagate to Dashboard; (2) `todaysSessions` has no `isCountableFocusRep` gate, unlike the sibling reps/returns numbers computed via `getTodaySummary`.
- **User impact:** A user who has not logged any "real" rep today can see a false-positive urge tally on the Dashboard's headline stat strip.
- **Why current tests miss it:** `getDashboardTodayStats` is a private, unexported function with no dedicated unit tests (unlike `getUrgeCount`/`getTodaySummary`, which are unit-testable exported utilities); no existing test constructs a sub-60s session with an urge-type pause specifically to exercise this path.
- **Verification limit:** Deterministic from source; a UI replay would only additionally confirm the exact visible contradictory strip.
- **Secondary observation (same function, not itself a bug):** `todayFocusMinutes` and `lastRep`, also computed inside `getDashboardTodayStats`, are returned but never used anywhere in `DashboardScreen.tsx` — dead computation duplicating logic that would be another drift candidate if it were ever wired up.

### F-099 — Analytics' "Latest milestone" spotlight doesn't show the most recently unlocked achievement; it shows the highest-index unlocked item in a fixed static list

- **Severity:** Medium (a labeled "most recent" claim can be false indefinitely — a new unlock can silently fail to update the spotlight).
- **Status:** Confirmed by source inspection of the selection logic versus the achievement data model's total lack of a timestamp field; no app changes made.
- **Affected code:**
  - `mobile/src/screens/AnalyticsScreen.tsx:309` (`const latestMilestone = achievements.filter(a => a.unlocked).slice(-1)[0] ?? null;`), consumed by `MilestoneSpotlight` (lines 1632-1652, rendering the literal label "Latest milestone" at line 1645).
  - `mobile/src/shared/lib/achievements.ts:171-180` (`getAchievements()`'s `items` array has a fixed, hardcoded order: `first-catch`, `delay-win`, `returned-once`, `returned-three`, `pattern-found`, `friction-builder`, `clean-rep`, `longer-fuse`, `range-unlock`, `comeback-rep`).
  - `mobile/src/shared/lib/achievements.ts:28-35` (`Achievement` type carries no timestamp/unlock-date field at all).
- **Deterministic repro:** A user unlocks `comeback-rep` (array index 9, last) on day 1. On day 10 they unlock `range-unlock` (array index 8) for the first time. The spotlight still shows `comeback-rep` as the "Latest milestone" because it has a higher array index, even though `range-unlock` was unlocked nine days later.
- **Why it fails:** `.slice(-1)[0]` simply returns whichever unlocked achievement happens to sit last in the fixed array, not the one unlocked most recently in time — there is no timestamp anywhere in the data model to determine actual unlock order.
- **User impact:** Any time a user's next-unlocked achievement has a lower array index than an already-unlocked one, the spotlight silently keeps showing the old achievement and never updates to celebrate the new unlock, making the "Latest" label false indefinitely.
- **Why current tests miss it:** No unit test asserts "latest" against a timeline of session dates — the label's semantic claim is never checked against actual chronological unlock order, only against static array position, which trivially "passes" any test built from the same fixed list.
- **Verification limit:** Deterministic from source.

### F-100 — Paywall CTA button's hardcoded "7-day free trial" string is independent of the configured trial length and can silently drift from the trial badge shown on the same screen

- **Severity:** Low-Medium (a display inconsistency, not currently manifesting, but latent because the two strings are only kept in sync by coincidence).
- **Status:** Confirmed by source inspection of two independently-maintained trial-length literals; no app changes made.
- **Affected code:**
  - `mobile/src/shared/constants/premiumGate.ts:6` (`PREMIUM_GATE_CTA_LABEL = 'Start 7-day free trial'`, a literal string, independent of `trialDays`).
  - `mobile/src/shared/constants/paywall.ts:44-49,82-84` (`PAYWALL_TRIAL.trialDays = 7`; `PAYWALL_TRIAL_BADGE` computed as `` `${PAYWALL_TRIAL.trialDays}-day free trial` ``, so it updates automatically if `trialDays` changes).
  - `mobile/src/shared/components/PaywallView.tsx:255` (trial badge), `:326` (CTA button via `PaywallContinueButton`, label sourced from `PAYWALL_CTA_LABEL` → `PREMIUM_GATE_CTA_LABEL`).
- **Deterministic repro:** Bump `PAYWALL_TRIAL.trialDays` to e.g. `14`. The trial badge on the paywall screen will read "14-day free trial" while the CTA button on the same screen still reads "Start 7-day free trial" — they currently agree only because both happen to say "7".
- **Why it fails:** Two independently-maintained trial-length literals live in two different constants files with no shared reference.
- **User impact:** A future trial-length change (a routine product/pricing adjustment) will silently produce a self-contradictory paywall screen unless both constants are remembered and updated together.
- **Why current tests miss it:** `mobile/tests/betaPaywallCopy.test.ts` only asserts `PAYWALL_TRIAL_BADGE === '7-day free trial'` (its own hardcoded literal) and never cross-checks it against `PREMIUM_GATE_CTA_LABEL`, so this test would only catch half of any future drift.
- **Verification limit:** Deterministic from source; not currently manifesting since both values happen to match today.

### F-101 — Beta-mode trial-confirmation screen keeps "trial"/"billing" header language even when the body correctly says there is no trial and billing is off

- **Severity:** Low-Medium (a confusing, internally contradictory screen for beta users specifically).
- **Status:** Confirmed by source inspection of the static header/subhead versus the conditionally-swapped body content; no app changes made.
- **Affected code:** `mobile/src/screens/OnboardingScreen.tsx:1197,1200` (static header "How your trial works." and subhead "Review the trial, reminder, and billing details before the final tap."), contrasted with `:1127-1149` (`betaBeats`, which correctly swaps the body content to "Nothing to pay" / "Billing is not switched on" when `PAYWALL_LIVE` is false).
- **Deterministic repro:** In beta mode (`PAYWALL_LIVE === false`), reach the trial-confirmation onboarding step. The header above the content reads "How your trial works," promising trial/billing details, immediately above body copy stating there is no trial and billing is not switched on.
- **Why it fails:** The code correctly swaps the body content based on `PAYWALL_LIVE` but never swaps the title/subhead above it — the header/subhead were never wired into the same conditional.
- **User impact:** Beta testers see a self-contradictory screen: a header promising trial/billing details directly above copy explicitly saying there is neither.
- **Why current tests miss it:** `mobile/tests/betaPaywallCopy.test.ts` only tests the `constants/paywall.ts` exports, not JSX strings rendered directly in `OnboardingScreen.tsx`; "How your trial works" occurs exactly once in the codebase and is not covered by any test.
- **Verification limit:** Deterministic from source; a UI replay in beta mode would confirm the exact visible contradiction.

### F-102 — Onboarding's guided-rep tutorial shows the literal word "Other" instead of a real escape-route name, because onboarding's "Other" option never collects free text

- **Severity:** Low-Medium (cosmetic/copy bug, no crash or data corruption — but it's the very first "your urge, named" moment new users see).
- **Status:** Confirmed by source inspection of the onboarding "Other" selector versus the guided-rep display logic; no app changes made.
- **Affected code:**
  - `mobile/src/screens/OnboardingScreen.tsx:1470` (`const primaryRoute = escapeRoutes[0] ?? 'your phone';`), rendered at `:1736` ("Right now it's {primaryRoute}.") and `:1827` (the "Your pull" chip: `<Text ...>{primaryRoute}</Text>`).
  - `mobile/src/screens/OnboardingScreen.tsx:155-172` (`OtherRouteButton` calls `onPress('Other')` with no accompanying text input — `escapeRoutes` is typed `EscapeRoute[]` and "Other" is stored as the bare literal string, never a custom label).
- **Deterministic repro:** During onboarding Step 4 ("Escape Routes"), select only the "Other" chip (or select it first before any named route) and continue to Step 5 (guided rep). When the scripted urge fires (~4s into the rep), the banner reads "Right now it's Other." and, on tapping "I want to escape," the surf screen's "Your pull" chip also displays the bare word "Other."
- **Why it fails:** Onboarding's `OtherRouteButton` never captures custom text at all — no `TextInput`, no `customRoute`/`otherRouteText` state anywhere in `OnboardingScreen.tsx`.
- **Not F-081:** F-081 is `EmergencyUrgeSheet` failing to substitute a user's already-saved `customDefaultEscapeRoute` preference. F-102 is one level earlier in the pipeline — there is no preference to substitute yet, because onboarding's own escape-route collection step never gathers custom text in the first place.
- **User impact:** A nonsense sentence ("Right now it's Other.") undercuts the pedagogical intent of the guided rep specifically for users whose primary trigger doesn't fit the preset list — the very first "your urge, named" moment new users see.
- **Why current tests miss it:** No test drives the "select Other only" path through onboarding into the guided-rep screen and asserts on the urge-banner or surf-chip text; the bug requires a specific selection order in Step 4 that isn't the default/happy-path route.
- **Verification limit:** Deterministic from source; a UI replay would confirm the exact visible nonsense sentence.

### F-103 — Consecutive-consistent-weeks streak retroactively applies the CURRENT training-frequency target to all historical weeks, so changing the target rewrites past streaks

- **Severity:** Medium (a genuine multi-week consistency streak can silently collapse to 0 — or be falsely granted — purely because the user later changed their target, with no change to their actual training history).
- **Status:** Confirmed by direct source inspection of the streak-walking loop; no app changes made.
- **Affected code:** `mobile/src/shared/lib/weeklyConsistency.ts:75-79`:
  ```
  let consecutiveConsistentWeeks = 0;
  let cursor = daysTrainedThisWeek >= targetDays ? weekStart : previousLocalWeekStart(weekStart);
  for (; (weeks.get(cursor)?.size ?? 0) >= targetDays; cursor = previousLocalWeekStart(cursor)) {
    consecutiveConsistentWeeks++;
  }
  ```
  `targetDays` is the single value resolved for `now` (from `userState.preferences?.trainingFrequency`) and is reused unchanged for every prior week's day-count comparison — the function has no concept of a target that varied over time.
- **Deterministic repro:** A user trains 3 days/week for 4 weeks under `trainingFrequency = 3` (a genuine 4-week streak). They then raise their target to 5. On the very next call to `getWeeklyConsistency`, all 4 historical weeks — which only ever had 3 trained days — now fail the `>= targetDays` (5) check, and `consecutiveConsistentWeeks` collapses to 0 even though nothing about those weeks changed. Conversely, lowering the target from 5 to 2 would retroactively "grant" a streak for weeks that never actually met the higher bar the user was working toward at the time.
- **Why it fails:** `trainingFrequency` is a single scalar in user preferences, and the streak-walking loop compares every historical week's actual day count against that one live value, not against whatever frequency was in effect during that week.
- **User impact:** A user who raises their training goal (an encouraged, positive action) can be punished with a silently reset streak; a user who lowers their goal can be falsely credited with a streak they never actually earned.
- **Why current tests miss it:** Every test in `mobile/tests/weeklyConsistency.test.ts` calls `getWeeklyConsistency` with one fixed `targetDays` for the whole session list — none construct a history where the target differs between past weeks and now.
- **Verification limit:** Deterministic from source; this is inherent to the function's signature (one `targetDays` in, applied uniformly), not a hypothetical edge case.
- **Note:** This same pass confirmed `weeklyConsistency.ts` is otherwise DST-safe (uses local-calendar `Date` field mutation throughout, unlike the F-008 files) and has no divergence between Dashboard/Analytics call sites (both share the same implementation and inputs).

### F-104 — Analytics "trend" direction is driven by a single noisy week, not a smoothed multi-week signal, despite a full 6-week series already being computed

- **Severity:** Medium (a confidently-labeled trend direction can flip off one atypical session, contradicting the steadier pattern visible in the same card's own sparkline).
- **Status:** Confirmed by direct source inspection of the comparison-window logic and its confidence gate; no app changes made.
- **Affected code:** `mobile/src/shared/lib/progressTrend.ts:130-161` (`build()`; `current = series[last]`, `previous = series[prev]` at lines 137-138 compare only the newest window (index 5) to the one before it (index 4); the "confidence" gates at lines 155-160 — `fuseDataPoints >= 3`, `returnAttempts >= 3` — only guarantee enough *combined* data points across those two windows, not that either individual window has more than one sample; the Focus Time metric has `confident: true` hardcoded at line 161 with no minimum-sample gate at all).
- **Deterministic repro (First Urge metric, flatBand = 0.5 min):** Prior week (index 4): two sessions with `firstUrgeMinute` = 20 and 20 → bucket average 20. Current week (index 5): one session with an unusually early urge, `firstUrgeMinute` = 1. `fuseDataPoints = 1 + 2 = 3` → `confident: true`. `delta = 1 - 20 = -19` → `direction: 'down'`, caption "Try a shorter next rep" — even though the other 4 weeks in the rendered sparkline may show steady improvement. The same pattern applies to the Return Rate metric: 1 attempt this week (returned) vs. 2 attempts last week (1 returned) yields a confidently-labeled "Returning more often" off a single urge.
- **Why it fails:** The confidence gate checks the sum of data points across both compared windows, not the minimum count within either individual window, so one atypical week with a single sample can fully determine the reported direction.
- **User impact:** A user can be told their trend is declining (or improving) based on one unusual session, contradicting the steadier multi-week pattern the same card's own sparkline shows.
- **Why current tests miss it:** There is no test file for `progressTrend.ts` anywhere under `mobile/tests` — `getProgressTrend` appears in zero test files, unlike `getUrgeInsights`/`getCategoryAnalytics`, which are exercised elsewhere. The comparison-window behavior is entirely unverified.
- **Verification limit:** Deterministic from source.
- **Note:** This same pass confirmed the "most common escape route/category/peak-hour" tie-breaking is deterministic (stable sort + insertion-ordered Maps, not a bug), all divisions in `urgeInsights.ts`/`progressTrend.ts`/`categories.ts` are properly zero-guarded, category analytics correctly excludes sub-60s/Recovery sessions consistent with the rest of the app, and no array-mutation side effects were found in any of the three files reviewed.

### F-105 — Onboarding's Focus Baseline reveal step (6) has no way to navigate back and fix an earlier answer, despite dead code showing back-navigation was intended

- **Severity:** Low-Medium (a user who wants to change an earlier onboarding answer before committing to the paywall has no path back).
- **Status:** Confirmed by direct source inspection of the step-index state machine's `back()` function versus its only call site's render gate; no app changes made.
- **Affected code:**
  - `mobile/src/screens/OnboardingScreen.tsx:325-328` (`back()` explicitly special-cases `prev === 6`: `if (prev === 6 && !GUIDED_REP_ENABLED) return 4;`).
  - `mobile/src/screens/OnboardingScreen.tsx:440-444` (the only UI element that calls `back` is an `IconButton` gated by `{step > 1 && step <= 4 && (...)}` — rendered only on steps 2, 3, 4).
  - `mobile/src/screens/OnboardingScreen.tsx:665-667` (step 6, Focus Baseline reveal, renders only a forward `Continue →` button).
- **Deterministic repro:** Run onboarding to step 6 (Focus Baseline reveal). There is no back arrow, gesture, or other affordance to return to step 3 (Rhythm) or step 4 (Escape Routes) to change an answer before committing to the paywall — the only way out is forward to the paywall or fully exiting onboarding.
- **Why it fails:** The `back()` function was evidently written to support back-navigation from the reveal screen — it explicitly guards the `GUIDED_REP_ENABLED` skip case for `prev === 6` — but the corresponding UI control was either never added or was removed and the logic left behind, making this an unreachable branch in the step machine.
- **Not F-062/F-102:** those are content bugs within steps 3/4/5 themselves; F-105 is a step-machine-level gap in step 6's own navigation affordances.
- **User impact:** A user who notices they want to change their training rhythm or escape routes while viewing their Focus Baseline reveal has no way to go back and fix it short of abandoning onboarding entirely.
- **Why current tests miss it:** There is no dedicated onboarding-navigation test exercising step-to-step back transitions; the branch is reachable in principle (guarded by runtime state, not unreachable syntactically), so only manual UI tracing catches it.
- **Verification limit:** Deterministic from source; a UI replay would confirm the exact missing back affordance.

### F-106 — New/edited categories have no color-uniqueness check, and the add form always seeds the same default color, so categories routinely end up visually identical

- **Severity:** Low-Medium (a real usability regression against the app's own default-data expectation, though not data-corrupting).
- **Status:** Confirmed by source inspection of the add/edit color paths and the total absence of any color-validation helper; no app changes made.
- **Affected code:**
  - `mobile/src/screens/CategoryManagementScreen.tsx:113` (`const [newColor, setNewColor] = useState<string>(CATEGORY_COLOR_PALETTE[0]);`).
  - `mobile/src/screens/CategoryManagementScreen.tsx:168-180` (`addCategory` persists the new category with no check against colors already in `draft`; resets `newColor` back to `CATEGORY_COLOR_PALETTE[0]` after every add).
  - `mobile/src/screens/CategoryManagementScreen.tsx:240-251` (`ColorSwatch` picker used for both add and edit lets any palette color be applied with no collision check).
  - `mobile/src/shared/lib/categories.ts:87-101` (`validateCategoryName` validates name uniqueness only; there is no equivalent color-uniqueness helper anywhere in the file).
  - `mobile/src/shared/constants/categories.ts:34-39` (`DEFAULT_CATEGORY_DEFS` confirms the app ships 5 default categories using 5 *different* palette entries — a real color-uniqueness expectation exists in the default data, but nothing enforces it going forward).
- **Deterministic repro:** On a fresh install (default categories include "Work" at palette index 0), open Manage categories → tap "Add category" → type "Personal" → tap Add without touching the color swatches. The new category is created with the same default color as "Work". Both now render with the same colored dot in every category picker chip list and the same bucket color in category analytics, distinguishable only by the text label.
- **Why it fails:** No uniqueness constraint (or even a "next unused palette color" auto-pick) exists for `RepCategory.color`; the add form always seeds from the same fixed index, and the edit swatch grid never filters out or warns about colors already claimed by other active categories.
- **User impact:** A user who adds several categories without manually picking a distinct color ends up with visually indistinguishable category dots throughout the app, distinguishable only by reading the text label.
- **Why current tests miss it:** `mobile/tests/categories.test.ts` exercises name-duplicate detection but has no assertion about color, since no color-validation function exists to test.
- **Verification limit:** Deterministic from source.
- **Note:** This same pass also confirmed category reordering safely interacts with the soft-delete tombstone system (a tombstoned category's position cannot be resurrected/corrupted by a reorder), there is no separate/less-strict inline-create validation path (only one path exists, routed through the same `CategoryManagementScreen`), no icon/emoji field exists on the category type at all, and "no category"/cleared-selection is handled consistently as `string | null` across every consumer (`PlanSessionScreen`, `SettingsScreen`, `LogScreen`).

### F-107 — Recovery screen's Focus Tank preview renders a literal "-&gt;" string instead of a real arrow, inconsistent with the identical widget on Plan Session

- **Severity:** Low (cosmetic copy inconsistency).
- **Status:** Confirmed by direct source comparison against the equivalent widget in a sibling screen; no app changes made.
- **Affected code:** `mobile/src/screens/RecoveryScreen.tsx:199` (`{tankPreview.currentPct}% {'-&gt;'} {tankPreview.afterPct}% remaining`), contrast `mobile/src/screens/PlanSessionScreen.tsx:623` (the near-identical "current% → after%" preview row uses an actual Unicode arrow `→`).
- **Deterministic repro:** Open the Recovery screen and observe "75% -&gt; 40% remaining" instead of "75% → 40% remaining" as shown on the Plan screen for the equivalent widget.
- **Why it fails:** RecoveryScreen was written independently of PlanSessionScreen's later copy fix and never picked up the same glyph.
- **User impact:** A visibly broken-looking arrow (literal HTML-entity-like text) on one of two otherwise-identical preview widgets.
- **Why current tests miss it:** No snapshot/string-content test compares the two screens' shared "Focus Tank preview" copy for consistency.
- **Verification limit:** Deterministic from source.

### F-108 — Recovery reset guidance text has a singular/plural grammar bug for a 1-minute custom duration

- **Severity:** Low (cosmetic copy bug).
- **Status:** Confirmed by direct source inspection of the custom-duration input path; no app changes made.
- **Affected code:** `mobile/src/screens/RecoveryScreen.tsx:134-136` (`Take {duration} minutes to downshift. Come back with less friction.`); `duration` can be set to `1` via the "Custom..." input, which reuses `parseDurationMinutes`/`DURATION_MIN_MINUTES = 1` from `mobile/src/shared/components/textInputSheetInput.ts:25,35`.
- **Deterministic repro:** Tap "Custom...", enter `1`, submit — the guidance text now reads "Take 1 minutes to downshift."
- **Why it fails:** No singular/plural branch exists for the interpolated `duration` value; none of the preset buttons (`standardDurations = [5,10,15,30]`) can trigger this, so it's only reachable via the custom-duration text sheet.
- **User impact:** A grammatically incorrect sentence for the one duration value most likely to be entered by a user wanting the shortest possible reset.
- **Why current tests miss it:** No test drives the custom-duration sheet down to `duration === 1` and asserts the rendered guidance string.
- **Verification limit:** Deterministic from source.

### F-109 — `startChallenge` only guards against `activeChallenges`, never `completedChallenges`, so a completed challenge can be re-started and produce a duplicate completion entry plus a duplicate celebration

- **Severity:** Medium (currently gated by a single call site's caller discipline rather than by the library function itself — a real invariant gap, not yet reachable through today's UI).
- **Status:** Confirmed by direct source inspection and a pure-function repro; not currently reachable through the app's single existing call site, but the guard gap is real and unenforced at the library level.
- **Affected code:**
  - `mobile/src/shared/lib/challenges.ts:124-130` (`startChallenge` checks only `(userState.activeChallenges || []).some(c => c.id === challengeId)`, never `completedChallenges`).
  - `mobile/src/shared/lib/challenges.ts:132-161` (`syncChallengeProgress` unconditionally appends to `newCompleted` whenever `progress >= def.target`, with no check for "is this id already in `completed`").
- **Deterministic repro (pure function, no React needed):**
  ```ts
  let state = { ...emptyUserState, completedChallenges: [{ id: 'starter-3day', startDate: '2026-01-01', progress: 3, completedAt: 1 }] };
  state = startChallenge(state, 'starter-3day'); // succeeds — no guard against completed ids
  // add 3 qualifying focus sessions on 3 consecutive days...
  const { state: synced, newlyCompleted } = syncChallengeProgress(state);
  // synced.completedChallenges now has TWO 'starter-3day' entries; newlyCompleted fires a duplicate celebration
  ```
- **Why it fails:** Neither function enforces the "a challenge can only be completed once" invariant itself — it currently relies entirely on the single call site (`AppRoot.tsx:594`, gated by `getSuggestedChallenge()`, which does exclude completed IDs) never invoking `startChallenge` with an already-completed ID. Any future code path (a "do it again" UI, a batched-update race, or a second trigger point) would go straight through this open gap with no defense in the library function.
- **User impact today:** None — not reachable through current UI. This is a latent invariant gap, flagged per the same "confirmed dormant gap" convention as F-061.
- **Why current tests miss it:** No unit test exercises `startChallenge` with a pre-populated `completedChallenges`, and no test asserts `completedChallenges` never contains duplicate IDs after `syncChallengeProgress`.
- **Verification limit:** Deterministic from source and a pure-function repro; not currently exercised by any live UI path.

### F-110 — `getChallengeById` resolves duplicate challenge-definition IDs via `.find()`, silently picking the first match instead of failing loudly

- **Severity:** Low (a data-authoring-time trap, not currently exploitable — all three live challenge IDs are unique today).
- **Status:** Confirmed by direct source inspection of the lookup implementation; not currently reachable since no duplicate ID exists in the live data.
- **Affected code:** `mobile/src/shared/lib/challenges.ts:76-78` (`getChallengeById` returns `CHALLENGES.find(c => c.id === id)` — `CHALLENGES` is a plain array with no uniqueness enforcement, no `Set`/`Map`-keyed construction, no dev-time assertion).
- **Deterministic condition:** If a future data-authoring change added a second entry reusing an existing `id` (e.g. a copy-pasted challenge definition with the `id` field left unedited), every lookup via `getChallengeById` — used by `getActiveChallengeViews`, `syncChallengeProgress`, and `getSuggestedChallenge`'s exclusion sets — would transparently resolve to whichever definition appears earlier in the array. The second definition would become permanently unreachable with no error or warning.
- **Why it fails:** No uniqueness check exists anywhere in the challenge-definition loading/lookup path.
- **User impact today:** None — all three live IDs (`starter-3day`, `return-trio`, `deep-cut`) are unique. This is a latent authoring-time trap that would ship silently if ever violated.
- **Why current tests miss it:** No test asserts `CHALLENGES.map(c => c.id)` are unique.
- **Verification limit:** Deterministic from source; not currently exercised since no duplicate exists in the live data.
- **Note:** This same pass confirmed challenge overlapping-completion criteria are handled correctly by design (multiple challenges can legitimately complete from the same session and the celebration correctly joins them), no challenge criteria function is unsatisfiable, and stamina/challenge progression have no incorrect cross-coupling.

### F-111 — Weekly recap notification body is 100% static and never computes or shows any actual weekly stat, despite promising a personalized summary

- **Severity:** Medium (misleading, non-functional core-content promise on a recurring weekly notification — distinct from F-005/F-006, which are about scheduling/timing, not content).
- **Status:** Confirmed by direct source inspection and exhaustive repo-wide grep for any "recap"/"strongest skill" computation; no app changes made.
- **Affected code:** `mobile/src/shared/lib/notifications.ts:104-110`:
  ```
  requests.push({
    identifier: `${DAILY_REMINDER_PREFIX}weekly`,
    content: { title: 'Weekly recap', body: 'See your strongest skill of the week.' },
    ...
  ```
- **Deterministic repro:** Enable notifications, inspect the `tempo-daily-weekly` request content at any time. The body string is a hardcoded literal with zero template interpolation. `dailyReminderRequests()` receives only `trainedRange`, `trainingDays`, and `trainingTime`; it has no access to reps-completed, minutes-trained, streak, or "strongest skill" data, and no such computation exists anywhere in the file or its callers. A repo-wide grep for "strongest skill"/"recap" finds this line as the only place either phrase appears — nothing computes it.
- **Why it fails:** The notification's own copy promises a personalized summary of the past week, but the implementation never assembles any recap data — it is indistinguishable, in code, from a generic re-engagement nudge that happens to use recap-flavored copy.
- **User impact:** Users who open the app expecting a personalized "your strongest skill this week" summary get the exact same static sentence every single week regardless of actual performance — including on weeks where they did zero reps, which is materially misleading copy for a product whose stated direction emphasizes "analytics clarity."
- **Why current tests miss it:** `mobile/tests/notifications.test.ts` (per F-005) only asserts scheduling mechanics (identifiers, trigger type/weekday, request counts) for the weekly recap entry — no test asserts the recap `body` content or checks it against any session/stats data, because no such data path exists to test.
- **Verification limit:** Deterministic from source and an exhaustive grep; nothing to verify further since the gap is the total absence of the promised computation.
- **Note:** This same pass checked notification pluralization, undefined/NaN interpolation risk, variant-rotation logic, and the idle wrap-up nudge's copy — all confirmed clean, with no distinct new bugs beyond the already-known F-041 timing issue.

### F-112 — Log's pinned-day navigation has no earliest-day floor or future-day ceiling; both chevrons stay enabled forever once a day is "pinned"

- **Severity:** Medium (a user can navigate indefinitely into guaranteed-empty past days, or in principle into the future, with no boundary ever disabling the affordance).
- **Status:** Confirmed by direct source inspection of the pinned-day step function versus the correctly-bounded in-window case; no app changes made.
- **Affected code:** `mobile/src/screens/LogScreen.tsx:232-243` (`stepPinnedDay`), `:244-251` (`goOlder`, `goNewer`; corrected 2026-09-06 re-verification pass — original citation of 232-243 for all three functions was imprecise, `goOlder`/`goNewer` actually sit just below at 244-251), `:567-568` (`canGoOlder`/`canGoNewer` passed to `LogDayBar` — both unconditionally `true` whenever `pinnedDayKey !== null`, regardless of direction).
- **Deterministic repro:** Reach a pinned day (e.g. an Analytics drill-down passes an `initialDayKey` older than 7 days via `resolveDayKeySelection`, which pins it since its offset ≥ `LOG_DAY_WINDOW`). From there, repeatedly tap the "older" chevron: `stepPinnedDay(+1)` walks the pinned key one calendar day further into the past every tap, forever — with no check against the user's actual earliest session (`getEarliestSessionDayOffset` is imported nowhere in this file) — showing an unbroken string of guaranteed-empty days with the "older" arrow still visibly enabled. Symmetrically, a pinned day ever in the future relative to `now` (nothing in `resolveDayKeySelection`/`dayKeyForOffset` prevents this) would let "newer" increment the date further into the future indefinitely, since a negative offset never re-enters the `[0, windowSize)` range that would unpin it.
- **Why it fails:** Unlike the in-window (unpinned) case, which correctly clamps via `Math.min(LOG_DAY_WINDOW - 1, ...)`/`Math.max(0, ...)`, the pinned-day step function has no floor/ceiling check at all.
- **User impact:** A user can tap the "older" chevron indefinitely on a pinned day and see nothing but empty days forever, with no visual signal that they've gone past any meaningful boundary.
- **Why current tests miss it:** Existing Log tests exercise bounded in-window date navigation and single explicit `initialDayKey` resolutions, not repeated stepping away from a pinned day toward its unbounded past/future edge.
- **Verification limit:** Deterministic from source; a UI replay would confirm the exact endless-empty-day presentation.

### F-113 — Rapid double-tap on Log's bounded (in-window) day chevrons can silently absorb one of the two taps

- **Severity:** Low-Medium (an under-count, distinct from the already-known double-fire bug class — a tap is silently lost rather than duplicated).
- **Status:** Confirmed by direct source inspection of the render-scoped offset capture; no app changes made.
- **Affected code:** `mobile/src/screens/LogScreen.tsx:215` (`const offset = typeof dayView === 'number' ? dayView : 0;`, computed once per render), `:244-251` (`goOlder`/`goNewer` call `setDayView(Math.min(LOG_DAY_WINDOW - 1, offset + 1))`/`setDayView(Math.max(0, offset - 1))` using the render-scoped `offset` constant rather than a functional updater).
- **Deterministic repro:** Fast double-tap a day chevron before React commits the first state update (both `onPress` events land in the same batch). Both closures read the same stale `offset` and both write the identical resulting value — two taps move the view by only one day instead of two.
- **Why it fails:** `setDayView` is called with a plain computed value rather than the functional updater form (`setDayView(prev => ...)`), so two closures captured in the same render both compute from the same pre-update `offset`.
- **Not F-089/F-094:** those findings are re-entrant duplicate side-effect firings from a missing submit guard. F-113 is the opposite shape — no duplicate effect fires, but a tap is silently eaten.
- **User impact:** A fast double-tap on a day-navigation chevron silently only moves one day instead of two, which can confuse a user trying to quickly scan back several days.
- **Why current tests miss it:** No test dispatches two `onPress` calls synchronously against the day-step buttons within the same render/commit cycle.
- **Verification limit:** Deterministic from React closure/batching semantics.
- **Note:** RecoveryScreen has no day-by-day chevron navigation at all (only a "Hide/View history" toggle), so this pass's scope narrowed entirely to LogScreen. Also confirmed clean: the zero-sessions-ever case (chevrons aren't rendered at all when there's nothing loggable) and label/data sync (both windowed and pinned paths derive their label and sessions from the same `dayKey` in the same `useMemo`, so no drift is possible).

### F-114 — `LineChart` has no guard against non-finite values; a `null` data point silently plots as a false-zero dip, and `undefined`/`NaN` corrupt the SVG path and render literal "NaN%" in the tooltip/accessibility label

- **Severity:** Medium (currently latent since all live callers pre-sanitize their data, but a genuine, unguarded defect in a shared, reusable component).
- **Status:** Confirmed by direct source inspection of the coordinate math and its unguarded propagation into the SVG path string and UI text; no app changes made.
- **Affected code:**
  - `mobile/src/shared/components/Charts.tsx:247-252` (per-point y-coordinate: `const y = padY + (1 - Math.max(0, Math.min(1, value))) * innerHeight;`, no `Number.isFinite(value)` check anywhere).
  - `mobile/src/shared/components/Charts.tsx:296` (accessibility label: `` `${...}: ${Math.round(values[index] * 100)}% return rate` ``).
  - `mobile/src/shared/components/Charts.tsx:322-325` (tooltip render: `` `${Math.round(activeValue * 100)}%` ``).
- **Deterministic repro:** Render `<LineChart values={[0.4, null, 0.6]} ... />` — `Math.min(null, 1)` coerces `null` to `0`, so the middle point silently renders pinned to the chart's baseline (a real "0%" is indistinguishable from a missing data point). Render `<LineChart values={[0.4, undefined as any, 0.6]} ... />` — any arithmetic with `undefined`/`NaN` propagates `NaN`, producing an invalid coordinate token (e.g. `L142,NaN`) inside the concatenated SVG path string, which invalidates path parsing from that point forward (the rendered line truncates or fails to draw). The same unguarded value flows into the tooltip and accessibility label, so a sighted user who taps that point sees literal "NaN%," and a screen-reader user hears "NaN percent return rate."
- **Why it fails:** No finite-value guard exists anywhere in the component before the coordinate arithmetic or the string interpolation into path/label/tooltip.
- **User impact today:** None currently — all live call sites (`AnalyticsScreen.tsx:1069,1288`) either hardcode clean literal arrays or pre-guard with `point.returnRate || 0` before passing into `LineChart`. This is a latent defect that would manifest the moment any future caller passes a sparse/optional data source (e.g. per-day return rate with days that have no data) without pre-sanitizing.
- **Why current tests miss it:** Nothing exercises the component's own boundary with a gap in the middle of a real series, since current usage always pre-sanitizes before calling in.
- **Verification limit:** Deterministic from source and SVG/JS coercion semantics; not currently reachable through any live caller.

### F-115 — `SegmentedProgressArc` has no NaN guard on `total`; a non-finite total collapses the entire progress ring (including its unfilled track) to nothing, unlike the sibling `ProgressArc` which degrades gracefully

- **Severity:** Medium (a progress indicator can silently vanish entirely under bad input, with no visible fallback ring the way the sibling component provides).
- **Status:** Confirmed by direct source inspection of the segment-count computation and its propagation through `Array.from`; no app changes made.
- **Affected code:**
  - `mobile/src/shared/components/Charts.tsx:179-180` (`const segmentCount = Math.max(1, Math.round(total));`).
  - `mobile/src/shared/components/Charts.tsx:192-201` (`const segments = Array.from({ length: segmentCount }, ...)`).
  - Contrast: `ProgressArc` (lines 124, 136) clamps `value` with `Math.max(0, Math.min(1, value))` and its `track` path uses fixed angles independent of the (possibly-NaN) value, so it always shows at least the track ring even on bad input.
- **Deterministic repro:** Call `SegmentedProgressArc({ total: 0/0, filled: 2, ... })` (`total={NaN}`). `Math.round(NaN) === NaN`, and per the ECMAScript spec `Math.max` returns `NaN` if any argument is `NaN` (the `1` does not "win"), so `segmentCount = NaN`. `Array.from({length: NaN}, ...)` applies `ToLength`, which clamps `NaN` to `0`, so `segments` becomes an empty array. The component renders `<G>{segments.map(...)}</G>` with nothing inside — no filled arc and no unfilled track either, since (unlike `ProgressArc`) the track segments only exist as entries in this same array. The whole progress indicator silently vanishes.
- **Why it fails:** `Math.max(1, Math.round(total))` is not actually a safe floor — it only protects against `total <= 0`, not against `total` being `NaN`, since `Math.max` propagates `NaN` regardless of its other arguments.
- **User impact today:** The one production call site (`AnalyticsScreen.tsx:826-827`) pre-clamps with `Math.max(1, stamina.completionsRequired)`, which itself does not protect against `stamina.completionsRequired` being `NaN` — if the stamina/level calculation ever produces `NaN` (e.g. a divide-by-zero in a leveling formula), the redundant-looking caller-side clamp gives false confidence while the component still renders nothing.
- **Why current tests miss it:** Today's usage never exercises `total=NaN` inside the component itself, since the one caller's clamp looks (but isn't actually) sufficient.
- **Verification limit:** Deterministic from source and `Array.from`/`Math.max` NaN-propagation semantics; not currently reachable unless the upstream stamina calculation itself produces NaN.
- **Note:** This same pass confirmed `ProgressArc`'s clamp correctly handles out-of-range/NaN input without visual corruption, `LineChart`'s single-point and flat-line cases are explicitly guarded, and `Charts.tsx` performs no internal color lookup (colors arrive pre-resolved via props), so no in-file color-fallback bug exists to report.

### F-116 — Log's RepCard fabricates a "Target" value and a fake 100% "Hit" rate for sessions with no real target, disagreeing with the same rep's own detail modal

- **Severity:** Medium (a visible, confidently-displayed data point that is entirely fabricated, and directly contradicts the correct handling one tap away on the same screen).
- **Status:** Confirmed by direct source inspection contrasting RepCard's fallback logic with `LogScreen`'s explicit "No target" sentinel for the identical field; no app changes made.
- **Affected code:**
  - `mobile/src/shared/components/RepCard.tsx:44` (`const target = session.targetDurationMinutes || minutes;` falls back to the session's own rounded actual duration whenever `targetDurationMinutes` is falsy).
  - `mobile/src/shared/components/RepCard.tsx:49` (`Math.round((minutes / target) * 100)` — mathematically always exactly 100% in the fallback case, since `target === minutes`).
  - `mobile/src/shared/components/RepCard.tsx:109,111-113` (renders a `Target` stat and, for non-Recovery sessions, a `Hit` stat showing 100%, even though the session never had a target at all).
  - Contrast: `mobile/src/screens/LogScreen.tsx:431` handles the exact same missing-target case explicitly and correctly: `selected.targetDurationMinutes ? formatDuration(...) : 'No target'`.
- **Deterministic repro:** Manually log a rep via the rep editor leaving the target hours/minutes fields blank/zero (`applyRepEdits` in `mobile/src/shared/lib/repEditor.ts:38` sets `targetDurationMinutes: targetMinutes || undefined`). The resulting session has `targetDurationMinutes: undefined`. Open the Log screen: the card shows `Target: Nm` (N = the actual duration rounded) and `Hit: 100%`. Tap into the detail modal for the identical session: `Target` correctly reads "No target." The two views of the same session disagree.
- **Why it fails:** Same bug class as F-098 — a component computing its own simplified/incorrect derivation instead of using the canonical no-target sentinel already established elsewhere in the same screen.
- **User impact:** A user sees a specific target number and a "100% Hit" badge on a rep that never had a target at all, and the very next tap into the same rep's details tells them the opposite ("No target").
- **Why current tests miss it:** No snapshot/unit test asserts RepCard's stat row against a session lacking `targetDurationMinutes`; existing coverage likely only exercises sessions created via the live timer flow, which always sets a real target.
- **Verification limit:** Deterministic from source.
- **Note:** This same pass confirmed RepCard's status badge and urge count both correctly delegate to the canonical `getRepStatus`/`getUrgeCount` helpers (no F-098-style reimplementation), Recovery sessions are rendered distinctly (correct badge/label, Hit stat suppressed), and duration display uses the same `formatDuration` helper as the detail modal with no rounding disagreement. A minor design inconsistency (no category chip vs. an "Uncategorised" chip for two different "no real category" states) was noted but does not meet the confirmed-bug bar, since soft-deleted categories are already handled correctly by the canonical resolver.

### F-117 — Grabbing a DraggableSheet mid-animation causes an instant visual snap back to a stale position

- **Severity:** Medium (a real, reachable visual glitch — the sheet can appear to teleport during a drag that resumes it while it's still animating).
- **Status:** Confirmed by direct source inspection of the pan gesture's absolute-position write; no app changes made. Structurally untestable by this repo's pure-logic test suite (no React render harness or gesture-handler simulation), so device/simulator replay is the only further verification available.
- **Affected code:** `mobile/src/shared/components/DraggableSheet.tsx:101-106`:
  ```
  const pan = Gesture.Pan()
    .activeOffsetY([-15, 15])
    .failOffsetX([-24, 24])
    .onUpdate(event => {
      translateY.value = resolveSheetDragOffset(event.translationY);
    })
  ```
- **Deterministic repro:** Open a `DraggableSheet` (e.g. the Focus Tank or Level sheet), swipe it down enough to trigger dismissal, and — while the exit `withTiming` animation is still visually sliding the sheet down — touch the sheet's grip/handle again and drag. On touch-down, `event.translationY` resets to 0 (gesture-handler's `translationY` is always cumulative since *this* gesture began), so the very next `onUpdate` frame sets `translateY.value ≈ 0`, snapping the sheet instantly from wherever it was mid-slide (e.g. 40% off-screen) back to fully open. The same snap happens grabbing the sheet during its entrance animation or during a spring-back-to-open.
- **Why it fails:** There is no `.onStart` capturing the sheet's current `translateY.value` as a base offset before applying the new gesture's delta — the code writes `event.translationY` straight into `translateY.value` as an absolute position, which is only correct when the gesture starts from rest.
- **User impact:** A user who grabs a sheet mid-transition sees it visually teleport rather than smoothly following their finger from its actual current position.
- **Why current tests miss it:** This repo's tests are pure-logic (testing helper functions like `resolveSheetDragOffset`/`shouldDismissSheet` in isolation), with no React render harness or reanimated/gesture-handler simulation — there is no way to drive two overlapping gesture lifecycles against a live shared value in this test suite.
- **Verification limit:** Deterministic from source; a device/simulator replay would confirm the exact visible snap.

### F-118 — A redundant second close animation after swipe-dismissing a sheet keeps an invisible, touch-absorbing overlay mounted for up to ~220ms

- **Severity:** Medium (a real dead-zone where taps on content behind a just-dismissed sheet are silently swallowed).
- **Status:** Confirmed by direct source inspection of the double-animation chain; no app changes made.
- **Affected code:**
  - `mobile/src/shared/components/DraggableSheet.tsx:81-99` (visible/rendered effect) and `:107-119` (gesture `onEnd`).
  - On a successful drag-dismiss, `onEnd` runs its own `withTiming` close animation and, only if `finished`, calls `runOnJS(onClose)()` — but this never calls `setRendered(false)`. `onClose` is the parent's handler, which flips the `visible` prop to `false`. That prop flip re-fires the effect at lines 81-99, and since `rendered` is still `true`, the effect's `else if (rendered)` branch starts a **second**, purely redundant close `withTiming` (animating `translateY` from its current position to the same position), and only *this* second animation's `finished` callback calls `runOnJS(setRendered)(false)`, which is what actually unmounts the sheet and, on iOS, the enclosing full-screen `<Modal>`.
- **Deterministic repro:** Swipe-dismiss any `DraggableSheet` and immediately tap where content behind the sheet should now be interactive. For up to ~220ms after the sheet is visually fully off-screen, the transparent `<Modal>` and its full-screen backdrop (`pointerEvents="auto"` unless `pointerEventsBoxNone` is passed) are still mounted, so the tap is swallowed by the invisible backdrop (calling `onClose` again, a harmless no-op) instead of reaching the screen underneath. On iOS this is a real native `Modal`, so it genuinely blocks the tap rather than just being a stray z-index layer.
- **Why it fails:** The gesture-driven close animation's completion callback never synchronizes `rendered` state directly; it goes through a second, independently-triggered animation cycle via the `visible` prop effect instead, doubling the actual unmount delay.
- **Not a duplicate of any modal-stacking finding:** distinct from F-048/F-068, which are about z-order/mounting across different sheets or tab switches — F-118 is a same-sheet, same-dismissal timing gap.
- **User impact:** A user who swipe-dismisses a sheet and immediately taps underlying content can have that first tap silently absorbed by an invisible overlay.
- **Why current tests miss it:** Same structural reason as F-117 — this is a timing race between two independently-triggered animations chained through a JS-thread prop update, requiring an actual render tree and real animation-frame timing to observe.
- **Verification limit:** Deterministic from source; a device/simulator replay would confirm the exact dead-zone duration.
- **Note:** This same pass confirmed `shouldDismissSheet` correctly ORs velocity and distance thresholds (no bug), the component has only two logical positions (no multi-snap-point system to audit), and backdrop opacity correctly derives from the same shared values every frame (no separate desync beyond the F-118 window itself).

### F-119 — Unawaited `seekTo(0)` races with `play()` in the sound engine, so a rapid repeat of the same sound may not actually restart from the beginning

- **Severity:** Low-Medium (defeats the code's own evident intent to restart playback on every trigger).
- **Status:** Confirmed by direct source inspection of the sequencing; no app changes made.
- **Affected code:** `mobile/src/shared/lib/sounds.ts:53-54`:
  ```js
  player.seekTo(0);
  player.play();
  ```
  `AudioPlayer.seekTo()` in `expo-audio` is asynchronous (returns a `Promise<void>`), but it is called without `await`, and `play()` fires immediately on the next line without waiting for the seek to land.
- **Deterministic repro:** Call `playSound('repComplete', true)` twice with e.g. 30-50ms between calls (simulating two rapid urge/rep events) — on a slow seek backend, the second `play()` can start before the first `seekTo(0)`'s promise settles, so the sound plays from wherever the first playback had already reached (not from 0), or the seek completes after `play()` has already started and abruptly relocates an in-flight playback.
- **Why it fails:** The `seekTo(0)` call itself proves the author knew a still-playing player needs rewinding before replaying — the fire-and-forget sequencing simply doesn't wait for that rewind to actually complete.
- **User impact:** A rapid repeat of the same celebratory/notification sound (e.g. two urges close together) can sound wrong — starting mid-clip or abruptly jumping — instead of cleanly restarting.
- **Why current tests miss it:** No timing-sensitive test harness exists for the audio engine; the bug is invisible in mocked test environments where `seekTo` resolves synchronously.
- **Verification limit:** Deterministic from source and `expo-audio`'s documented async `seekTo` behavior; a device replay under real native timing would confirm the exact audible glitch.

### F-120 — No single-flight guard on the lazy `import('expo-audio')`; concurrent first calls during cold start can double-invoke `setAudioModeAsync`

- **Severity:** Low (currently harmless since the re-applied config is static and idempotent, but an unguarded race that would matter the moment the config becomes dynamic).
- **Status:** Confirmed by direct source inspection of the module-caching guard; no app changes made.
- **Affected code:** `mobile/src/shared/lib/sounds.ts:17-24,29` (`getExpoAudio`) — `cachedModule` stays `null` until the `await import(...)` line completes; there is no promise stored/reused for the in-flight import, only the final resolved value is memoized.
- **Deterministic repro:** Call `preloadSound('repComplete')` and `playSound('urge', true)` back-to-back with no `await` between them on a cold app start (before either has been called once). Both calls into `getExpoAudio()` pass the `cachedModule !== null` guard before either import resolves, both call `import('expo-audio')`, and both then call `await cachedModule.setAudioModeAsync(...)` concurrently — a genuinely doubled side-effecting call, not deduplicated by the module system.
- **Why it fails:** The cache check-and-set is not atomic across the async `await import(...)` boundary, so two callers racing during the cold-start window both fall through the guard.
- **User impact today:** None currently, since the re-applied audio-mode config is static and idempotent. Flagged as a latent race that would cause a real bug the moment the configuration becomes dynamic or gains a side effect that isn't safely re-appliable.
- **Why current tests miss it:** App startup sequencing (mount-time preload vs. first user interaction) isn't exercised together in any existing test; the bug only manifests in the narrow concurrent cold-start window.
- **Verification limit:** Deterministic from source.

### F-121 — A single transient `import('expo-audio')` failure permanently disables all sound for the rest of the app session, with no retry and no way to know

- **Severity:** Medium (a one-off transient failure — bundle-loading hiccup, low-memory eviction, native module init failure — silently and permanently disables a whole feature category).
- **Status:** Confirmed by direct source inspection of the failure-caching logic; no app changes made.
- **Affected code:** `mobile/src/shared/lib/sounds.ts:18,21-24`:
  ```js
  if (cachedModule !== null) return cachedModule || null;
  try {
    cachedModule = await import('expo-audio');
  } catch {
    cachedModule = false;
    return null;
  }
  ```
  Once `cachedModule` is set to `false` after any import failure, every future call short-circuits (`false !== null` is true, returns `null`) without ever retrying the import — no code path in this file ever resets `cachedModule` back to `null`.
- **Deterministic repro:** Mock `import('expo-audio')` to throw exactly once, then call `playSound` again after — sound stays silently disabled for the remainder of the app session.
- **Why it fails:** The failure state is cached identically to the success state (a single scalar, never re-evaluated), with no retry policy and no distinction between a permanent unavailability and a one-off transient error.
- **Not F-060/069/070:** those concern preference/reduce-motion checks at specific celebration call sites; F-121 is an engine-level fail-once-forever behavior underneath all of them.
- **User impact:** All sound (rep-complete, target-reached, recovery-complete, level-up) can go permanently silent for a session after one transient failure, with no error surfaced anywhere for the user or telemetry to detect.
- **Why current tests miss it:** No test coverage of `sounds.ts` exists at all; the failure mode requires a first-import transient error, unlikely in normal unit tests but plausible on real devices under memory pressure.
- **Verification limit:** Deterministic from source; a device replay under induced memory pressure would confirm the exact permanent-silence condition.
- **Note:** This same pass confirmed the player cache cannot grow unboundedly (a compile-time-fixed 4-key set), `getPlayer` itself is race-free (synchronous check-then-set), and error handling in `playSound`/`preloadSound` is a deliberate, acceptable silent-swallow design with no unhandled-rejection risk.

### F-122 — In the Expo Go haptics fallback, `surfComplete` and `return` collapse to the identical feedback call, losing the distinction between two product-critical moments

- **Severity:** Medium (felt during ordinary development/testing, since Expo Go is the default dev workflow per CLAUDE.md; loses distinction between two named-vocabulary moments the product direction explicitly calls out).
- **Status:** Confirmed by direct source inspection; no app changes made. Pure JS/TS logic, fully verifiable without a device.
- **Affected code:** `mobile/src/modules/hapticEngine.ts:32-35`:
  ```
  case 'surfComplete': case 'return': ExpoHaptics.notificationAsync(ExpoHaptics.NotificationFeedbackType.Success).catch(() => {});
  ```
- **Deterministic repro:** Run the app in Expo Go and trigger both a `surfComplete` haptic and a `return` haptic — both produce the exact same single `notificationAsync(Success)` call, with zero differentiation.
- **Why it fails:** In the native modules, `surfComplete` (3 rising pulses) and `return` (a 4-pulse escalating build, described in-code as "the return moment") are deliberately distinct, with `return` clearly the more intense/climactic of the two — but the Expo Go fallback path never preserves that distinction.
- **User impact:** Anyone testing/developing in Expo Go (the app's default dev/test surface) cannot feel the intended difference between "you surfed the urge" and "the return moment" — two moments the product direction explicitly names as core vocabulary/current priorities.
- **Why current tests miss it:** No test asserts distinct fallback behavior per haptic pattern name.
- **Verification limit:** Deterministic from source; no device needed to confirm this specific gap.

### F-123 — A native haptics engine failure has no signal path back to JS, so the Expo-Haptics fallback never engages on a real build even when it's needed

- **Severity:** Medium (on a real dev-client/production build where CoreHaptics fails to boot, all five haptic patterns go completely silent with no fallback — whereas the identical failure in Expo Go would have produced feedback via the fallback path).
- **Status:** Confirmed by direct source inspection of the silent failure paths on both platforms and the JS bridge's fallback-selection logic; native-device verification of the actual CoreHaptics/Low-Power-Mode failure trigger rate is still needed per this ledger's convention.
- **Affected code:**
  - `mobile/modules/inline/HapticEngine.swift:35` (`guard supportsHaptics, let engine else { return }` inside `fire()`, plus a silent `catch {}` at line 40).
  - `mobile/modules/inline/HapticEngine.kt:24` (`val v = vibrator ?: return`).
  - `mobile/src/modules/hapticEngine.ts:44-49` (`if (mod) { mod.play(moment) } else { fallback(moment) }` — the fallback only triggers when `requireNativeModule('HapticEngine')` throws, i.e. the module isn't registered at all).
- **Why it fails:** `hapticEngine.ts` only calls the `expo-haptics` fallback when the native module isn't present (Expo Go). If the native module *is* present (dev-client/production build) but internally fails — CoreHaptics reports no hardware support, `CHHapticEngine()`/`start()` throws (e.g. Low Power Mode or hardware without a Taptic/haptics engine), or `vibrator` resolves to `null` on Android — both native `play()` implementations silently no-op and return nothing to JS. Since the native call is a synchronous void function, JS has no way to detect the failure and never falls back to `ExpoHaptics`, which would very likely still work even when CoreHaptics itself is unavailable.
- **User impact:** On a real build where the haptics engine fails to boot, all five patterns go completely silent with no fallback ever engaging.
- **Why current tests miss it:** This is a native-boundary failure mode with no JS-observable signal — nothing in this repo's test suite can exercise it.
- **Verification limit:** Design gap verifiable from source; actual trigger rate (how often CoreHaptics fails to boot on real hardware, Low Power Mode behavior specifically) needs device verification.

### F-124 — Rapid repeated haptic calls diverge in felt behavior between platforms: iOS layers/overlaps multiple patterns, Android cancels-and-restarts

- **Severity:** Low-Medium (a felt-experience platform divergence during exactly the fast interaction sequences — urge surf, return — this app is built around).
- **Status:** Confirmed by direct source inspection of both native implementations' documented API behavior; final confirmation of exact felt overlap timing needs on-device replay per this ledger's convention.
- **Affected code:**
  - `mobile/modules/inline/HapticEngine.swift:34-41` (`fire()` creates and starts a brand-new `CHHapticPatternPlayer` on every call, with no cancellation of any prior player — CoreHaptics permits multiple concurrent players to play simultaneously).
  - `mobile/modules/inline/HapticEngine.kt:23-31` (`vibrate()` calls `Vibrator.vibrate(...)` directly on every call — documented Android platform behavior preempts/cancels whatever is currently vibrating and starts the new effect immediately).
  - `mobile/src/modules/hapticEngine.ts:42-50` (issues these as plain fire-and-forget calls with no platform-specific handling for either behavior).
- **Deterministic condition:** Two haptic calls issued close together (e.g. an `urge` pulse followed quickly by a `return` sequence — a realistic fast urge/return flow this app is built around) will audibly/physically overlap on iOS, while the same back-to-back call sequence cleanly truncates the first pattern on Android instead of layering it.
- **Why it fails:** Neither native implementation nor the JS bridge accounts for the platform difference in how a new haptic call interacts with an already-playing one.
- **User impact:** The same fast interaction sequence produces a materially different felt result on iOS vs. Android for exactly the moments (urge surf, return) the product's core vocabulary centers on.
- **Why current tests miss it:** No test can exercise native haptic timing/overlap at all.
- **Verification limit:** Deterministic from the documented native APIs; on-device replay would confirm the exact felt overlap timing.
- **Note:** This same pass confirmed haptic pattern parity (all five moments exist with matching pulse counts/intensity shape on both platforms) and that all hardcoded intensity/sharpness/amplitude values are within their legal ranges on both platforms — no findings there.

### F-125 — Analytics screen hand-rolls its own duplicate reimplementation of scheduled-rep day/time formatting instead of importing the shared helper, and the multi-day separator ALREADY visibly differs from every other screen today

- **Severity:** Low-Medium (corrected 2026-09-06 re-verification pass: this is a live, visible inconsistency today, not merely a future drift risk as originally characterized).
- **Status:** Confirmed by direct source comparison between the shared helper and its unimported duplicate; no app changes made.
- **Affected code:**
  - `mobile/src/screens/AnalyticsScreen.tsx:2012-2020` (`ScheduledRepRow` hand-rolls its own `const days = ['Su','Mo',...]` array and reproduces the exact "Every day"/"Weekdays"/joined-labels logic from `formatScheduledRepDays`, and separately reproduces `formatScheduledRepTime`'s 12-hour conversion, instead of importing the shared helpers). Line 2018 joins with `' · '` (a middle dot).
  - `mobile/src/shared/lib/scheduledRep.ts:28,31` (the canonical `formatScheduledRepDays(rep, separator = ' / ')` helper defaults to joining with `' / '` — a slash — and is correctly imported by `DashboardScreen.tsx`, `PlanSessionScreen.tsx`, and `SettingsScreen.tsx`).
- **Deterministic condition:** For any scheduled rep with more than one day selected, `AnalyticsScreen.tsx` already renders the days joined with `' · '` (e.g. "Mo · We · Fr") while every other screen using the shared helper renders `' / '` (e.g. "Mo / We / Fr") — a live, visible inconsistency for the exact same `ScheduledRep`, today, not contingent on any future edit. (`formatScheduledRepTime`'s 12-hour conversion logic is genuinely identical between the two files, so only the day-separator half of this finding is a live bug; the rest of the duplication is still a drift risk for any future logic change.)
- **Why it fails:** `AnalyticsScreen.tsx`'s hand-rolled reimplementation was never updated to match `scheduledRep.ts`'s canonical separator, and never imports the shared helper at all.
- **User impact:** A user viewing the same scheduled rep's multi-day schedule on Analytics versus Dashboard/Plan Session/Settings sees a different separator character between the day abbreviations, right now.
- **Why current tests miss it:** No cross-file consistency test asserts that all "scheduled rep summary" renderers use the shared helper or produce identical output for the same input.
- **Verification limit:** Deterministic from source; the separator discrepancy is directly observable by comparing the two files' rendered output for any multi-day schedule.
- **Note:** This same pass found `formatScheduledRepDays` has no internal sort of `daysOfWeek` before joining labels — an undefended invariant that both this file and its `AnalyticsScreen.tsx` duplicate silently rely on callers pre-sorting. Verified currently unreachable (every mutation site re-sorts `daysOfWeek` ascending on every toggle, and every initial value is already sorted), so not filed as its own finding — flagged only because the duplicate reimplementation above shows the same unenforced assumption has already leaked into a second file. Day-of-week convention consistency across `scheduledRep.ts`, `types.ts`, `DashboardScreen.tsx`, and `notifications.ts` was also checked and confirmed uniform (0=Sunday..6=Saturday throughout), and no "is-rep-due" logic exists in this file to duplicate F-004/F-055's DashboardScreen-only implementation.

### F-126 — `todayKey()` is the one function in the canonical safe-date helper file that doesn't accept an injectable clock, breaking the file's own testability contract

- **Severity:** Low (currently latent — nothing in the app mocks `Date`/`Date.now` today — but an inconsistency baked into the file every other consumer trusts as "safe").
- **Status:** Confirmed by direct source inspection and independent execution; no app changes made.
- **Affected code:** `mobile/src/shared/lib/dateTime.ts:6-9` (`todayKey()` hard-codes `new Date()` with no parameter, unlike every other time-dependent function in the file — `getStartOfToday`, `todayKeyFromTime`, `msUntilNextLocalDay`, `daysAgoForDayKey`, `resolveDayKeySelection` — which all accept an injectable `now`/`time` parameter defaulting to `Date.now()`). Used directly in production-critical spots: `mobile/src/app/AppRoot.tsx:146,153,856`, `mobile/src/screens/DashboardScreen.tsx:93,202`, `mobile/src/shared/lib/challenges.ts:128`, `mobile/src/shared/lib/todaySummary.ts:7`.
- **Why it fails:** `new Date()` (no-arg) and `Date.now()` are two separate internal clock reads. A test or debugging harness that patches only `Date.now` (a common, narrower mock than replacing the global `Date` constructor) will not affect `todayKey()`, causing it to silently diverge from every other "today" computation in the app that does honor the mock.
- **User impact today:** None — currently latent since no test in the repo mocks `Date`/`Date.now` at all.
- **Why current tests miss it:** `mobile/tests/dateTime.test.ts` never calls `todayKey()` at all — it only tests `todayKeyFromTime`, which is correctly parameterized.
- **Verification limit:** Deterministic from source; would only manifest the next time someone writes a time-mocked test for `AppRoot.tsx`/`DashboardScreen.tsx`/`todaySummary.ts`.

### F-127 — `timeFromDayKey`/`daysAgoForDayKey` have no input validation; a malformed or logically-invalid day key is silently misinterpreted or produces NaN instead of an error

- **Severity:** Low (currently latent — every `dayKey` in the codebase today is machine-generated via `todayKeyFromTime`, which always emits valid keys — but a real robustness gap the moment any future caller feeds in an unvalidated string).
- **Status:** Confirmed by direct execution against the actual function; no app changes made.
- **Affected code:** `mobile/src/shared/lib/dateTime.ts:31-34` (`timeFromDayKey` does `dayKey.split('-').map(Number)` with no bounds/format checking, then feeds straight into `new Date(year, month-1, day, 12,0,0,0)`).
- **Deterministic condition:** `timeFromDayKey('2027-02-29')` (Feb 29 in a non-leap year, a logically invalid calendar day) silently normalizes to `2027-03-01` — no error, no `Invalid Date` — because the JS `Date` constructor auto-rolls invalid day-of-month values; round-tripping it back through `todayKeyFromTime` returns `'2027-03-01'`, silently changing the caller's requested date by one day. `timeFromDayKey('')` returns `NaN`, and `daysAgoForDayKey('not-a-date', now)` returns `NaN` — these NaNs would propagate downstream into any offset/window math (e.g. `resolveDayKeySelection`'s range check) as silent `false` comparisons rather than a thrown error.
- **User impact today:** None — nothing in the current codebase constructs a `dayKey` by hand with an invalid day-of-month.
- **Why it fails:** No validation exists on the parsed year/month/day components before constructing the `Date`.
- **Why current tests miss it:** `dateTime.test.ts` only exercises well-formed, real calendar-day keys; there is no negative-input test for any parsing function in the file.
- **Verification limit:** Deterministic from source and direct execution; would only manifest if a future caller (a URL param, deep link, or user-editable date picker) feeds an unvalidated string into these functions.

### F-128 — `formatDurationLabel` mishandles negative input, producing a nonsensical "-5m" instead of a sensible fallback

- **Severity:** Low (untested, and no current caller passes a negative value, but a real defect in-scope for a full-file audit).
- **Status:** Confirmed by direct execution; no app changes made.
- **Affected code:** `mobile/src/shared/lib/dateTime.ts:76-82` (`formatDurationLabel(-5)` falls into the `minutes < 60` branch verbatim, returning `"-5m"`).
- **User impact today:** None found — not currently exercised by any caller with a negative value.
- **Why current tests miss it:** No test exercises `formatDurationLabel` with a negative input.
- **Verification limit:** Deterministic from direct execution.
- **Note:** This same pass independently re-implemented and executed every DST-sensitive function in this file under `TZ=America/New_York` across the real 2026 spring-forward/fall-back transitions, plus leap-year and extreme-timestamp probes, and confirmed the file's "local calendar day safe" guarantee holds correctly in every case tested — including cases not in the existing test suite (`msUntilNextLocalDay` correctly returns 21.5h/23.5h on the transition days rather than a fixed 24h; nonexistent wall-clock times are resolved to the correct calendar day; `daysAgoForDayKey` stays a whole number across DST weeks; leap-year round trips are correct). This file is genuinely NOT a hidden source of the DST bugs F-008 targets in other files — it earns the "safe helper" reputation the rest of the ledger gives it.

### F-129 — Manual (backfilled) log entries silently complete challenges meant to measure live training, bypassing the same "manual doesn't count" rule enforced everywhere else in the same save path

- **Severity:** Medium (a user can trivially "complete" any challenge with zero live training, undermining the progression system's integrity).
- **Status:** Confirmed by direct source comparison between `challenges.ts`'s criteria functions and two neighboring places in the identical save handler that deliberately exclude manual sessions; no app changes made.
- **Affected code:**
  - `mobile/src/shared/lib/challenges.ts:40-46` (`starter-3day`), `:53-56` (`return-trio`), `:64-72` (`deep-cut`) — none of the three `computeProgress` functions check `session.isManual`.
  - Contrast: `mobile/src/shared/lib/stamina.ts:100` (`if (!session.isManual) { completionsAtCurrentLevel += 1 }`) and `mobile/src/app/AppRoot.tsx:713` (`isFirstQualifyingRep` explicitly requires `!savedSession.isManual`) — both deliberately exclude manual entries from progression, in the same `handleSaveRating` flow that feeds `syncChallengeProgress` two lines later at `AppRoot.tsx:723` with no such guard.
- **Deterministic repro:** Start `starter-3day` today. Use "Log a session" (manual entry, a first-class feature reachable via `PlanSessionScreen` → `handleStartSession(..., isManual, ...)`, labeled "Manual Log" in `LogScreen.tsx:56`) three times, each backdated to a different day within the challenge's 3-day window, each ≥60s and not Recovery. `syncChallengeProgress` computes `progress = 3` purely from manual entries and marks the challenge complete — the celebration fires — with zero live training performed. The same trick trivially 1-shots `deep-cut` (log one manual 45+ minute "completed" session) or `return-trio` (log three manual sessions rated "returned").
- **Why it fails:** `challenges.ts` filters only on `isEmergencyUrge`, `mode !== 'Recovery'`, `durationSeconds`, and `getRepStatus` — it never checks `isManual`, even though the app already has this exact concept ("manual doesn't count for real progression") and applies it in two neighboring places in the very same save handler.
- **User impact:** A user can complete any challenge instantly by backfilling manual log entries, with no live training required, undermining the challenge system's purpose.
- **Why current tests miss it:** Existing challenge tests presumably construct plain session fixtures for progress math and don't specifically exercise a mixed manual/live session list, since the omission isn't a crash or type error — `isManual` is simply an unread optional field.
- **Verification limit:** Deterministic from source.
- **Note:** This same pass confirmed overlapping challenge completions from one sync pass are handled correctly by design (folded into one combined celebration string, no double-fire/corruption), no challenge criteria is unsatisfiable beyond the already-known F-018 expiration issue, there is no separate XP/badge reward system to re-grant beyond the already-known F-109, stamina.ts and challenges.ts have no shared mutable state (no cross-contamination possible), and duplicate challenge IDs are already fully covered by F-110.

### F-130 — Manual/backfilled log entries leak into personal-best detection and can trigger a live celebration for a rep the user never actually lived through today — same "manual doesn't count" leak as F-129, on the celebration path instead of the challenge path

- **Severity:** Medium (a false celebration/haptic fires for backfilled history, and premium Analytics can report a personal record sourced entirely from a manual entry).
- **Status:** Confirmed by direct source inspection contrasting `personalBests.ts` with three sibling modules that correctly add the same guard; no app changes made.
- **Affected code:**
  - `mobile/src/shared/lib/personalBests.ts:60-79` (`getPersonalRecords`) and `:107-162` (`detectPersonalBest`), both built from `focus = sessions.filter(isCountableFocusRep)`.
  - `mobile/src/shared/lib/trainingMetrics.ts:37-41` (`isCountableFocusRep` checks only `isEmergencyUrge`, `mode !== 'Recovery'`, and `durationSeconds >= 60` — never `session.isManual`).
  - `mobile/src/app/AppRoot.tsx:739-740` (`detectPersonalBest` runs unconditionally — gated only on `stats.subMinute`, not on `savedSession.isManual` — and fires the return haptic on a detected personal best).
  - Contrast: `stamina.ts:100,111`, `urgeInsights.ts:53`, and `logFilters.ts:98` each layer an explicit `!session.isManual` check on top of `isCountableFocusRep` for exactly this reason.
- **Deterministic repro:** A user backfills a manual historical entry (`isManual: true`) with, say, a 25-minute clean rep or an urge held off until minute 20 — longer than anything they've ever actually trained live. `detectPersonalBest` finds `newCleanMinutes > priorCleanBest`, returns a `'clean'`/`'fuse'`/`'returns'` personal best, and AppRoot fires the return haptic and celebration for a rep the user never actually lived through today. Symmetrically, `getPersonalRecords` (used by `AnalyticsScreen.tsx:247` for premium users) will report "Longest clean rep: 25m" sourced entirely from a manual entry.
- **Why it fails:** `isCountableFocusRep` is the single filter reused everywhere in this file, but it's the wrong filter for this purpose — three sibling modules each add the manual-exclusion check on top of it; `personalBests.ts` is the one consumer that omits it. The *range* record in this same file is safe only because it delegates to `getStaminaTracking`, which internally excludes manual sessions — the other three categories (fuse, clean, returns) have no such protection.
- **Not F-021/F-129:** F-021 is about `outcome: 'failed'` counting as a clean rep (a status-check gap, not a manual-entry gap). F-129 is the identical conceptual rule applied to `challenges.ts`'s progression sync specifically. F-130 is the same rule missing on a third, previously-unaudited surface (personal-best detection/celebration).
- **User impact:** A false personal-best celebration/haptic fires for backfilled history, and Analytics can display a record that was never actually achieved live.
- **Why current tests miss it:** Existing tests for this file likely exercise `isCountableFocusRep`-style filtering (duration/emergency/recovery) but, mirroring the F-129 pattern, wouldn't think to assert manual-entry exclusion since three sibling files already got that check right.
- **Verification limit:** Deterministic from source.
- **Note:** This same pass confirmed no tie-breaking bug exists (all record values are derived via `Math.max`/`reduce` over raw numbers with no session-identity ambiguity), no stale-cache bug exists (both functions recompute from scratch on every call, correctly reflecting later edits/deletions unlike F-019's persisted-state gap), and no division-by-zero/NaN/crash risk exists on an empty sessions array. Also noted (not filed as a bug — appears to be intentional design): a brand-new user's very first qualifying rep is never celebrated as a personal best, since the fuse/clean checks require a nonzero prior baseline to compare against.

### F-131 — No crash-reporting integration exists anywhere, and the app's error boundary only covers render-phase errors; any production crash — caught or fatal — is completely invisible to the team

- **Severity:** High (a real production incident affecting real users can occur repeatedly with zero visibility to the team; no way to learn a crash happened, how often, or on what screen/state).
- **Status:** Confirmed by direct source inspection of `ErrorBoundary.tsx`/`App.tsx` plus exhaustive repo-wide greps for crash-reporting SDKs and global exception handlers; no app changes made.
- **Affected code:**
  - `mobile/src/shared/components/ErrorBoundary.tsx:16-46` (a real, correctly-wired class component implementing `getDerivedStateFromError`/`componentDidCatch`, mounted at the root in `mobile/App.tsx:1-13` wrapping `<AppRoot />`) — `componentDidCatch` (line 24) only calls `console.error(...)`, which is not visible to the developer at all on a real device in a release build.
  - Repo-wide grep for `ErrorUtils`, `setGlobalHandler`, `unhandledrejection`, `promiseRejectionTrackingOptions` across `mobile/**/*.{ts,tsx,js}` returns zero matches — no global JS-exception or unhandled-promise-rejection handler exists anywhere.
  - Repo-wide grep for `sentry|bugsnag|crashlytics|@sentry|captureException|reportError` across `mobile/**/*.{ts,tsx,json}` (including `package.json`) returns zero matches — no crash-reporting/telemetry SDK is integrated at all.
- **Why it fails:** React error boundaries by design only catch errors thrown synchronously during render (and in lifecycle methods/constructors) of their child tree — they do not catch errors thrown in event handlers (`onPress` callbacks), inside `.then()`/`.catch()` chains, inside `setTimeout`/`setInterval` callbacks, or in native-module callback bridges. `AppRoot.tsx` is full of exactly this kind of async logic (challenge sync, notification scheduling, cloud sync, Live Activity resume logic), none of which is protected by the boundary at all. React Native's own default `ErrorUtils` handler is left untouched, so in a release build an uncaught JS exception outside the render tree is treated as fatal — the app is killed/blacked out with no user-facing recovery screen and no way for the team to ever learn it happened.
- **User impact:** A user hitting any crash outside the narrow render-phase window (the much larger surface area, given how much of this app's logic is async) sees the app simply die with no recovery UI, and the team has zero way to know it happened, how often, or where.
- **Why current tests miss it:** No test file exercises `ErrorBoundary.tsx` at all; crash-reporting absence is inherently untestable by unit tests — it can only be caught by manual audit or a real production incident.
- **Verification limit:** Deterministic from source and exhaustive grep; the actual production crash rate/blast radius would only be visible once telemetry exists to measure it.

### F-132 — The error boundary's recovery path can loop indefinitely on corrupted persisted state, while presenting user-facing copy that promises a fix restarting won't actually deliver

- **Severity:** Medium-High (a specific class of crash — corrupted `AsyncStorage` data — leaves the user permanently stuck with no way out the UI ever suggests).
- **Status:** Confirmed by direct source inspection of the recovery button's behavior versus `loadUserState`'s error handling; no app changes made.
- **Affected code:**
  - `mobile/src/shared/components/ErrorBoundary.tsx:33,36` (fallback copy: *"Your reps are saved. Restarting the app should fix this."*; "Try Again" button: `onPress={() => this.setState({ hasError: false })}`, which simply remounts `AppRoot` fresh).
  - `mobile/src/app/AppRoot.tsx:407-415` (`loadUserState()`'s `.catch` only guards against the promise *rejecting*, falling back to `EMPTY_STATE` in that case — it does not guard against `loadUserState()` resolving successfully with malformed/corrupted persisted data that then throws further downstream during render, e.g. in `getTodaySummary`/`getStaminaTracking`/`getWeeklyConsistency` or any screen component consuming `userState.sessions`).
- **Deterministic repro:** Corrupt `userState.sessions` in AsyncStorage such that a required field a screen component reads is missing/wrong-typed, causing a render throw once `AppRoot` mounts with that data. The app launches, hits the error, `ErrorBoundary` shows the fallback. The user taps "Try Again" → `AppRoot` remounts → `loadUserState()` resolves with the same corrupted data → the same render throw → the same fallback screen, immediately. Force-quitting and relaunching the app (a full "restart" per the copy) reproduces the identical loop, since the corrupted data is on disk, not in memory.
- **Why it fails:** For this specific class of bug (corrupted persisted state, as opposed to a transient in-memory glitch), restarting does not fix it — the user is stuck in a loop with no way to clear the bad state, and the UI never suggests one (e.g. a "reset local data" escape hatch).
- **Not F-034 (transient AsyncStorage read failure):** F-034 is about a startup read *failing* and getting overwritten by a subsequent autosave. F-132 is about a read that *succeeds* with data that is itself corrupted/malformed, causing a downstream render throw that the boundary's recovery action cannot actually resolve.
- **User impact:** A user hitting this specific crash class is told restarting will fix it, taps the only available recovery action, and gets the identical crash again with no way out short of manually clearing app storage (which nothing in the UI suggests).
- **Why current tests miss it:** No test induces a render-time throw with malformed `UserState` and asserts recovery behavior.
- **Verification limit:** Deterministic from source; a device replay with deliberately corrupted AsyncStorage data would confirm the exact loop.

### F-133 — Email-confirmation and email-change deep links are never wired to the app; the deep-link parser only recognizes password reset, so a confirmation link silently no-ops with zero feedback

- **Severity:** Medium (currently dormant if Supabase's "Confirm email" setting is off in this environment, per code comments suggesting that's the dev-time state, but a real gap the moment that setting is on — e.g. in production).
- **Status:** Confirmed by direct source inspection of the sole deep-link gate versus the sign-up/email-change calls that never set a redirect option; no app changes made.
- **Affected code:**
  - `mobile/src/supabase/auth.ts:59-85` (`signUpOrLinkEmail`) — neither `signUp()` (line 76) nor the anonymous-upgrade `updateUser({ email, password })` (line 64) passes an `emailRedirectTo`/`redirectTo` option.
  - `mobile/src/supabase/auth.ts:279-283` (`isResetPasswordLink` — the sole gate for the app's one and only deep-link listener: `u.includes('reset-password') || u.includes('type=recovery')`) and `mobile/src/app/AppRoot.tsx:548-551` (`handleUrl`, the sole call site; corrected 2026-09-06 re-verification pass — original citation misattributed `isResetPasswordLink` to `AppRoot.tsx:279-283`, which is actually an unrelated comment block about cold-relaunch rep resumption; the two files coincidentally share line number 279 for different code).
- **Deterministic repro:** Enable Supabase's "Confirm email" setting, sign up with email/password so `needsEmailConfirmation` is `true`, tap the confirmation email's link with the app installed and its scheme registered as the Site URL. The app opens with a URL containing `type=signup` (or `type=email_change` for the email-change confirmation triggered by the same `updateUser` call). `handleUrl` runs, `isResetPasswordLink` returns `false` for both, and the handler returns immediately — no session is established, no screen changes, nothing is logged. The user is dumped back into whatever screen the app was already on with zero feedback, and `SignUpScreen`'s "check your inbox" state never clears because nothing re-checks auth state on return.
- **Why it fails:** The deep-link parser was only ever taught to recognize the password-reset link shape; email-confirmation and email-change confirmation links use a structurally different `type` parameter the app never checks for.
- **User impact:** A user completing email verification (a standard, expected flow if "Confirm email" is enabled) taps a legitimate confirmation link and the app silently does nothing, leaving them stuck on the "check your inbox" screen with no indication their confirmation actually succeeded server-side.
- **Why current tests miss it:** All deep-link coverage (including the dev-only `tempo:simulate-deeplink` hook) only ever simulates reset-password-shaped URLs, since that's the only branch `isResetPasswordLink` accepts; there's no fixture for `type=signup`/`type=email_change`.
- **Not F-030/F-033:** those concern the password-reset link's interaction with an active rep/identity verification; F-133 is a structurally different link type the parser was never taught to recognize at all, independent of any rep state.
- **Verification limit:** Deterministic from source; whether this is currently live or dormant depends on the Supabase project's actual "Confirm email" toggle, which was not checked (would require dashboard/MCP access, out of scope for a read-only source audit).
- **Note:** This same pass confirmed cold-launch (`getInitialURL`) and warm-launch (`addEventListener`) deep-link handling are wired from the identical closure with no divergence, the OAuth callback path correctly bypasses the global Linking listener with no race and surfaces malformed-callback errors rather than silently hanging, and the app.json URL scheme matches exactly what's parsed in code with no typo.

### F-134 — No Android notification channels are ever created; every notification type (daily nudges, weekly recap, rep reminders, idle wrap-up) shares one implicit default channel with no per-type importance/sound differentiation

- **Severity:** Medium (a real, verifiable Android platform gap — not a crash, but every notification's felt urgency/sound/vibration is indistinguishable regardless of actual priority).
- **Status:** Confirmed by exhaustive repo-wide grep and direct inspection of every `scheduleNotificationAsync` call site; no app changes made.
- **Affected code:**
  - Repo-wide grep for `setNotificationChannelAsync`, `AndroidImportance`, `NotificationChannel`, `channelId` across the entire `mobile/` tree returns zero matches — `mobile/src/shared/lib/notifications.ts` never imports `AndroidImportance` and never calls `Notifications.setNotificationChannelAsync(...)`.
  - None of the five `scheduleNotificationAsync` call sites (`dailyReminderRequests:92-110`, `scheduleRepReminders:172-182`, `scheduleIdleWrapUpNudge:196-202`) attach a `channelId` to their content.
  - `mobile/app.json:45` declares `expo-notifications` as a bare plugin string with no config object (no `icon`, `color`, or channel config).
- **Deterministic repro:** On a fresh Android install, trigger `scheduleDailyReminders` then `scheduleIdleWrapUpNudge`. Inspect via `adb shell dumpsys notification` or system Settings > Apps > Tempo > Notifications — only one channel (the auto-created default, importance `DEFAULT`) will be listed, containing every notification type with no per-type override.
- **Why it fails:** Because no channel is ever explicitly created, Android 8+ falls back to auto-creating one generic channel the first time any notification is scheduled, and every notification type in `notifications.ts` funnels through it — a time-sensitive idle wrap-up nudge and a low-priority weekly recap are indistinguishable to Android's notification manager.
- **User impact:** Android users cannot get differentiated importance/sound/vibration behavior per notification type, and cannot selectively mute one notification category (e.g. the weekly recap) while keeping others (e.g. rep reminders) via system notification settings, since Android's per-channel controls only work if distinct channels exist.
- **Why current tests miss it:** `mobile/tests/notifications.test.ts` only exercises scheduling/cancellation logic against a mocked `expo-notifications` module with no concept of Android channels, so the test suite can pass at 100% while the real Android build has zero channel differentiation.
- **Verification limit:** Deterministic from source and exhaustive grep; a device replay would confirm the exact single-channel behavior.
- **Note:** This is distinct from the many previously-logged notification findings (F-005/F-012/F-013/F-014/F-016/F-051/F-061/F-063/F-090/F-111/F-133), which concern scheduling logic/content and presume channels exist — this finding is that none exist at all. Also flagged as a latent trap for whoever fixes this: Android's platform rule that channel settings are immutable after first creation on a given channel ID means a future fix must design for that (e.g. version-suffixed channel IDs) rather than assume an existing channel's settings can be changed later. `app.json`'s missing notification icon/color config was noted as a related but separate gap (Android will render notifications with the default launcher icon/tint rather than a purpose-built monochrome status-bar icon). Cancel/rebuild logic (`cancelReminderFamilies`) was confirmed correctly decoupled from channel concerns and needs no change once channels are eventually added.

### F-135 — `formatDuration` overflows to an impossible "60s"/"Xm 60s" display when given fractional seconds that round up across a minute boundary

- **Severity:** Low-Medium (currently latent — no live caller passes a fractional value — but a verified, unambiguously-wrong defect one careless future caller away from user-visible impact).
- **Status:** Confirmed by direct execution; no app changes made.
- **Affected code:** `mobile/src/shared/lib/format.ts:1-2,4-8` — the `<60` branch rounds the raw value directly (`Math.round(seconds)`), and the minutes branch independently rounds only the remainder (`Math.round(seconds % 60)`) after already flooring minutes from the un-rounded value; both roundings happen after the branch/floor decision, so a fractional value whose remainder is `>= 59.5` rounds up to `60` without carrying into the next minute.
- **Deterministic repro (verified by direct execution):**
  ```js
  formatDuration(59.5)   // -> "60s"      (should read "1m" / "1m 0s")
  formatDuration(119.5)  // -> "1m 60s"   (should read "2m")
  formatDuration(3599.5) // -> "59m 60s"  (should read "1h")
  ```
- **Why it fails:** Rounding is applied after the unit-boundary decision instead of before it, so a rounded-up remainder never gets a chance to carry into the next unit.
- **Reachability today:** Every current call site's `durationSeconds` source (`TimerScreen.tsx:96`, `activeRepPersistence.ts:85`, `RateSessionScreen.tsx:112-115`, `repEditor.ts`, `LogScreen.tsx:431`) floors or uses integer arithmetic before reaching `formatDuration`, so no live caller currently triggers this — same reachability profile as F-128. Flagging it because a future caller passing a raw `(end - start) / 1000` elapsed value (a very natural thing to do) would hit it immediately and silently.
- **Not F-116/F-128:** F-116 examined a *caller*'s fallback-target math, not `formatDuration`'s own rounding; F-128 covers the unrelated `formatDurationLabel` in `dateTime.ts`.
- **User impact today:** None — latent until a future caller passes a fractional seconds value.
- **Why current tests miss it:** No unit test in the repo exercises `formatDuration` with a non-integer input.
- **Verification limit:** Deterministic from direct execution.
- **Note:** This same pass confirmed the file has no pluralization bugs (only locale-agnostic unit-letter suffixes), no cross-function inconsistency (only one exported function exists), no currency/percentage/locale-formatting code, correct negative-input clamping (`Math.max(0, ...)`, unlike F-128's sibling function), and no overflow at large durations (coarse hour-only granularity beyond a day is a design choice, not a defect).

### F-136 — Discarding or reviewing a stale/abandoned rep never cancels its scheduled idle wrap-up notification

- **Severity:** Medium (a stale, misleading local notification fires for a rep the user has already discarded or resolved, with no in-app rep to act on).
- **Status:** Confirmed by direct source inspection of the notification-id lifecycle versus the recovery screen's cleanup closure; no app changes made.
- **Affected code:**
  - `mobile/src/screens/TimerScreen.tsx:487-520` (schedules the idle wrap-up notification via `scheduleIdleWrapUpNudge` and only cancels it in the same effect's cleanup, which fires on normal unmount, not on process kill; the returned notification id is stored only in a component-local ref, `idleNudgeIdRef`).
  - `mobile/src/shared/lib/activeRepPersistence.ts:59-70` (`PersistedActiveRep` interface has `liveActivityId` but no notification-id field at all — the idle-nudge id has nowhere to be persisted).
  - `mobile/src/app/AppRoot.tsx:997-1035` (`onReview`/`onDiscard` handlers for `UnfinishedRepScreen` — `cleanUpActivity()` at 999-1005 only calls `consumePendingLiveActivityAction`/`endLiveActivity`/`endOrphanedLiveActivities`; neither handler ever calls `cancelIdleWrapUpNudge`, since it has no way to reach an id that was never persisted).
- **Deterministic repro:** Enable idle reminders in Settings, start a rep with a target (e.g. 25 min), let it run past target so the idle nudge gets scheduled (fires at target + buffer, per `IDLE_WRAP_UP_BUFFER_SECONDS`), force-kill the app before that notification fires and before the rep goes stale enough to trigger recovery, then relaunch after the staleness threshold has passed. `AppRoot` shows `UnfinishedRepScreen`. Tap either "Review and save" or "Discard." The OS still delivers the previously scheduled "wrap up your rep" local notification at its original scheduled time — for a rep the user just discarded or already resolved via Review.
- **Why it fails:** The idle-nudge notification id is a component-local ref inside `TimerScreen`, never persisted alongside the rest of the active-rep snapshot, so `AppRoot`'s cross-launch stale-rep recovery flow has no way to reach and cancel it.
- **Not F-034/F-045/F-046/F-087:** those concern storage failure, duration editing, fabricated urge timestamps, and challenge sync respectively — none touch notification lifecycle.
- **User impact:** A misleading "wrap up your rep" notification fires after a user has already discarded or resolved that exact rep, referencing a session that no longer meaningfully exists in the app.
- **Why current tests miss it:** This is a cross-module state gap only observable across an actual OS-level process kill plus local-notification delivery — not reproducible by unit tests of either file in isolation.
- **Verification limit:** Deterministic from source; a device replay across an actual process kill would confirm the exact stale notification delivery.
- **Note:** This same pass confirmed both exit paths (`onReview`/`onDiscard`) correctly and symmetrically clean up Live Activity state, a discarded rep cannot leak into any statistic (streak/challenge/session count) since `onDiscard` only clears persistence and navigates home, the "screen reachable with no stale rep" blank-screen fallback is defensively unreachable in the current code (not a live bug), and backgrounding while parked on this screen is handled consistently (a kill+relaunch simply re-arrives at the same screen with the same untouched snapshot).

### F-137 — `calculateWeeklyLoadScore` never applies the countable-session filter every other load aggregator in the same file uses; currently dead code, but a live time bomb the moment a weekly-score widget is wired to it

- **Severity:** Low (currently inert — the function and its supporting constant have zero call sites anywhere in the app — but a genuine instance of the same inconsistent-filtering bug class as F-022/F-065, waiting in the same "single source of truth" module).
- **Status:** Confirmed by direct source inspection contrasting this function with its sibling aggregator in the same file; no app changes made.
- **Affected code:**
  - `mobile/src/shared/lib/load.ts:101-114` (`calculateWeeklyLoadScore`) — `const recentSessions = sessions.filter(s => s.startTime > sevenDaysAgo);` filters only by date, then passes straight to `calculateNetLoad(recentSessions)`, which sums every session's `calculateSessionLoad` output with no countability gate at all.
  - Contrast: `calculateDailyLoad` (`load.ts:119-122`), the sibling aggregator in the same file, explicitly filters `isCountableLoadSession(s)` before summing — excluding emergency urges and sub-60s reps, per the app-wide "sub-60s reps do not count" rule.
- **Deterministic condition:** Take 20 emergency-urge or 45-second "Intense" sessions in the last 7 days (each excluded from `calculateDailyLoad`/Focus Tank by design). `calculateWeeklyLoadScore` would still add their full `calculateSessionLoad()` output into `rawWeeklyLoad`, producing a nonzero/inflated weekly gauge score for load the Focus Tank and daily-load chart both correctly show as zero.
- **Why it fails:** Whoever wrote `calculateWeeklyLoadScore` summed raw sessions directly instead of reusing `isCountableLoadSession`/`calculateDailyLoad`'s pattern — a genuine third filtering variant (no filter at all) rather than either of the two established filters.
- **User impact today:** None — `calculateWeeklyLoadScore` and `WEEKLY_CAPACITY_POINTS` are not imported or rendered anywhere in the app (confirmed by exhaustive grep). The moment anyone wires a "weekly score" widget to it (plausible, given `WEEKLY_CAPACITY_POINTS` exists specifically to support it), it will silently disagree with the Focus Tank and training-load chart the same way F-022 describes.
- **Why current tests miss it:** No test file exists for `load.ts` at all, and the function has zero call sites, so nothing would exercise or notice the discrepancy until a UI consumer is added.
- **Verification limit:** Deterministic from source; not currently reachable through any live UI path.
- **Note:** This same pass confirmed `LOAD_FACTORS`'s four intensity multipliers are all distinct (no copy-paste duplicate), `capacityForLevel`'s level-scaling formula has no off-by-one across the full level 1-9 range, `getDailyCapacityRemaining` cannot produce a negative value or divide-by-zero, and the Recovery-cap logic in `calculateNetLoad` is already tracked by F-065.

### F-138 — App requests unused, over-broad `expo-audio` background-playback/recording capabilities on both platforms, including a Play Store–sensitive `RECORD_AUDIO` permission with no in-app justification

- **Severity:** Medium (a real over-privileging issue: an unjustified sensitive permission plus unused background capabilities, which can concern app-store reviewers and privacy-conscious users, and expands the app's attack/audit surface for no functional benefit).
- **Status:** Confirmed by direct source inspection of the `expo-audio` config plugin's defaults cross-referenced against actual usage in `sounds.ts`; no app changes made.
- **Affected code:**
  - `mobile/app.json` configures the `expo-audio` plugin as `["expo-audio", { "microphonePermission": false }]` — only overriding one option.
  - `node_modules/expo-audio/plugin/src/withAudio.ts:16-93` — `enableBackgroundPlayback` and `recordAudioAndroid` both default to `true` when not explicitly set, so at build time the plugin silently injects: on iOS, `UIBackgroundModes: ["audio"]` in Info.plist; on Android, `android.permission.RECORD_AUDIO`, `android.permission.FOREGROUND_SERVICE`, `android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK`, plus an `AudioControlsService` foreground service with a `MediaSessionService` intent-filter.
  - `mobile/src/shared/lib/sounds.ts` — only plays short one-shot celebration sounds (`repComplete`, `targetReached`, `recoveryComplete`, `levelUp`) via `createAudioPlayer` while the app is foregrounded. Repo-wide grep confirms zero uses of `AudioRecorder`/`useAudioRecorder`/`RECORD_AUDIO` anywhere in `mobile/src` — the app never records audio and never plays audio in the background.
- **Why it fails:** `app.json` only overrides `microphonePermission`, leaving every other `expo-audio` plugin default (all designed for apps that actually record or play audio in the background) silently enabled, even though Tempo does neither.
- **User impact:** The shipped app requests `RECORD_AUDIO` (a sensitive, Play Store–scrutinized permission) with no feature to justify it, and declares an unused Android foreground-service media-playback capability plus an iOS background-audio capability — exactly the "requesting more than the app needs" pattern that concerns app-store reviewers and privacy-conscious users alike.
- **Why current tests miss it:** This is a build-config/manifest-generation concern, not application logic — no test suite in this repo exercises generated native manifests.
- **Verification limit:** Deterministic from source (the plugin's own documented defaults) and confirmed by exhaustive grep for any actual recording/background-playback usage; a build artifact inspection (`AndroidManifest.xml`/`Info.plist` after prebuild) would additionally confirm the exact injected entries.
- **Note:** This same pass confirmed `NSSupportsLiveActivities`/`NSSupportsLiveActivitiesFrequentUpdates` are correctly injected at prebuild time via `withLiveActivity.js` (not missing, just not in the static `app.json`), `MODIFY_AUDIO_SETTINGS` is legitimately needed for `setAudioModeAsync`, Android's `POST_NOTIFICATIONS` is correctly auto-merged from `expo-notifications`'s own manifest, `HapticEngine` correctly requires no permission entries, and the static `buildNumber`/`versionCode` values in `app.json` are cosmetic since EAS manages the authoritative build number remotely — not a real mismatch risk.

### F-139 — `escapeRouteToUnloggedEscape` never produces the "Zoned out" label the type system declares, silently collapsing fatigue/anxiety-driven escapes into "Switched tab/app"

- **Severity:** Low (currently latent — every consumer only checks `!== 'No'` as a boolean signal, never branches on the specific string — but a real mismatch between the type contract and the implementation).
- **Status:** Confirmed by direct source inspection and exhaustive grep for any code path that actually produces the missing label; no app changes made.
- **Affected code:** `mobile/src/shared/lib/sessionHelpers.ts:3-14` (`escapeRouteToUnloggedEscape`) — `UnloggedEscape` (`mobile/src/shared/types.ts:10`) has 5 members (`'No' | 'Checked phone' | 'Switched tab/app' | 'Changed task' | 'Zoned out'`), but the mapping function only produces 3 of them: `None→'No'`, `Phone→'Checked phone'`, `'Task switching'→'Changed task'`; its `default` branch collapses everything else (`'Short-form content'`, `'Email'`, `'Fatigue'`, `'Anxiety'`, `'Other'`) into `'Switched tab/app'`. `'Zoned out'` — the semantically correct label for a fatigue/anxiety-driven escape — is never produced by any code path (confirmed via repo-wide grep: `'Zoned out'` appears only in the type declaration).
- **Deterministic repro:** Call `escapeRouteToUnloggedEscape('Fatigue')` → returns `'Switched tab/app'`, which is factually wrong (the user zoned out from fatigue, they didn't switch tabs/apps).
- **Why it fails:** The `default` branch was written to catch every escape route not explicitly named, but was never extended to distinguish the fatigue/anxiety cases that should map to `'Zoned out'`.
- **User impact today:** None — every downstream consumer of `unloggedEscape` (`achievements.ts:44,190`, `trainingMetrics.ts:117`) only checks `!== 'No'` as a boolean signal; the specific string value is never branched on or rendered anywhere in the UI.
- **Why current tests miss it:** No test asserts the specific mapped value for `'Fatigue'`/`'Anxiety'`/`'Other'` inputs, since nothing downstream currently depends on the distinction.
- **Verification limit:** Deterministic from source and exhaustive grep; would only manifest the moment anyone surfaces `unloggedEscape` text in the UI, an export, or an analytics breakdown.
- **Note:** This pass swept all 17 previously-unaudited files in `mobile/src/shared/lib/` (`achievementDisplay.ts`, `analytics.ts`, `chartData.ts`, `colors.ts`, `escapeRoutes.ts`, `focusArchetype.ts`, `fonts.ts`, `planSessionEffortIcons.ts`, `premium.ts`, `rating.ts`, `recommendation.ts`, `recoveryLiveActivityCleanup.ts`, `ritual.ts`, `semanticEditClock.ts`, `sessionHelpers.ts`, `sheetGesture.ts`, `shutdownClose.ts`), read all 926 lines in full, and found this to be the only confirmed defect — every other file is either static data/config, a trivial gate, or a carefully-commented state machine/heuristic scoring engine (`recommendation.ts`, `analytics.ts`'s `calculateSessionEfficiency`) whose boundary-value math was traced and found internally consistent with its documented intent.

### F-140 — Dashboard's primary "Start Rep" button silently discards the risk-aware recommendation logic, offering a harder session than what the user just failed at

- **Severity:** High (the code path specifically written to prevent re-offering a too-hard session after a breakdown is computed correctly, then thrown away on the app's single highest-traffic action).
- **Status:** Confirmed by direct source inspection and a concrete hand-traced input scenario; no app changes made.
- **Affected code:**
  - `mobile/src/shared/lib/recommendation.ts:164-187` (`getQuickRepDefaults`, always calls the shared helpers with `hasNegativeSignals=false, overestimatedLast=false, lowCapacity=false` hardcoded) versus `:232-251` (`getRecommendedSession`, computes the real `overestimatedLast`/`hasNegativeSignals`/`lowCapacity` values and feeds them into the same helpers).
  - `mobile/src/screens/DashboardScreen.tsx:172-174` (computes both `recommended` and `quickRep` on every render), `:239-258` (the recovery-banner gate is the *only* place `recommended` is used), `:495-533` (the "Next rep" card, `startAction` closure, and button subtitle all read from `quickRep`, never `recommended`).
- **Deterministic repro (hand-traced):** User's last countable rep ended with `earlyEndReason: 'Overestimated duration'`; recent median is 40m; stamina ceiling 45m; ACWR ≈ 1.0 (neutral); tank capacity 70% (no recovery trigger). `getRecommendedSession` correctly computes `overestimatedLast=true` → suggests **25min/Light** ("Your last signal suggests a smaller win will rebuild momentum"). But `getQuickRepDefaults` for the identical `userState` has all three risk flags hardcoded `false`, so it computes **40min/Moderate** instead — larger and harder than what the user just failed at. The Dashboard's actual "Start Rep" button offers the 40min/Moderate value, not the 25min/Light one the app's own logic determined was appropriate.
- **Why it fails:** `DashboardScreen` computes the richer, risk-aware `getRecommendedSession` result but only ever consumes it for one narrow purpose (the recovery-banner gate); every user-facing duration/mode surface reads from the separate, deliberately-simplified `getQuickRepDefaults` function instead.
- **Not dead code everywhere:** `PlanSessionScreen.tsx:64-71,119-122` correctly consumes `getRecommendedSession`'s output (falling back to `getQuickRepDefaults` only when the recommendation was Recovery-flavored) — the richer algorithm works correctly there. The bug is specifically that Dashboard's default one-tap path, the highest-traffic surface in the app, bypasses it.
- **User impact:** A user whose last rep just broke down from overestimating their capacity is offered a session that's *larger* than the one that just failed, directly contradicting the app's own risk-mitigation design.
- **Why current tests miss it:** Unit tests on `recommendation.ts` would test `getRecommendedSession` and `getQuickRepDefaults` in isolation and both would pass individually — the bug only exists in which one `DashboardScreen` wires to the primary button, a cross-file consumption mismatch no test on the lib file alone can catch.
- **Verification limit:** Deterministic from source and the hand-traced concrete scenario above.

### F-141 — Recommendation reason/why copy can claim a duration "matches your recent pattern" when the actual number was cut ~25% and forced to Light mode by overreach protection

- **Severity:** Medium (a real internal contradiction between the computed number and the copy describing it, within a single function call).
- **Status:** Confirmed by direct source inspection and a concrete hand-traced input scenario; no app changes made.
- **Affected code:** `mobile/src/shared/lib/recommendation.ts:240` (`hasNegativeSignals = hasRecentTooLong || overestimatedLast` — does not include `hasRecentPhone` or the ACWR checks), `:253-275` (the `reason`/`why` string selection is a single ternary chain where `hasRecentPhone` is checked *first*, ahead of `overestimatedLast`, `acwr > 1.3`, and `acwr < 0.8`).
- **Deterministic repro (hand-traced):** Recent reflection tags include `'Phone nearby'` (`hasRecentPhone = true`) and ACWR is 1.5 (overreaching, `> 1.3`), with no "Too long" tag and no overestimated last rep. The duration computation correctly hits the `acwr > 1.3` branch, pulling the suggested duration back ~20% (e.g. 40 → 30) and forcing **Light** mode. But the `reason`/`why` copy picks the `hasRecentPhone` branch first: *"This matches your recent pattern. Place the phone face down before starting."* — even though the actual number shown was cut and forced to Light specifically *because* overreach protection overrode the normal pattern.
- **Why it fails:** The priority order used to pick user-facing copy is a separate ternary chain from the priority/branching used to compute the actual duration/mode number, and the two are not kept consistent — this is a genuine internal contradiction inside a single function call, not a caller-side bug.
- **User impact:** The user is told their reduced, overreach-protected session "matches your recent pattern," which is false and could undermine trust in the recommendation system's stated reasoning.
- **Why current tests miss it:** No test constructs a multi-signal input (phone-nearby tag + high ACWR simultaneously) and asserts the reason copy is consistent with the actual computed duration/mode branch that fired.
- **Verification limit:** Deterministic from source and the hand-traced concrete scenario above.
- **Note:** This second, more adversarial pass on `recommendation.ts` also confirmed: no contradictory simultaneous recommendations are structurally possible (no upward/personal-best path exists in this file, only downward/pullback branches), no call site passes stale or wrong-shape input (both `DashboardScreen` and `PlanSessionScreen` correctly pass live `userState.sessions`), and all magic-number thresholds (ACWR 0.8/1.3, duration bands 25/60, capacity thresholds 30/50, clamps 15/25) are internally nested correctly with no arithmetic inconsistency — confirming the first pass's conclusion on that specific angle.

### F-142 — Cloud sync silently strips every rep's category, so a normal pull can turn categorized history into `Uncategorised`

- **Severity:** High (ordinary account sync destroys a live user-authored field and can corrupt category filtering/analytics on the originating device as well as every restored device).
- **Status:** Source-confirmed by tracing the current local type, mapper, generated Supabase schema, migrations, and equal-clock merge rule; no live Supabase write was performed.
- **Affected code:**
  - `mobile/src/shared/types.ts:61-62` defines `SessionData.category?: string` as the rep-category snapshot stored on the session.
  - `mobile/src/supabase/mapper.ts:23-51` (`sessionToRow`) serializes every other session field but never writes `category`; `:64-92` (`rowToSession`) has no category field to restore.
  - `mobile/supabase/migrations/20260620051312_tempo_persistence_init.sql:19-49` creates `public.sessions` with no category column, and later session migrations add clocks/constraints but never add one.
  - `mobile/src/supabase/types.gen.ts:139-200` confirms the current generated `sessions` Row/Insert contract still has no category member.
  - `mobile/src/supabase/merge.ts:28-37` seeds the per-id map with remote sessions and only replaces an equal-id remote row when the local semantic edit clock is **strictly greater**. A normal round-trip has the same clock, so the category-less remote copy wins an equal-clock merge.
- **Deterministic repro:** Save a normal rep with `category: 'Study'`. `sessionToRow()` produces a cloud row with no category. Pull the same row and `rowToSession()` reconstructs the rep with `category === undefined`. On the originating device, merge that remote copy against the unchanged local rep with the same `updatedAt`: `mergeSessions()` keeps the remote copy because local time is not greater. The rep therefore loses `Study` without any rename, deletion, race, or conflict.
- **Why it fails:** Category *definitions* have their own `rep_categories` table, but the per-session category snapshot was never added to the session persistence contract. The cloud can restore the list of categories while still having no record of which category any historical rep belonged to.
- **User impact:** Category chips can disappear after sync; category filters and category-based analytics can move previously categorized reps into `Uncategorised`; a fresh install or second device can never reconstruct the original session category from cloud data.
- **Why current tests miss it:** `mobile/tests/cloudSync.test.ts:91-108` is explicitly a session mapper round-trip test, but its fixture never sets `category` and no assertion checks it. The later category tests only validate category-definition rows, not the category snapshot on each session.
- **Not F-017/F-059/F-064:** Those findings cover category-reference/rename/delete identity behavior after categories already exist locally. F-142 is a lower-level serialization omission in the ordinary session sync path itself.
- **Verification limit:** Deterministic from current source/schema. The production Supabase project was intentionally not mutated to demonstrate the same loss live.

### F-143 — Local state has no durable commit/retry barrier; Save Rep can clear its recovery snapshot before the completed session is safely persisted

- **Severity:** High (a rep can visibly save, navigate home, and then vanish after a process/storage interruption; the same fire-and-forget autosave pattern can lose other latest local edits too).
- **Status:** Source-confirmed from the React-state transition, separate AsyncStorage keys, and unhandled async persistence path; no device storage fault was injected.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:418-420` persists `userState` only from a later effect via `saveUserState(...)`; the promise is neither awaited nor caught and there is no dirty/retry marker.
  - `mobile/src/storage/index.ts:76-84` performs the real native `AsyncStorage.setItem('tempo_user_state', ...)`, which is fallible asynchronous I/O.
  - `mobile/src/app/AppRoot.tsx:734` only calls `setUserState(nextState)` when a rated rep is accepted; that is an in-memory React update, not a durable commit.
  - `mobile/src/app/AppRoot.tsx:847-852` immediately calls `saveActiveRep(null)`, clears the active session, and navigates home after that in-memory update.
  - `mobile/src/storage/activeRep.ts:76-90` serializes writes only within the separate `tempo_active_rep` key. It provides no transaction/order guarantee with `tempo_user_state`.
  - `mobile/src/app/AppRoot.tsx:1252-1272` deliberately persists a `screen:'rate'` snapshot specifically so a completed-but-not-yet-saved rep survives a force quit, but that protection is discarded before the history write is proven durable.
- **Deterministic repro A — cross-key handoff:** Finish a rep so the durable `screen:'rate'` recovery snapshot exists. Tap **Save Rep** and terminate the process after `saveActiveRep(null)` has removed `tempo_active_rep` but before the later `tempo_user_state` effect/write completes. Relaunch: the old user-state has no new session and the recovery snapshot is gone, so the completed rep is unrecoverable.
- **Deterministic repro B — write failure:** While signed out/local-only, mutate any persisted state (rep, preference, category, reflection) and make exactly that `AsyncStorage.setItem('tempo_user_state', ...)` reject. The UI continues with the new in-memory state; no catch, retry, dirty flag, or user error is recorded. Close before another mutation happens to trigger a later save. Relaunch loads the old disk state and the edit disappears.
- **Why it fails:** Tempo treats `setUserState` as if it implied successful persistence. The recovery-key cleanup and UI navigation are separate commits from the actual user-state write, and ordinary autosave failures have no reconciliation path.
- **User impact:** A user can lose a rep after explicitly tapping Save; local-only/offline users can also lose the latest preferences/categories/reflections without any warning. The rep path is especially severe because the app intentionally created a crash-recovery snapshot and then removes it one commit too early.
- **Why current tests miss it:** `mobile/tests/appRootRegression.test.ts` checks source/state ordering, while `activeRepPersistence.test.ts` tests the active-rep key in isolation. No test injects a delayed/rejected user-state write across `Rate → Save → process restart` or asserts retry after an ordinary autosave rejection.
- **Not F-034/F-035/F-089:** F-034 is a **startup read** failure that later overwrites valid data; F-035 is the irreversible **account-delete** remote/local gap; F-089 is Save-button double-submit behavior. F-143 is the ordinary local write/commit durability contract and the completed-rep handoff across two storage keys.
- **Verification limit:** The failure window is deterministic from call ordering and the asynchronous storage API. A real process-kill/fault-injection replay would quantify how easy the window is to hit, but is not needed to establish that no durable barrier exists.

### F-144 — Pausing a signed-in iOS rep does not move its server Live Activity deadline, so APNs can unpause it and show overtime early

- **Severity:** High (the lock screen/Dynamic Island can contradict the authoritative in-app timer during a normal pause, including flipping a still-paused rep to running/overtime).
- **Status:** Source-confirmed across TimerScreen, push-token registration, the server sender, and ActivityKit state calculation; no APNs request or physical-device state was changed.
- **Affected code:**
  - `mobile/src/screens/TimerScreen.tsx:425-435` registers the push token using the activity's initial `virtualStartDate` and target; `mobile/src/supabase/pushTokens.ts:42-50` turns those into a fixed `target_at = virtualStartDate + targetMinutes` row.
  - `mobile/src/screens/TimerScreen.tsx:533-542` correctly updates ActivityKit locally on pause/resume using current accumulated focus time, but never re-registers the server deadline for those state changes.
  - `mobile/src/screens/TimerScreen.tsx:984-993` re-registers the server row only when the **target duration is edited**, not when wall-clock time is added by a pause.
  - `mobile/supabase/functions/send-live-activity-push/index.ts:140-179` sends any unsent row once the original `target_at` is due and hardcodes the pushed content state to `isPaused:false`, `pausedElapsedSeconds:0`, using the stored original `virtual_start_date`.
  - `mobile/modules/inline/LiveActivity.swift:297-325` shows that local updates correctly rebuild `virtualStartDate` from authoritative elapsed focus time and set `staleDate` only while running; the remote push can therefore overwrite a newer paused/resumed local content state with the stale server timing.
- **Deterministic repro:** Signed-in iOS user starts a 25-minute rep at 10:00, focuses for 10 minutes, pauses for 5, then resumes. The in-app target should now be reached at 10:30, but the server row still has `target_at=10:25`. At 10:25 the sender is eligible to push the original 10:00 virtual start and `isPaused:false`, so the Live Activity can jump to target/overtime five minutes early. If the user is still paused when the old deadline arrives, the server push explicitly changes the widget from paused to running while the app remains paused.
- **Why it fails:** The server deadline measures original wall time. The local timer measures accumulated focus time and correctly removes pause time, but pause/resume never rebase the server's `virtual_start_date/target_at` to the new focus-time clock.
- **User impact:** Dynamic Island/lock-screen status and controls can become factually wrong during an ordinary rep: wrong remaining time, premature overtime, or a running state while the app is paused.
- **Why current tests miss it:** `mobile/tests/liveActivityGuards.test.ts` checks initial target registration and several local ordering guards, but has no pause/resume case that asserts the server deadline moves or that a due push preserves paused state.
- **Not F-001/F-037/F-080:** F-001 is lock-screen actions while JS is dead affecting recovered duration; F-037 is wrong initial state after cold recovery; F-080 is ordering among rapid **local** ActivityKit updates. F-144 is a stale **server/APNs** deadline after an ordinary pause.
- **Verification limit:** The wrong stored deadline and payload are deterministic in source. Physical iOS/APNs replay remains the presentation-level verification gap.

### F-145 — A notification-cancellation failure can leave reminders firing after Settings successfully saves Notifications = Off

- **Severity:** Medium-High (an explicit user opt-out can be durably shown as Off while existing Tempo reminders keep firing with no repair attempt).
- **Status:** Source-confirmed from preference persistence, swallowed cancellation errors, and absence of startup reconciliation; no OS notification schedule was modified.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:913-926` saves the new preferences immediately. When notifications become disabled it calls `cancelAllReminders()` only on that one enabled→disabled transition and does not await or inspect the result.
  - `mobile/src/shared/lib/notifications.ts:114-120` enumerates and cancels scheduled requests; either enumeration or an individual cancellation can reject.
  - `mobile/src/shared/lib/notifications.ts:220-227` catches that failure internally, only logs a warning, and still resolves `cancelAllReminders()` with no failure signal.
  - Repo-wide caller inspection shows no mount/startup path that sees persisted `notificationsEnabled:false` and retries cancellation; future preference updates with notifications already false also skip the cancel because `enabledChanged` is false.
- **Deterministic repro:** Have daily/rep reminders scheduled. Make the next scheduled-notification enumeration or cancellation reject, then turn **Notifications off**. The preference persists as `notificationsEnabled:false`, while the old OS requests survive. Relaunch with notification APIs working normally: Settings still says Off, but nothing retries cancellation, so those already-scheduled reminders can still fire.
- **Why it fails:** The durable preference and the external OS schedule are independent state stores with no commit acknowledgement or reconciliation marker. The only cancellation attempt is best-effort and its failure is swallowed.
- **User impact:** Users can continue receiving Tempo notifications after explicitly opting out, undermining trust in a privacy/attention preference and potentially exposing old reminder text on the lock screen.
- **Why current tests miss it:** `mobile/tests/notifications.test.ts` covers scheduling/cancellation behavior with successful mocks but does not exercise `cancelAllReminders()` failure followed by restart/reconciliation.
- **Not F-011/F-012/F-014:** F-011 is account replacement/deletion failing to reconcile reminder ownership; F-012 can turn an opt-out back on; F-014 is UI drift after OS permission revocation. In F-145 the preference correctly remains **Off** — the stale OS requests survive because cancellation failed once.
- **Verification limit:** Deterministic from the failure path and absence of repair logic. A device test can confirm the surviving scheduled requests but is not needed to establish the state-store split.

### F-146 — One account can run two independent active reps on different devices, then count both as real training

- **Severity:** High (violates Tempo's one-real-world-rep focus contract; overlapping time can be recorded twice and independently affect progress, load, streaks, and analytics).
- **Status:** Confirmed by source/data-flow analysis. **Product contract clarified by the user on 2026-09-06:** a signed-in account may have one active rep at a time; moving devices must transfer or mirror that same rep, not create a second concurrent rep.
- **Affected code:**
  - `mobile/src/app/AppRoot.tsx:598-641` creates a fresh ID and starts a timer locally with no signed-in-account or remote-active-rep guard.
  - `mobile/src/app/AppRoot.tsx:380-394` writes live timer snapshots only through `saveActiveRep()`; `mobile/src/storage/activeRep.ts:5-8,46-84` stores that snapshot under the device-local `tempo_active_rep` key and explicitly keeps it out of the completed-session state.
  - `mobile/src/app/AppRoot.tsx:720-850` adds a finished/rated rep to local `userState.sessions`; only then can the ordinary cloud-sync path observe it.
  - `mobile/src/supabase/sync.ts:95-145` uploads completed `state.sessions`, while `mobile/src/supabase/merge.ts:28-40,121-124` unions distinct session IDs. Neither representation contains a live-rep lease, owner device, or overlap rule.
- **Deterministic repro:** Sign into the same Tempo account on devices A and B. Start a live rep on A, then start another live rep on B before A ends. Both start handlers create independent IDs and local active snapshots because neither device knows about the other's in-progress rep. Finish and rate both for at least 60 seconds. Each device uploads its completed session; sync keeps both distinct IDs, so Dashboard, Log, Focus Tank, streak/progression, and analytics count two overlapping reps as two real training events.
- **Why it fails:** Active reps are deliberately device-local and never participate in cloud reconciliation. That is reasonable for crash recovery on one device, but there is no account-wide active-rep lease or handoff protocol to preserve the product's single-rep meaning across devices.
- **User impact:** A user can accidentally run a phone and tablet timer simultaneously, receive conflicting timer/notification states, and inflate totals or progression with overlapping time. There is no warning, transfer action, or post-sync conflict handling.
- **Why current tests miss it:** The sync tests exercise completed-session merge/conflict behavior and the active-rep tests exercise one device's local persistence. No test models two devices with one signed-in account, concurrent starts, and later completion/merge.
- **Not F-010/F-024/F-056/F-080/F-143:** F-010 is a stale foreground reconciliation crossing an account change; F-024/F-056 are stale-device completed-session conflicts; F-080 is out-of-order Live Activity updates within a rep; F-143 is local durability of a completed save. F-146 is the missing account-wide invariant before two independent reps are created.
- **Verification limit:** The two-device result is deterministic from the independent local start and completed-session union paths. A physical two-device run is still needed to verify the final UI/notification experience, not the missing coordination contract.

### F-147 — The live return-bank indicator evaluates the last return while final scoring evaluates the first, so one rep can simultaneously look unfinished and count as Returned

- **Severity:** Medium (contradictory core-loop feedback; the UI can tell a user their latest comeback does not count while the saved rep and analytics correctly award a Returned result).
- **Status:** Confirmed by direct source trace after the user-approved S-001 contract: **one meaningful return is sufficient** for a rep to count as Returned. This is a promotion of the prior S-001 candidate, not a newly discovered source path.
- **Affected code:**
  - `mobile/src/screens/TimerScreen.tsx:1018-1033` builds the visible `returnBank` from the last returned urge.
  - `mobile/src/shared/lib/trainingMetrics.ts:58-83` documents the shared return threshold, but `hasMeaningfulReturn()` evaluates only the first urge.
  - `mobile/src/shared/lib/activeRepLifecycle.ts:26-38` and downstream metrics/analytics use `hasMeaningfulReturn()` for the final Returned result.
- **Deterministic repro:** In a targeted rep, log and bank an early urge return, then log a second urge and return to focus less than the required bank window before checking the live timer. The Timer can display `Stay focused … more · return in progress` because the most recent return is not yet banked. Final scoring sees the earlier banked return and classifies the same rep as Returned, which is correct under the approved contract.
- **Why it fails:** The Timer comment says it mirrors `hasMeaningfulReturn()`, but the two paths choose different urges before applying the same duration threshold: latest for live UI, first for final scoring.
- **User impact:** Tempo's return-first promise becomes confusing exactly in a multiple-urge rep: the user is told the comeback is still pending while later history, analytics, and celebration semantics recognize that they have already made a meaningful return.
- **Why current tests miss it:** Tests cover the shared minimum threshold and ordinary single-urge paths, but no fixture has an earlier banked return followed by a later still-banking return and asserts agreement between Timer copy and final outcome.
- **Repair direction:** Drive both live copy and final scoring from the same “any meaningful return” rule; the live indicator may still acknowledge a later active urge, but it must not say the rep's return is uncounted once an earlier one has already banked.
- **Verification limit:** Source behavior is deterministic. A focused multiple-urge helper/UI test is sufficient to establish regression coverage; a device replay is useful for copy/timing polish, not for proving the disagreement.

## Repair decision log (2026-09-06, updated 2026-09-10)

These are user-approved repair directions, or explicitly identified choices that must not be guessed during the eventual repair program. They do not alter the evidence/status of the findings above.

- **F-146 — confirmed direction:** offer an online device-transfer flow. If Device B starts while Device A has the account's active rep, the user must be able to continue that same rep on B rather than create a second countable rep. Fully disconnected devices must still allow local training; when later sync detects overlapping offline reps for one account, Tempo must ask the user which rep counts. Keep both records visible until resolved, never silently double-count or delete one.
- **F-147 — confirmed contract:** one meaningful return is sufficient for the rep to be considered Returned; final scoring and live presentation must use that same rule. This promoted the prior S-001 candidate into a confirmed repair card.
- **F-090 — confirmed direction:** add a separate persisted Haptics toggle in Settings; it must not be coupled to Sound.
- **F-131 — confirmed scope:** crash reporting/observability is a separate Linear issue, not an opportunistic bug-pass change. The approved vendor is Sentry via `@sentry/react-native`; begin with crashes/non-fatal technical errors and release/device context only. Do not enable session replay or send goals, reflections, urge text, or escape-route text. Linear issue creation is authorized but currently blocked by the Linear connector's reauthentication requirement.
- **F-134 — confirmed scope:** Android notification channels are a normal platform repair card; no additional product decision is required. Treat Android as lower-priority, not out of scope.
- **F-138 — confirmed direction:** Tempo has no recording or background-audio product need. Explicitly disable the Expo Audio plugin's recording and background-playback defaults and verify generated native manifests no longer request microphone/background-audio capabilities.
- **F-139 — confirmed direction:** remove the unused internal `Zoned out` label rather than introduce a new user-facing escape-route category.
- **F-092 — confirmed direction:** cap Plan Session goal *text* at 240 characters. This is unrelated to rep duration; the duration picker already caps duration at 180 minutes.
- **F-104 — confirmed direction:** derive the visible trend direction from a rolling three-week average and hide the direction when either compared period lacks enough samples. Before that threshold, show factual early progress (for example, reps, returns, or training-day progress) rather than a trend label. The current defect is the one-week-versus-one-week comparison, not the six-week chart itself.
- **F-103 — confirmed direction:** a changed weekly target begins at the next calendar-week boundary. Historical weeks keep the target that applied when they occurred.
- **F-111 — confirmed repair:** change the static notification to truthful generic copy: title `Weekly check-in`; body `Open Tempo to review your week.` Do not claim a personalized recap or strongest skill until a separately scoped insight-and-fresh-notification feature exists.
- **F-102 — confirmed bug-pass scope:** when onboarding's Other route is selected, collect and save one typed custom label so the guided rep never renders literal “Other.” A user must be able to remove preset routes from *their own* active route list; no preset is forced. This narrowly repairs the current onboarding/personalization gap.
- **Custom escape-route library — separate Linear feature, not F-102 scope:** a full editable personal library (multiple custom routes, add/edit/delete/reorder, migration, picker/analytics consumers, and entitlement handling) is separately planned. Approved capacity: free users may keep up to 5 routes; paid users may keep up to 20. This is not part of the narrow F-102 repair.
- **F-106 — confirmed overflow rule:** category creation auto-selects the first unused color from the existing ten-color curated palette. Once all ten are in use, it remains allowed and auto-selects the least-used color (tie-break by palette order); the user may still manually choose any palette color.

**Current classification after decision reconciliation:** F-001 through F-147 are confirmed repair findings. S-002 is the only remaining product/runtime suspicion; it needs a Dynamic Island device or simulator contrast check. D-001/D-002 remain dependency/toolchain findings, not confirmed app-function defects.

## Suspicions / Needs Reproduction

- **S-002 — Dynamic Island's fixed `ember` tint may have poor contrast against the system's always-dark island chrome.** `mobile/modules/TempoWidget/TempoWidgetExtension.swift`'s `ember` color (a dark, desaturated brick red, line 20) is used via `.foregroundColor(ember)` for the "PAUSED" badge and timer tint in `TempoDynamicIslandCompact`/`TempoDynamicIslandExpanded`. The lock-screen card deliberately opts out of system appearance with a fixed cream background (`.activityBackgroundTint(paper)`) to make fixed `ink`/`inkMute` text colors legible — a reasoned, intentional choice per its own inline comments. The Dynamic Island regions, however, render on the system's own black/near-black island chrome (which cannot be re-tinted), and the same reasoning about text-color legibility was not extended there — `ember` may have materially weaker contrast than the adaptive `.primary`/`.secondary` colors used for surrounding text in the same expanded view. This is not promoted to a confirmed finding because it is a visual/contrast judgment requiring an actual device/simulator screenshot to confirm legibility, not a logic error provable from RGB values alone.

## Dependency / Toolchain Findings (not counted as confirmed app-function bugs)

- **D-001 — High-severity advisories in build/runtime dependency tree.** `npm audit` reports six high-severity vulnerabilities involving `browserslist`, `image-size`, `metro`, `@expo/metro`, `metro-config`, and `metro-transform-worker`. The reported impacts are denial-of-service / unbounded-memory or parser-loop risks. Current evidence does **not** show an exploitable Tempo user flow, so this is deliberately not promoted to a functional app bug. No dependency changes were made because this audit is read-only.
- **D-002 — Expo SDK 57 patch versions are out of alignment.** Expo Doctor passes 20/21 checks but reports 15 package mismatches: `@expo/ui`, `expo`, `expo-asset`, `expo-audio`, `expo-crypto`, `expo-dev-client`, `expo-font`, `expo-haptics`, `expo-linking`, `expo-notifications`, `expo-secure-store`, `expo-splash-screen`, `expo-store-review`, `expo-updates`, and `react-native`. This is a compatibility/update risk rather than proof of a current Tempo functional failure, so it remains outside the confirmed-bug count.

## Verification Ledger

- `npm run lint` — exit 0.
- `npm test` — exit 0; full emitted suite passed.
- 2026-09-06 Round 21 fresh local baseline — `npm run lint` exit 0; `npm test` exit 0; Expo Doctor 20/21 with the same 15 SDK patch mismatches already tracked as D-002. Expo web bundled successfully on port 8099. The saved duration-picker Playwright spec initially pointed at its historical port; rerunning it with `PORT=8099` passed all 3 flows at 375×812.
- 2026-09-06 Round 21 adversarial second passes — account/cloud produced F-142 plus the persistence half consolidated into F-143; timer/native produced the complementary Save-Rep handoff evidence consolidated into F-143 plus F-144/F-145; dashboard/analytics produced one manual-history/skill-path candidate that was deliberately **not** promoted because the current product contract explicitly lets manual history count in totals/weekly consistency and does not unambiguously require badges/skill evidence to be live-only. No evidence-only or failed agent run was counted as a finding.
- 2026-09-04 final convergence round — three disjoint `chatgpt-web/high` passes (account/storage/cloud; analytics/history/Rate/Recovery; UI/native lifecycle/navigation) each returned **ZERO NEW** after reading and deduplicating against the complete F-001–F-051 ledger. Earlier specialist transport failures were discarded rather than counted, with affected domains rerun or covered locally.
- Final local cross-cutting review — confirmed 51 unique sequential finding IDs (`F-001` through `F-051`), no missing/duplicate IDs, and no additional deterministic candidate after checking global ownership/sync latches plus preference empty-array/fallback semantics. The latter check produced F-051 before the final zero-new round; the analogous empty usual-escape-route state was rechecked and remains genuinely empty rather than restoring a default selection.
- Fresh Expo web smoke — started the audit worktree on port 8128, loaded at 375×812 with HTTP 200, then loaded a local-only primed `tempo_user_state` to exercise the Dashboard/tab shell. The rendered shell contained Dashboard, Log, Recovery, and Profile content with no browser console errors or page errors captured. Server was stopped afterward. This does not override known F-015 or substitute for native-device verification.
- Direct production-helper probes reverified F-017/F-018/F-019/F-021/F-022 and confirmed F-024 without writing app state: category rename produced active `Client Work` + orphaned `Work`; an expired `starter-3day` stayed active; edited Deep Cut state derived `1/1 complete` until lifecycle sync was explicitly invoked; an explicit failed 25-minute rep produced `longestCleanRep: 25` and Endurance unlock; four excluded 59-second Intense reps produced raw `5.9` load / preview cap `2` while real Daily Load remained `0` before and after Recovery; and a cloud state with no `rep-x` merged against stale same-account device state containing `rep-x` still returned `rep-x`, making it eligible for re-upload.
- `npm audit` — exit 1 because six high-severity dependency advisories were reported.
- `npx expo-doctor@1.20.4` — 20/21 checks passed; dependency version-alignment check failed for 15 packages.
- `git status --short --branch` during the audit shows no tracked app/source edits; only the two new audit Markdown files are untracked in the isolated worktree.

### 2026-09-06 Round 22 / Round 23 convergence continuation

- **Round 22 agent attempts:** Three fresh disjoint `chatgpt-web/high` / high-reasoning agents were launched for account/cloud, timer/native, and residual UI domains. All three failed before repository access because of the same Codex/Web transport/safety-layer failure. They were closed and explicitly **excluded from convergence evidence**. Following the standing audit rule for repeated bridge failures, all three domains were rerun locally, read-only, against `C:\Users\ZEY\Desktop\tempo\.worktrees\bughunt-2026-09-02`.
- **Round 22 A — account/auth/cloud/sync/storage/schema/crash:** **ZERO NEW.** Re-read `sync.ts`, `useCloudSync.ts`, `mapper.ts`, generated Supabase types, merge/storage/auth paths, and relevant migrations. The cloud session mapper's durable functional omission remains F-142 (`category`). `recoveredFromStaleRep` and `wasLowFocusTankAtStart` are also not serialized, but local usage tracing showed no distinct post-save historical behavior to lose: stale recovery is durably represented by `isManual`, while the low-tank-start flag is rating-time UI state. Profile merge/delete/reconciliation candidates deduped to existing F-028/F-029/F-034/F-035/F-142/F-143.
- **Round 22 B — timer/rep lifecycle/notifications/AppState/Live Activity/widget/native:** **ZERO NEW.** Rechecked TimerScreen's wall-clock refs, AppState action ordering, active-rep persistence, idle wrap-up notification lifecycle, Live Activity startup/update ordering, push-token registration, target edits, and native action handoff. A late push token correctly registers `targetMinutesRef.current`; the actual pause/server-deadline defect remains F-144. Lock-screen native Resume/Pause timing while JS is unavailable is the same absent action-timestamp/elapsed root already captured by F-001.
- **Round 22 C — Dashboard/Log/Analytics/Recovery/onboarding/Settings/routing/shared UI/accessibility:** **ZERO NEW.** Rechecked long-lived tab state, Log date routing and selected-session refresh, Analytics historical-week state/sheets, Recovery/manual flows, onboarding tutorial timing, Settings/category drafts, and accessibility affordances. One apparent unlabeled scheduled-time candidate was rejected after reading the exact platform branches: web renders textual `-h`, `+h`, `-5`, `+5` controls and native uses `DateTimePicker`.
- **Round 23 A — independent account/storage/schema sweep:** **ZERO NEW.** SQL/RLS/LWW functions and auth/reconciliation/deep-link ownership were rechecked separately from Round 22. Email-confirmation link handling remains F-133; no new account/schema invariant failure survived F-001–F-145 dedupe.
- **Round 23 B — independent native/notifications sweep:** **ZERO NEW.** Re-read `notifications.ts` and `LiveActivity.swift`. The weekly recap's `weekday: 1` vs its Monday comment is exactly F-005. Reminder scheduling/cancellation failures after durable preference writes share F-145's external-OS-state/no-ack/no-reconciliation root and were not split. Lock-screen Resume/Pause timing likewise reinforces F-001 rather than creating another finding.
- **Round 23 C — independent UI/history/navigation/accessibility sweep:** **ZERO NEW.** Rechecked long-lived tab-local state, Log drill-down reset, Analytics week navigation, Settings drafts, guided onboarding, and ErrorBoundary paths. Prior-account detached Log detail remains F-020 and crash/recovery paths remain F-131/F-132; no distinct deterministic defect remained.
- **Convergence:** Two consecutive complete three-domain rounds (22 and 23) returned **ZERO NEW distinct confirmed functional bugs** after dedupe against the complete F-001–F-145 ledger. Convergence is therefore achieved for baseline `d2b17b488cc59e7c0cf1a8fd28c2059b06c0dfa4` within this audit's stated scope and verification limits.
- **Fresh deterministic verification:** `npm run lint` exit 0; `npm test` exit 0; Expo web bundled on port 8145; `PORT=8145 npx playwright test tests/verify-duration-picker.spec.ts --reporter=line` passed **3/3** at the spec's 375x812 viewport. Expo Doctor 1.20.4 remains **20/21**, with only the same 15 SDK patch mismatches already tracked as D-002. The web server was stopped after verification.
- **Finding integrity:** F-001 through F-145 are continuous and unique: 145 finding headings, no missing IDs, no duplicates.
- **Workspace integrity:** Main repo remains unchanged except the pre-existing unrelated untracked `.impeccable/`. The isolated audit worktree remains limited to the two audit Markdown files; no application code/config/dependency/schema/live-data/account/notification state was modified.

### 2026-09-06 Handoff verification

- Re-checked the complete ledger/checklist handoff without reopening a broad audit round. The audit branch `codex/bughunt-2026-09-02`, `HEAD`, and `origin/main` all resolve to baseline `d2b17b488cc59e7c0cf1a8fd28c2059b06c0dfa4`; no source baseline drift exists.
- Finding-ID integrity remains exact: 145 confirmed headings, F-001 through F-145 once each, with no gaps or duplicates. S-001/S-002 and D-001/D-002 remain separately classified, and the explicit manual-history rejection remains unchanged.
- Git/worktree scope remains valid: main has only its pre-existing unrelated `.impeccable/` directory; the audit worktree has only this ledger and `tasks/todo-bughunt-2026-09-02.md` as untracked files. No production/runtime/external state was modified.
- No ledger-proven unaudited production surface, concrete ledger error, new source/runtime evidence, or strengthened rejected candidate was found. Therefore no new finding or new convergence pass was justified. The Round 22/23 achieved-convergence conclusion remains in force for this exact baseline and its stated verification limits.

### 2026-09-06 Round 24 — user-requested fresh continuation

- The user explicitly requested a further whole-app hunt after the prior convergence closeout. The complete F-001–F-145 ledger was re-read and deduplicated before each pass; the audit remained read-only and no production, native, cloud, account, notification, or other external state was changed.
- **A — account/auth/cloud/sync/storage/schema/crash: ZERO NEW.** Re-audited `sync.ts`, `useCloudSync.ts`, mapper/profile/session persistence, ownership transitions, auth callbacks, storage, edge functions, and schema contracts. The apparent current-session/foreground reconciliation race is exactly F-010 (including its independent `pullState()`/`getSyncUserId()` auth-generation gap); stale-pull delete trust remains F-078; category loss remains F-142; and no new distinct root cause survived the complete ledger comparison.
- **B — timer/rep lifecycle/notifications/AppState/Live Activity/widget/native: ZERO NEW.** Re-audited the timer state machine, active-rep snapshots, idle-nudge lifecycle, notification scheduling, ActivityKit start/update/end paths, APNs token registration, lock-screen actions, and widget rendering. Cold-resume initial state is F-037, update ordering is F-080, stale-recovery idle notification cleanup is F-136, and pause/APNs deadline drift is F-144. No separate deterministic defect remained after dedupe.
- **C — Dashboard/Log/Analytics/Recovery/onboarding/Settings/routing/shared UI/accessibility: ZERO NEW.** Re-audited AppRoot handlers; Dashboard, Log, Analytics, Recovery, Plan, Settings, category management, onboarding, auth, ritual/shutdown, and common sheet/card components. The examined behaviors deduped to existing category, schedule, auth, manual-history, timer, and accessibility findings; no distinct user-reachable invariant failure was confirmed.
- **Fresh local verification:** From `mobile/`, `npm run lint` passed and `npm test` passed. Expo web bundled on port 8150 and a locally seeded, signed-out shell loaded at 375x812 without page or console errors. The tab-navigation probe could not reach the web bottom tab control, consistent with existing F-015; this is not new browser coverage of native behavior. The local server was stopped afterward.
- **Result:** no new finding was appended. F-001–F-145 remain continuous and unique, and achieved convergence remains valid for the unchanged baseline within the ledger's stated device/live-service verification limits.
