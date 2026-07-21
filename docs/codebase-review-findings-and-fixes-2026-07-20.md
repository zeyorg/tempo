# Tempo Codebase Review: Current Findings and Fixes

**Date:** July 20, 2026  
**Reviewed branch:** `main`  
**Scope:** Non-visual code review of Tempo's screens, app state, timer flow, account syncing, categories, analytics, notifications, native integrations, and supporting backend functions.  
**Status:** Findings only. No application code was changed as part of this review.

> This is the current audit report. It supersedes `docs/codebase-review-2026-07-20.md`, which records an earlier review and contains findings that have since been fixed.

> **Verification boundary:** This review confirmed code paths and ran automated checks, but it did not install a new native build on Android or iOS and did not prove the current live Supabase deployment settings. Native-only and live-backend findings are therefore marked as deferred device/live verification. Their code fixes can still be implemented and tested as far as possible now, but they must not be called fully verified until the later device or live-service check passes.

## Priority guide

- **Blocker:** Fix before release because the feature is either insecure or cannot be trusted to work.
- **Important:** A real user-facing or data-correctness bug. Fix soon.
- **Lower priority:** Not currently damaging core data, but it can confuse users or become release-blocking later.

## Verification status guide

- **Source-confirmed:** The problem is directly visible in the current code and can be fixed without reproducing it on a device.
- **Automated verification available now:** A regression test can prove the corrected logic in the current development environment.
- **Device verification deferred:** The source problem is clear, but final proof requires an Android or iOS build on a physical device. Implement the safest fix now, add automated coverage, and keep the item open until device QA is possible.
- **Live verification deferred:** The repository shows a configuration problem, but the actual deployed cloud setting was not changed or proven during this read-only audit. Confirm it against the live service before closing the item.

## Executive summary

The automated checks are healthy, but they do not exercise several important real-world situations. The review found:

- 1 blocker involving the Live Activity backend.
- 13 important correctness, syncing, platform, date, and flow bugs.
- 2 lower-priority incomplete or unsafe actions.

The highest-risk problems are:

1. The Live Activity backend is caught between a configuration that likely rejects its own requests and a configuration that would expose an unsafe public write endpoint.
2. Adding an escape route while rating a rep can change a successful result into Escaped.
3. Timer progress can be restored from an older snapshot after a force-quit.
4. The app can temporarily show one account's email while still displaying another account's local data.
5. Custom categories are not included in cloud sync.

---

## Blocker

### 1. Live Activity backend authentication is either broken or unsafe

**Verification status:** Source-confirmed configuration contradiction. Live Supabase deployment and physical iOS Live Activity verification are deferred. The safe server-side fix can be implemented now, but the item must remain open until both live-function and device checks pass.

**Affected files**

- `mobile/supabase/migrations/20260708061304_tighten_live_activity_push_schedule.sql:9`
- `mobile/supabase/functions/register-live-activity-push/index.ts:22`
- `mobile/supabase/functions/register-live-activity-push/index.ts:25`
- `mobile/supabase/functions/register-live-activity-push/index.ts:53`
- `mobile/supabase/functions/send-live-activity-push/index.ts:117`

**What the feature is supposed to do**

When an iPhone is locked, Tempo's Live Activity should keep showing the rep timer. A scheduled server function is supposed to update the Live Activity when the rep reaches its target and enters overtime.

**What is wrong**

The scheduled database request sends a Supabase publishable key in the `apikey` header, but it does not send a signed-in user's authorization token. Supabase Edge Functions require an authorization token by default.

There is also no checked-in `supabase/config.toml` showing that authentication has deliberately been disabled for these functions.

That leaves two bad possibilities:

1. **Default authentication is still enabled.** The scheduled request is rejected with HTTP 401 before the function runs, so locked-screen timers may never switch into overtime.
2. **Authentication was disabled manually during deployment.** The anonymous registration function becomes publicly callable. It accepts client-provided activity IDs, device IDs, Apple push tokens, dates, and target durations, then writes them using the Supabase service role. There is no rate limit or proof that the caller owns the device.

The sender processes only 50 due rows at a time. An attacker could create many fake rows, grow the database, generate unwanted Apple Push Notification requests, and delay legitimate timer updates.

**How to fix it**

Make the authentication model explicit in the repository instead of relying on deployment-time settings:

