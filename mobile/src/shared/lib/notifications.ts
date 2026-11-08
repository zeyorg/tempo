import { Platform } from 'react-native';
import { PlannedRep, ScheduledRep, SessionData, UserState } from '../types';
import { getScheduledRepModeLabel } from './scheduledRep';
import type { TrialTerms } from '../constants/paywall';
import { cancelTrialReminderWith, scheduleTrialReminderWith } from './trialReminder';
import { clearPendingRecurringCancels, recordPendingRecurringCancel, sweepPendingRecurringCancels } from './pendingNativeCancels';
import { createId } from '../../id';
import { reconcilePlanReminderFamilyWith } from './planReminders';

let cached: any = null;
let loadingNotifications: Promise<any> | null = null;
const DAILY_REMINDER_PREFIX = 'tempo-daily-';
const REP_REMINDER_PREFIX = 'tempo-rep-';
let reminderGeneration = 0;
let recurringCancelPending = false;
// Identifiers whose cancellation failed AND whose durable retry record could
// not be written. Kept in this process so a failed marker write does not turn
// into silent cleanup; the next sweep retries the cancellation and re-records.
const unrecordedRecurringCancelIds = new Set<string>();

export function bumpReminderGeneration(): void { reminderGeneration++; }

async function cancelRecurringRequest(N: any, id: string): Promise<boolean> {
  try {
    await N.cancelScheduledNotificationAsync(id);
  } catch {
    return false;
  }
  return await isRecurringRequestGone(N, id);
}

async function scheduleCurrentReminder(N: any, request: any, generation: number, isCurrent?: () => boolean): Promise<boolean> {
  if (generation !== reminderGeneration || (isCurrent && !isCurrent())) return false;
  if (recurringCancelPending && !await sweepPendingRecurringReminderCancels()) return false;
  if (generation !== reminderGeneration || (isCurrent && !isCurrent())) return false;
  const id = await N.scheduleNotificationAsync(request);
  if (generation === reminderGeneration && (!isCurrent || isCurrent())) return true;
  if (!await cancelRecurringRequest(N, id)) {
    console.warn('[notifications] Failed to confirm stale reminder cancellation');
    await recordRecurringCancelFailures([id]);
  }
  return false;
}

export async function sweepPendingRecurringReminderCancels(): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  const N = await getNotifs();
  if (!N) return false;
  const storage = (await import('@react-native-async-storage/async-storage')).default;
  const cleared = await sweepPendingRecurringCancels(storage, id => cancelRecurringRequest(N, id));
  let inMemoryCleared = true;
  for (const id of [...unrecordedRecurringCancelIds]) {
    if (await cancelRecurringRequest(N, id)) {
      unrecordedRecurringCancelIds.delete(id);
      continue;
    }
    inMemoryCleared = false;
    // Try once more to persist so a restart can recover it; keep it in memory
    // either way until cancellation is confirmed.
    try {
      await recordPendingRecurringCancel(storage, id);
      unrecordedRecurringCancelIds.delete(id);
    } catch {
      // Still unrecorded; the next sweep retries both steps.
    }
  }
  recurringCancelPending = !cleared || !inMemoryCleared;
  return !recurringCancelPending;
}

async function getNotifs() {
  if (cached !== null) return cached || null;
  if (!loadingNotifications) {
    loadingNotifications = (async () => {
      try {
        const notifications = await import('expo-notifications');
        notifications.setNotificationHandler?.({
          handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: false,
            shouldSetBadge: false,
          }),
        });
        cached = notifications;
        return notifications;
      } catch {
        console.warn('[notifications] Failed to load expo-notifications');
        return null;
      } finally {
        loadingNotifications = null;
      }
    })();
  }
  return loadingNotifications;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const N = await getNotifs();
  if (!N) return false;
  try {
    const settings = await N.getPermissionsAsync();
    if (settings.status === 'granted') return true;
    const result = await N.requestPermissionsAsync();
    return result.status === 'granted';
  } catch {
    return false;
  }
}

const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

