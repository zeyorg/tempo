import type { EscapeRoute, PlannedRep, SessionMode, SessionPlanReference } from '../types';
import { isValidDayKey } from './calendar';
import type { PlannedRepInput } from './plannedReps';
import type { PlanCalendarEntry } from './repsCalendar';

/** Goal text limit shared with the recurring planner's goal field (PlanSession). */
export const PLAN_GOAL_MAX_LENGTH = 240;
/** Quick duration choices offered by the one-off plan editor, in minutes. */
export const PLAN_DURATION_CHOICES: readonly number[] = [15, 25, 45];

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

/** The single focus scale the editor shows; each stop maps to one stored (mode, depth) pair. */
export type PlanFocusStop = 'Shallow' | 'Light' | 'Moderate' | 'Deep';

export type PlanDraftError =
  | 'goal-required'
  | 'goal-too-long'
  | 'invalid-duration'
  | 'invalid-date'
  | 'invalid-time'
  | 'past-date'
  | 'past-time';

export interface PlanDraftValues {
  goal: string;
  /** Local calendar day, YYYY-MM-DD. */
  dayKey: string;
  /** Local start time, HH:mm, or null for Any time. */
  time: string | null;
  durationMinutes: number;
  stop: PlanFocusStop;
  category: string | null;
  predictedEscapeRoute: EscapeRoute | null;
  reminderEnabled: boolean;
}

export interface PlanDraftContext {
  todayDayKey: string;
  /** Minutes since local midnight for "now". */
  nowMinutes: number;
  /** The stored plan being edited; omitted for a brand-new plan. */
  original?: { dayKey: string; time?: string };
}