1. Add `mobile/supabase/config.toml` entries for both Live Activity functions.
2. Protect the scheduled sender with a server-only secret that the SQL cron request supplies and the function verifies before doing any work.
3. Do not expose the service-role registration write directly to an unproven anonymous caller.
4. If signed-out users must be supported, issue a short-lived signed registration proof from a controlled server path and bind it to one device/activity.
5. Limit allowed target durations and date ranges.
6. Add rate limiting and cleanup for abandoned or invalid rows.
7. Order or partition the sender query so fake anonymous rows cannot block signed-in users.

**Acceptance criteria**

- Both Live Activity functions have explicit checked-in authentication configuration.
- The scheduled sender rejects calls that do not include the correct server-only credential.
- Anonymous clients cannot write arbitrary rows with only the public Supabase key.
- Anonymous registration, if retained, requires a short-lived signed proof bound to the device/activity.
- Registration rejects invalid tokens, unreasonable target durations, and dates outside the allowed window.
- Repeated abusive requests are throttled and cannot starve legitimate due rows.
- Automated function tests cover authorized, unauthorized, invalid, and rate-limited requests.
- **Deferred closure criterion:** the live deployed functions and a physical iPhone Live Activity pass the end-to-end checks before this issue is marked Done.

**How to verify the fix**

- Invoke both functions without credentials and confirm they reject the call.
- Invoke the sender with the correct server secret and confirm it succeeds.
- Register a real Live Activity from a signed-out device using the new signed proof.
- Attempt repeated registrations with fake activity IDs and confirm they are throttled or rejected.
- Start a real rep, lock the phone, and confirm the Live Activity switches from countdown to overtime.

---

## Important findings

### 2. Adding an escape route can change a successful rep into Escaped

**Verification status:** Source-confirmed. Automated regression verification is available now; no physical device is required to prove the corrected outcome logic.

**Affected files**

- `mobile/src/screens/RateSessionScreen.tsx:218-230`
- `mobile/src/shared/lib/trainingMetrics.ts:105-110`

**How the bug happens**

1. Finish a rep.
2. Select **Clean** or **Returned**.
3. Add a named escape route such as Phone.
4. Save the rep.

The rating screen saves both the selected result and an `unloggedEscape` value created from the chosen route. Later, `getRepStatus` checks `unloggedEscape` before it checks the explicit Clean or Returned result. A named route therefore makes the session look failed.

**Why it matters**

The same rep can be shown as successful during rating but counted as Escaped afterward. This affects the Log, return rate, streaks, stamina, recommendations, and category analytics.

**How to fix it**

Keep two ideas separate:

- `actualEscapeRoute` / `actualEscapeRoutes`: what pulled the user or what route was involved.
- `unloggedEscape`: only whether the user actually escaped without recording a normal urge/return flow.

Do not automatically create `unloggedEscape` merely because a route was selected. Also make explicit `outcome` take priority in `getRepStatus`; keep the old `unloggedEscape` behavior only as a fallback for legacy sessions that have no explicit outcome.

**Acceptance criteria**

- Saving Clean with a named route remains Clean everywhere afterward.
- Saving Returned with a meaningful return and named route remains Returned everywhere afterward.
- Saving Escaped remains Escaped.
- Named routes remain available for escape-route analytics without changing the selected outcome.
- Legacy sessions without an explicit outcome still use the legacy fallback behavior.
- Tests cover all three outcomes with and without named routes through the real Rate Session submission path.

**How to verify the fix**

Add tests covering every combination of Clean, Returned, and Escaped with and without a named route. Save through the real `RateSession` submission path, then assert the status shown by `getRepStatus`.

### 3. Dashboard-started scheduled reps lose their category

**Verification status:** Source-confirmed. Automated verification is available now by exercising the Dashboard recommendation-to-session path.

**Affected files**

- `mobile/src/screens/DashboardScreen.tsx:222-235`
- `mobile/src/app/AppRoot.tsx:499-520`

**How the bug happens**

When a scheduled rep is due, the Dashboard builds a temporary recommendation containing its title, duration, mode, and depth. It forgets to include the scheduled rep's category. AppRoot only stores a category when one is passed in.

**Why it matters**

A scheduled Study or Work rep can be saved as Uncategorised. Category totals and return rates then become inaccurate.

**How to fix it**

Add an optional `category` field to `SessionRecommendation`, include `dueRep.category` in the Dashboard's due-rep object, and pass `rec.category` into `handleStartSession` from `handleStartRecommended`.

