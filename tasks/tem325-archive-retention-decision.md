# TEM-325 — recovery archive retention decision

Status: **decided 2026-11-08 by Zey — Option A: retain indefinitely.** Removal only through a future, separately approved and verified flow. No archive-removal code is part of TEM-325.

## Decision

- Unreadable and superseded recovery archives are kept indefinitely.
- Nothing in the app deletes `tempo_user_state_archive`, `tempo_user_state_quarantine` archives, or `tempo_active_rep_archive`.
- Any future expiry, size cap, bulk delete, or user-facing "delete archived copy" action requires its own approved design, ownership proof, confirmation UX, and tests. It is not implied by this decision.
- TEM-331 (account deletion) and TEM-333 (release gate) may treat retention as the stated policy: account deletion must not remove these archives, and the release gate does not wait on a removal mechanism.

## What is retained today

Recovery archives are written with verified, exact bytes before any source is removed:

- `tempo_user_state_archive` (+ `:preserved:N`) — primary state bytes and every quarantine copy at recovery time.
- `tempo_user_state_quarantine` (+ `:preserved:N`) — unreadable or unsupported state found during load. Recovery archives these and then removes the quarantine keys.
- `tempo_active_rep_archive` (+ `:preserved:N`) — unreadable active-rep bytes, a rep owned by another account before replacement, and the exact rep observed by recovery before recovery removes it.

## What the current code guarantees

- An archive is written and read back before its source is removed. A failed or unreadable archive aborts the recovery and leaves every source in place.
- Recovery never deletes anything under `*_archive`. There is no expiry, size cap, bulk delete, or account-deletion hook that removes archives.
- A durable marker (`tempo_local_recovery_pending`) makes an interrupted or ambiguous recovery fail closed on the next launch. Ordinary state and rep writes are refused while it exists, and the UI routes the refusal to the support notice, not to a retry loop.
- `expectedOwnerId`, when supplied, refuses a readable primary, quarantine copy, or active rep owned by anyone else before anything is written.

## What is not guaranteed (bounded claims)

- The check-then-remove sequence is not atomic. AsyncStorage exposes no compare-and-delete, and same-origin web tabs share `localStorage` while running separate in-process queues. A writer in another runtime can land between the final check and the removal; that window is not detectable and the marker stays on only when a later read sees a mismatch.
- A pending marker after a failed recovery requires support. There is no self-service retry or reset, by design.
- No mounted/native or device evidence exists for this path; it has no production caller today.
