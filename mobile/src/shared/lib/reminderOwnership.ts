/**
 * Owner fencing for reminder work that outlives the callback that started it
 * (queued React updates, delayed native calls, cloud adoption, foreground
 * retries). A reconciliation captures this snapshot when it starts and
 * re-checks it before scheduling and again after cancellation, so delayed work
 * can never schedule for a newer owner and a queued cleanup cannot wipe one.
 *
 * Only the cache owner is compared: auth-session counters also move on token
 * refreshes, and skipping a cancellation for that reason would leave the old
 * owner's notifications live. A real account change updates the cache owner.
 */
export type ReminderOwnerSnapshot = {
  ownerId: string | null;
  identityResolved: boolean;
  accountBoundaryInProgress: boolean;
};

export function isReminderOwnerCurrent(
  captured: Pick<ReminderOwnerSnapshot, 'ownerId'>,
  current: ReminderOwnerSnapshot,
): boolean {
  return current.identityResolved
    && !current.accountBoundaryInProgress
    && captured.ownerId === current.ownerId;
}