**Acceptance criteria**

- A due scheduled rep started from the Dashboard keeps its configured category.
- The category survives Ritual, Timer, Rating, persistence, and reopening the Log.
- Scheduled reps without a category continue to save as Uncategorised without crashing.
- Existing Quick Rep and non-scheduled Dashboard starts keep their current behavior.
- A regression test exercises the complete Dashboard recommendation-to-saved-session path.

**How to verify the fix**

Create a scheduled Study rep, start it from the Dashboard CTA, complete it, and confirm the saved session still has `category: 'Study'` in the Log and category analytics.

### 4. Custom categories do not cloud-sync

**Verification status:** Source-confirmed mapping gap. Mapper and merge tests can be added now. Final multi-device confirmation is deferred until a second install/device or equivalent live environment is available.

**Affected files**

- `mobile/src/app/AppRoot.tsx:1012`
- `mobile/src/supabase/mapper.ts:85-107`
- `mobile/src/supabase/merge.ts:43-58`
- `mobile/supabase/migrations/20260620051312_tempo_persistence_init.sql:4`

**What is wrong**

Category Management stores custom categories in `userState.repCategories`. The Supabase profile mapper, database profile shape, and merge function do not include that field.

**Why it matters**

After reinstalling Tempo or signing in on another device:

- Custom categories disappear.
- Reps that still reference those names are shown as Uncategorised.
- Category analytics no longer match the original device.

**How to fix it**

Add a `rep_categories` JSON column to the profile table, update generated Supabase types, map it in both directions, and merge it deliberately. Because categories are ordered and editable, do not blindly combine them by name; merge by stable category ID while preserving the current device's order and resolving deleted categories intentionally.

**Acceptance criteria**

- The database profile shape and generated types contain `rep_categories`.
- Profile mapping round-trips category IDs, names, colors, and order without loss.
- A cloud pull restores custom categories on a fresh local state.
- Syncing does not duplicate categories with the same stable ID.
- Renames, reordering, recoloring, and deletion follow a documented merge rule.
- Existing sessions keep resolving to their category after reinstall or another-device sync.
- Mapper and merge regression tests cover empty, local-only, remote-only, conflicting, and deleted-category cases.
- **Deferred closure criterion:** a later two-device or equivalent live sync check passes before this issue is marked Done.

**How to verify the fix**

- Create, rename, reorder, and recolor categories on device A.
- Sync and open device B.
- Confirm IDs, names, colors, and order match.
- Delete a category on one device and confirm the deletion does not reappear after the next merge.

### 5. Several Android controls do nothing

**Verification status:** Source-confirmed platform incompatibility. A physical Android device is not available for this review, so final device verification is deferred. Implement the in-app input sheet and automated interaction tests now; do not mark the issue fully verified until all four actions are exercised on Android later.

**Affected files**

- `mobile/src/screens/PlanSessionScreen.tsx:342`
- `mobile/src/screens/RecoveryScreen.tsx:114`
- `mobile/src/screens/SettingsScreen.tsx:259`
- `mobile/src/screens/TimerScreen.tsx:771`

**Affected actions**

- Custom Plan Session duration.
- Custom Reset duration.
- Custom scheduled-rep duration.
- Park a thought during a rep.

**What is wrong**

These actions use `Alert.prompt`, which only displays a text-entry prompt on iOS, or `window.prompt`, which only works on web. Android receives neither usable input method, so the visible button can do nothing.

**How to fix it**

Create one small reusable in-app text-input sheet using existing Tempo sheet components. Use it for all four actions on Android and optionally across every platform for consistent behavior. Keep the existing validation limits and keyboard types.

Do not add another dependency; the codebase already contains modal and sheet patterns that can hold a `TextInput`.

**Acceptance criteria**

- All four affected actions open a usable in-app input surface on Android code paths.
- Valid input is saved and immediately reflected in the correct screen state.
- Invalid, empty, and out-of-range input is rejected without changing saved data.
- Cancel closes the input surface without making changes.
- The implementation does not use `Alert.prompt` or `window.prompt` on Android.
- Existing iOS and web behavior remains functional.
- Automated tests force the Android platform branch and cover submit, validation, and cancel for all four actions.
- **Deferred closure criterion:** all four actions pass on a physical Android device before this issue is marked Done.

**How to verify the fix now**

