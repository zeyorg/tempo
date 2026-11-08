import type { SessionData, UserPreferences } from '../types';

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
type OwnerRetry<OwnerId> = {
  stateLoaded: boolean;
  ownerId: OwnerId;
  getCurrentOwnerId: () => OwnerId;
  readPending: () => Promise<boolean>;
  reconcile: (expectedOwnerId?: OwnerId) => Promise<unknown>;
};

type StateRetry = {
  stateLoaded: boolean;
  preferences: UserPreferences | undefined;
  sessions: SessionData[];
  readPending: () => Promise<boolean>;
  reconcile: (preferences: UserPreferences | undefined, sessions: SessionData[], getCurrent?: () => { preferences?: UserPreferences; sessions: SessionData[] } | null) => Promise<unknown>;
  getCurrent?: () => { preferences?: UserPreferences; sessions: SessionData[] } | null;
};

// The account-scoped queue and the older saved-state reconciliation both use
// the same durable pending marker, but have distinct ownership fences.
export function retryPendingReminderCancellation<OwnerId>(options: OwnerRetry<OwnerId>): Promise<boolean>;
export function retryPendingReminderCancellation(options: StateRetry): Promise<void>;
export async function retryPendingReminderCancellation<OwnerId>(options: OwnerRetry<OwnerId> | StateRetry): Promise<boolean | void> {
  if ('getCurrentOwnerId' in options) {
    const { stateLoaded, ownerId, getCurrentOwnerId, readPending, reconcile } = options;
    if (!stateLoaded || getCurrentOwnerId() !== ownerId) return false;
    if (!(await readPending())) return false;
    if (getCurrentOwnerId() !== ownerId) return false;
    await reconcile(ownerId);
    return true;
  }
  const { stateLoaded, preferences, sessions, readPending, reconcile, getCurrent } = options;
  if (!stateLoaded || !(await readPending())) return;
  const current = getCurrent ? getCurrent() : { preferences, sessions };
  if (!current) return;
  if (getCurrent) await reconcile(current.preferences, current.sessions, getCurrent);
  else await reconcile(current.preferences, current.sessions);
}