// Settings promises that Training Days are "the days Tempo nudges you", so the
// daily family is built per selected weekday instead of as a blanket DAILY
// trigger that fired on rest days too.
//
// DEFAULT: unset or empty trainingDays means every day — matching how
// SettingsScreen and progression.ts already read the same preference.
function normalizeTrainingDays(trainingDays?: number[]): number[] {
  const valid = (trainingDays ?? []).filter(day => Number.isInteger(day) && day >= 0 && day <= 6);
  return valid.length > 0 ? [...new Set(valid)].sort((a, b) => a - b) : ALL_WEEKDAYS;
}

// Converts onboarding's Rhythm-step frequency count into concrete weekdays,
// evenly spread across the week (0=Sunday..6=Saturday), so a lighter chosen
// cadence (e.g. "3x a week") doesn't fall back to reminders on all 7 days.
export function spreadTrainingDays(frequency: number): number[] {
  const count = Math.max(1, Math.min(7, Math.round(frequency)));
  if (count >= 7) return ALL_WEEKDAYS;
  const days = new Set<number>();
  for (let i = 0; i < count; i++) {
    days.add(Math.floor((i + 0.5) * 7 / count) % 7);
  }
  return [...days].sort((a, b) => a - b);
}

const DAILY_NUDGES = [
  {
    slot: 'morning',
    hour: 9,
    title: 'Start your first rep',
    body: (trainedRange: number) => `Your trained range is ${trainedRange}m. One rep keeps the week moving.`,
  },
  {
    slot: 'afternoon',
    hour: 15,
    title: 'No rep yet?',
    body: () => 'A short rep now is better than a long one tomorrow.',
  },
  {
    slot: 'evening',
    hour: 21,
    title: 'Close today before sleep',
    body: () => "What's tomorrow's first task?",
  },
];

// trainingTime is the "HH:MM" 24h string from onboarding's TrainingTimeSlider
// (see OnboardingScreen.tsx). Only the morning nudge honors it -- afternoon/
// evening are fixed check-in slots, not tied to when the user starts.
function parseTrainingTime(trainingTime?: string): { hour: number; minute: number } | null {
  if (!trainingTime) return null;
  const [hour, minute] = trainingTime.split(':').map(Number);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
    return null;
  }
  return { hour, minute };
}

function dailyReminderRequests(N: any, trainedRange: number, trainingDays?: number[], trainingTime?: string, morningReminderEnabled?: boolean) {
  const days = normalizeTrainingDays(trainingDays);
  const morningTime = parseTrainingTime(trainingTime);
  const requests = days.flatMap(day =>
    // The morning nudge is its own opt-in; keeping it out leaves the other
    // daily nudges untouched (TEM-274 reminder controls).
    DAILY_NUDGES.filter(nudge => morningReminderEnabled !== false || nudge.slot !== 'morning').map(nudge => ({
      identifier: `${DAILY_REMINDER_PREFIX}${nudge.slot}-${day}`,
      content: { title: nudge.title, body: nudge.body(trainedRange) },
      trigger: {
        type: N.SchedulableTriggerInputTypes.WEEKLY,
        // expo weekdays are 1=Sunday..7=Saturday; trainingDays is 0=Sunday..6.
        weekday: day + 1,
        hour: nudge.slot === 'morning' && morningTime ? morningTime.hour : nudge.hour,
        minute: nudge.slot === 'morning' && morningTime ? morningTime.minute : 0,
      },
    })),
  );
  // The weekly recap summarizes the week rather than nudging a training day, so
  // it stays on its fixed Monday slot regardless of which days are selected.
  requests.push({
    identifier: `${DAILY_REMINDER_PREFIX}weekly`,
    // Truthful, generic copy (F-111) -- no per-week stat is actually computed
    // here, so the body must not promise a personalized summary it can't keep.
    content: { title: 'Weekly check-in', body: 'Open Tempo to see how this week went.' },
    // expo weekdays are 1=Sunday..7=Saturday; Monday is 2, not 1 (F-005) --
    // weekday:1 fired this a full day earlier than the fixed Monday slot above.
    trigger: { type: N.SchedulableTriggerInputTypes.WEEKLY, weekday: 2, hour: 19, minute: 0 },
  });
  return requests;
}