- Add component tests that force `Platform.OS` to Android.
- Open each action, enter valid and invalid values, cancel, and submit.
- Confirm the Android branch never depends on `Alert.prompt` or `window.prompt`.

**Deferred Android verification**

Test all four actions on Android. Confirm valid input saves, invalid input stays rejected, Cancel changes nothing, and the keyboard does not cover the confirmation action.

### 6. Late Live Activity startup can overwrite newer timer progress

**Verification status:** Source-confirmed stale-callback risk. The ordering fix can be fully regression-tested with a delayed fake native promise now. Final lock-screen behavior on a real iPhone is deferred until a native iOS build is installed later.

**Affected files**

- `mobile/src/screens/TimerScreen.tsx:349-370`
- `mobile/src/screens/TimerScreen.tsx:375-452`
- `mobile/src/app/AppRoot.tsx:303-317`

**How the bug happens**

The iOS Live Activity starts asynchronously. Its completion callback calls `reportProgress`, but that callback was created during the Timer screen's first render. It can still contain the initial running state, empty pauses, old target, and empty parked thoughts.

If the user pauses, starts an urge surf, parks a thought, or changes the target before Live Activity startup finishes, the late callback can save the older snapshot after the newer snapshot.

**Why it matters**

After a force-quit, Tempo can resume the rep as running when it was paused, lose an urge, lose a parked thought, or restore the wrong target.

**How to fix it**

Keep the latest complete timer snapshot in a ref. Every state change should update that ref. When Live Activity startup resolves, add only the activity ID to the latest snapshot and persist that result. Do not call a first-render closure.

**Acceptance criteria**

- Resolving Live Activity startup never replaces newer timer state with first-render values.
- A late activity ID is added to the latest snapshot without changing pause, urge, target, elapsed, or parked-thought data.
- Rapid start-then-discard still ends any activity that resolves after cleanup.
- Delayed-promise tests cover pause, urge, parked thought, and target edits before startup resolves.
- Resume tests confirm the persisted snapshot reconstructs the latest timer state.
- **Deferred closure criterion:** force-quit/resume with a real iPhone Live Activity passes before this issue is marked Done.

**How to verify the fix now**

Use a delayed fake `startLiveActivity` promise. Before resolving it, simulate pause, urge, parked thought, and target edits. Resolve the promise and assert that the final persisted snapshot contains every newer change plus the Live Activity ID.

**Deferred iOS verification**

On the later native iOS build, repeat those changes while a real Live Activity is starting, force-quit the app, reopen it, and confirm the complete latest state resumes.

### 7. The displayed account can disagree with the visible local data

**Verification status:** Source-confirmed ordering problem. Mocked offline/account-switch tests can be added now. Final live authentication reconciliation should also be checked later with two real accounts.

**Affected files**

- `mobile/src/app/AppRoot.tsx:352-390`
- `mobile/src/app/AppRoot.tsx:413-431`
- `mobile/src/supabase/useCloudSync.ts:45-54`

**How the bug happens**

On app startup, Tempo reads the current Supabase user and immediately displays that email. The ownership reconciliation that determines which account owns the local reps runs separately and can fail while offline.

This means account B's email can appear while the app is still rendering account A's unreconciled local sessions and preferences.

**Why it matters**

The screen implies that the visible data belongs to the displayed account when that has not been verified. It also enables account actions such as Delete Account in a confusing mixed-owner state.

**How to fix it**

Do not set `accountEmail` on startup until reconciliation confirms that `ownerIdRef.current` matches the authenticated user or the remote state has safely replaced the local state. Add a temporary `syncingAccount` state and disable account deletion while ownership is unresolved.

**Acceptance criteria**

- Tempo never displays an account email beside local data whose ownership has not been verified.
- Account deletion is disabled while ownership reconciliation is pending or failed.
- Starting offline with account A's local data and account B's auth session shows a neutral syncing/unverified state.
- Successful reconciliation updates the email and visible data together.
- Failed reconciliation preserves local data and offers a safe retry without blending accounts.
- Automated tests cover same-owner, different-owner, offline, retry, sign-out, and delete-account states.
- **Deferred closure criterion:** a later live test with two real accounts confirms the behavior before this issue is marked Done.

**How to verify the fix**

- Persist local data owned by account A.
- Persist an authenticated Supabase session for account B.
- Start offline and confirm no verified-looking B email is shown beside A's data.
- Reconnect, complete reconciliation, and confirm the correct email and data appear together.

