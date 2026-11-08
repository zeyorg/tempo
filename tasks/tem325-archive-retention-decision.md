# TEM-325 — recovery archive retention decision (open)

Status: **open, owed to Zey.** No retention or removal policy is implemented. This file records the current behavior and the decision that is still needed; it does not decide it.

## What is retained today

Recovery archives are written with verified, exact bytes before any source is removed:

- `tempo_user_state_archive` (+ `:preserved:N`) — primary state bytes and every quarantine copy at recovery time.
- `tempo_user_state_quarantine` (+ `:preserved:N`) — unreadable or unsupported state found during load. Recovery archives these and then removes the quarantine keys.
- `tempo_active_rep_archive` (+ `:preserved:N`) — unreadable active-rep bytes, a rep owned by another account before replacement, and the exact rep observed by recovery before recovery removes it.

## What the current code guarantees

- An archive is written and read back before its source is removed. A failed or unreadable archive aborts the recovery and leaves every source in place.
- Recovery never deletes anything under `*_archive`. There is no expiry, size cap, bulk delete, or account-deletion hook that removes archives.
- A durable marker (`tempo_local_recovery_pending`) makes an interrupted or ambiguous recovery fail closed on the next launch. Ordinary state and rep writes are refused while it exists, and the UI routes the refusal to the support notice, not to a retry loop.
- `expectedOwnerId`, when supplied, refuses a readable primary or quarantine copy owned by anyone else before anything is written.

## What is not guaranteed (bounded claims)

- The check-then-remove sequence is not atomic. AsyncStorage exposes no compare-and-delete, and same-origin web tabs share `localStorage` while running separate in-process queues. A writer in another runtime can land between the final check and the removal; that outcome is detected only if it also changes what the next read sees, and the marker stays on otherwise.
- A pending marker after a failed recovery requires support. There is no self-service retry or reset, by design.
- No mounted/native or device evidence exists for this path; it has no production caller today.

## Decision owed to Zey

1. How long should unreadable recovery archives be kept?
2. Under what verified conditions may an archive be removed (or shown and deleted by the user)?
3. Does that policy apply equally to account deletion (TEM-331) and to the iOS release gate (TEM-333)?

Recommendation recorded in TEM-325: retain all archives until an explicit, verified retention and removal policy is approved, because removal is irreversible and the bytes are the only remaining copy. Existing temporary retention stays until then.
