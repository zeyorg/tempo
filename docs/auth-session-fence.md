# Auth session fence (TEM-329)

## Authority

- `mobile/src/supabase/auth.ts` is the only app module allowed to establish or
  remove a Supabase session. `mobile/src/supabase/authSessionFence.ts` owns the
  ordering between those operations.
- Session-establishing operations: password sign-in, sign-up/email upgrade,
  OTP/token-hash verification, PKCE exchange, and Apple ID-token sign-in.
- Sign-out is destructive: auth-js removes whichever session is persisted when
  it reaches `_removeSession()`.

## Why a fence is needed

`@supabase/auth-js` serializes `signOut` and most session writers with its own
lock, but `verifyOtp` writes with `_saveSession` outside that lock. A sign-out
that is waiting on the network can therefore resume and remove a newer session
that was saved while it was held. The installed-SDK fake-transport test in
`mobile/tests/authSessionFence.test.ts` reproduces this on the raw client before
asserting the fenced app path keeps the newer session.

## Contract

1. A session-establishing operation records intent before it queues and records
   success only when its SDK result actually contains a session.
2. Before the SDK mutation, the fence pauses auth-js auto-refresh and drains any
   refresh already holding the SDK lock (`getSession`). A refresh that resumes
   after `verifyOtp` would otherwise overwrite the new session. Auto-refresh is
   resumed even when the mutation fails.
3. A sign-out snapshots both counters when it is requested. Once it reaches the
   front of the queue, it refuses to touch the SDK if a session transition began
   or completed after the request. It returns `superseded: true`; the caller
   must not claim a sign-out and must leave the newer session authoritative.
4. A sign-out that already holds the queue cannot be interrupted. A newer
   session transition waits and writes afterwards, so the newer session
   survives.
5. A failed session transition does not fence a later explicit sign-out.
6. AppRoot treats a newer live owner as authoritative at every sign-out commit
   point: it cancels the pending signed-out reset, releases the boundary for the
   newer adoption, and never installs the signed-out state over the newer owner.
   If the reset cannot be cancelled, the boundary stays locked and the user is
   directed to support.
7. A different-owner sign-in whose prior active-rep cleanup fails is refused and
   rolled back. The prior primary cache is restored from the latest in-memory
   state before the refusal returns; if that restore fails, the app enters the
   unreadable/support state instead of returning a plain failure. Same-owner
   adoption may retry the cleanup because no ownership boundary is crossed.
8. A terminal local-cleanup failure keeps the account boundary locked. Queued
   auth callbacks are not drained, in-memory data is retained, and restart
   recovery re-reads the durable reset marker instead of adopting in place.

## Limits

- The fence covers app-initiated calls that go through `auth.ts`. Direct
  `supabase.auth.*` calls outside that module are not fenced. Account deletion is
  disabled; its local `supabase.auth.signOut()` call is therefore unreachable.
- Auto-refresh is drained around fenced mutations, but a direct
  `supabase.auth.refreshSession()` call outside `auth.ts` can still race a
  direct SDK write. App code does not call it directly.
- This is a same-runtime client fence. It cannot fence another browser/runtime,
  and it cannot undo an SDK write that was already dispatched before the fence
  learned about the newer transition.
- Evidence is the installed-SDK fake transport plus extracted AppRoot callbacks.
  It is not a mounted React, native, or real-account test.

