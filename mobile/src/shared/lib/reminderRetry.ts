import type { SessionData, UserPreferences } from '../types';

/**
 * Retries a reminder cancellation that failed in an earlier session (F-145).
 * It runs only once saved state has loaded successfully. Before that, or after
 * a failed load (which falls back to empty state), the in-memory state has no
 * preferences, and reconciling against it would cancel every reminder. A
 * signed-out or deleted account also has no preferences, but its stale
 * reminders still need cancelling, so missing preferences do not block the
 * retry. Caller-supplied `readPending` and `reconcile` keep this module free of
 * native storage so it can be tested directly.
 */
export async function retryPendingReminderCancellation({
  stateLoaded,
  preferences,
  sessions,
  readPending,
  reconcile,
  getCurrent,
}: {
  stateLoaded: boolean;
  preferences: UserPreferences | undefined;
  sessions: SessionData[];
  readPending: () => Promise<boolean>;
  reconcile: (preferences: UserPreferences | undefined, sessions: SessionData[], getCurrent?: () => { preferences?: UserPreferences; sessions: SessionData[] } | null) => Promise<unknown>;
  getCurrent?: () => { preferences?: UserPreferences; sessions: SessionData[] } | null;
}): Promise<void> {
  if (!stateLoaded) return;
  if (!(await readPending())) return;
  const current = getCurrent ? getCurrent() : { preferences, sessions };
  if (!current) return;
  if (getCurrent) await reconcile(current.preferences, current.sessions, getCurrent);
  else await reconcile(current.preferences, current.sessions);
}
