# Regression fixes: status (2026-10-17, updated after review)

Source: docs/tempo-repair-program/regression-pass-verified-2026-10-17.md

Branch: claude/regression-reminder-retry (local only; not pushed or merged). Worktree: C:/Users/ZEY/Desktop/tempo-worktrees/regression-fixes. Stacked on main 996047b. Worktree clean.

| Regression | Status | Commits | Tests after the fix |
|---|---|---|---|
| R-A5 accented emails rejected (F-097 fix) | Fixed. Follow-up 22cc75a closes the whitespace and emoji holes the first fix opened | ab00c76, 22cc75a | email tests; 719 ok |
| R-A1 reset history comes back on sync (F-024/F-056) | Fixed | faf263b | 3 new tests |
| R-A2 queued push writes account A into account B (F-057) | Partly fixed. Queued pushes are checked (72e2e07) and the debounced snapshot carries its own account (55d5b7b). OPEN: a push already running during a switch needs a server-side check | 72e2e07, 55d5b7b | 719 ok |
| R-B1 launch retry cancels every reminder (F-145) | Fixed. The first fix (4f1d15e) blocked cleanup after deletion; follow-up bf2d217 corrects it | 4f1d15e, bf2d217 | 5 tests; 719 ok |
| R-A4 old local data replaced on first sign-in (F-058) | Fixed. Before an account replaces an old unowned cache, the old data is copied to a backup. The user chooses: add to the account, keep the account only, or delete the copy. "Keep my account only" leaves the copy until the account is deleted; no settings control yet | 55b9ae3 | 17 new tests; 738 ok |
| Test runner hang (approved) | Fixed. A test that never finishes now fails the run by name after 30 s; the other tests still run, and the run exits 1 unless every test finishes and passes | 87aaba9 | 2 runner tests; 738 ok |

Review follow-up (read-only reviewer, deleg_c0e9efdc):
1. High, fixed (bf2d217). Deleted or signed-out accounts have no preferences, so their stale reminders were never cancelled. The retry now waits for a successful load (persistenceBarrier.hasLoadSucceeded). A failed load falls back to empty state and does not count as loaded.
2. Low, fixed (22cc75a). Whitespace, invisible characters, and emoji were accepted inside addresses. Now rejected. Non-ASCII letters still pass.
3. Medium, partly fixed (55d5b7b). The debounced push tagged the snapshot with the live account, so an old snapshot could go out as a new account. It now carries the account it was captured under.
4. Medium, FIXED (557f472; applied to the Tempo database 2026-10-17). A push that started for A and ran after a switch to B wrote A's rows under B. All three push RPCs (sessions, tombstones, rep categories) now refuse, before any write, a row whose user_id names another account (error 42501). Rows without user_id are accepted as before. The live definitions were checked against the repo before and after the change; the only difference is the guard. Applied directly, not with supabase db push, because the remote migration history does not match the repo (see below).
5. Low, OPEN. A push skipped by the owner check still reports "synced" (useCloudSync.ts:125; AppRoot.tsx:883).
6. Low, OPEN. The reset only tombstones reps on this device. A rep logged on another device before the reset and pushed after it returns on the next pull. Tied to decision D2.
7. Low, OPEN. Length caps count UTF-16 units, so 64 copies of "ü" (128 bytes) pass the 64 limit. Not changed.

Checked, no change needed:
- Tombstone ids: every id generator (createId, src/id.ts:4) produces ids that match the database rule ^[A-Za-z0-9_-]{1,128}$ (migrations 20260910224402:13 and :200, and others). Tombstone ids come from reps already pushed as sessions, so the reset adds no new failure mode. Ids on real devices were not checked.
- Tombstones survive app restart: the storage layer saves the whole state object (src/storage/userStateStore.ts:84-90) and loads it back unchanged. No restart test was run.

Final check on the branch: npm test 719 ok, 0 not ok (715 before the follow-up; 4 new tests). npm run lint (tsc --noEmit) exit 0. Baseline before the work: 706 ok, 0 not ok.

Not verified:
- Live Supabase behavior of the reset tombstones and the owner check (needs approval: remote writes).
- Non-ASCII emails against the auth server (needs approval: creates an account).
- Reminder race R-B1 is covered by unit tests of the gate, not reproduced on a device.
- No device or Playwright runs (none of these changes touch UI layout).

Decisions: D2 closed by the owner (2026-10-17): keep deletes permanent. Item 6 is now a bug to fix; the fix probably needs a database change, so it needs approval before anything touches the database. D3 closed: Undo Shutdown is offered only on the phone that ran the shutdown (1aaf676). D1 is closed: option 1 (keep a backup and ask first), built in 55b9ae3. Open: the F-058 copy stays after "Keep my account only" and after "Add to my account". Proposed: delete the copy on either answer (decision pending).

Migration history (not repaired; needs approval): the remote Tempo migration history does not match the repo. Five repo migrations are not recorded remotely (20260702024227, 20260712150000, 20260717120000, 20260721000000, 20260721000100). Five remote versions have no repo file (20260702025909, 20260712135907, 20260717061815, 20260721065930, 20260721070749). Do not run supabase db push until this is reconciled.

Repair board (tasks/todo-bughunt-2026-09-02.md) not updated. Its table still lists F-024, F-028, F-057, F-058, F-097, and F-145 as "ready" or "DONE" from earlier waves. Update it once the branch is accepted.