### 8. Cloud sync can scramble which reps count as recent

**Verification status:** Source-confirmed missing ordering contract. Automated shuffled-session tests are available now.

**Affected files**

- `mobile/src/supabase/sync.ts:47-49`
- `mobile/src/supabase/merge.ts:12-18`
- `mobile/src/shared/lib/recommendation.ts:21-33`
- `mobile/src/shared/lib/recommendation.ts:128-146`

**What is wrong**

Supabase sessions are fetched without an explicit date order. The merge function keeps whichever order the database returned. Recommendation logic then uses array-tail operations such as `slice(-10)` and a backwards search as if the list were guaranteed to be oldest-to-newest.

**Why it matters**

Quick Rep mode, duration, recovery suggestions, and recent-failure detection can be based on older sessions instead of the actual latest sessions.

**How to fix it**

Choose one ordering contract for `UserState.sessions` and enforce it at the boundary. The smallest safe fix is to sort merged sessions by `startTime` before returning them. Also add `.order('start_time', { ascending: true })` to the Supabase query so the database response already follows the contract.

**Acceptance criteria**

- `UserState.sessions` has one documented chronological ordering contract.
- Cloud pulls request sessions in that order.
- Merged local and remote sessions are normalized to that order.
- Duplicate IDs still resolve according to the existing local-wins conflict rule.
- Quick Rep, recovery, recent-failure, and recent-duration logic use the newest timestamps even when input arrays are shuffled.
- Automated tests cover shuffled remote data, local/remote unions, duplicate IDs, and equal timestamps.

**How to verify the fix**

Return remote sessions in deliberately shuffled order, merge them with local sessions, and assert that recommendation helpers still use the sessions with the newest timestamps.

### 9. Today and weekly data become stale across midnight

**Verification status:** Source-confirmed memoization gap. Automated fake-clock verification is available now; waiting for a real midnight is unnecessary.

**Affected files**

- `mobile/src/app/AppRoot.tsx:1256-1271`
- `mobile/src/screens/DashboardScreen.tsx:163-179`
- `mobile/src/screens/AnalyticsScreen.tsx:216-233`
- `mobile/src/screens/LogScreen.tsx:142-170`

**How the bug happens**

All four main tabs stay mounted in the horizontal pager. Dashboard and Analytics memoize Today and weekly calculations only when the sessions array changes. Log stores the current time once when it mounts.

If the app remains open across midnight without a new session being saved, those calculations are not rebuilt for the new day.

**What users can see**

- Yesterday's rep count remains under Today.
- The Focus Tank can include yesterday's load.
- Weekly labels can be stale at a week boundary.
- Log can call the previous date Today.

**How to fix it**

Add one shared local-day key in AppRoot that refreshes at midnight and whenever the app returns to the foreground. Pass it into the mounted tabs or include it in the relevant memo dependencies. Log should derive its day window from that changing key instead of a mount-only timestamp.

**Acceptance criteria**

- Dashboard Today totals reset when the local calendar day changes without requiring a new session.
- Focus Tank and daily load recalculate for the new day.
- Analytics Today and weekly calculations refresh at day and week boundaries.
- Log relabels Today/Yesterday correctly after midnight.
- Returning from the background refreshes missed date changes immediately.
- Only one shared day-change mechanism is used across the mounted tabs.
- Fake-clock tests cover midnight, Sunday-to-Monday, and foregrounding after a missed boundary.

**How to verify the fix**

Use fake timers to cross local midnight and a Monday boundary while the tabs remain mounted. Confirm Today, Focus Tank, Log labels, and weekly consistency all update without saving a new rep.

### 10. Older Analytics bars can open the wrong Log day

**Verification status:** Source-confirmed out-of-range navigation. Automated verification with seeded historical sessions is available now.

**Affected files**

- `mobile/src/screens/AnalyticsScreen.tsx:1787-1794`
- `mobile/src/app/AppRoot.tsx:1221`
- `mobile/src/screens/LogScreen.tsx:184-189`

**How the bug happens**

Premium Analytics can show training-load bars from older weeks. Tapping a bar passes the number of days ago into Log. Log only creates seven day sections, so an offset greater than six points past the end of the array.

**What users see**

An older day can open as an empty page labeled Today. The user then has to tap the newer-day arrow repeatedly until the offset returns to the supported seven-day range.

**How to fix it**

