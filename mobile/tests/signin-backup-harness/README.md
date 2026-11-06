# Sign-in backup preservation reproduction

From any directory, run these commands with paths to this checkout. From `mobile`:

```sh
node tests/signin-backup-harness/run.cjs serial
node tests/signin-backup-harness/run.cjs safety
node tests/signin-backup-harness/run.cjs cleanup
node tests/signin-backup-harness/run.cjs hang
node tests/signin-backup-harness/run.cjs before
node tests/signin-backup-harness/run.cjs after
node tests/signin-backup-harness/run.cjs live
```

`live` holds reconciliation and the persistence queue, changes the same owner's local state during sign-in, and checks the change survives in storage and memory. Its merge function is a fake.

`serial` checks successful adoption, navigation, the account cache, the old backup, and simulated rep clearing. `safety` checks that a refused cache save preserves the old owner, state, and simulated rep, prevents navigation and retries of the refused snapshot, and leaves unrelated queued writes intact. `cleanup` checks successful adoption despite a failed simulated clear, and retries that clear. `hang` checks refusal behind a retained failed write. `before` and `after` test supersession before and after a save. All modes should exit 0. The harness is not registered with `npm test`.

The script extracts the current `handleSignedIn` and `clearActiveRepForAccountBoundary` callbacks and runs them with mocked dependencies. It uses the user-state store, legacy backup store, and persistence barrier with an in-memory backend. The `after` case uses the real hydration helper with a mocked storage loader. The rep and cleanup failure are simulated around the extracted cleanup callback. React is not mounted, and native storage, real authentication, network, and devices are not exercised. The scenarios assume a verified different-owner account. Callback extraction requires unique `useCallback` arrow functions.