// A resolved native cancellation call is not proof the request is gone: iOS
// forwards the removal and can resolve before it lands, and a concurrent
// schedule can reuse the identifier. "Confirmed" here means the platform's own
// scheduled list no longer contains it, which is the strongest evidence the
// notification API exposes. Anything unconfirmed stays durably queued for the
// recurring sweep instead of being reported as cleaned up.
async function isRecurringRequestGone(N: any, identifier: string): Promise<boolean> {
  try {
    const remaining = await N.getAllScheduledNotificationsAsync();
    return !remaining.some((request: { identifier?: string }) => request?.identifier === identifier);
  } catch {
    return false;
  }
}

async function recordRecurringCancelFailures(identifiers: string[]): Promise<void> {
  if (identifiers.length === 0) return;
  recurringCancelPending = true;
  for (const identifier of identifiers) unrecordedRecurringCancelIds.add(identifier);
  try {
    const storage = (await import('@react-native-async-storage/async-storage')).default;
    for (const identifier of identifiers) {
      await recordPendingRecurringCancel(storage, identifier);
      unrecordedRecurringCancelIds.delete(identifier);
    }
  } catch {
    // The in-memory fence still blocks scheduling until a later sweep succeeds.
    console.warn('[notifications] Failed to record stale reminder');
  }
}

// Returns whether every matching request was actually cancelled -- callers that
// need to know cancellation truly succeeded (not just "didn't throw") depend on
// this being accurate rather than swallowed (F-011/F-145).
async function cancelReminderFamilies(N: any, prefixes: string[]): Promise<boolean> {
  let scheduled: { identifier: string }[];
  try {
    scheduled = await N.getAllScheduledNotificationsAsync();
  } catch {
    console.warn('[notifications] Failed to enumerate scheduled notifications');
    return false;
  }
  const matching = scheduled.filter(request => prefixes.some(prefix => request.identifier.startsWith(prefix)));
  const unconfirmed = new Set<string>();
  for (const request of matching) {
    try {
      await N.cancelScheduledNotificationAsync(request.identifier);
    } catch {
      console.warn('[notifications] Failed to cancel a scheduled notification');
      unconfirmed.add(request.identifier);
    }
  }
  // Confirm the whole family too: a request that appeared while we were
  // cancelling, a resolved-but-not-removed request, or an enumeration that
  // cannot prove removal must not be reported as cleanup, and must keep
  // retrying until it is actually gone.
  let confirmed = true;
  try {
    const remaining = await N.getAllScheduledNotificationsAsync();
    for (const request of remaining) {
      if (prefixes.some(prefix => request.identifier.startsWith(prefix))) unconfirmed.add(request.identifier);
    }
  } catch {
    // Without a successful post-cancel enumeration there is no evidence of
    // cleanup, even when the pre-cancel set was empty.
    confirmed = false;
    for (const request of matching) unconfirmed.add(request.identifier);
  }
  if (unconfirmed.size > 0) await recordRecurringCancelFailures([...unconfirmed]);
  if (confirmed) {
    const matchingIds = new Set(matching.map(request => request.identifier));
    for (const id of matchingIds) {
      if (!unconfirmed.has(id)) unrecordedRecurringCancelIds.delete(id);
    }
    try {
      const storage = (await import('@react-native-async-storage/async-storage')).default;
      await clearPendingRecurringCancels(storage, id => matchingIds.has(id) && !unconfirmed.has(id));
    } catch {
      // A stale record only costs one extra sweep; leave it rather than risk
      // deleting a record this call did not prove clear.
    }
  }
  return confirmed && unconfirmed.size === 0;
}

export async function scheduleDailyReminders(
  trainedRange: number,
  trainingDays?: number[],
  trainingTime?: string,
  generation = reminderGeneration,
  morningReminderEnabled?: boolean,
): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  const N = await getNotifs();
  if (!N) return false;
  try {
    if (!await cancelReminderFamilies(N, [DAILY_REMINDER_PREFIX])) return false;
  } catch {
    console.warn('[notifications] Failed to cancel reminders');
    return false;
  }
  try {
    for (const request of dailyReminderRequests(N, trainedRange, trainingDays, trainingTime, morningReminderEnabled)) {
      if (!await scheduleCurrentReminder(N, request, generation)) return false;
    }
  } catch {
    console.warn('[notifications] Failed to schedule daily reminders');
    return false;
  }
  return true;
}