Pass a specific local date key instead of a numeric array offset. Log can then build or filter the requested date directly, regardless of how old it is. If historical Log navigation is intentionally limited to seven days, disable older bar drill-downs instead of sending an invalid offset.

**Acceptance criteria**

- Tapping a populated Analytics bar opens the exact local calendar date represented by that bar.
- The flow works for the current week and every older week Analytics allows the user to view.
- Log displays the matching sessions and the correct date label.
- Empty historical dates show that date's empty state, never an incorrect Today label.
- Existing seven-day Log arrows continue to work as designed.
- Automated tests cover offsets inside and beyond seven days, month boundaries, and a daylight-saving boundary where supported.

**How to verify the fix**

Seed sessions more than two weeks old, open the older Analytics week, tap each populated bar, and confirm Log opens that exact calendar date and its matching sessions.

### 11. Training-day settings do not control notification days

**Verification status:** Source-confirmed scheduling mismatch. The generated notification requests can be tested now. Final delivery of notifications on the intended weekdays requires a later native iOS or Android device check.

**Affected files**

- `mobile/src/screens/SettingsScreen.tsx:358-378`
- `mobile/src/shared/lib/notifications.ts:42-76`
- `mobile/src/app/AppRoot.tsx:751-777`

**What Settings promises**

The Training Days description says users are choosing the days on which Tempo should nudge them.

**What the code does**

Daily reminders are always scheduled for 9:00 AM, 3:00 PM, and 9:00 PM every day. The notification rescheduling logic also checks only whether notifications or scheduled reps changed, so changing `trainingDays` alone does not rebuild reminders.

**Why it matters**

Users can receive focus nudges on days they deliberately marked as rest days.

**How to fix it**

Pass `trainingDays` into the daily reminder builder and create weekly calendar triggers only for those selected weekdays. Treat `trainingDays` as a notification-relevant preference so edits cancel and rebuild the Tempo daily reminder family.

**Acceptance criteria**

- Daily focus nudges are scheduled only for selected training days.
- Changing training days cancels obsolete daily requests and creates the new set.
- Scheduled-rep reminders remain intact when daily nudges are rebuilt.
- Disabling notifications removes both daily and scheduled-rep reminder families as intended.
- Empty or unset training days follow one documented default behavior.
- Automated tests assert identifiers, weekdays, times, and cancellation behavior.
- **Deferred closure criterion:** notification delivery is confirmed on a physical iOS or Android device before this issue is marked Done.

**How to verify the fix now**

Select Monday, Wednesday, and Friday. Inspect scheduled notification requests and confirm daily nudges exist only for those weekdays. Change the selection and confirm the old requests are removed.

**Deferred native verification**

Install a later native build, grant notifications, select a small set of training days, and confirm notifications arrive only on those days.

### 12. Challenge celebrations are cut off early

**Verification status:** Source-confirmed timer race. Automated fake-timer verification is available now. A later device check is useful for final timing feel but is not required to prove the sequencing fix.

**Affected files**

- `mobile/src/app/AppRoot.tsx:613-618`
- `mobile/src/app/AppRoot.tsx:649-659`
- `mobile/src/shared/components/RepCompleteCelebration.tsx:111-113`

**How the bug happens**

The normal rep celebration starts a dismissal timer of about 3.2 seconds. When the rep completes a challenge, AppRoot replaces the celebration content after 2.5 seconds. The component remains visible, so its timer does not restart for the new challenge content.

**What users see**

The challenge message appears for only about 700 milliseconds and may skip its normal entrance sequence.

**How to fix it**

Queue the challenge celebration as a separate item and show it only after the normal celebration dismisses. A small celebration queue is safer than changing the same visible object underneath an active timer. If only one follow-up is supported, a single `pendingChallengeCelebration` value is enough; no general framework is needed.

**Acceptance criteria**

- The rep celebration receives its full configured display time.
- A newly completed challenge appears only after the rep celebration dismisses.
- The challenge celebration receives its own full display time and entrance sequence.
- Saving a rep without a completed challenge keeps the existing single-celebration behavior.
- Multiple completion-related callbacks do not produce duplicate sounds, haptics, or dismissals.
- Fake-timer tests cover normal rep, rep plus challenge, reduced motion, and manual dismissal.

**How to verify the fix**

Save a rep that completes a challenge. Confirm the rep celebration completes first, then the challenge celebration receives its full display duration and dismisses once.

