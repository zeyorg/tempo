import type { EscapeRoute, PlannedRep, ScheduledRep, SessionData, SessionPlanReference } from '../types';
import { addCalendarDays, dayKeyToLocalNoonDate, formatLocalDayKey, isValidDayKey } from './calendar';
import { isCountableFocusRep } from './trainingMetrics';
import { nextSemanticEditTime } from './semanticEditClock';

const RECORD_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const SESSION_MODES = new Set(['Intense', 'Moderate', 'Light', 'Recovery']);
const DEPTHS = new Set(['Deep', 'Shallow']);
const ESCAPE_ROUTES = new Set<EscapeRoute>([
  'None', 'Phone', 'Short-form content', 'Email', 'Fatigue', 'Anxiety', 'Task switching', 'Other',
]);
const PLANNED_REP_KEYS = new Set([
  'id', 'dayKey', 'time', 'goal', 'durationMinutes', 'mode', 'depth', 'category',
  'predictedEscapeRoute', 'reminderEnabled', 'createdAt', 'updatedAt', 'deletedAt',
]);
const PLAN_REFERENCE_KEYS = new Set(['kind', 'sourceId', 'occurrenceDayKey']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function isDatabaseText(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  for (let index = 0; index < value.length; index += 1) {
    const codeUnit = value.charCodeAt(index);
    if (codeUnit === 0) return false;
    if (codeUnit >= 0xd800 && codeUnit <= 0xdbff) {
      const nextCodeUnit = value.charCodeAt(index + 1);
      if (!(nextCodeUnit >= 0xdc00 && nextCodeUnit <= 0xdfff)) return false;
      index += 1;
    } else if (codeUnit >= 0xdc00 && codeUnit <= 0xdfff) {
      return false;
    }
  }
  return true;
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: Set<string>): boolean {
  return Object.keys(value).every(key => allowed.has(key));
}

export function isValidSessionPlanReference(value: unknown): value is SessionPlanReference {
  return isRecord(value) &&
    hasOnlyKeys(value, PLAN_REFERENCE_KEYS) &&
    (value.kind === 'one-off' || value.kind === 'recurring') &&
    typeof value.sourceId === 'string' && RECORD_ID_PATTERN.test(value.sourceId) &&
    isValidDayKey(value.occurrenceDayKey);
}

/** Validate the exact record shape consumed by planning, storage, and sync. */
export function isValidPlannedRep(value: unknown): value is PlannedRep {
  if (!isRecord(value) || !hasOnlyKeys(value, PLANNED_REP_KEYS)) return false;
  if (typeof value.id !== 'string' || !RECORD_ID_PATTERN.test(value.id) || !isValidDayKey(value.dayKey)) return false;
  if (value.time !== undefined && (typeof value.time !== 'string' || !TIME_PATTERN.test(value.time))) return false;
  if (!isDatabaseText(value.goal) ||
      !Number.isSafeInteger(value.durationMinutes) ||
      (value.durationMinutes as number) < 1 || (value.durationMinutes as number) > 24 * 60 ||
      typeof value.mode !== 'string' || !SESSION_MODES.has(value.mode) ||
      typeof value.depth !== 'string' || !DEPTHS.has(value.depth)) return false;
  if (value.category !== undefined && !isDatabaseText(value.category)) return false;
  if (value.predictedEscapeRoute !== undefined &&
      (typeof value.predictedEscapeRoute !== 'string' || !ESCAPE_ROUTES.has(value.predictedEscapeRoute as EscapeRoute))) return false;
  if (value.reminderEnabled !== undefined && typeof value.reminderEnabled !== 'boolean') return false;
  if (!isNonNegativeSafeInteger(value.createdAt) || !isNonNegativeSafeInteger(value.updatedAt) ||
      value.updatedAt < value.createdAt) return false;
  if (value.deletedAt !== undefined &&
      (!isNonNegativeSafeInteger(value.deletedAt) || value.deletedAt < value.createdAt || value.deletedAt > value.updatedAt)) return false;
  return true;
}

export type PlannedRepInput = Omit<PlannedRep, 'createdAt' | 'updatedAt' | 'deletedAt'>;
export type PlannedRepEdit = Partial<Omit<PlannedRep, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>>;

export function createPlannedRep(input: PlannedRepInput, now: number = Date.now()): PlannedRep {
  const record = { ...input, createdAt: now, updatedAt: now };
  if (!isValidPlannedRep(record)) throw new TypeError('Invalid planned rep.');
  return record;
}

export function editPlannedRep(
  records: PlannedRep[],
  id: string,
  patch: PlannedRepEdit,
  updatedAt: number,
): PlannedRep[] {
  if (!isNonNegativeSafeInteger(updatedAt)) throw new TypeError('Invalid planned rep edit clock.');
  const index = records.findIndex(record => record.id === id && record.deletedAt === undefined);
  if (index < 0) return records;
  const current = records[index];
  if (current.updatedAt >= Number.MAX_SAFE_INTEGER) {
    throw new RangeError('Planned rep edit clock exceeds the safe integer range.');
  }
  const next = {
    ...current,
    ...patch,
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: Math.max(current.updatedAt + 1, updatedAt),
  };
  for (const key of ['time', 'category', 'predictedEscapeRoute', 'reminderEnabled'] as const) {
    if (next[key] === undefined) delete (next as unknown as Record<string, unknown>)[key];
  }
  if (!isValidPlannedRep(next)) throw new TypeError('Invalid planned rep edit.');
  const result = records.slice();
  result[index] = next;
  return result;
}

export function removePlannedRep(records: PlannedRep[], id: string, deletedAt: number): PlannedRep[] {
  if (!isNonNegativeSafeInteger(deletedAt)) throw new TypeError('Invalid planned rep deletion clock.');
  const index = records.findIndex(record => record.id === id);
  if (index < 0 || records[index].deletedAt !== undefined) return records;
  const current = records[index];
  const clock = Math.max(current.updatedAt, deletedAt);
  const tombstone: PlannedRep = { ...current, updatedAt: clock, deletedAt: clock };
  const result = records.slice();
  result[index] = tombstone;
  return result;
}

/**
 * Rewrites the category name on saved one-off plans after a category rename, mirroring
 * migrateScheduledRepCategoryNames. Each changed record advances its edit clock with the same rule
 * every edit uses, so the rename wins LWW sync on other devices. Tombstones and untouched records keep
 * their identity. Session category snapshots are history, so this helper never touches them.
 */
export function migratePlannedRepCategoryNames(
  records: PlannedRep[],
  renameMap: Map<string, string>,
  now: number = Date.now(),
): PlannedRep[] {
  if (renameMap.size === 0) return records;
  let changed = false;
  const migrated = records.map(record => {
    const renamed = record.category !== undefined ? renameMap.get(record.category) : undefined;
    if (record.deletedAt !== undefined || renamed === undefined) return record;
    changed = true;
    return { ...record, category: renamed, updatedAt: nextSemanticEditTime(record.updatedAt, now) };
  });
  return changed ? migrated : records;
}

function plannedRepTieKey(record: PlannedRep): string {
  return JSON.stringify([
    record.id,
    record.dayKey,
    record.time ?? null,
    record.goal,
    record.durationMinutes,
    record.mode,
    record.depth,
    record.category ?? null,
    record.predictedEscapeRoute ?? null,
    record.reminderEnabled ?? null,
    record.createdAt,
    record.updatedAt,
    record.deletedAt ?? null,
  ]);
}

function compareCodePointStrings(left: string, right: string): number {
  const leftPoints = Array.from(left, character => character.codePointAt(0) ?? 0);
  const rightPoints = Array.from(right, character => character.codePointAt(0) ?? 0);
  const sharedLength = Math.min(leftPoints.length, rightPoints.length);
  for (let index = 0; index < sharedLength; index += 1) {
    if (leftPoints[index] !== rightPoints[index]) return leftPoints[index] - rightPoints[index];
  }
  return leftPoints.length - rightPoints.length;
}

function newerPlannedRep(left: PlannedRep, right: PlannedRep): PlannedRep {
  if (left.updatedAt !== right.updatedAt) return left.updatedAt > right.updatedAt ? left : right;
  const leftDeleted = left.deletedAt !== undefined;
  const rightDeleted = right.deletedAt !== undefined;
  if (leftDeleted !== rightDeleted) return leftDeleted ? left : right;
  if (leftDeleted && rightDeleted && left.deletedAt !== right.deletedAt) {
    return (left.deletedAt ?? 0) > (right.deletedAt ?? 0) ? left : right;
  }
  return compareCodePointStrings(plannedRepTieKey(left), plannedRepTieKey(right)) >= 0 ? left : right;
}

/** Per-record semantic LWW. On equal edit clocks, a deletion always beats a live record. */
export function mergePlannedReps(local: PlannedRep[] = [], remote: PlannedRep[] = []): PlannedRep[] {
  const byId = new Map<string, PlannedRep>();
  for (const record of [...remote, ...local]) {
    const current = byId.get(record.id);
    byId.set(record.id, current ? newerPlannedRep(record, current) : record);
  }
  return Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
}

export function getActivePlannedReps(records: PlannedRep[] = []): PlannedRep[] {
  return records.filter(record => record.deletedAt === undefined);
}

export function sortPlannedRepsByTime<T extends { time?: string }>(records: T[]): T[] {
  return records
    .map((record, index) => ({ record, index }))
    .sort((left, right) => {
      if (left.record.time === undefined && right.record.time !== undefined) return 1;
      if (left.record.time !== undefined && right.record.time === undefined) return -1;
      if (left.record.time !== right.record.time) return (left.record.time ?? '').localeCompare(right.record.time ?? '');
      return left.index - right.index;
    })
    .map(({ record }) => record);
}

export interface DatedScheduledRepOccurrence {
  dayKey: string;
  time: string;
  planReference: SessionPlanReference;
  /** The original template is referenced without conversion or mutation. */
  scheduledRep: ScheduledRep;
}

/**
 * The earliest day a series may claim an occurrence. A series created by this
 * build stores `startsOnDayKey`; a legacy record has no safe historical source,
 * so it projects only from today rather than inventing past misses.
 */
export function getScheduledRepEffectiveStart(rep: ScheduledRep, todayDayKey: string): string {
  if (!isValidDayKey(todayDayKey)) throw new RangeError('Today must be a valid local day key.');
  return rep.startsOnDayKey ?? todayDayKey;
}

/** Expand enabled recurring templates over an inclusive local-calendar day range. */
export function expandScheduledRepOccurrences(
  scheduledReps: ScheduledRep[],
  fromDayKey: string,
  throughDayKey: string,
  todayDayKey: string,
): DatedScheduledRepOccurrence[] {
  if (!isValidDayKey(fromDayKey) || !isValidDayKey(throughDayKey) || !isValidDayKey(todayDayKey)) {
    throw new RangeError('Scheduled occurrence range must use valid local day keys.');
  }
  if (fromDayKey > throughDayKey) return [];
  const occurrences: DatedScheduledRepOccurrence[] = [];
  for (let dayKey = fromDayKey; dayKey <= throughDayKey; dayKey = addCalendarDays(dayKey, 1)) {
    const weekday = dayKeyToLocalNoonDate(dayKey).getDay();
    for (const scheduledRep of scheduledReps) {
      if (!scheduledRep.enabled || !scheduledRep.daysOfWeek.includes(weekday)) continue;
      if (dayKey < getScheduledRepEffectiveStart(scheduledRep, todayDayKey)) continue;
      occurrences.push({
        dayKey,
        time: `${String(scheduledRep.hour).padStart(2, '0')}:${String(scheduledRep.minute).padStart(2, '0')}`,
        planReference: { kind: 'recurring', sourceId: scheduledRep.id, occurrenceDayKey: dayKey },
        scheduledRep,
      });
    }
  }
  return occurrences;
}

function samePlanReference(left: SessionPlanReference, right: SessionPlanReference): boolean {
  return left.kind === right.kind &&
    left.sourceId === right.sourceId &&
    left.occurrenceDayKey === right.occurrenceDayKey;
}

function isEligibleCompletionSession(session: SessionData): boolean {
  return !session.isManual &&
    !session.recoveredFromStaleRep &&
    isCountableFocusRep(session);
}

function isLegacyRecurringSessionForReference(session: SessionData, reference: SessionPlanReference): boolean {
  if (reference.kind !== 'recurring' || session.scheduledRepId !== reference.sourceId || !Number.isFinite(session.startTime)) {
    return false;
  }
  try {
    return formatLocalDayKey(new Date(session.startTime)) === reference.occurrenceDayKey;
  } catch {
    return false;
  }
}

export function findSavedSessionForPlanReference(
  reference: SessionPlanReference,
  sessions: SessionData[],
): SessionData | null {
  if (!isValidSessionPlanReference(reference)) return null;
  return sessions.find(session => {
    if (!isEligibleCompletionSession(session)) return false;
    if (session.planReference !== undefined) return samePlanReference(session.planReference, reference);
    return isLegacyRecurringSessionForReference(session, reference);
  }) ?? null;
}

export interface PlannedOccurrenceCompletion {
  completed: boolean;
  sessionId: string | null;
}

/** Completion is derived from a saved, countable session linked to this exact dated occurrence. */
export function getPlanOccurrenceCompletion(
  reference: SessionPlanReference,
  sessions: SessionData[],
): PlannedOccurrenceCompletion {
  const session = findSavedSessionForPlanReference(reference, sessions);
  return { completed: session !== null, sessionId: session?.id ?? null };
}
