// Auth session authority and serialization contract.
//
// A session-establishing operation is the only writer allowed to create or
// replace the signed-in session: password sign-in, OTP/token-hash verification,
// PKCE exchange, Apple ID-token sign-in and sign-up/upgrade. Token refresh stays
// inside auth-js's own lock.
//
// A sign-out is destructive: auth-js removes whichever session is persisted when
// it reaches `_removeSession()`. `verifyOtp` writes outside auth-js's lock, so a
// sign-out that is already in flight can otherwise delete a newer session that
// was established while it waited on the network.
//
// The fence orders both kinds through one queue:
//   - A session-establishing operation records intent before it queues and
//     records success when it finishes.
//   - A sign-out snapshots both counters when it is requested. Once it reaches
//     the front of the queue it refuses to touch the SDK if a session
//     transition began or completed after the request.
//   - A sign-out that already holds the queue cannot be interrupted; a newer
//     session transition therefore waits and writes its session afterwards, so
//     the newer session survives.
//
// This covers app-initiated auth mutations that go through `auth.ts`. It does
// not fence another runtime, direct `supabase.auth` calls outside this module,
// or a write already dispatched to the SDK.

let queue: Promise<unknown> = Promise.resolve();
let intentEpoch = 0;
let establishedEpoch = 0;

export type AuthSessionFenceSnapshot = {
  intentEpoch: number;
  establishedEpoch: number;
};

export function authSessionFenceSnapshot(): AuthSessionFenceSnapshot {
  return { intentEpoch, establishedEpoch };
}

/** True when a session transition began or completed after `snapshot`. */
function hasNewerSessionTransition(snapshot: AuthSessionFenceSnapshot): boolean {
  return intentEpoch !== snapshot.intentEpoch || establishedEpoch !== snapshot.establishedEpoch;
}

function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const run = queue.then(operation, operation);
  queue = run.then(() => undefined, () => undefined);
  return run;
}

/** Runs one session-establishing auth mutation exclusively. `didEstablish`
 *  reports whether the resolved SDK result actually created or replaced a
 *  session; an auth error result must not fence a later explicit sign-out. */
export function runSessionEstablishingAuth<T>(
  operation: () => Promise<T>,
  didEstablish: (result: T) => boolean,
): Promise<T> {
  intentEpoch += 1;
  return serialize(async () => {
    const result = await operation();
    if (didEstablish(result)) establishedEpoch += 1;
    return result;
  });
}

/**
 * Runs a sign-out only if no newer session transition was requested or
 * completed since `requestedAt`. `ran: false` means the caller must not claim a
 * sign-out and must leave the newer session authoritative.
 */
export async function runFencedSignOut<T>(
  operation: () => Promise<T>,
  requestedAt: AuthSessionFenceSnapshot = authSessionFenceSnapshot(),
): Promise<{ ran: true; value: T } | { ran: false }> {
  return serialize(async () => {
    if (hasNewerSessionTransition(requestedAt)) return { ran: false };
    return { ran: true, value: await operation() };
  });
}

/** Test-only: reset the process-wide fence between independent test clients. */
export function resetAuthSessionFenceForTests(): void {
  queue = Promise.resolve();
  intentEpoch = 0;
  establishedEpoch = 0;
}
