import type { PlannedRep, SessionData } from '../types';
import { dayKeyToLocalNoonDate } from './calendar';
import { getPlanReminderContent } from './planEditor';
import { getPlanOccurrenceCompletion } from './plannedReps';
import { createScheduleGuard, scheduleGuardedRequest, withdrawIssuedRequests, type ScheduleGuard } from './scheduleGuard';

/**
 * Planned one-off reminders live in their own identifier family. The daily and
 * rep families are cancelled and rebuilt by their own reconciliation, so the
 * prefixes must never overlap.
 */
export const PLAN_REMINDER_PREFIX = 'tempo-plan-';

const TIME_PATTERN = /^(\d{2}):(\d{2})$/;

export function getPlanReminderIdentifier(planId: string): string {
  return `${PLAN_REMINDER_PREFIX}${planId}`;
}

/** Exact local instant for a timed, reminder-enabled plan; null when it has no reminder. */
export function getPlanReminderFireDate(rep: PlannedRep): Date | null {
  if (rep.deletedAt !== undefined || !rep.time || rep.reminderEnabled !== true) return null;
  const match = TIME_PATTERN.exec(rep.time);
  if (!match) return null;
  try {
    const date = dayKeyToLocalNoonDate(rep.dayKey);
    date.setHours(Number(match[1]), Number(match[2]), 0, 0);
    return Number.isFinite(date.getTime()) ? date : null;
  } catch {
    return null;
  }
}

export interface PlanReminderRequest {
  identifier: string;
  content: { title: string; body: string };
  trigger: { type: unknown; date: Date };
}

interface PlanReminderNotifications {
  SchedulableTriggerInputTypes: { DATE: unknown };
}

/** Future, enabled, timed one-off plans that have no saved session for their exact occurrence. */
export function buildPlanReminderRequests(
  N: PlanReminderNotifications,
  input: { plannedReps: PlannedRep[]; sessions: SessionData[]; now: Date },
): PlanReminderRequest[] {
  const nowMs = input.now.getTime();
  const requests: PlanReminderRequest[] = [];
  for (const rep of input.plannedReps) {
    const fireDate = getPlanReminderFireDate(rep);
    if (!fireDate || fireDate.getTime() <= nowMs) continue;
    const completion = getPlanOccurrenceCompletion(
      { kind: 'one-off', sourceId: rep.id, occurrenceDayKey: rep.dayKey },
      input.sessions,
    );
    if (completion.completed) continue;
    requests.push({
      identifier: getPlanReminderIdentifier(rep.id),
      content: getPlanReminderContent(rep),
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: fireDate },
    });
  }
  return requests;
}

export interface PlanReminderReconcileResult {
  /** False means the OS kept at least one stale plan request, so nothing new was scheduled. */
  cancelled: boolean;
  scheduled: number;
  failed: number;
  /** True when the OS currently blocks notifications; this never requests permission itself. */
  permissionDenied: boolean;
}

async function cancelPlanReminderFamily(N: any): Promise<boolean> {
  let pending: { identifier: string }[];
  try {
    pending = await N.getAllScheduledNotificationsAsync();
  } catch (error) {
    console.warn('[notifications] Failed to enumerate scheduled notifications', error);
    return false;
  }
  let allCancelled = true;
  for (const request of pending) {
    if (!request.identifier.startsWith(PLAN_REMINDER_PREFIX)) continue;
    try {
      await N.cancelScheduledNotificationAsync(request.identifier);
    } catch (error) {
      console.warn('[notifications] Failed to cancel a planned rep reminder', error);
      allCancelled = false;
    }
  }
  return allCancelled;
}

/**
 * Replaces the whole plan family. Scheduling happens only after every stale
 * request is confirmed cancelled, so a failed cancellation never duplicates.
 * The guard is rechecked after cancellation and permission work and around each
 * schedule await. A superseded pass withdraws all requests it issued.
 */
export async function reconcilePlanReminderFamilyWith(
  N: any,
  input: {
    plannedReps: PlannedRep[];
    sessions: SessionData[];
    now: Date;
    enabled: boolean;
    isCurrent?: () => boolean;
    guard?: ScheduleGuard;
  },
): Promise<PlanReminderReconcileResult> {
  const guard = input.guard ?? createScheduleGuard(input.isCurrent);
  if (!(await cancelPlanReminderFamily(N))) {
    return { cancelled: false, scheduled: 0, failed: 0, permissionDenied: false };
  }
  if (!input.enabled || !guard.isCurrent()) {
    return { cancelled: true, scheduled: 0, failed: 0, permissionDenied: false };
  }

  // No dated plans means no permission work is needed; an unavailable
  // permission API must not turn an empty family into a retry-worthy failure.
  const requests = buildPlanReminderRequests(N, input);
  if (requests.length === 0) {
    return { cancelled: true, scheduled: 0, failed: 0, permissionDenied: false };
  }

  let granted = false;
  try {
    granted = (await N.getPermissionsAsync())?.status === 'granted';
  } catch {
    // An unavailable permission API is not a denial: retry this pass later.
    return { cancelled: true, scheduled: 0, failed: guard.isCurrent() ? 1 : 0, permissionDenied: false };
  }
  if (!guard.isCurrent()) return { cancelled: true, scheduled: 0, failed: 0, permissionDenied: false };
  if (!granted) return { cancelled: true, scheduled: 0, failed: 0, permissionDenied: true };

  let scheduled = 0;
  let failed = 0;
  for (const request of requests) {
    try {
      if (!(await scheduleGuardedRequest(N, request, guard))) break;
      scheduled += 1;
    } catch (error) {
      failed += 1;
      console.warn('[notifications] Failed to schedule a planned rep reminder', error);
    }
  }
  if (guard.isCurrent()) return { cancelled: true, scheduled, failed, permissionDenied: false };
  await withdrawIssuedRequests(N, guard);
  return { cancelled: !guard.refused, scheduled: 0, failed, permissionDenied: false };
}
