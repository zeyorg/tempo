/**
 * A reminder pass can be superseded while it awaits the OS: an account switch, an account boundary, or
 * newer state. Every await re-checks `isCurrent`. A superseded pass withdraws the requests it issued, so
 * nothing scheduled for a stale owner survives the pass. `refused` records a withdrawal the OS rejected,
 * which a caller must report instead of claiming the stale requests are gone.
 */
export interface ScheduleGuard {
  isCurrent: () => boolean;
  /** Identifiers this pass scheduled and has not withdrawn. */
  issued: string[];
  refused: boolean;
}

export function createScheduleGuard(isCurrent: () => boolean = () => true): ScheduleGuard {
  return { isCurrent, issued: [], refused: false };
}

/** Schedules one request. Resolves false when the pass was superseded before the call or during it. */
export async function scheduleGuardedRequest(
  N: any,
  request: { identifier: string },
  guard: ScheduleGuard,
): Promise<boolean> {
  if (!guard.isCurrent()) return false;
  await N.scheduleNotificationAsync(request);
  guard.issued.push(request.identifier);
  return guard.isCurrent();
}

/** Cancels every request the pass issued. A refused cancellation is recorded on the guard. */
export async function withdrawIssuedRequests(N: any, guard: ScheduleGuard): Promise<void> {
  for (const identifier of guard.issued.splice(0)) {
    try {
      await N.cancelScheduledNotificationAsync(identifier);
    } catch (error) {
      guard.refused = true;
      console.warn('[notifications] Failed to withdraw a superseded reminder', error);
    }
  }
}
