import type { SessionData, UserPreferences } from '../types';

/**
 * Retries a reminder cancellation that failed in an earlier session (F-145).
 * It runs only once saved state has loaded and preferences exist. Before that,
 * the in-memory state is empty, and reconciling against it would cancel every
 * reminder. Caller-supplied `readPending` and `reconcile` keep this module free
 * of native storage so it can be tested directly.
 */
export async function retryPendingReminderCancellation({
  stateLoaded,
  preferences,
  sessions,
  readPending,
  reconcile,
}: {
  stateLoaded: boolean;
  preferences: UserPreferences | undefined;
  sessions: SessionData[];
  readPending: () => Promise<boolean>;
  reconcile: (preferences: UserPreferences | undefined, sessions: SessionData[]) => Promise<unknown>;
}): Promise<void> {
  if (!stateLoaded || !preferences) return;
  if (!(await readPending())) return;
  await reconcile(preferences, sessions);
}