export function getScheduledRepNotificationContent(rep: ScheduledRep): { title: string; body: string } {
  const mode = getScheduledRepModeLabel(rep);
  const base = `${rep.durationMinutes}-min ${mode} rep`;
  const name = rep.label?.trim() || rep.category;
  return {
    title: name ? `${name}: ${base}` : base,
    body: `Your ${base} starts now. Return before the escape route wins.`,
  };
}

export async function scheduleRepReminders(
  reps: ScheduledRep[],
  trainedRange?: number,
  trainingDays?: number[],
  trainingTime?: string,
  isCurrent?: () => boolean,
  generation = reminderGeneration,
  morningReminderEnabled?: boolean,
): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  const N = await getNotifs();
  if (!N || (isCurrent && !isCurrent())) return false;
  try {
    if (!await cancelReminderFamilies(N, trainedRange
      ? [DAILY_REMINDER_PREFIX, REP_REMINDER_PREFIX]
      : [REP_REMINDER_PREFIX])) return false;
  } catch {
    console.warn('[notifications] Failed to cancel reminders');
    return false;
  }
  try {
    if (trainedRange) {
      for (const request of dailyReminderRequests(N, trainedRange, trainingDays, trainingTime, morningReminderEnabled)) {
        if (isCurrent && !isCurrent()) return false;
        if (!await scheduleCurrentReminder(N, request, generation, isCurrent)) return false;
      }
    }
    for (const rep of reps) {
      if (!rep.enabled) continue;
      for (const day of rep.daysOfWeek) {
        if (isCurrent && !isCurrent()) return false;
        if (!await scheduleCurrentReminder(N, {
          identifier: `${REP_REMINDER_PREFIX}${rep.id}-${day}`,
          content: getScheduledRepNotificationContent(rep),
          trigger: {
            type: N.SchedulableTriggerInputTypes.WEEKLY,
            weekday: day + 1,
            hour: rep.hour,
            minute: rep.minute,
          },
        }, generation, isCurrent)) return false;
      }
    }
  } catch {
    console.warn('[notifications] Failed to schedule rep reminders');
    return false;
  }
  return true;
}

const IDLE_NUDGE_ID_PREFIX = 'tempo-idle-nudge-';

/**
 * Reserves the native request identifier before it is handed to the OS.
 * expo-notifications returns the identifier we pass, so this is the same ID the
 * scheduler would otherwise generate -- but it now exists while the schedule
 * promise is still unresolved, which is the only window in which a finish,
 * leave, discard, or account boundary can cancel the request it is about to
 * own. Without a reserved ID that window has no name for the request.
 */
export function createIdleWrapUpNudgeId(): string {
  return IDLE_NUDGE_ID_PREFIX + createId();
}

// Neutral, non-judgmental idle nudge fired after a rep has run well past its
// target unattended. Informational only — never implies the user escaped.
async function scheduleIdleWrapUpNudgeWithDelay(resolveDelay: () => number, identifier?: string): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const N = await getNotifs();
  if (!N) return null;
  const delaySeconds = resolveDelay();
  if (!Number.isFinite(delaySeconds) || delaySeconds <= 0) return null;
  try {
    return await N.scheduleNotificationAsync({
      ...(identifier ? { identifier } : {}),
      content: {
        title: 'Your rep is still running',
        body: 'Open Tempo when you want to wrap it up.',
      },
      trigger: { type: N.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: delaySeconds, repeats: false },
    });
  } catch {
    console.warn('[notifications] Failed to schedule idle wrap-up nudge');
    return null;
  }
}

export function scheduleIdleWrapUpNudge(delaySeconds: number, identifier?: string): Promise<string | null> {
  return scheduleIdleWrapUpNudgeWithDelay(() => delaySeconds, identifier);
}

// Re-evaluate after loading expo-notifications so import latency cannot move
// an absolute focus deadline later than intended (or schedule it in the past).
export function scheduleIdleWrapUpNudgeAt(dueAtMs: number, identifier?: string): Promise<string | null> {
  return scheduleIdleWrapUpNudgeWithDelay(() => Math.ceil((dueAtMs - Date.now()) / 1000), identifier);
}

