// This queue covers active-rep reads/writes and account-deletion preparation in
// one JS runtime. It deliberately does not serialize unrelated user-state loads.
let tail: Promise<void> = Promise.resolve();
let mutationVersion = 0;

export function serializeRep<T>(operation: () => Promise<T>): Promise<T> {
  const result = tail.then(operation);
  tail = result.then(() => undefined, () => undefined);
  return result;
}

// Even a failed/ambiguous write attempt invalidates a previously read snapshot.
export function noteRepWriteAttempt(): void {
  mutationVersion++;
}

export function repWriteVersion(): number {
  return mutationVersion;
}
