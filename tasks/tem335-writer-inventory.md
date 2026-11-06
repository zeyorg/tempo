# TEM-324 / TEM-325 writer inventory (2026-11-05)

Read-only search of `mobile/src`. Confirmed by grep; not a runtime trace. No code changed.

## Local storage writers

| Key or area | Writer (file:line) | Guard |
|---|---|---|
| active rep (`tempo_active_rep`) | `storage/activeRep.ts` `writeActiveRep` (~151-176) via `saveActiveRep` (217) and `saveActiveRepIfCurrent` (227) | Deletion-marker read, then owner recheck (after the marker read), archive of unreadable bytes first. Queued in `writeChain` in this runtime only. |
| active rep via backend | `storage/activeRep.ts` `activeRepBackend` (118-131) | Raw `AsyncStorage` or web `localStorage`, no guard. |
| user state | `storage/index.ts` `saveUserState` (69) | Called from `AppRoot.tsx` at about 682, 826, 2008, 2976. |
| user state recovery clear | `storage/index.ts` `clearLocalUserStateForRecovery` (93) | Callers not yet traced. |
| generic key write | `storage/index.ts` lines 28 and 32 | Unguarded. Callers not yet traced. |
| device id | `storage/deviceId.ts` 18, 30, 36 | Unguarded. |
| reminder reconciliation flag | `storage/reminderReconciliation.ts` 29, 34 | Unguarded. |
| trial notices | `storage/trialNotices.ts` 18-19, via setters at 26-59 | Unguarded. |
| analytics id and consent | `shared/lib/posthog.ts` 141, 243, 304-315 | Unguarded. |
| preserved copies | `storage/preservedCopies.ts` `savePreservedCopy` (83), `savePreservedCopyUnlocked` (52) | Re-reads an existing matching copy before returning. |

## Cross-runtime

- A JavaScript queue in one runtime does not fence another runtime or a bypassing writer. `AsyncStorage` and web `localStorage` have no compare-and-set.
- Unguarded writers above can change the same keys without passing the queue. The rep owner guard does not cover them.

## Traced callers (2026-11-05)

- `clearLocalUserStateForRecovery` (`storage/index.ts:93`): no caller anywhere in `mobile/src`. Dead export. It is not a live writer. Remove only with approval, since it is a public export.
- Account reset and deletion writers in `AppRoot.tsx`: `prepareLocalAccountReset` (2199, 2384), `cancelLocalAccountReset` (2203, 2224, 2257, 2388, 2408, 2437), `completeLocalAccountReset` (2292), `completeLocalAccountDeletion` (2468). These go through `serializeStorage` and the persistence barrier. Account deletion stays disabled, but the 2384-2468 path was not traced for reachability.
- The generic key writer in `storage/index.ts` lines 28 and 32 is only the backend object, not an exported writer.

## Not yet traced

- `useCloudSync.ts` makes no local storage writes. Its only storage import is the type `CacheOwner` (line 4). Where adoption writes land was not traced.
- Reachability of 2384-2468 (resolved): `handleDeleteAccount` (`AppRoot.tsx:2315`) sets `const deletionEnabled = Boolean(false)` at line 2318 and returns at 2319-2322 with the "Account deletion unavailable" alert. The deletion writers after that point are not reachable in the shipped code path. Re-check this if the constant changes.

## Barrier coverage of AppRoot `saveUserState` callers (resolved 2026-11-05)

All four callers run inside the in-runtime persistence barrier (`createPersistenceBarrier`, `AppRoot.tsx:676`):
- 682: `persistUserState` wraps `saveUserState` in `persistenceBarrierRef.current.run` (680).
- 826: the legacy Add path runs inside `runExact` at 811.
- 2008: the sign-in save loop runs `save` via `runExact` at 2051.
- 2976: the rep-finish save follows the `runExact` at 2924. Enclosure inferred from line order; the closing brace was not read.

This is same-runtime ordering only. The barrier does not fence another runtime or a bypassing writer.
- Any writer on the web `localStorage` path outside `mobile/src` (none searched).

## Limits

- This inventory is grep-based and may miss dynamic keys.
- No mounted or device evidence.