export function scheduleIdleWrapUpNudgeWithId(identifier: string, delaySeconds: number): Promise<string | null> {
  return scheduleIdleWrapUpNudge(delaySeconds, identifier);
}

export function scheduleIdleWrapUpNudgeAtWithId(identifier: string, dueAtMs: number): Promise<string | null> {
  return scheduleIdleWrapUpNudgeAt(dueAtMs, identifier);
}

/**
 * Resolves whether the request is still in the platform's scheduled list.
 * `undefined` means the platform cannot enumerate; `null` means enumeration was
 * attempted but failed, so there is no evidence either way.
 */
async function isIdleNudgeStillScheduled(N: any, notificationId: string): Promise<boolean | null | undefined> {
  if (typeof N.getAllScheduledNotificationsAsync !== 'function') return undefined;
  try {
    const scheduled = await N.getAllScheduledNotificationsAsync();
    if (!Array.isArray(scheduled)) return null;
    return scheduled.some((request: { identifier?: string } | null) => request?.identifier === notificationId);
  } catch {
    return null;
  }
}

export async function cancelIdleWrapUpNudge(notificationId: string | null): Promise<boolean> {
  if (!notificationId || Platform.OS === 'web') return true;
  const N = await getNotifs();
  if (!N) return false;
  let dispatched = false;
  try {
    await N.cancelScheduledNotificationAsync(notificationId);
    dispatched = true;
  } catch {
    console.warn('[notifications] Failed to cancel idle wrap-up nudge');
  }
  // iOS resolves a cancellation after dispatch, not after removal (F-011). Only
  // the platform's own scheduled list proves the request is gone; a resolved
  // call alone must never be reported as cleanup, and a rejected call is a
  // failure even if the request looks absent.
  if (!dispatched) return false;
  const stillScheduled = await isIdleNudgeStillScheduled(N, notificationId);
  if (stillScheduled === undefined) return true;
  if (stillScheduled === null) return false;
  return !stillScheduled;
}

