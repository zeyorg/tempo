# Account deletion outcome contract (TEM-331)

Status: implemented. Deletion was enabled by TEM-286 on 2026-11-09 (PR #189,
commit e412a79). This document is the contract the merged code and tests
enforce. It exists because a remote deletion has three possible truths, and the
client must never guess between them:

1. the account is gone,
2. the account is still there,
3. we do not know.

In-app account deletion is now reachable from Settings for verified permanent
accounts. The gates in
[`Decisions recorded (2026-11-08)`](https://linear.app/tempofocus/issue/TEM-331/make-account-deletion-and-unknown-outcomes-preserve-the-correct-data)
still describe the TEM-331 verification record, including the disposable-account
test and the iPhone subscription-management check.

## 1. Operation identity

Every deletion attempt gets one client-generated `operationId` before any local
write or remote request. The id is not a secret; it exists to bind a response,
a durable local marker and a cleanup pass to one attempt.

- Format: `del-<base36 time>-<sequence>-<random>`, matching
  `^[A-Za-z0-9_-]{8,128}$`.
- The same id is written into the local deletion marker and sent in the request
  body.
- The server echoes the id in every JSON response it can attribute to a
  request.
- Cleanup functions require the exact id and the exact marker bytes they were
  given. A delayed response from operation A cannot complete, cancel or clean
  up operation B, even for the same account on the same device.

A request without a valid `operationId` is refused before any session, Apple,
analytics or account work. That refusal cannot echo the id, so the client treats
it as `unknown`: no destructive work could have started, but the response is not
attributable, and the safe path is to preserve and escalate rather than guess.

## 2. Authoritative server outcome

The `delete-account` function returns one of three outcomes.

### `deleted` (authoritative positive)

```json
{ "ok": true, "outcome": "deleted", "operationId": "del-..." }
```

HTTP 200. This is the only response the client accepts as proof of deletion. It
is sent only after:

1. the caller session verified,
2. Apple revocation had its chance (a config fault blocks; a provider refusal is
   logged and does not block, per TEM-301),
3. every `posthog_identity_mappings` row for the caller was listed and sent to
   PostHog, with queue acknowledgements checked,
4. the `auth.users` row was deleted.

### `not_deleted` (authoritative negative)

```json
{ "ok": false, "outcome": "not_deleted", "code": "analytics_delete_failed", "operationId": "del-..." }
```

HTTP 4xx/5xx. The server proved the account was not deleted. This covers:
missing server configuration, missing Apple configuration, mapping listing
failure, analytics configuration or deletion failure, mapping churn past the
pass limit, and an unexpected failure before the Auth deletion attempt began.
Some of these can happen after some analytics IDs were queued for deletion; the
account row still exists, and the handler is idempotent, so a safe retry is
allowed.

A failed session check is **not** `not_deleted`. An invalid or expired token
proves only that the caller cannot be identified, not that the `auth.users` row
still exists; it may have been deleted by an earlier ambiguous attempt. That
response is `unknown`. The same applies to a refusal that cannot echo a valid
operation id (missing Authorization header, wrong method, invalid operation
id): the client cannot attribute it, so it is `unknown`.

### `unknown` (ambiguous)

```json
{ "ok": false, "outcome": "unknown", "operationId": "del-..." }
```

HTTP 5xx. The server cannot prove whether the account still exists. This is
used when the `admin.auth.admin.deleteUser` call returned an error or the
handler threw after the delete attempt began. The account may be gone. The
client must not retry automatically and must not treat local data as disposable.

### Responses that do not carry an operation id

A proxy, gateway or runtime failure can return HTML, an empty body, a timeout or
a 5xx from outside the function. The client cannot attribute those responses, so
they are `unknown`, never `deleted` and never a confirmed failure.

## 3. Client decision table

`deleteAccount()` in `mobile/src/supabase/auth.ts` maps the transport result to
one of `deleted`, `not-deleted`, `unknown`.

| Transport result | Outcome |
| --- | --- |
| 2xx, `ok === true`, `outcome === "deleted"`, matching `operationId` | `deleted` |
| non-2xx, `outcome === "not_deleted"`, matching `operationId`, non-empty `code` | `not-deleted` |
| 2xx with `ok === false` or a contradictory body | `unknown` |
| 2xx or non-2xx with a missing, malformed or mismatched `operationId` | `unknown` |
| malformed JSON, empty body, HTML body | `unknown` |
| thrown fetch, timeout, offline after dispatch | `unknown` |
| Supabase not configured (no request dispatched) | `not-deleted`, `not_configured` |

The client logs nothing on a confirmed outcome. An unknown outcome logs only
the fixed markers `[tempo] account deletion outcome: unknown` and
`[tempo] account deletion outcome unknown; local data preserved`. It never logs
provider messages, response bodies, codes, Apple authorization codes or tokens.

## 4. Local marker and owner binding

The durable marker is `tempo_account_reset_pending`:

```json
{
  "version": 1,
  "status": "pending",
  "freshState": { "...": "..." },
  "deletesAccount": true,
  "deletedOwnerId": "<account id>",
  "operationId": "del-...",
  "deletionConfirmed": false
}
```

Rules enforced by `mobile/src/storage/userStateStore.ts`:

- A deletion marker is created only with a `deletedOwnerId` and an
  `operationId`. An unbound deletion marker is a programming error.
- `prepare` refuses to overwrite any existing pending deletion marker. A
  replacement attempt cannot silently replace an unresolved operation.
- `cancel` refuses a deletion marker unless the caller presents the same
  `operationId`, and refuses any confirmed marker. A confirmed deletion cannot
  be downgraded to a failed one.
- `complete` requires the same `operationId`, the same marker bytes, and a
  primary state whose `ownerId` equals `deletedOwnerId`. A replacement owner's
  primary state is never replaced by a delayed cleanup.
- Every read, write and remove re-checks the exact marker bytes where the
  operation requires it. Identical bytes alone are not treated as proof that no
  writer ran.
- Marker parsing is strict. A truncated, contradictory, future-version or
  unknown-status marker fails closed: local data is preserved and the device
  enters support state.
- AsyncStorage has no compare-and-swap. Cancel and cleanup use check-then-write:
  they re-read the exact bytes immediately before an overwrite or removal and
  keep any replacement they observe. A writer in another runtime that lands in
  the final window between the check and the write is not detectable. The
  account boundary is held across the whole operation, so a newer owner in this
  runtime cannot reach that window.

A legacy marker without `operationId` remains parseable so an upgrade does not
brick a device. It is treated as unbound: it still blocks reads and writes, it
cannot be completed or cancelled by a new operation, and it routes to support.
A legacy *confirmed* marker may finish on restart because the confirmation
already happened; it still requires the primary owner to match
`deletedOwnerId`.

## 5. Sequence

### 5.1 Initiate

1. Re-authenticate with Apple first, when the account uses Apple. A cancel or
   failure returns before any state change, Live Activity change or local write.
2. Capture `initiatingUserId` from `ownerIdRef.current`.
3. Load and snapshot the active rep.
4. Deactivate this device's Live Activity push row. The row is restorable.
5. Generate `operationId`.
6. Write the pending deletion marker with `deletesAccount`, `deletedOwnerId` and
   `operationId`. The marker records intent only. It does not clear the active
   rep or replace user state.
7. Re-check that the initiating account is still current.

No active rep is cleared before the remote response. The pre-response cleanup
that the synthetic probe found is gone. Rep and state cleanup now happen only
after an authoritative `deleted` response.

### 5.2 Confirmed `deleted`

1. Verify the in-memory owner is still `initiatingUserId`. If a newer owner is
   active, do not touch their state. Remove only this operation's marker if it
   is still byte-identical, release the boundary, and log a fixed support-only
   marker. The new owner survives.
2. Clear the active rep through the confirmed-deletion callback. Only a
   readable rep whose `ownerId` equals `deletedOwnerId` is removed. Unknown-owner
   and other-owner reps are preserved. The later in-memory boundary clear does
   not write the disk rep, so a preserved rep stays on disk.
3. Remove readable user-state archive copies whose parsed `ownerId` equals
   `deletedOwnerId`. Other-owner, unknown-owner and unreadable copies are
   preserved.
4. Replace the primary user state with the fresh-install state, using the exact
   confirmed marker as write authority.
5. Remove the marker.
6. Clear the in-memory rep, invalidate cloud authorization, reset achievement
   tracking, reset the in-memory analytics client, sign out this device's
   session locally, navigate away, and reconcile reminders from the fresh state.

The persisted analytics identity and the deleted owner's Day 7 welcome record
are removed inside step 3's marker-bound cleanup, before the primary write. A
failure there leaves the confirmed marker for a restart retry; a later owner's
records are kept.

If any step fails, the confirmed marker stays. The device enters the support
state. A restart retries the same confirmed operation; already removed copies
are simply gone, and preserved copies are still preserved. This is partial
cleanup recovery. If the fresh state was already written and only the marker
removal failed, a restart recognizes the fresh primary, repeats the idempotent
rep/archive cleanup, and removes the marker instead of locking the device.

### 5.3 Confirmed `not_deleted`

1. Cancel the marker with the same `operationId`. If the marker or owner
   changed, do not touch it; remove only this operation's marker when it is
   still byte-identical, so a newer owner can proceed.
2. Restore the Live Activity push row that was deactivated before the request.
   Do not rewrite the active rep; it was never cleared, and a rewrite could
   overwrite progress that arrived while the request was in flight.
3. Tell the user the deletion did not happen, using the fixed message for the
   returned code. No local data was removed.

If cancelling the marker fails, the device enters support state rather than
continuing with an indeterminate reset.

### 5.4 Unknown outcome

1. Do not cancel the marker.
2. Do not clear or restore the active rep.
3. Do not sign out. The session may already be invalid, and signing out could
   remove a newer session.
4. Do not retry the destructive request.
5. Do not delete analytics, reminders, archives or the session.
6. Invalidate cloud authorization so local writes stop.
7. Enter the terminal support state (`UnconfirmedAccountDeletionError`) with the
   user-facing message: account deletion needs attention, do not reset or
   reinstall, contact support@focustempo.app.
8. Leave the boundary in progress. Queued auth callbacks do not drain into an
   unknown owner.

The local bytes stay exactly as they were. The durable marker makes a restart
land in the same support state.

## 6. Restart behavior

| On-disk state | Result |
| --- | --- |
| No marker | Normal load |
| Pending, non-deletion reset | Existing sign-out recovery; archives the signed-in cache before replacement |
| Pending deletion, unconfirmed, primary owner matches | Support state, no bytes changed |
| Pending deletion, unconfirmed, primary owner missing | Support state, no bytes changed |
| Pending deletion, unconfirmed, primary owner differs | Support state, no bytes changed; a replacement owner is never adopted over an unresolved deletion |
| Pending deletion, confirmed, primary owner matches | Complete the confirmed cleanup: clear attributable rep, remove attributable archives, replace state, remove marker |
| Pending deletion, confirmed, primary owner differs | Support state, no bytes changed. A delayed confirmation cannot replace another owner |
| Legacy pending deletion without operation id | Unconfirmed: support state; cannot be completed or cancelled by a new operation. A legacy *confirmed* marker may finish on restart. |
| Marker unreadable, truncated, contradictory or unknown version | Support state, all bytes preserved |

## 7. Copy inventory

Every place account data can live on this device, and what each outcome does.

| Copy | Owner evidence | Confirmed deletion | Unknown outcome |
| --- | --- | --- | --- |
| `tempo_user_state` primary | Envelope `ownerId` | Replaced with fresh install | Preserved |
| `tempo_user_state_archive` and `:preserved:N` | Parsed `ownerId` in envelope | Remove copies whose owner matches; preserve other-owner, unknown-owner and unreadable copies | Preserved |
| `tempo_user_state_quarantine` and `:preserved:N` | Usually unreadable; not provable | Preserved (TEM-325 Option A, decision 4) | Preserved |
| `tempo_active_rep` | `ownerId` field | Remove only a readable rep whose owner matches | Preserved |
| `tempo_active_rep_archive` | Readable owner or unreadable bytes | Preserved (recovery copy, decision 4) | Preserved |
| `tempo_legacy_local_backup` and legacy copies | `legacy-unknown` by definition | Preserved (unknown owner, decision 4) | Preserved |
| `tempo_account_reset_pending` | Marker fields | Removed only after the cleanup commit | Preserved |
| `tempo_posthog_identity` | Stored `user_id` | Remove only when `user_id` matches the deleted owner | Preserved |
| `tempo_trial_welcome_owner` | Stored owner id | Remove only when it matches the deleted owner | Preserved |
| `tempo_trial_reminder_owner` | Stored owner id | Retained by design: Apple still bills the Apple ID after account deletion | Retained |
| `tempo_pending_trial_reminder_cancellation` | Device-local flag | Retained | Retained |
| `tempo_pending_reminder_cancellation` | Device-local flag | Retained | Retained |
| `tempo_live_activity_device_id` | Device id, not account data | Retained | Retained |
| Auth session in SecureStore/localStorage | Session subject | Cleared locally after confirmed deletion | Not assumed valid; not cleared |
| OS notifications | Derived from state and preferences | Reconciled from fresh state, deleting the deleted account's scheduled reminders | Left alone |
| Live Activity | Derived from the active rep | Ended with the rep clear; push row cascades server-side | Left alone |
| Server `profiles`, `sessions`, `live_activity_push_tokens`, `posthog_identity_mappings` | `auth.users` FK | Cascading delete inside the confirmed server operation | Server outcome unknown; support checks |
| PostHog persons | `posthog_identity_mappings` | Deleted before the Auth user; new mappings re-listed up to the pass limit | Unknown; support checks |

Retention rules:

- Quarantine, active-rep archive and legacy copies are retained indefinitely
  until ownership is verified and a separate removal policy is approved
  (decision 4, TEM-325 Option A). This branch does not remove them.
- The trial reminder owner is retained because it protects the user from an
  Apple subscription that continues after account deletion. It stores only the
  account id, not user data.

## 8. What the user is told

| Outcome | Message |
| --- | --- |
| `deleted` | Normal deletion completion; no warning |
| `not_deleted` | The specific safe message for the code, ending in "Nothing was deleted" where applicable |
| `unknown` | Support screen: "Account deletion needs attention. Do not reset or reinstall Tempo. Contact support@focustempo.app for help." |

`support@focustempo.app` remains the user-facing channel. The supervised-support
owner is Zey for this release. Zey checks the server-side account state and
finishes or refuses an ambiguous deletion. Legal drafting and support-procedure
ownership transfer are out of scope for this issue.

## 9. Safety gates at the TEM-331 close (status updated 2026-11-09)

Status update (2026-11-09): TEM-286 merged as `e412a79` (PR #189). The Android
emulator check signed in with a confirmed email account, deleted it, returned to
the signed-out onboarding state with no error, and a repeat sign-in returned
`invalid_credentials`. The `purge-unverified-accounts` function is deployed but
not scheduled; it defaults to a dry run, and live activation still needs
separate approval.

- `deletionEnabled` was `false` when TEM-331 closed. TEM-286 removed the switch
  and enabled deletion for verified permanent accounts.
- No real account, main install or live provider data was used during TEM-331.
- The cloud/separate-install disposable-account test is deferred because no
  separate Supabase test project exists. A local real-stack verification did
  run and pass; see 9.1.
- The subscription-management link destination was checked on a safe iPhone on
  2026-11-08. It prompted for Apple sign-in, which confirms the URL. The
  signed-in subscription list was not inspected.
- Deletion was enabled after TEM-286 passed review and the Android device check
  ran on 2026-11-09.

### 9.1 Local real-stack verification (2026-11-08)

A Docker Supabase stack (local Postgres, GoTrue and Edge Runtime) served the
actual `delete-account` function. The real `deleteAccount` client in
`mobile/src/supabase/auth.ts` called it against synthetic local users. Seven
checks passed:

- confirmed deletion returns an operation-bound `deleted` outcome;
- a pre-destructive analytics failure returns a real `not_deleted` with the
  echoed operation id and keeps the account;
- a lost response after the server deleted the account is `unknown`, and a
  retry is `unknown`, never `not_deleted`;
- an unauthenticated request is `unknown`;
- the app client returns `deleted`, `not_deleted`, and `unknown` for the same
  real responses.

This used synthetic local users only. It did not touch the live project, the
main install or any real account. It is a real server stack, not a fake
transport. It does not prove cloud gateway behavior or a physical device
install, so the separate-install gate remains available if the owner wants it.

## 10. Evidence map

- Operation identity and marker schema: `mobile/tests/accountDeletionOperation.test.ts`
- Transport contract, client mapping and malformed responses:
  `mobile/tests/auth.test.ts`, `mobile/tests/deleteResponseValidation.test.ts`
- Server outcome, operation echo and provider/analytics ordering:
  `mobile/tests/deleteAccountWorkflow.test.ts`
- Marker and operation binding, exact surviving bytes, replacement owner and
  marker: `mobile/tests/deletionOperationBinding.test.ts`
- Restart, interruption, partial cleanup and attributable-copy removal:
  `mobile/tests/deletionRecoveryRestart.test.ts`
- Secondary copies: analytics identity and trial records:
  `mobile/tests/accountDeletionSecondaryCopies.test.ts`
- Quarantine preservation: `mobile/tests/deletionQuarantinePreservation.test.ts`
- AppRoot sequencing seam: `mobile/tests/appRootRegression.test.ts`
- Active-rep confirmed-deletion clear: `mobile/tests/activeRepStorage.test.ts`
- Local real-stack verification: one-off scripts against a Docker Supabase
  stack, not committed; results recorded in section 9.1 and the release ledger.
