# TEM-325 checkpoint (append-only)

## 2026-11-08 — resume pass start

- Linear TEM-325 observed: In Progress, Urgent, labels `ready-for-agent` + `Bug`. Blocks TEM-331/332/333. TEM-326 owns per-copy review UI and is Backlog. TEM-335 is Done and owns the account/offline architecture decision.
- Worktree `C:\Users\ZEY\.t3\worktrees\tempo\t3-6aa7ad58`, branch `t3/tem-325`, HEAD `780b6b0` (= `origin/main`).
- Dirty paths preserved as authorized: `mobile/src/storage/activeRep.ts`, `mobile/src/storage/userStateStore.ts`, `mobile/src/storage/repCoordination.ts`, `tasks/tem325-handoff-2026-11-07.md`.
- Handoff read in full. Open gaps confirmed by inspection: `repWriteVersion()` unused, active-rep writes ignore `LOCAL_RECOVERY_PENDING_KEY`, index-level recovery holds `serializeStorage` across the rep callback, snapshot has no owner provenance.
- Owner approvals in force: 2026-11-03 conditional clear of the original timer; 2026-11-06 removal of two test-only callback scenarios and replacement of the deletion-preflight test with an app-sequencing check. Archives retained; no retention policy invented.
- Next: baseline the focused recovery tests against the current dirty diff, then implement.

## 2026-11-08 — implementation pass 1

- Focused baseline before edits (recovery rep/boundary/storage/preserved copies/deletion preservation/partial reset/user state store): 114/114 with the repaired partial-reset fixture; the new ownership tests did not exist yet.
- `mobile/src/storage/activeRep.ts`
  - `writeActiveRep` now refuses every ordinary write while `tempo_local_recovery_pending` exists (`UnconfirmedLocalRecoveryError`) and checks that fence before `noteRepWriteAttempt()`, so a refused write cannot invalidate a recovery observation.
  - `UnconfirmedLocalRecoveryError` is non-retryable in both write loops.
  - Added `observeActiveRepForRecovery()` (raw bytes, parsed owner, in-process write version) and `clearActiveRepForRecovery(observed, recoveryMarker)`: archives the exact observed bytes, rechecks bytes + version + marker, removes only the observed rep, and throws on any mismatch.
- `mobile/src/storage/userStateStore.ts`
  - Recovery snapshot now records `{ key, raw, readable, ownerId }` provenance for the primary, every quarantine copy and every archive copy.
  - `prepareRecovery({ expectedOwnerId })` refuses a readable primary or quarantine copy owned by anyone else, before writing or archiving anything.
  - `finishRecovery` re-derives each recorded owner from the bytes present at commit and fails closed on any disagreement.
  - `clearForRecovery`/callback now receives the durable recovery marker.
- `mobile/src/storage/index.ts`
  - `clearLocalUserStateForRecovery(clearRep?, options?)` runs prepare and finish in separate `serializeStorage` turns; the callback runs outside every queue, so re-entry cannot deadlock. Unrelated loads are still never blocked.
- `mobile/src/app/AppRoot.tsx` — `UnconfirmedLocalRecoveryError` is terminal: support notice instead of an endless retry.
- Tests: adapted the two callback call sites to the marker-bound conditional clear; retargeted the partial-reset failure injection to the primary removal because recovery no longer removes an account marker it did not observe. Added `mobile/tests/tem325RecoveryOwnership.test.ts` (12 tests): replacement owner rep, ABA, fence, stale marker, callback re-entry, interruption + restart, state write between phases, expected-owner refusal for primary and quarantine, and a commit-time primary replacement.
- `npm run lint` and `npm run typecheck:tests` pass after the change.

## 2026-11-08 — remains

- Run the full `npm test` suite, the rate-tag harness and the ErrorBoundary/preservation tests; record real counts.
- Commit, push, open the PR, link it, comment on TEM-325, move it to the team review state (not Done).
- Record the still-open archive-retention decision (no policy invented; archives retained).

## 2026-11-08 — verification complete

- `npm test` (from `mobile/`): **2176 passed, 0 failed, 2176 total**. This includes `tem325RecoveryOwnership.test.ts` (12 new tests), the recovery rep/boundary/storage coordination suites, preservation, ErrorBoundary and terminal-notice regression suites.
- `npm run lint` (`tsc --noEmit`): pass, no output.
- `npm run typecheck:tests` (`tsc --noEmit -p tsconfig.tests.json`): pass, no output.
- Rate-tag harness: `tag`, `serial`, `safety` and `boundary` all PASS (single run; boundary prints stored/rendered/stale-callback/boundary PASS).
- One test-fixture change disclosed for review: `recoveryPartialResetWarning.test.ts` now injects its removal failure on the primary removal (which recovery still performs) instead of the account-reset marker removal (which recovery only performs when it observed a marker). Both original assertions are unchanged.
- Bunched commits: `c96036c` (source), `7bbf2c0` (tests), `95a1266` (task docs). Remaining: push, PR, link, Linear comment + review state.

## 2026-11-08 — shipped for review

- Pushed `t3/tem-325` (head `7f1be63`) and opened draft PR https://github.com/zeyorg/tempo/pull/174 against `main`; linked in T3.
- TEM-325 moved to **In Review** (workflow state exists in the Tempo team). Not Done. PR not merged.
- Linear comment posted with the change summary, evidence and the open retention decision.
- Working tree clean. No CI checks are configured on the branch (`gh pr checks` reports none).
- Next: Zey verifies, decides archive retention, then merge. TEM-331/TEM-333 remain blocked on that decision.

## 2026-11-08 — code review fixes

- Full two-axis review of `780b6b0...bbe9fef` (Standards + Spec) found no documented-standard violations; actionable findings were addressed in `c028162` and `8fe119f`.
- Fixed: the observed rep is gated on the caller's trusted `expectedOwnerId` before archival or removal; `clearForRecovery` forwards `PrepareRecoveryOptions`; the account marker is read once and asserted from that same value (no adopt-and-delete window); the four terminal-error predicates collapse into `isTerminalStorageError`; the three platform readers collapse into `readKey`; the `index.ts` cross-runtime comment now disclaims compare-and-delete instead of overclaiming.
- Fixed (follow-up): legacy rep ownership now normalizes to null like a legacy state copy, so signed-out recovery can clear a legacy rep while account recovery refuses it; the active-rep backend reuses `readKey`.
- Restored/extended tests: failed quarantine removal leaves bytes and marker intact, account-marker removal failure is reported, restart after the rep clear but before state finish, rep-owner refusal for another account / ownerless / legacy, and the store wrapper forwarding the owner.
- Targeted confirmation review of `bbe9fef...c028162`: all six fix claims CONFIRMED; no regressions; one residual nit (duplicated reader) fixed in the follow-up.
- Still not fixed by design: archive retention/removal policy (owner decision) and the "rep appears after an empty observation survives recovery" judgement call (nothing is deleted or misattributed).

## 2026-11-08 — retention decided

- Zey chose **Option A: retain recovery archives indefinitely**. Removal only through a future, separately approved and verified flow. `tasks/tem325-archive-retention-decision.md` updated from open to decided; no code change, AC5 satisfied by the recorded policy.
- TEM-331 and TEM-333 may rely on retention as the stated policy: account deletion must not remove these archives, and the release gate does not wait on a removal mechanism.
- Zey also confirmed both remaining judgement calls on 2026-11-08: a rep that appears after an empty observation is left in place and recovery still succeeds, and recovery may keep deleting a leftover cancelled reset marker it observed. No code change; current behaviour is final for this issue.

