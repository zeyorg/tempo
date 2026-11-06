export interface ReminderReconciliationContext<OwnerId, State> {
  ownerId: OwnerId;
  state: State;
  identity?: string | number | boolean;
  ready: boolean;
  boundary: boolean;
}

/**
 * Serializes whole-set notification reconciliation and reads state only when a
 * queued operation is about to run. This prevents a stale async callback from
 * scheduling reminders for a previous account after a newer owner has adopted
 * the local cache.
 */
export function createReminderReconciliationQueue<OwnerId, State>({
  getCurrent,
  reconcile,
  record,
}: {
  getCurrent: () => ReminderReconciliationContext<OwnerId, State>;
  reconcile: (state: State, ownerId: OwnerId) => Promise<boolean>;
  record: (cancelled: boolean) => Promise<unknown> | unknown;
}): (expectedOwnerId?: OwnerId) => Promise<boolean> {
  let queue: Promise<unknown> = Promise.resolve();
  const maxLatestStateAttempts = 3;

  return (expectedOwnerId?: OwnerId) => {
    const operation = queue.then(async () => {
      for (let attempt = 0; attempt < maxLatestStateAttempts; attempt += 1) {
        const before = getCurrent();
        if (!before.ready || before.boundary) return false;
        if (expectedOwnerId !== undefined && expectedOwnerId !== before.ownerId) return false;

        const ownerId = before.ownerId;
        const cancelled = await reconcile(before.state, ownerId);
        const after = getCurrent();
        if (after.boundary || after.ownerId !== ownerId) {
          if (!cancelled) await record(false);
          return false;
        }
        if (after.state !== before.state || !Object.is(after.identity, before.identity)) continue;

        await record(cancelled);
        const recorded = getCurrent();
        if (recorded.boundary || recorded.ownerId !== ownerId) {
          if (cancelled) await record(false);
          return false;
        }
        if (recorded.state !== before.state || !Object.is(recorded.identity, before.identity)) continue;
        return cancelled;
      }

      // Persistent state churn must leave the durable retry marker set, not
      // claim that the last stale snapshot was reconciled successfully.
      await record(false);
      return false;
    });
    queue = operation.then(() => undefined, () => undefined);
    return operation;
  };
}

/**
 * Retries a device-local reminder cancellation after saved state loads. The
 * owner is captured before the asynchronous marker read and checked again
 * before reconciliation; the queued reconciler then reads the latest complete
 * state for that still-current owner.
 */
export async function retryPendingReminderCancellation<OwnerId>({
  stateLoaded,
  ownerId,
  getCurrentOwnerId,
  readPending,
  reconcile,
}: {
  stateLoaded: boolean;
  ownerId: OwnerId;
  getCurrentOwnerId: () => OwnerId;
  readPending: () => Promise<boolean>;
  reconcile: (expectedOwnerId?: OwnerId) => Promise<unknown>;
}): Promise<boolean> {
  if (!stateLoaded || getCurrentOwnerId() !== ownerId) return false;
  if (!(await readPending())) return false;
  if (getCurrentOwnerId() !== ownerId) return false;
  await reconcile(ownerId);
  return true;
}
