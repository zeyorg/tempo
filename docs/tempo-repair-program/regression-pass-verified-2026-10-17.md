# Regression pass after repair Waves 1-6 (2026-10-17)

**Scope:** the 80 commits between the bug-hunt baseline `d2b17b4` and main `996047b`. Three review lanes: sync and auth; timer, Live Activity and notifications; history, achievements and UI.

**Read-only.** No app code, tests, or Linear issues were changed. This file is the only new file (untracked).

**Dedupe:** each lane checked findings F-001 to F-147 and the 33 App Store issues (TEM-278 to TEM-313). None of the findings below match a Linear issue. I did not re-check every ledger entry myself.

**Labels:**
- **Re-read:** I read the cited code during this pass.
- **Lane-reported:** a review lane found it; I did not re-read it.

---

## Confirmed (re-read)

### R-A1 — High — "Reset training history" is undone by the next sync
- **Impact:** a signed-in user taps Reset. The reps return on the next foreground or launch.
- **Why:** the reset clears local sessions (`AppRoot.tsx` ~1662-1679) but writes no tombstones and deletes nothing in the cloud. `performPush` (`sync.ts` 108-145) never deletes sessions. The pull unions the cloud copy back in (`merge.ts` ~192).
- **History:** the baseline deleted cloud sessions that were missing locally on each push (`git show d2b17b4:mobile/src/supabase/sync.ts`, ~lines 128-142). That delete is gone, and the reset was never moved to tombstones.
- **Dedupe:** new. F-063 covers notifications only.
- **Fix direction:** the reset writes a tombstone for each session it clears. Add a regression test.

### R-A2 — High impact, narrow trigger — A queued push can write account A's data into account B
- **Impact:** privacy. Account A's sessions and profile land in account B's cloud data.
- **Why:** the owner check runs when the push is queued (`useCloudSync.ts` 120-131). `performPush` resolves the user only when it runs (`sync.ts` 108-110). The queue (`sync.ts` 147-152) holds A's snapshot.
- **Trigger:** a push is still queued when the user signs out and signs into another account.
- **Dedupe:** new. The queue came from the F-057 work.
- **Fix direction:** bind the user id when the push is queued. Drop queued pushes at an account boundary.

### R-B1 — High impact, narrow trigger — A launch-time reminder retry can cancel every reminder
- **Why:** the retry runs on mount (`AppRoot.tsx` 675-698) and reads the in-memory state, which is empty until saved state loads (lane read `AppRoot.tsx` 116-120 and 580-600). With no preferences, `reconcileReminders` cancels all reminders, schedules none, and returns success (`notifications.ts` 288-297). That success clears the retry marker.
- **Trigger:** an earlier cancellation failure, plus the retry running before saved state loads. I did not reproduce the timing.
- **Dedupe:** new. It sits in the retry added by F-145.
- **Fix direction:** wait for saved state before retrying. Treat missing preferences as "do nothing," never "cancel all."

### R-B2 — Medium — A pause can go missing after a lock-screen Resume
- **Why:** after a force-quit, a Resume tapped on the Live Activity is applied on relaunch. `resolveResumedTimerState` (`activeRepPersistence.ts` 126-180) switches the rep to running but never records the paused interval. The in-app resume does record it (`TimerScreen.tsx` 982-998).
- **Effect:** no valid pause is recorded, so a rep with no urges can count as Clean (`trainingMetrics.ts` 159-167).
- **Trigger:** pause, force-quit, tap Resume on the Live Activity while the app is closed, relaunch.
- **Dedupe:** new on the F-001 path (repair `dfd2124`, per lane). F-001 itself is correct.
- **Fix direction:** record the paused interval on the cold-resume path. Add a test.

### R-A3 — Medium — An open device can overwrite newer settings from another device
- **Why:** every push upserts the whole profile row, including preferences and tomorrow's task (`sync.ts` 112-117; `mapper.ts` `stateToProfile`). The trigger list for `profiles` contains only an updated-at trigger. No trigger or function compares edit clocks on a profile write.
- **Trigger:** device X stays open, device Y changes a setting, then device X changes anything and pushes.
- **Dedupe:** F-028. The repair is incomplete (per lane).
- **Fix direction:** pull before push, or compare clocks on the server. Needs a two-device test.

### R-C1 — Medium — Undo Shutdown on a second device clears tomorrow's task
- **Why:** Undo restores `tomorrowsTaskBeforeShutdown` (`shutdownCompletion.ts` 71-80). That snapshot is local-only (`merge.ts` 200-205). A device that did not run the shutdown has no snapshot, so Undo clears the synced task.
- **Dedupe:** F-031. The fix covered the same device only.
- **Needs a decision:** D3 below.

### R-A4 — High for affected installs (irreversible), narrow population — First sign-in replaces an old local cache
- **Why:** caches from before the TEM-243 envelope get owner `legacy-unknown` (`userStateStore.ts` 57-63). `isSameCacheOwner` returns false for them (`sync.ts` 164-166). Sign-in then replaces local state with the cloud copy (`useCloudSync.ts` 91; `AppRoot.tsx` 859, 867) and saves it over the old cache (`AppRoot.tsx` 872-875). No backup is written.
- **Scope:** only pre-envelope caches. Local data with a null owner merges normally.
- **Severity:** the lane rated this Medium. I rated it High because the loss cannot be undone.
- **Dedupe:** new. Introduced by the F-058 fix.
- **Needs a decision:** D1 below.