export function createIdleWrapUpNudgeCoordinator({
  initialId,
  schedule,
  scheduleAt,
  scheduleWithId,
  scheduleAtWithId,
  createId: createNotificationId,
  cancel,
  recordPending,
  recordOrphan,
  confirmCancelled,
  now = Date.now,
  onIdChange,
}: {
  initialId: string | null;
  schedule: (delaySeconds: number) => Promise<string | null>;
  scheduleAt?: (dueAtMs: number) => Promise<string | null>;
  scheduleWithId?: (notificationId: string, delaySeconds: number) => Promise<string | null>;
  scheduleAtWithId?: (notificationId: string, dueAtMs: number) => Promise<string | null>;
  createId?: () => string;
  cancel: (notificationId: string | null) => Promise<boolean>;
  recordPending?: (notificationId: string, dueAtMs: number) => Promise<void>;
  recordOrphan?: (notificationId: string, dueAtMs: number) => Promise<void>;
  confirmCancelled?: (notificationId: string) => Promise<void>;
  now?: () => number;
  onIdChange: (notificationId: string | null) => void;
}) {
  let requestId = initialId;
  let requestDueAt: number | undefined;
  let recordedOrphanId: string | null = null;
  let desiredDueAt: number | null = null;
  let hasDeclaredDesired = false;
  let mounted = false;
  let revision = 0;
  let work: Promise<void> = Promise.resolve();

  function enqueue(): Promise<void> {
    const operation = work.then(reconcile, reconcile);
    work = operation.catch(() => {});
    return operation.catch(() => {});
  }

  async function reconcile(): Promise<void> {
    const generation = revision;
    const dueAt = mounted ? desiredDueAt : null;

    if (requestId !== null) {
      if (dueAt !== null && requestDueAt === dueAt) return;

      const previousId = requestId;
      let cancelled = false;
      try {
        cancelled = await cancel(previousId);
      } catch {
        cancelled = false;
      }
      // shortcut: one immediate retry cannot recover a longer outage, upgrade to durable lifecycle-aware retries if needed.
      if (!cancelled) {
        try {
          cancelled = await cancel(previousId);
        } catch {
          cancelled = false;
        }
      }
      if (!cancelled) return;

      if (recordedOrphanId === previousId && confirmCancelled) {
        try {
          await confirmCancelled(previousId);
          recordedOrphanId = null;
        } catch {
          // Keep the durable record for a later sweep.
        }
      }
      if (requestId === previousId) {
        requestId = null;
        requestDueAt = undefined;
        if (mounted) onIdChange(null);
      }
      // A newer update owns the desired state now. Its queued reconciliation
      // will schedule from its own absolute deadline after this cancellation.
      if (!mounted || generation !== revision || desiredDueAt !== dueAt) return;
    }

    if (!mounted || dueAt === null) return;
    const delaySeconds = Math.ceil((dueAt - now()) / 1000);
    if (!Number.isFinite(delaySeconds) || delaySeconds <= 0) return;

    // Reserve the native identity BEFORE the OS call, so every rep-ending path
    // (finish, leave, discard, stale recovery, account boundary) can name and
    // cancel the request even while the schedule promise is still unresolved.
    const reservedId = createNotificationId && (scheduleWithId || scheduleAtWithId)
      ? createNotificationId()
      : null;
    if (reservedId) {
      if (recordPending) {
        try {
          await recordPending(reservedId, dueAt);
        } catch {
          // No durable owner means an orphaned OS request would be
          // unrecoverable after a kill. Do not create one.
          return;
        }
      }
      // The rep can end while the reservation is being persisted.
      if (!mounted || desiredDueAt !== dueAt) return;
      requestId = reservedId;
      requestDueAt = dueAt;
      onIdChange(reservedId);
    }

    let nextId: string | null = null;
    try {
      if (reservedId && scheduleAtWithId) nextId = await scheduleAtWithId(reservedId, dueAt);
      else if (reservedId && scheduleWithId) nextId = await scheduleWithId(reservedId, delaySeconds);
      else nextId = scheduleAt ? await scheduleAt(dueAt) : await schedule(delaySeconds);
    } catch {
      // A throwing transport may still have dispatched the request; keep the
      // reserved identity so the queued reconciliation can cancel it.
      return;
    }
    if (!nextId) {
      if (reservedId && requestId === reservedId) {
        requestId = null;
        requestDueAt = undefined;
        if (mounted && desiredDueAt === dueAt) onIdChange(null);
      }
      return;
    }

    if (reservedId && nextId !== reservedId) {
      // The platform ignored the supplied identifier. The reservation stays in
      // the durable ledger for a later sweep, while the real request is
      // recorded and adopted here before it can be orphaned.
      if (recordPending) {
        try {
          await recordPending(nextId, dueAt);
        } catch {
          try { await cancel(nextId); } catch { /* best effort */ }
          return;
        }
      }
    }

    // Keep ownership internally so the next serialized generation can cancel
    // this request, but never publish a superseded ID to progress persistence.
    requestId = nextId;
    requestDueAt = dueAt;
    if (!mounted && recordOrphan && !reservedId) {
      try {
        await recordOrphan(nextId, dueAt);
        recordedOrphanId = nextId;
      } catch {
        // Still attempt cancellation if storage is unavailable.
      }
    }
    if (!mounted || desiredDueAt !== dueAt) return;
    onIdChange(nextId);
  }

  return {
    setMounted(next: boolean): Promise<void> {
      if (mounted === next) return work;
      mounted = next;
      revision++;
      hasDeclaredDesired = false;
      if (next) return work;
      desiredDueAt = null;
      return enqueue();
    },
    setDesiredDueAt(nextDueAt: number | null): Promise<void> {
      const normalizedDueAt = Number.isFinite(nextDueAt) ? nextDueAt : null;
      if (mounted && hasDeclaredDesired && desiredDueAt === normalizedDueAt) return work;
      desiredDueAt = mounted ? normalizedDueAt : null;
      hasDeclaredDesired = mounted;
      revision++;
      return enqueue();
    },
  };
}

export async function replaceIdleWrapUpNudge(notificationId: string | null, delaySeconds: number): Promise<string | null> {
  if (!await cancelIdleWrapUpNudge(notificationId)) return notificationId;
  return scheduleIdleWrapUpNudge(delaySeconds);
}