### 13. A real category can use Tempo's reserved `Uncategorised` name

**Verification status:** Source-confirmed validation gap. Automated verification is available now.

**Affected files**

- `mobile/src/shared/constants/categories.ts:4`
- `mobile/src/screens/CategoryManagementScreen.tsx:71-80`
- `mobile/src/screens/CategoryManagementScreen.tsx:101-108`
- `mobile/src/shared/lib/categories.ts:68-94`

**How the bug happens**

Category Management prevents duplicate user category names but does not prevent the reserved fallback label `Uncategorised`. Analytics creates normal category buckets first and then creates its special Uncategorised bucket using the same map key.

**Why it matters**

The real category and orphaned/deleted-category sessions can overwrite or share the same bucket. Analytics can duplicate the label or count sessions in the wrong place.

**How to fix it**

Reject `Uncategorised` case-insensitively during both creation and rename. Keep the analytics fallback bucket keyed by an internal sentinel rather than the display label so future label changes cannot cause another collision.

**Acceptance criteria**

- Creation rejects `Uncategorised` regardless of capitalization or surrounding whitespace.
- Rename rejects the same reserved name without changing the existing category.
- Normal duplicate-name validation continues to work.
- Orphaned and deleted-category sessions still appear in exactly one fallback bucket.
- Category analytics cannot overwrite a real category bucket through a display-label collision.
- Automated tests cover creation, rename, whitespace, capitalization, and analytics bucketing.

**How to verify the fix**

Attempt to create and rename categories using `Uncategorised`, different capitalization, and surrounding spaces. Confirm every form rejects the reserved name and normal orphaned sessions still appear in one fallback bucket.

### 14. End-of-day completion can still save after the user presses Back

**Verification status:** Source-confirmed uncleared timeout. Automated fake-timer verification is available now.

**Affected file**

- `mobile/src/screens/ShutdownScreen.tsx:20-28`

**How the bug happens**

After **Close the day** is tapped, the screen waits 650 milliseconds before calling `onComplete`. The Back button remains active during that delay, and the timeout is not cancelled when the screen unmounts.

**What users can see**

The user taps Close, immediately taps Back, returns to the Dashboard, and then the delayed callback still saves the shutdown note and navigates again.

**How to fix it**

Store the timeout ID in a ref and clear it during unmount. Disable or hide Back once `closed` becomes true. Another simple option is to save immediately and use the delay only for navigation, but the navigation timer must still be cleaned up.

**Acceptance criteria**

- A normal Close action saves the shutdown entry exactly once.
- Once closing begins, Back cannot create a contradictory cancel flow.
- Unmounting the screen clears any pending navigation or save timeout.
- Cancelling before Close never writes shutdown data.
- Rapid repeated taps do not create duplicate notes or navigation calls.
- Fake-timer tests cover normal close, cancel, unmount during delay, and repeated taps.

**How to verify the fix**

Tap Close and Back within the delay. Confirm no cancelled entry is written and no delayed navigation occurs. Also confirm a normal Close still saves exactly once.

---

## Lower-priority findings

### 15. Scheduled reps can be deleted accidentally

**Verification status:** Source-confirmed missing confirmation. Automated interaction verification is available now.

**Affected file**

- `mobile/src/screens/SettingsScreen.tsx:274`
- `mobile/src/screens/SettingsScreen.tsx:499`

**What is wrong**

The scheduled-rep trash button immediately removes and saves the rep. Other destructive actions in Tempo ask for confirmation first.

**How to fix it**

Use the existing confirmation sheet or alert pattern. Show the scheduled rep's name and clarify that its reminders will also be removed.

**Acceptance criteria**

- Tapping trash opens a confirmation containing the correct scheduled-rep name.
- Cancel leaves the scheduled rep and its notifications unchanged.
- Confirm removes exactly the selected scheduled rep.
- Confirm also removes or rebuilds its corresponding notification requests.
- Repeated taps cannot open multiple confirmations or delete another rep.
- Automated interaction tests cover Cancel and Confirm.

**How to verify the fix**

Confirm Cancel preserves the rep and Delete removes exactly the selected rep and its notification requests.

### 16. Restore Purchases is a visible no-op

**Verification status:** Source-confirmed missing action. Because real purchases are disabled, full purchase restoration cannot be verified now and is deferred until the purchase provider is integrated.

**Affected files**