### R-A5 — Low — Email validator rejects accented letters
- **Why:** `email.ts` 1-23 accept ASCII only. `josé@example.com` fails. The punycode form (`xn--…`) passes.
- **Not checked:** whether the server accepts these addresses.
- **Dedupe:** a defect in the F-097 fix.

### R-C3 — Low — Haptic fallback plays the same feedback for "urge" and "surface complete"
- **Why:** `mobile/src/modules/hapticEngine.ts` 29-34 use the same Medium impact for both. The fallback runs when the native module is missing or fails. The native code keeps them distinct.
- **Dedupe:** F-122, partly fixed. "return" now uses Success.

### R-A6a — Low, narrow — A delete made just before sign-out is lost
- **Why:** sign-out does not flush the pending push (`AppRoot.tsx` 895-936). Changing state clears the push debounce timer (`useCloudSync.ts` 132-134), and local data is then wiped.
- **Trigger:** delete or edit, then sign out inside the debounce window (`PUSH_DEBOUNCE_MS`, about 1.5 s per lane). The rep returns on the next sign-in.
- **Dedupe:** new.
- **Fix direction:** flush before sign-out, or accept the window.

### R-A6b — Design, not a bug — Deleted reps cannot come back
- **Why:** tombstones are permanent. The session tombstone migration says so in its comments (`mobile/supabase/migrations/20260910224402_session_tombstones.sql`, ~line 100). Upserts skip tombstoned sessions (same file ~203-205; clock migration `20260911042618` ~132-134).
- **Effect:** an edit on another device cannot restore a deleted rep.
- **Needs a decision:** D2 below.

---

## Lane-reported (not re-read)

- **R-B3 — Low to medium.** Pause and resume write the server push state without waiting for each other. A fast double-tap, or a pause during token registration, can leave a running rep's push suppressed or a paused rep's push armed (`TimerScreen.tsx` 613-635; `pushTokens.ts` 51, 86-89). Dedupe: F-144 repair incomplete. Related: TEM-252, TEM-309. Needs a device check.
- **R-B4 — Medium, trigger suspected.** A scheduling failure after a successful cancel still clears the retry marker (`notifications.ts` 193-219). Adjacent to F-013.
- **R-B5 — Low.** Overlapping reminder reconciles can re-add reminders after the user turns them off. Dedupe: F-145 outcome, different mechanism.
- **R-C2 — Low.** An achievement re-unlocked during an unfinished backfill keeps its old timestamp (`achievements.ts` 289-293, 445-458). Dedupe: F-099 incomplete.
- **R-C4 — Low to medium, suspected.** Achievement backfill is quadratic on large histories (`achievements.ts` 300-311). Not measured.

---

## Dedupe map

| ID | Status | Ledger / Linear reference |
|---|---|---|
| R-A1 | New | F-063 covers notifications only |
| R-A2 | New | Queue from F-057 |
| R-A3 | Repair incomplete | F-028 |
| R-A4 | New | Introduced by F-058 fix |
| R-A5 | Fix defect | F-097 |
| R-A6a | New | — |
| R-A6b | Design | — |
| R-B1 | New | Retry added by F-145 |
| R-B2 | New | F-001 path (`dfd2124`); F-001 itself correct |
| R-B3 | Repair incomplete | F-144; related TEM-252, TEM-309 |
| R-B4 | Adjacent | F-013 |
| R-B5 | Different mechanism | F-145 outcome |
| R-C1 | Repair incomplete | F-031 |
| R-C2 | Repair incomplete | F-099 |
| R-C3 | Partly fixed | F-122 |
| R-C4 | New, suspected | — |

## Ruled out by the lanes

DST and calendar math; native export; paywall copy; achievement tracking on account switch; idle-nudge cancellation; the `getRepStatus` change to all urges; Live Activity cancel scoping (RLS limits it).

## Decisions needed

- **D1 — Old local data on first sign-in (R-A4).**
  - (a) Keep replacing it (current behavior).
  - (b) Keep a local backup and ask before replacing. **Recommended.**
  - (c) Merge it into the account.
- **D2 — Deleted reps across devices (R-A6b).**
  - (a) Stay permanent. **Recommended.** An old device cannot bring a deleted rep back.
  - (b) Allow restore.
- **D3 — Undo Shutdown on a device that did not run the shutdown (R-C1).**
  - (a) Hide Undo there. **Recommended.**
  - (b) Sync the snapshot so Undo restores the task.

Until D1 is decided, do not sign in an old install that has local data you want to keep.

## Crash reporting (correction to earlier advice)

PostHog's docs confirm that native crash capture needs the `@posthog/react-native-plugin`, the "Enable exception autocapture" dashboard setting, and native debug symbols uploaded at build time. Its changelog says fatal JavaScript reports are skipped for users who opted out at the time of the crash. I did not confirm that for native crashes. If analytics stays opt-in, crash reports from users who said no will not be sent. Whether that is acceptable is a legal question for the counsel brief (TEM-281). Nothing is installed.

## Suggested fix order

1. R-A1 (reset does not stick)
2. R-A2 (cross-account write)
3. R-B1 (reminder retry)
4. R-B2 (pause record)
5. R-A3 (settings overwrite)
6. R-C1 and R-A4, after D1 and D3
7. The rest

## Limits

- No tests were run in this pass.
- No device replays and no live Supabase checks.
- Timing items (R-A2, R-B1, R-B3, R-B4, R-B5) are traced, not reproduced.