// Shared by cancelAllReminders/cancelDailyReminders -- reports whether
// cancellation actually succeeded (F-011/F-145) so callers must not assume
// "resolved" means "cancelled."
async function cancelReminderScope(prefixes: string[]): Promise<boolean> {
  // Nothing is ever scheduled through the native API on web, so there is
  // nothing to cancel -- vacuously true, not a failure to retry forever.
  if (Platform.OS === 'web') return true;
  const N = await getNotifs();
  if (!N) return false;
  try {
    return await cancelReminderFamilies(N, prefixes);
  } catch {
    console.warn('[notifications] Failed to cancel reminders');
    return false;
  }
}

export async function cancelAllReminders(): Promise<boolean> {
  // The one-off plan family is cancelled by the plan reconciliation itself so
  // it can confirm removal and remain independently retryable.
  return cancelReminderScope([DAILY_REMINDER_PREFIX, REP_REMINDER_PREFIX]);
}

export async function cancelDailyReminders(): Promise<boolean> {
  return cancelReminderScope([DAILY_REMINDER_PREFIX]);
}

/**
 * Cancels every existing Tempo reminder (both families) and, ONLY if that
 * cancellation is confirmed successful, schedules a fresh set matching
 * `preferences` (F-011). Returns whether reconciliation succeeded, including
 * any required scheduling, so callers can record whether a retry is needed
 * (F-145). This is the choke point for "replace the
 * ENTIRE reminder set," used for account switches, account deletion, and the
 * ordinary enable/disable toggle. Calls that reach the queue are serialized;
 * permission callbacks and restarts need separate coordination.
 */
let reminderReconciliation: Promise<unknown> = Promise.resolve();

// shortcut: ordering covers calls in this runtime only, upgrade to owner-bound durable coordination for permission and restart races.
function queueReminderReconciliation<T>(operation: () => Promise<T>): Promise<T> {
  const result = reminderReconciliation.then(operation, operation);
  reminderReconciliation = result.catch(() => {});
  return result;
}

type ReminderPreferences = { notificationsEnabled?: boolean; scheduledReps?: ScheduledRep[]; trainingDays?: number[]; trainingTime?: string; morningReminderEnabled?: boolean } | undefined;

/** The dated one-off plans whose reminders are part of the same rebuild. */
export interface ReminderPlans {
  plannedReps: PlannedRep[];
  sessions: SessionData[];
}

export interface ReminderSnapshot {
  preferences: ReminderPreferences;
  trainedRange: number | undefined;
  plans: ReminderPlans;
}

const NO_REMINDER_PLANS: ReminderPlans = { plannedReps: [], sessions: [] };