- `mobile/src/shared/components/PaywallView.tsx:114`
- `mobile/src/shared/components/PaywallView.tsx:293`
- `mobile/src/screens/OnboardingScreen.tsx:627`

**What is wrong**

The paywall renders **Restore purchases**, but no caller supplies an action. Tapping it does nothing.

**Current impact**

Purchases are currently disabled, so this is confusing rather than financially damaging. It becomes release-blocking when real in-app purchases are enabled because Apple expects users to be able to restore eligible purchases.

**How to fix it**

While purchases remain disabled, remove or disable the button with honest unavailable copy. Before paid plans launch, connect it to the real purchase provider's restore flow, refresh entitlement state, and show success, no-purchase-found, and error results.

**Acceptance criteria**

- While purchases are disabled, no enabled Restore Purchases control performs a no-op.
- Before paid launch, the button calls the real provider restore API exactly once per tap.
- A restored entitlement updates Tempo's premium state and persists through relaunch.
- No-purchase-found, offline, cancelled, and provider-error states show clear feedback.
- Restore never grants premium when the provider reports no valid entitlement.
- Automated tests cover every provider response using mocks.
- **Deferred closure criterion:** a sandbox purchase is restored on a physical iOS device before paid plans launch.

**How to verify the fix**

Test with an account that has a prior purchase, an account with no purchases, an offline device, and a provider error.

---

## Recommended repair order

### Batch 1: Security and data trust

1. Live Activity backend authentication.
2. Successful reps becoming Escaped.
3. Account email/data ownership mismatch.
4. Late Live Activity snapshot overwrite.

### Batch 2: Sync and saved-data correctness

5. Custom category cloud sync.
6. Scheduled-rep category preservation.
7. Cloud session ordering.
8. Reserved Uncategorised name.

### Batch 3: Platform and date correctness

9. Android input actions.
10. Midnight refresh.
11. Historical Analytics-to-Log navigation.
12. Training-day notification scheduling.

### Batch 4: Flow cleanup

13. Challenge celebration sequencing.
14. End-of-day cancellation race.
15. Scheduled-rep deletion confirmation.
16. Restore Purchases behavior.

Each batch should be split into focused Linear issues and small pull requests. The Live Activity backend work should remain separate from screen-level fixes because it requires Supabase configuration and physical-device verification.

Device-deferred does not mean “do nothing.” Implement the source-level fix and automated coverage now where possible, label the PR as awaiting native QA, and keep the issue open until the later Android/iOS check is completed.

## Verification completed during the audit

- `npm run lint` passed from `mobile/`.
- `npm test` passed from `mobile/`.
- Expo Doctor passed all 20 checks.
- `npm audit --omit=dev` reported zero known production dependency vulnerabilities.
- The repository remained clean on `main` during the read-only review.

## Verification not completed during the audit

- No new Android native build was installed or run. Android-only fixes must be implemented from the documented platform contract and automated tests, then marked **device verification deferred**.
- No new iOS native build was installed. Live Activity, real notification delivery, and force-quit/resume behavior must be checked later on the installed native build.
- The current deployed Supabase Edge Function authentication settings and cron responses were not modified or proven live. The repository-level contradiction is confirmed, but the exact current live failure mode remains **live verification deferred**.
- No real purchase provider exists yet, so Restore Purchases cannot be verified end to end.

## Important test gaps

The current passing test suite does not prove these findings are safe because it does not cover:

- Supabase Edge Function authentication and abuse controls.
- Android prompt behavior; the main test harness stubs React Native as iOS.
- Full Rate Session save payloads combining outcome and escape routes.
- Late asynchronous Live Activity startup.
- Offline account switching and ownership reconciliation.
- Custom category round-tripping through Supabase.
- Shuffled cloud session order.
- Tabs remaining mounted across midnight.
- Analytics drill-downs older than seven days.
- Notification rebuilding from selected training days.
- Sequential rep and challenge celebrations.
- Cancelling the end-of-day flow during its delay.

Every repair should add the smallest regression test that fails before the fix and passes afterward. For native-only work, passing automated tests means **implemented and provisionally verified**, not fully closed. Full closure requires the deferred physical-device check recorded above.

## Reference

Supabase documents that Edge Functions require a valid JWT in the `Authorization` header by default and that an API key does not satisfy that check:

- https://supabase.com/docs/guides/functions/auth-headers
- https://supabase.com/docs/guides/functions/function-configuration