function minutesOfTime(time: string): number {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

/**
 * Returns the first blocking problem, or null. A plan whose date and time are
 * both unchanged is never blocked for being in the past, so an existing past
 * plan can still be edited (for example, to fix its goal or category).
 */
export function validatePlanDraft(values: PlanDraftValues, context: PlanDraftContext): PlanDraftError | null {
  const goal = values.goal.trim();
  if (goal.length === 0) return 'goal-required';
  if (Array.from(goal).length > PLAN_GOAL_MAX_LENGTH) return 'goal-too-long';
  if (!Number.isSafeInteger(values.durationMinutes) || values.durationMinutes < 1 || values.durationMinutes > 24 * 60) {
    return 'invalid-duration';
  }
  if (!isValidDayKey(values.dayKey)) return 'invalid-date';
  if (values.time !== null && !TIME_PATTERN.test(values.time)) return 'invalid-time';

  const original = context.original;
  const dateChanged = original?.dayKey !== values.dayKey;
  const timeChanged = (original?.time ?? null) !== values.time;
  if (!dateChanged && !timeChanged) return null;
  if (values.dayKey < context.todayDayKey) return 'past-date';
  if (values.time !== null && values.dayKey === context.todayDayKey && minutesOfTime(values.time) < context.nowMinutes) {
    return 'past-time';
  }
  return null;
}

export function modeDepthFromFocusStop(stop: PlanFocusStop): { mode: SessionMode; depth: 'Deep' | 'Shallow' } {
  if (stop === 'Shallow') return { mode: 'Light', depth: 'Shallow' };
  if (stop === 'Light') return { mode: 'Light', depth: 'Deep' };
  if (stop === 'Moderate') return { mode: 'Moderate', depth: 'Deep' };
  return { mode: 'Intense', depth: 'Deep' };
}

export function focusStopFromModeDepth(mode: SessionMode, depth: 'Deep' | 'Shallow'): PlanFocusStop {
  if (depth === 'Shallow') return 'Shallow';
  if (mode === 'Intense') return 'Deep';
  if (mode === 'Moderate') return 'Moderate';
  return 'Light';
}

/**
 * Every optional key is always present (undefined when cleared), so the same
 * object works for createPlannedRep and for editPlannedRep's patch semantics,
 * where an absent key would otherwise keep the stored value.
 */
export function buildPlannedRepFields(values: PlanDraftValues): Omit<PlannedRepInput, 'id'> {
  const { mode, depth } = modeDepthFromFocusStop(values.stop);
  const time = values.time ?? undefined;
  const category = values.category?.trim();
  return {
    dayKey: values.dayKey,
    time,
    goal: values.goal.trim(),
    durationMinutes: values.durationMinutes,
    mode,
    depth,
    category: category ? category : undefined,
    predictedEscapeRoute: values.predictedEscapeRoute ?? undefined,
    // A reminder only exists for a plan that has a start time.
    reminderEnabled: time !== undefined ? values.reminderEnabled : undefined,
  };
}

/** 12-hour clock label for a stored HH:mm start time. */
export function formatPlanTime(time: string): string {
  const [hour, minute] = time.split(':').map(Number);
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Focus label shown on a plan row, using the same stop names the editor offers. */
export function formatPlanFocusLabel(mode: SessionMode, depth: 'Deep' | 'Shallow'): string {
  return `Focus / ${focusStopFromModeDepth(mode, depth)}`;
}

/** Use the next full hour today, or the next minute in the last hour; other days default to 9:00. */
export function getDefaultPlanTime(dayKey: string, todayDayKey: string, nowMinutes: number): string {
  if (dayKey !== todayDayKey) return '09:00';
  const nextMinute = nowMinutes >= 23 * 60 ? Math.min(nowMinutes + 1, 24 * 60 - 1) : (Math.floor(nowMinutes / 60) + 1) * 60;
  return `${String(Math.floor(nextMinute / 60)).padStart(2, '0')}:${String(nextMinute % 60).padStart(2, '0')}`;
}

/** A date trigger at the start of the current minute has already passed. */
export function getPlanReminderTimingNotice(dayKey: string, time: string | null, todayDayKey: string, nowMinutes: number): string | null {
  if (!time || !TIME_PATTERN.test(time)) return null;
  if (dayKey < todayDayKey || (dayKey === todayDayKey && minutesOfTime(time) <= nowMinutes)) {
    return 'This time has passed, so the reminder will not fire. Choose a later date or time for a reminder.';
  }
  return null;
}

export function getPlanTiming(dayKey: string, todayDayKey: string): 'past' | 'today' | 'future' {
  if (dayKey < todayDayKey) return 'past';
  if (dayKey === todayDayKey) return 'today';
  return 'future';
}

export interface PlanStartSetup {
  goal: string;
  type: 'Focus';
  mode: SessionMode;
  depth: 'Deep' | 'Shallow';
  durationMinutes: number;
  category?: string;
  predictedEscapeRoute?: EscapeRoute;
  /** Recurring occurrences keep the template id the existing due check already reads. */
  scheduledRepId?: string;
  /** The exact dated occurrence this rep fulfils, never today's start date. */
  planReference: SessionPlanReference;
}

/**
 * The escape route to warn about during setup. One-off plans carry their own
 * prediction; recurring occurrences use the saved route on their template, so
 * starting a series rep is not silently less prepared than starting a one-off.
 */
export function getPlanStartEscapeRoute(entry: PlanCalendarEntry): EscapeRoute | undefined {
  if (entry.kind === 'recurring') return entry.scheduledRep?.escapeRoute ?? entry.plannedRep?.predictedEscapeRoute;
  return entry.plannedRep?.predictedEscapeRoute;
}

/** Prefills the normal Ritual and timer flow from one dated plan occurrence. */
export function getPlanStartSetup(entry: PlanCalendarEntry): PlanStartSetup {
  const predictedEscapeRoute = getPlanStartEscapeRoute(entry);
  return {
    goal: entry.goal.trim() || 'Focus rep',
    type: 'Focus',
    mode: entry.mode,
    depth: entry.depth,
    durationMinutes: entry.durationMinutes,
    ...(entry.category ? { category: entry.category } : {}),
    ...(predictedEscapeRoute ? { predictedEscapeRoute } : {}),
    ...(entry.kind === 'recurring' ? { scheduledRepId: entry.planReference.sourceId } : {}),
    planReference: entry.planReference,
  };
}

function planModeLabel(mode: SessionMode, depth: 'Deep' | 'Shallow'): string {
  if (depth === 'Shallow') return 'Shallow';
  if (mode === 'Intense') return 'Deep Work';
  return mode;
}

/** Same wording family as the recurring reminder, so both kinds of rep read alike. */
export function getPlanReminderContent(
  rep: Pick<PlannedRep, 'goal' | 'durationMinutes' | 'mode' | 'depth'>,
): { title: string; body: string } {
  const base = `${rep.durationMinutes}-min ${planModeLabel(rep.mode, rep.depth)} rep`;
  const name = rep.goal.trim();
  return {
    title: name ? `${name}: ${base}` : base,
    body: `Your ${base} starts now. Return before the escape route wins.`,
  };
}

/**
 * Locks every Plan Rep control while a save is in flight. Each control reads the same answer, so the
 * decision lives in one place. An edit made after the Save snapshot would otherwise be discarded when
 * the editor closes on that save's success.
 */
export type PlanEditorControl =
  | 'goal' | 'date' | 'time' | 'duration' | 'intensity' | 'depth' | 'category'
  | 'route' | 'reminder' | 'cancel' | 'manageCategories' | 'remove' | 'save';

export function getPlanEditorLocks(saving: boolean): Record<PlanEditorControl, boolean> {
  return {
    goal: saving,
    date: saving,
    time: saving,
    duration: saving,
    intensity: saving,
    depth: saving,
    category: saving,
    route: saving,
    reminder: saving,
    cancel: saving,
    manageCategories: saving,
    remove: saving,
    save: saving,
  };
}

/**
 * Completes a Plan Rep save for the draft it was started from. The editor closes only while that same
 * draft is still open and the operation is still current. Anything else reports "not saved", so a Save
 * that outlives its draft can never close or overwrite a newer one.
 */
export async function completePlanEditorSave({
  save,
  isSameDraftOpen,
  isOperationCurrent,
  onSaved,
}: {
  save: () => Promise<boolean>;
  isSameDraftOpen: () => boolean;
  isOperationCurrent: () => boolean;
  onSaved: () => void;
}): Promise<boolean> {
  const saved = await save();
  if (!saved || !isOperationCurrent() || !isSameDraftOpen()) return false;
  onSaved();
  return true;
}