export function reconcileReminders(preferences: ReminderPreferences, trainedRange: number | undefined, plans?: ReminderPlans): Promise<boolean>;
export function reconcileReminders(preferences: ReminderPreferences, trainedRange: number | undefined, getCurrent: () => ReminderSnapshot | null): Promise<boolean | null>;
export function reconcileReminders(preferences: ReminderPreferences, trainedRange: number | undefined, plans: ReminderPlans, getCurrent: () => ReminderSnapshot | null): Promise<boolean | null>;
export function reconcileReminders(
  preferences: ReminderPreferences,
  trainedRange: number | undefined,
  plansOrGetter?: ReminderPlans | (() => ReminderSnapshot | null),
  getCurrent?: () => ReminderSnapshot | null,
): Promise<boolean | null> {
  let plans: ReminderPlans = typeof plansOrGetter === 'function'
    ? NO_REMINDER_PLANS
    : plansOrGetter ?? NO_REMINDER_PLANS;
  const readSnapshot = typeof plansOrGetter === 'function' ? plansOrGetter : getCurrent;
  bumpReminderGeneration();
  const generation = reminderGeneration;
  return queueReminderReconciliation(async () => {
    // Re-read before cancelling and again before scheduling: a queued or
    // delayed pass must never schedule for a newer owner's state.
    const readCurrent = (): ReminderSnapshot | null => {
      if (!readSnapshot) return { preferences, trainedRange, plans };
      const current = readSnapshot();
      if (!current) return null;
      preferences = current.preferences;
      trainedRange = current.trainedRange;
      if (current.plans) plans = current.plans;
      return current;
    };
    if (!readCurrent()) return null;
    const cancelled = await cancelAllReminders();
    if (!cancelled) return false;
    if (!readCurrent()) return null;

    const enabled = preferences?.notificationsEnabled === true;
    const isCurrent = readSnapshot && ((): boolean => {
      const current = readSnapshot();
      return !!current && current.preferences?.notificationsEnabled === true;
    });
    if (enabled) {
      const remindersScheduled = await scheduleRepReminders(
        preferences!.scheduledReps || [],
        trainedRange,
        preferences!.trainingDays,
        preferences!.trainingTime,
        isCurrent,
        generation,
        preferences!.morningReminderEnabled,
      );
      if (isCurrent && !isCurrent()) return null;
      if (!remindersScheduled) {
        // The retry will rebuild the whole set; make sure a stale plan family
        // is not left live in the meantime.
        const N = await getNotifs();
        if (N) {
          await reconcilePlanReminderFamilyWith(N, {
            plannedReps: [],
            sessions: plans.sessions,
            now: new Date(),
            enabled: false,
            isCurrent: () => generation === reminderGeneration && (!isCurrent || isCurrent()),
          });
        }
        return false;
      }
    }

    const N = await getNotifs();
    if (!N) return false;
    // The plan family is cancelled here even when notifications are off, so a
    // disable or account replacement never leaves a one-off plan reminder live.
    const planResult = await reconcilePlanReminderFamilyWith(N, {
      plannedReps: plans.plannedReps,
      sessions: plans.sessions,
      now: new Date(),
      enabled,
      isCurrent: () => generation === reminderGeneration && (!isCurrent || isCurrent()),
    });
    // A disable legitimately flips notificationsEnabled to false; the owner
    // check only invalidates a pass that was supposed to schedule.
    if (enabled && isCurrent && !isCurrent()) return null;
    return planResult.cancelled && planResult.failed === 0;
  });
}

/**
 * Narrowly-scoped equivalent of reconcileReminders for callers that only need
 * to refresh the DAILY family (e.g. the morning nudge's trained-range copy
 * after a level-up) -- cancels and reschedules ONLY the daily family, leaving
 * any scheduled-rep reminders completely untouched, and still reports real
 * success/failure so a failure here can feed the same durable retry marker.
 */
export function reconcileDailyReminders(
  trainedRange: number,
  trainingDays?: number[],
  trainingTime?: string,
  morningReminderEnabled?: boolean,
): Promise<boolean> {
  const generation = reminderGeneration;
  return queueReminderReconciliation(async () => {
    const cancelled = await cancelDailyReminders();
    if (cancelled) {
      return scheduleDailyReminders(trainedRange, trainingDays, trainingTime, generation, morningReminderEnabled);
    }
    return cancelled;
  });
}

/** Pure decision for whether Tempo can truthfully claim reminders will arrive --
 * true only when the user wants them on AND the OS is currently blocking delivery.
 * Kept separate from `notificationsEnabled` (F-014): OS permission is a capability
 * that can change externally at any time, not the user's saved intent, so this
 * value must never be persisted over top of the user's actual preference. */
export function isNotificationDeliveryBlocked(preferenceEnabled: boolean, osPermissionGranted: boolean): boolean {
  return preferenceEnabled && !osPermissionGranted;
}

export async function checkNotificationPermissionGranted(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const N = await getNotifs();
  if (!N) return false;
  try {
    const settings = await N.getPermissionsAsync();
    return settings.status === 'granted';
  } catch {
    return false;
  }
}

export function shouldPromptForNotifications(userState: UserState): boolean {
  if (userState.preferences?.notificationsAsked) return false;
  const focusReps = userState.sessions.filter(s => !s.isEmergencyUrge && s.mode !== 'Recovery' && s.durationSeconds >= 60).length;
  return focusReps >= 1;
}

export async function scheduleTrialReminder(trialStart: Date, trial: TrialTerms): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const N = await getNotifs();
  // Not fenced by reminderGeneration: recurring settings edits must not discard or cancel a trial reminder.
  return N ? scheduleTrialReminderWith(N, trialStart, trial) : false;
}

export async function cancelTrialReminder(): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  const N = await getNotifs();
  return N ? cancelTrialReminderWith(N) : false;
}
