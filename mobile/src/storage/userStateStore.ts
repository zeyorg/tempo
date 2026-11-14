import { UserState } from '../shared/types';
import { isValidDayKey } from '../shared/lib/calendar';
import { isAccountDeletionOperationId } from '../shared/lib/accountDeletionOperation';
import { isValidPlannedRep, isValidSessionPlanReference } from '../shared/lib/plannedReps';
import { createLegacyBackupStore, LEGACY_BACKUP_KEY, listLegacyCopies } from './legacyBackupStore';
import type { LegacyBackup } from './legacyBackupStore';
import { listPreservedKeys, savePreservedCopy } from './preservedCopies';

export const USER_STATE_KEY = 'tempo_user_state';
export const USER_STATE_QUARANTINE_KEY = 'tempo_user_state_quarantine';
export const USER_STATE_ARCHIVE_KEY = 'tempo_user_state_archive';
export const ACCOUNT_RESET_PENDING_KEY = 'tempo_account_reset_pending';
export const LOCAL_RECOVERY_PENDING_KEY = 'tempo_local_recovery_pending';

export class UnconfirmedLocalRecoveryError extends Error {
  readonly name = 'UnconfirmedLocalRecoveryError';
  constructor() {
    super('Local recovery is unconfirmed; keep all data and contact support.');
  }
}

/**
 * Errors that must not be retried or papered over: the app shows support
 * guidance and stops ordinary writes. Shared by the persistence barrier, the
 * active-rep notice and both rep write loops so a new terminal class is added once.
 */
export function isTerminalStorageError(error: unknown): boolean {
  return error instanceof UnconfirmedAccountDeletionError
    || error instanceof UnconfirmedLocalRecoveryError
    || error instanceof UserStateCacheConflictError;
}

/**
 * A source whose exact bytes are archived before recovery removes anything.
 * `ownerId` is the identity observed in the envelope at prepare time; `readable`
 * is false for bytes no envelope could be parsed from. Observations are only
 * trusted for deletion when they still match at commit time and, where the
 * caller supplied a `expectedOwnerId`, when they agree with that trusted value.
 * Unreadable bytes have no provable owner; they are removed only because an
 * exact, separately keyed archive of them was verified first.
 */
export interface RecoverySource {
  key: string;
  raw: string;
  readable: boolean;
  ownerId: string | null;
}

export interface RecoverySnapshot {
  marker: string;
  accountMarker: string | null;
  primary: RecoverySource | null;
  quarantine: RecoverySource[];
  archives: RecoverySource[];
  generation: number;
}

export interface PrepareRecoveryOptions {
  /**
   * Owner the caller is authorized to recover. A readable primary or quarantine
   * copy owned by anyone else aborts before the marker is written. Omit only
   * when no trusted owner is known; unknown provenance is never invented.
   */
  expectedOwnerId?: string | null;
}

// Records only what the serialized envelope proves. Malformed or future bytes are `readable: false`.
function observeSource(key: string, raw: string): RecoverySource {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || !('state' in parsed)) return { key, raw, readable: false, ownerId: null };
    const owner = parsed.ownerId;
    if (owner === null || owner === undefined) return { key, raw, readable: true, ownerId: null };
    if (typeof owner === 'string') return { key, raw, readable: true, ownerId: owner === 'legacy-unknown' ? null : owner };
  } catch {
    // Unreadable bytes are archived, never attributed.
  }
  return { key, raw, readable: false, ownerId: null };
}

function assertExpectedOwner(source: RecoverySource, expectedOwnerId: string | null): void {
  if (!source.readable) return;
  if (source.ownerId !== expectedOwnerId) throw new UnconfirmedLocalRecoveryError();
}

const STORAGE_VERSION = 2;
const RESET_MARKER_VERSION = 1;
export type CacheOwner = string | null | 'legacy-unknown';

interface PendingResetMarker {
  version: 1;
  status: 'pending';
  freshState: UserState;
  /** Set when the reset finishes an account deletion, which also removes the old-cache copy (F-058). */
  deletesAccount?: boolean;
  deletedOwnerId?: string;
  /** Binds this marker and every cleanup step to one deletion attempt. */
  operationId?: string;
  deletionConfirmed?: boolean;
}

interface CancelledResetMarker {
  version: 1;
  status: 'cancelled';
}

export interface LoadedUserState {
  state: UserState;
  ownerId: CacheOwner;
  /** True when this load completed a pending account reset started before a relaunch. */
  completedReset?: boolean;
}

// Reset completion is recovery metadata for the caller, not part of the saved
// state. Keep it non-enumerable so state comparisons and serialization do not
// treat it as a payload field.
function completedResetResult(state: UserState): LoadedUserState {
  const loaded: LoadedUserState = { state, ownerId: null };
  Object.defineProperty(loaded, 'completedReset', { value: true, enumerable: false });
  return loaded;
}

export type UnreadableUserStateReason = 'malformed-json' | 'unsupported-format';

type ValidationField =
  | 'version' | 'ownerId' | 'state'
  | 'state.sessions' | 'state.sessions.<item>' | 'state.sessions.planReference'
  | 'state.sessions.pauses' | 'state.sessions.pauses.<item>'
  | 'state.sessions.pauses.type' | 'state.sessions.pauses.startTime' | 'state.sessions.pauses.durationSeconds'
  | 'state.sessions.pauses.pausedAtElapsedSeconds' | 'state.sessions.pauses.returnedToFocusAtElapsedSeconds'
  | 'state.sessions.pauses.category' | 'state.sessions.pauses.note' | 'state.sessions.pauses.recalled' | 'state.sessions.pauses.reason'
  | 'state.sessions.parkedThoughts' | 'state.sessions.parkedThoughts.<item>'
  | 'state.sessions.parkedThoughts.text' | 'state.sessions.parkedThoughts.capturedAtSeconds'
  | 'state.onboardingComplete' | 'state.plannedReps' | 'state.plannedReps.<item>'
  | 'state.sessionTombstones' | 'state.sessionTombstones.<item>'
  | 'state.repCategories' | 'state.repCategories.<item>'
  | 'state.shutdownNotes' | 'state.shutdownNotes.<item>'
  | 'state.activeChallenges' | 'state.activeChallenges.<item>'
  | 'state.completedChallenges' | 'state.completedChallenges.<item>'
  | 'state.tomorrowsTask' | 'state.tomorrowsTaskBeforeShutdown'
  | 'state.preferences'
  | 'state.preferences.soundEnabled' | 'state.preferences.hapticsEnabled'
  | 'state.preferences.notificationsEnabled' | 'state.preferences.notificationsAsked'
  | 'state.preferences.idleReminderEnabled' | 'state.preferences.leaveMirrorEnabled'
  | 'state.preferences.pushPermissionAsked' | 'state.preferences.notificationsDeferred'
  | 'state.preferences.hasCompletedWarmup' | 'state.preferences.hasFirstRealReturn'
  | 'state.preferences.achievementHistoryBackfilled' | 'state.preferences.hasSeenOvertimeReassurance'
  | 'state.preferences.hasSeenRingCoachmark' | 'state.preferences.ratingPrompted'
  | 'state.preferences.defaultEscapeRoute' | 'state.preferences.customDefaultEscapeRoute'
  | 'state.preferences.onboardingPaywallChoice' | 'state.preferences.trainingTime'
  | 'state.preferences.focusGoal' | 'state.preferences.focusArchetype'
  | 'state.preferences.ratingPromptedVersion' | 'state.preferences.seenLadderLevel'
  | 'state.preferences.trainingFrequency' | 'state.preferences.ratingPromptedAt'
  | 'state.preferences.defaultEscapeRoutes' | 'state.preferences.defaultEscapeRoutes.<item>'
  | 'state.preferences.customReflectionTags' | 'state.preferences.customReflectionTags.<item>'
  | 'state.preferences.urgeCategories' | 'state.preferences.urgeCategories.<item>'
  | 'state.preferences.customDurations' | 'state.preferences.customDurations.<item>'
  | 'state.preferences.trainingDays' | 'state.preferences.trainingDays.<item>'
  | 'state.preferences.scheduledReps' | 'state.preferences.scheduledReps.<item>'
  | 'state.preferences.scheduledReps.id' | 'state.preferences.scheduledReps.hour'
  | 'state.preferences.scheduledReps.minute' | 'state.preferences.scheduledReps.daysOfWeek'
  | 'state.preferences.scheduledReps.daysOfWeek.<item>' | 'state.preferences.scheduledReps.durationMinutes'
  | 'state.preferences.scheduledReps.enabled' | 'state.preferences.scheduledReps.mode'
  | 'state.preferences.scheduledReps.depth' | 'state.preferences.scheduledReps.category'
  | 'state.preferences.scheduledReps.label' | 'state.preferences.scheduledReps.escapeRoute'
  | 'state.preferences.scheduledReps.startsOnDayKey'
  | 'state.preferences.scheduledReps.weekdayStartsOn'
  | 'state.preferences.scheduledReps.weekdayStartsOn.<value>'
  | 'state.preferences.trainingFrequencyHistory' | 'state.preferences.trainingFrequencyHistory.<item>'
  | 'state.preferences.trainingFrequencyHistory.effectiveFromWeekStart'
  | 'state.preferences.trainingFrequencyHistory.targetDays'
  | 'state.preferences.achievementUnlockedAt' | 'state.preferences.achievementUnlockedAt.<value>'
  | 'state.preferences.customRitualItems' | 'state.preferences.customRitualItems.<item>'
  | 'state.preferences.customRitualItems.id' | 'state.preferences.customRitualItems.label'
  | 'state.preferences.customRitualItems.sub'
  | 'state.syncMetadata' | 'state.syncMetadata.tomorrowsTaskUpdatedAt'
  | 'state.syncMetadata.preferenceUpdatedAt' | 'state.syncMetadata.preferenceUpdatedAt.<value>';

type ValidationType = 'missing' | 'null' | 'boolean' | 'string' | 'number' | 'non-finite' | 'array' | 'object' | 'other' | 'unsupported';

interface ValidationDiagnostic {
  field: ValidationField;
  type: ValidationType;
}

type ValidationReporter = (diagnostic: ValidationDiagnostic) => void;

export class UnreadableUserStateError extends Error {
  readonly name = 'UnreadableUserStateError';

  constructor(
    readonly reason: UnreadableUserStateReason,
    readonly quarantineCopied = false,
    readonly diagnostic?: ValidationDiagnostic,
  ) {
    const message = reason === 'malformed-json'
      ? 'Saved local user state is malformed.'
      : 'Saved local user state uses an unsupported format.';
    super(diagnostic ? `${message} [field: ${diagnostic.field}; type: ${diagnostic.type}]` : message);
  }
}

class PendingResetLoadError extends UnreadableUserStateError {
  constructor(readonly cause: unknown) {
    super('unsupported-format');
    this.message = 'The pending local reset could not be completed.';
  }
}

class LocalStorageReadError extends UnreadableUserStateError {
  constructor(readonly cause: unknown) {
    super('unsupported-format');
    this.message = 'Local data could not be read.';
  }
}

export class UnconfirmedAccountDeletionError extends UnreadableUserStateError {
  constructor() {
    super('unsupported-format');
    this.message = 'Account deletion is pending or its local marker is unreadable.';
  }
}

// Reads only the owner field. Malformed bytes return null, so the existing replay path is unchanged.
function signedInOwnerOf(raw: string): string | null {
  try {
    const parsed = JSON.parse(raw) as { ownerId?: unknown } | null;
    const ownerId = parsed?.ownerId;
    return typeof ownerId === 'string' && ownerId !== '' && ownerId !== 'legacy-unknown' ? ownerId : null;
  } catch {
    return null;
  }
}

// A save detected that the primary cache changed under it. Terminal: the app must stop retrying and show support text.
export class UserStateCacheConflictError extends Error {
  readonly name = 'UserStateCacheConflictError';
}

export interface UserStateStorageBackend {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
}

export interface UserStateStoreOptions {
  /** Called after an old unowned cache was copied aside, before it is overwritten (F-058). */
  onLegacyBackupCreated?: (backup: LegacyBackup) => void;
  /**
   * Removes the active rep attributable to a confirmed deleted owner. It runs
   * inside the confirmed-deletion sequence, bound to the exact confirmed marker.
   * A missing, unreadable, unknown-owner or other-owner rep is preserved.
   */
  clearActiveRepForDeletion?: (ownerId: string, confirmedMarker: string) => Promise<void>;
  /**
   * Removes attributable secondary copies (for example the persisted analytics
   * identity and the Day 7 welcome owner) during the same confirmed-deletion
   * sequence. A failure leaves the confirmed marker for a restart retry.
   */
  clearSecondaryCopiesForDeletion?: (ownerId: string, confirmedMarker: string) => Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

type ValidationPrefix = 'state.preferences' | 'state.preferences.scheduledReps' | 'state.sessions.pauses' | 'state.syncMetadata';

function validationType(value: unknown): ValidationType {
  if (value === undefined) return 'missing';
  if (value === null) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? 'number' : 'non-finite';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'object') return 'object';
  if (typeof value === 'string') return 'string';
  if (typeof value === 'boolean') return 'boolean';
  return 'other';
}

function invalid(
  report: ValidationReporter | undefined,
  field: ValidationField,
  value: unknown,
  type = validationType(value),
): false {
  report?.({ field, type });
  return false;
}

function isOptionalFieldsValid(
  record: Record<string, unknown>,
  keys: readonly string[],
  isValid: (value: unknown) => boolean,
  prefix: ValidationPrefix,
  report?: ValidationReporter,
): boolean {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && !isValid(value)) {
      return invalid(report, `${prefix}.${key}` as ValidationField, value);
    }
  }
  return true;
}

function isNumberArray(
  value: unknown,
  field: ValidationField,
  itemField: ValidationField,
  report?: ValidationReporter,
): value is number[] {
  if (!Array.isArray(value)) return invalid(report, field, value);
  for (const item of value) {
    if (!isFiniteNumber(item)) return invalid(report, itemField, item);
  }
  return true;
}

function isStringArray(
  value: unknown,
  field: ValidationField,
  itemField: ValidationField,
  report?: ValidationReporter,
): boolean {
  if (!Array.isArray(value)) return invalid(report, field, value);
  for (const item of value) {
    if (typeof item !== 'string') return invalid(report, itemField, item);
  }
  return true;
}

function isNumberRecord(
  value: unknown,
  field: ValidationField,
  valueField: ValidationField,
  report?: ValidationReporter,
): boolean {
  if (!isRecord(value)) return invalid(report, field, value);
  for (const item of Object.values(value)) {
    if (!isFiniteNumber(item)) return invalid(report, valueField, item);
  }
  return true;
}

function isRecordArray(
  value: unknown,
  field: ValidationField,
  itemField: ValidationField,
  report?: ValidationReporter,
): value is Record<string, unknown>[] {
  if (!Array.isArray(value)) return invalid(report, field, value);
  for (const item of value) {
    if (!isRecord(item)) return invalid(report, itemField, item);
  }
  return true;
}

function isScheduledRep(value: unknown, report?: ValidationReporter): boolean {
  const prefix = 'state.preferences.scheduledReps';
  if (!isRecord(value)) return invalid(report, `${prefix}.<item>`, value);
  if (typeof value.id !== 'string') return invalid(report, `${prefix}.id`, value.id);
  if (!isFiniteNumber(value.hour) || !Number.isInteger(value.hour) || value.hour < 0 || value.hour > 23) {
    return invalid(report, `${prefix}.hour`, value.hour);
  }
  if (!isFiniteNumber(value.minute) || !Number.isInteger(value.minute) || value.minute < 0 || value.minute > 59) {
    return invalid(report, `${prefix}.minute`, value.minute);
  }
  if (!isNumberArray(value.daysOfWeek, `${prefix}.daysOfWeek`, `${prefix}.daysOfWeek.<item>`, report)) return false;
  for (const day of value.daysOfWeek) {
    if (!Number.isInteger(day) || day < 0 || day > 6) {
      return invalid(report, `${prefix}.daysOfWeek.<item>`, day);
    }
  }
  if (!isFiniteNumber(value.durationMinutes)) return invalid(report, `${prefix}.durationMinutes`, value.durationMinutes);
  if (typeof value.enabled !== 'boolean') return invalid(report, `${prefix}.enabled`, value.enabled);
  if (value.startsOnDayKey !== undefined && !isValidDayKey(value.startsOnDayKey)) {
    return invalid(report, `${prefix}.startsOnDayKey`, value.startsOnDayKey);
  }
  if (value.weekdayStartsOn !== undefined) {
    if (!isRecord(value.weekdayStartsOn)) return invalid(report, `${prefix}.weekdayStartsOn`, value.weekdayStartsOn);
    for (const [weekday, startDayKey] of Object.entries(value.weekdayStartsOn)) {
      if (!/^[0-6]$/.test(weekday)) {
        return invalid(report, `${prefix}.weekdayStartsOn` as ValidationField, weekday);
      }
      if (!isValidDayKey(startDayKey)) {
        return invalid(report, `${prefix}.weekdayStartsOn.<value>`, startDayKey);
      }
    }
  }
  return isOptionalFieldsValid(
    value,
    ['mode', 'depth', 'category', 'label', 'escapeRoute'],
    item => typeof item === 'string',
    prefix,
    report,
  );
}

export function isPauseBlock(value: unknown, report?: ValidationReporter): boolean {
  const prefix = 'state.sessions.pauses';
  if (!isRecord(value)) return invalid(report, `${prefix}.<item>`, value);
  if (value.type !== 'urge' && value.type !== 'valid' && value.type !== 'background') return invalid(report, `${prefix}.type`, value.type);
  if (!isFiniteNumber(value.startTime)) return invalid(report, `${prefix}.startTime`, value.startTime);
  if (!isFiniteNumber(value.durationSeconds)) return invalid(report, `${prefix}.durationSeconds`, value.durationSeconds);
  if (!isOptionalFieldsValid(
    value,
    ['pausedAtElapsedSeconds', 'returnedToFocusAtElapsedSeconds'],
    isFiniteNumber,
    prefix,
    report,
  )) return false;
  if (!isOptionalFieldsValid(value, ['category', 'note'], item => typeof item === 'string', prefix, report)) return false;
  if (value.reason !== undefined && value.reason !== null && value.reason !== 'distraction' && value.reason !== 'valid') {
    return invalid(report, `${prefix}.reason`, value.reason);
  }
  return isOptionalFieldsValid(value, ['recalled'], item => typeof item === 'boolean', prefix, report);
}

export function isParkedThought(value: unknown, report?: ValidationReporter): boolean {
  const prefix = 'state.sessions.parkedThoughts';
  if (!isRecord(value)) return invalid(report, `${prefix}.<item>`, value);
  if (typeof value.text !== 'string') return invalid(report, `${prefix}.text`, value.text);
  if (!isFiniteNumber(value.capturedAtSeconds)) return invalid(report, `${prefix}.capturedAtSeconds`, value.capturedAtSeconds);
  return true;
}

function isSessionRecord(value: unknown, report?: ValidationReporter): boolean {
  if (!isRecord(value)) return invalid(report, 'state.sessions.<item>', value);
  if (value.planReference !== undefined && !isValidSessionPlanReference(value.planReference)) {
    return invalid(report, 'state.sessions.planReference', value.planReference);
  }
  if (value.pauses !== undefined) {
    if (!Array.isArray(value.pauses)) return invalid(report, 'state.sessions.pauses', value.pauses);
    for (const pause of value.pauses) {
      if (!isPauseBlock(pause, report)) return false;
    }
  }
  if (value.parkedThoughts !== undefined) {
    if (!Array.isArray(value.parkedThoughts)) return invalid(report, 'state.sessions.parkedThoughts', value.parkedThoughts);
    for (const thought of value.parkedThoughts) {
      if (!isParkedThought(thought, report)) return false;
    }
  }
  return true;
}

function isUserPreferences(value: unknown, report?: ValidationReporter): boolean {
  if (!isRecord(value)) return invalid(report, 'state.preferences', value);

  const booleanKeys = [
    'soundEnabled', 'hapticsEnabled', 'notificationsEnabled', 'notificationsAsked', 'idleReminderEnabled',
    'leaveMirrorEnabled', 'pushPermissionAsked', 'notificationsDeferred', 'hasCompletedWarmup',
    'hasFirstRealReturn', 'achievementHistoryBackfilled', 'hasSeenOvertimeReassurance', 'hasSeenRingCoachmark',
    'ratingPrompted',
  ];
  const stringKeys = [
    'defaultEscapeRoute', 'customDefaultEscapeRoute', 'onboardingPaywallChoice', 'trainingTime', 'focusGoal',
    'focusArchetype', 'ratingPromptedVersion',
  ];
  const numberKeys = ['seenLadderLevel', 'trainingFrequency', 'ratingPromptedAt'];
  const prefix = 'state.preferences';
  if (!isOptionalFieldsValid(value, booleanKeys, item => typeof item === 'boolean', prefix, report) ||
      !isOptionalFieldsValid(value, stringKeys, item => typeof item === 'string', prefix, report) ||
      !isOptionalFieldsValid(value, numberKeys, isFiniteNumber, prefix, report)) return false;

  const stringArrayKeys = ['defaultEscapeRoutes', 'customReflectionTags', 'urgeCategories'];
  const numberArrayKeys = ['customDurations', 'trainingDays'];
  for (const key of stringArrayKeys) {
    const field = `${prefix}.${key}` as ValidationField;
    const itemField = `${field}.<item>` as ValidationField;
    if (value[key] !== undefined && !isStringArray(value[key], field, itemField, report)) return false;
  }
  for (const key of numberArrayKeys) {
    const field = `${prefix}.${key}` as ValidationField;
    const itemField = `${field}.<item>` as ValidationField;
    if (value[key] !== undefined && !isNumberArray(value[key], field, itemField, report)) return false;
  }

  if (value.scheduledReps !== undefined) {
    const field = `${prefix}.scheduledReps` as ValidationField;
    if (!Array.isArray(value.scheduledReps)) return invalid(report, field, value.scheduledReps);
    for (const rep of value.scheduledReps) {
      if (!isScheduledRep(rep, report)) return false;
    }
  }
  if (value.trainingFrequencyHistory !== undefined) {
    const field = `${prefix}.trainingFrequencyHistory` as ValidationField;
    const itemField = `${field}.<item>` as ValidationField;
    if (!isRecordArray(value.trainingFrequencyHistory, field, itemField, report)) return false;
    for (const entry of value.trainingFrequencyHistory) {
      if (!isFiniteNumber(entry.effectiveFromWeekStart)) {
        return invalid(report, `${field}.effectiveFromWeekStart` as ValidationField, entry.effectiveFromWeekStart);
      }
      if (!isFiniteNumber(entry.targetDays)) return invalid(report, `${field}.targetDays` as ValidationField, entry.targetDays);
    }
  }
  if (value.achievementUnlockedAt !== undefined && !isNumberRecord(
    value.achievementUnlockedAt,
    `${prefix}.achievementUnlockedAt`,
    `${prefix}.achievementUnlockedAt.<value>`,
    report,
  )) return false;
  if (value.customRitualItems !== undefined) {
    const field = `${prefix}.customRitualItems` as ValidationField;
    const itemField = `${field}.<item>` as ValidationField;
    if (!isRecordArray(value.customRitualItems, field, itemField, report)) return false;
    for (const item of value.customRitualItems) {
      if (typeof item.id !== 'string') return invalid(report, `${field}.id` as ValidationField, item.id);
      if (typeof item.label !== 'string') return invalid(report, `${field}.label` as ValidationField, item.label);
      if (item.sub !== undefined && typeof item.sub !== 'string') return invalid(report, `${field}.sub` as ValidationField, item.sub);
    }
  }

  return true;
}

function isSyncMetadata(value: unknown, report?: ValidationReporter): boolean {
  if (!isRecord(value)) return invalid(report, 'state.syncMetadata', value);
  if (!isOptionalFieldsValid(
    value,
    ['tomorrowsTaskUpdatedAt'],
    isFiniteNumber,
    'state.syncMetadata',
    report,
  )) return false;
  const preferenceUpdatedAt = value.preferenceUpdatedAt;
  return preferenceUpdatedAt === undefined || isNumberRecord(
    preferenceUpdatedAt,
    'state.syncMetadata.preferenceUpdatedAt',
    'state.syncMetadata.preferenceUpdatedAt.<value>',
    report,
  );
}

function isUserState(value: unknown, report?: ValidationReporter): value is UserState {
  if (!isRecord(value)) return invalid(report, 'state', value);
  if (!Array.isArray(value.sessions)) return invalid(report, 'state.sessions', value.sessions);
  for (const session of value.sessions) {
    if (!isSessionRecord(session, report)) return false;
  }
  if (value.plannedReps !== undefined) {
    if (!Array.isArray(value.plannedReps)) return invalid(report, 'state.plannedReps', value.plannedReps);
    const seen = new Set<string>();
    for (const plannedRep of value.plannedReps) {
      if (!isValidPlannedRep(plannedRep) || seen.has(plannedRep.id)) {
        return invalid(report, 'state.plannedReps.<item>', plannedRep);
      }
      seen.add(plannedRep.id);
    }
  }
  if (typeof value.onboardingComplete !== 'boolean') {
    return invalid(report, 'state.onboardingComplete', value.onboardingComplete);
  }

  const recordArrayKeys = [
    'sessionTombstones', 'repCategories', 'shutdownNotes', 'activeChallenges', 'completedChallenges',
  ] as const;
  for (const key of recordArrayKeys) {
    const field = `state.${key}` as ValidationField;
    const itemField = `${field}.<item>` as ValidationField;
    if (value[key] !== undefined && !isRecordArray(value[key], field, itemField, report)) return false;
  }

  const recordKeys = ['tomorrowsTask', 'tomorrowsTaskBeforeShutdown'] as const;
  for (const key of recordKeys) {
    if (value[key] !== undefined && !isRecord(value[key])) {
      return invalid(report, `state.${key}` as ValidationField, value[key]);
    }
  }
  if (value.preferences !== undefined && !isUserPreferences(value.preferences, report)) return false;

  const syncMetadata = value.syncMetadata;
  return syncMetadata === undefined || isSyncMetadata(syncMetadata, report);
}

interface NormalizedLegacyState {
  state: unknown;
  changed: boolean;
}

interface ParsedStoredState extends LoadedUserState {
  normalized: boolean;
}

// Only these legacy optional values use null as an absent marker.
function normalizeLegacyOptionalNulls(value: unknown): NormalizedLegacyState {
  if (!isRecord(value)) return { state: value, changed: false };
  const state: Record<string, unknown> = { ...value };
  let changed = false;

  if (isRecord(value.preferences) && value.preferences.trainingFrequency === null) {
    const preferences = { ...value.preferences };
    delete preferences.trainingFrequency;
    state.preferences = preferences;
    changed = true;
  }

  if (Array.isArray(value.sessions) && value.sessions.some(session =>
    isRecord(session) && Array.isArray(session.pauses) && session.pauses.some(pause =>
      isRecord(pause) && pause.returnedToFocusAtElapsedSeconds === null,
    ),
  )) {
    state.sessions = value.sessions.map(session => {
      if (!isRecord(session) || !Array.isArray(session.pauses)) return session;
      return {
        ...session,
        pauses: session.pauses.map(pause => {
          if (!isRecord(pause) || pause.returnedToFocusAtElapsedSeconds !== null) return pause;
          const normalizedPause = { ...pause };
          delete normalizedPause.returnedToFocusAtElapsedSeconds;
          return normalizedPause;
        }),
      };
    });
    changed = true;
  }

  return { state: changed ? state : value, changed };
}

function parseOwner(value: unknown): CacheOwner | undefined {
  return value === null || value === 'legacy-unknown' || typeof value === 'string'
    ? value
    : undefined;
}

function parseStoredState(saved: string): ParsedStoredState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(saved) as unknown;
  } catch {
    throw new UnreadableUserStateError('malformed-json');
  }

  if (isRecord(parsed) && parsed.version === STORAGE_VERSION) {
    const normalized = normalizeLegacyOptionalNulls(parsed.state);
    const state = normalized.state;
    let diagnostic: ValidationDiagnostic | undefined;
    const report: ValidationReporter = failure => { diagnostic ??= failure; };
    if (!isUserState(state, report)) throw new UnreadableUserStateError('unsupported-format', false, diagnostic);
    const ownerId = parseOwner(parsed.ownerId);
    if (ownerId === undefined) {
      throw new UnreadableUserStateError('unsupported-format', false, {
        field: 'ownerId',
        type: validationType(parsed.ownerId),
      });
    }
    return { state, ownerId, normalized: normalized.changed };
  }
  if (isRecord(parsed) && parsed.version === 1) {
    const normalized = normalizeLegacyOptionalNulls(parsed.state);
    const state = normalized.state;
    let diagnostic: ValidationDiagnostic | undefined;
    const report: ValidationReporter = failure => { diagnostic ??= failure; };
    if (!isUserState(state, report)) throw new UnreadableUserStateError('unsupported-format', false, diagnostic);
    const hasOwner = Object.prototype.hasOwnProperty.call(parsed, 'ownerId');
    const ownerId = hasOwner ? parseOwner(parsed.ownerId) : 'legacy-unknown';
    if (ownerId === undefined) {
      throw new UnreadableUserStateError('unsupported-format', false, {
        field: 'ownerId',
        type: validationType(parsed.ownerId),
      });
    }
    return { state, ownerId, normalized: normalized.changed };
  }
  // Pre-envelope builds also cannot prove that a cache was never account-linked.
  const hasEnvelopeMarker = isRecord(parsed) &&
    ['version', 'state', 'ownerId'].some(key => Object.prototype.hasOwnProperty.call(parsed, key));
  if (!hasEnvelopeMarker) {
    const normalized = normalizeLegacyOptionalNulls(parsed);
    const state = normalized.state;
    let diagnostic: ValidationDiagnostic | undefined;
    const report: ValidationReporter = failure => { diagnostic ??= failure; };
    if (isUserState(state, report)) return { state, ownerId: 'legacy-unknown', normalized: normalized.changed };
    throw new UnreadableUserStateError('unsupported-format', false, diagnostic);
  }

  if (isRecord(parsed)) {
    if (Object.prototype.hasOwnProperty.call(parsed, 'version')) {
      const type = validationType(parsed.version);
      throw new UnreadableUserStateError('unsupported-format', false, {
        field: 'version',
        type: typeof parsed.version === 'number' && Number.isFinite(parsed.version) ? 'unsupported' : type,
      });
    }
    if (Object.prototype.hasOwnProperty.call(parsed, 'ownerId')) {
      const ownerId = parsed.ownerId;
      const type = parseOwner(ownerId) === undefined ? validationType(ownerId) : 'unsupported';
      throw new UnreadableUserStateError('unsupported-format', false, { field: 'ownerId', type });
    }
    if (Object.prototype.hasOwnProperty.call(parsed, 'state')) {
      throw new UnreadableUserStateError('unsupported-format', false, {
        field: 'state',
        type: validationType(parsed.state),
      });
    }
  }
  throw new UnreadableUserStateError('unsupported-format', false, { field: 'version', type: 'missing' });
}

// Match AppRoot's empty state, with a fixed allowlist covering every UserState key.
const DIAGNOSTIC_BASELINE: UserState = { sessions: [], shutdownNotes: [], onboardingComplete: false };
const DIAGNOSTIC_FIELDS: Record<keyof UserState, true> = {
  sessions: true, sessionTombstones: true, plannedReps: true, sessionHistoryResetAt: true,
  repCategories: true, onboardingComplete: true, lastShutdownDate: true, shutdownNotes: true,
  preferences: true, tomorrowsTask: true, tomorrowsTaskBeforeShutdown: true,
  shutdownUndoOnThisPhone: true, activeChallenges: true, completedChallenges: true, syncMetadata: true,
};

type DiagnosticJsonType = 'string' | 'number' | 'boolean' | 'null' | 'array' | 'object' | 'undefined';
type DiagnosticEntry = { index: number; knownType?: boolean } & Record<string, DiagnosticJsonType | number | boolean | undefined>;
type DiagnosticCollection = { type: DiagnosticJsonType; failingEntryCount?: number; failingEntries?: DiagnosticEntry[] };
type DiagnosticSession = { index: number; type: DiagnosticJsonType; pauses?: DiagnosticCollection; parkedThoughts?: DiagnosticCollection };

function diagnosticType(value: unknown): DiagnosticJsonType {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  switch (typeof value) {
    case 'string': return 'string';
    case 'number': return 'number';
    case 'boolean': return 'boolean';
    case 'object': return 'object';
    default: return 'undefined';
  }
}

function diagnosticCollection(value: unknown, keys: readonly string[], valid: (entry: unknown) => boolean, pause: boolean): DiagnosticCollection {
  const result: DiagnosticCollection = { type: diagnosticType(value) };
  if (!Array.isArray(value)) return result;
  const failingEntries: DiagnosticEntry[] = [];
  let failingEntryCount = 0;
  value.forEach((entry: unknown, index: number) => {
    if (valid(entry)) return;
    failingEntryCount++;
    if (failingEntries.length >= 5) return;
    const description: DiagnosticEntry = { index };
    if (isRecord(entry)) {
      for (const key of keys) {
        if (!Object.prototype.hasOwnProperty.call(entry, key)) continue;
        description[key] = diagnosticType(entry[key]);
        if (pause && key === 'type') description.knownType = entry[key] === 'urge' || entry[key] === 'valid' || entry[key] === 'background';
      }
    }
    failingEntries.push(description);
  });
  result.failingEntryCount = failingEntryCount;
  result.failingEntries = failingEntries;
  return result;
}

function diagnosticSession(session: unknown, index: number): DiagnosticSession {
  const result: DiagnosticSession = { index, type: diagnosticType(session) };
  if (!isRecord(session)) return result;
  if (Object.prototype.hasOwnProperty.call(session, 'pauses')) {
    result.pauses = diagnosticCollection(session.pauses, ['type', 'startTime', 'durationSeconds', 'pausedAtElapsedSeconds', 'returnedToFocusAtElapsedSeconds', 'category', 'note', 'recalled'], isPauseBlock, true);
  }
  if (Object.prototype.hasOwnProperty.call(session, 'parkedThoughts')) {
    result.parkedThoughts = diagnosticCollection(session.parkedThoughts, ['text', 'capturedAtSeconds'], isParkedThought, false);
  }
  return result;
}

// Temporary developer diagnostic. Invalid pause types are restricted to short lowercase labels.
export async function diagnoseUserState(backend: Pick<UserStateStorageBackend, 'getItem'>) {
  const [primary, quarantine, marker] = await Promise.all([
    backend.getItem(USER_STATE_KEY), backend.getItem(USER_STATE_QUARANTINE_KEY), backend.getItem(ACCOUNT_RESET_PENDING_KEY),
  ]);
  const failures: string[] = [];
  const failedFields: string[] = [];
  let unknownTopLevelKeys = 0;
  let failedSession: DiagnosticSession | null = null;
  let invalidPauses: { count: number; typeLabels: string[]; truncated: boolean } | undefined;
  const raw = primary ?? quarantine;
  if (raw !== null) {
    let parsed: unknown;
    try { parsed = JSON.parse(raw) as unknown; } catch { failures.push('malformed-json'); }
    if (parsed !== undefined) {
      try { parseStoredState(raw); } catch { failures.push('stored-state'); }
      const envelope = isRecord(parsed) && ('version' in parsed || 'state' in parsed);
      if (envelope && isRecord(parsed) && parsed.version !== 1 && parsed.version !== STORAGE_VERSION) failures.push('envelope.version');
      if (envelope && isRecord(parsed) && ((parsed.version === STORAGE_VERSION && parseOwner(parsed.ownerId) === undefined) || (parsed.version === 1 && 'ownerId' in parsed && parseOwner(parsed.ownerId) === undefined))) failures.push('envelope.ownerId');
      const value = envelope && isRecord(parsed) ? parsed.state : parsed;
      if (isRecord(value)) {
        unknownTopLevelKeys = Object.keys(value).filter(key => !Object.prototype.hasOwnProperty.call(DIAGNOSTIC_FIELDS, key)).length;
        for (const key of Object.keys(DIAGNOSTIC_FIELDS) as (keyof UserState)[]) {
          if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
          const saved = value[key];
          if (isUserState({ ...DIAGNOSTIC_BASELINE, [key]: saved })) continue;
          const index = Array.isArray(saved)
            ? saved.findIndex(item => !isUserState({ ...DIAGNOSTIC_BASELINE, [key]: [item] }))
            : -1;
          failedFields.push(index >= 0 ? key + '[' + index + ']' : key);
        }
        const sessions = value.sessions;
        if (Array.isArray(sessions)) {
          const summary = { count: 0, typeLabels: [] as string[], truncated: false };
          for (const session of sessions) {
            if (!isRecord(session) || !Array.isArray(session.pauses)) continue;
            for (const pause of session.pauses) {
              if (isPauseBlock(pause)) continue;
              summary.count++;
              const type = isRecord(pause) ? pause.type : undefined;
              if (type === 'urge' || type === 'valid') continue;
              const label = typeof type === 'string' && /^[a-z]{1,20}$/.exec(type)?.[0] === type ? type : 'redacted';
              if (summary.typeLabels.includes(label)) continue;
              if (summary.typeLabels.length < 5) summary.typeLabels.push(label);
              else summary.truncated = true;
            }
          }
          if (summary.count > 0) invalidPauses = summary;
        }
        const sessionField = failedFields.find(field => /^sessions\[\d+\]$/.test(field));
        if (sessionField && Array.isArray(sessions)) {
          const index = Number(sessionField.slice(9, -1));
          failedSession = diagnosticSession(sessions[index], index);
        }
        if (value.plannedReps !== undefined) {
          const ids = new Set<string>();
          if (!Array.isArray(value.plannedReps) || !value.plannedReps.every(item => {
            if (!isValidPlannedRep(item) || ids.has(item.id)) return false;
            ids.add(item.id);
            return true;
          })) failures.push('state.plannedReps');
        }
        if (Array.isArray(sessions) && sessions.some(item => isRecord(item) && item.planReference !== undefined && !isValidSessionPlanReference(item.planReference))) failures.push('state.sessions.planReference');
        const withoutPlans = { ...value, plannedReps: undefined, sessions: Array.isArray(sessions) ? sessions.map(item => isRecord(item) ? { ...item, planReference: undefined } : item) : sessions };
        if (!isUserState(withoutPlans)) failures.push('state.base');
      } else failures.push('state.base');
    }
  }
  return { primaryPresent: primary !== null, quarantinePresent: quarantine !== null, resetMarkerPresent: marker !== null, failures, failedFields, unknownTopLevelKeys, failedSession, ...(invalidPauses ? { invalidPauses } : {}) };
}

function parseResetMarker(saved: string): PendingResetMarker | CancelledResetMarker | null {
  try {
    const parsed = JSON.parse(saved) as unknown;
    if (!isRecord(parsed) || parsed.version !== RESET_MARKER_VERSION) return null;
    if (parsed.status === 'cancelled' && Object.keys(parsed).every(key => key === 'version' || key === 'status')) return { version: 1, status: 'cancelled' };
    if (parsed.status === 'pending' && isUserState(parsed.freshState)) {
      if ((parsed.deletesAccount !== undefined && typeof parsed.deletesAccount !== 'boolean') ||
          (parsed.deletionConfirmed !== undefined && typeof parsed.deletionConfirmed !== 'boolean') ||
          (parsed.deletedOwnerId !== undefined && (typeof parsed.deletedOwnerId !== 'string' || !parsed.deletedOwnerId)) ||
          (parsed.operationId !== undefined &&
            (typeof parsed.operationId !== 'string' || !isAccountDeletionOperationId(parsed.operationId))) ||
          (parsed.deletionConfirmed === true && (parsed.deletesAccount !== true || !parsed.deletedOwnerId))) return null;
      return {
        version: 1,
        status: 'pending',
        freshState: parsed.freshState,
        deletesAccount: parsed.deletesAccount === true,
        deletedOwnerId: typeof parsed.deletedOwnerId === 'string' && parsed.deletedOwnerId.length > 0 ? parsed.deletedOwnerId : undefined,
        operationId: typeof parsed.operationId === 'string' && isAccountDeletionOperationId(parsed.operationId) ? parsed.operationId : undefined,
        deletionConfirmed: parsed.deletionConfirmed === true,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function assertNoPendingDeletion(raw: string | null): void {
  const marker = raw === null ? null : parseResetMarker(raw);
  if ((raw !== null && marker === null) || (marker?.status === 'pending' && marker.deletesAccount)) {
    throw new UnconfirmedAccountDeletionError();
  }
}

export function createUserStateStore(backend: UserStateStorageBackend, options: UserStateStoreOptions = {}) {
  const legacyBackups = createLegacyBackupStore(backend);
  // shortcut: quarantine ownership and completeness cannot be proved; preserve it until verified provenance exists.
  let recoveryCleared = false;
  let unreadableStateError: UnreadableUserStateError | null = null;
  let normalizationFailureRaw: string | null = null;
  let cacheConflictError: Error | null = null;
  let pendingConflictCopy: string | null = null;
  let stateGeneration = 0;

  const refuseUnconfirmedRecovery = async (): Promise<void> => {
    if (await backend.getItem(LOCAL_RECOVERY_PENDING_KEY) !== null) throw new UnconfirmedLocalRecoveryError();
  };

  const failForExistingQuarantine = async (raw: string): Promise<never> => {
    let reason: UnreadableUserStateReason = 'unsupported-format';
    let diagnostic: ValidationDiagnostic | undefined;
    try {
      parseStoredState(raw);
    } catch (error) {
      if (error instanceof UnreadableUserStateError) {
        reason = error.reason;
        diagnostic = error.diagnostic;
      }
      else throw error;
    }
    normalizationFailureRaw = null;
    unreadableStateError = new UnreadableUserStateError(reason, true, diagnostic);
    throw unreadableStateError;
  };

  // Any quarantine copy blocks a fresh start, including one behind a missing lower index.
  const existingQuarantineRaw = async (): Promise<string | null> => {
    for (const key of await listPreservedKeys(backend, USER_STATE_QUARANTINE_KEY)) {
      const raw = await backend.getItem(key);
      if (raw !== null) return raw;
    }
    return null;
  };

  const quarantineUnreadableState = async (
    raw: string,
    reason: UnreadableUserStateReason,
    diagnostic?: ValidationDiagnostic,
  ): Promise<never> => {
    let quarantineCopied = false;
    try {
      const key = await savePreservedCopy(backend, USER_STATE_QUARANTINE_KEY, raw);
      quarantineCopied = await backend.getItem(key) === raw;
    } catch {
      // The original remains untouched in USER_STATE_KEY if copying is unavailable.
    }
    normalizationFailureRaw = null;
    unreadableStateError = new UnreadableUserStateError(reason, quarantineCopied, diagnostic);
    throw unreadableStateError;
  };

  const ensureNormalizationBackup = async (raw: string): Promise<void> => {
    try {
      const key = await savePreservedCopy(backend, USER_STATE_QUARANTINE_KEY, raw);
      if (await backend.getItem(key) !== raw) throw new Error('backup verification failed');
    } catch {
      normalizationFailureRaw = raw;
      unreadableStateError = new UnreadableUserStateError('unsupported-format');
      throw unreadableStateError;
    }
  };

  const parseSavedState = async (raw: string): Promise<LoadedUserState> => {
    let parsed: ParsedStoredState;
    try {
      parsed = parseStoredState(raw);
    } catch (error) {
      if (error instanceof UnreadableUserStateError) {
        return quarantineUnreadableState(raw, error.reason, error.diagnostic);
      }
      throw error;
    }
    if (parsed.normalized) await ensureNormalizationBackup(raw);
    return { state: parsed.state, ownerId: parsed.ownerId };
  };

  const checkUnconfirmedDeletion = (raw: string | null): void => {
    const marker = raw === null ? null : parseResetMarker(raw);
    if (marker?.status === 'pending' && marker.deletesAccount && !marker.deletionConfirmed) {
      throw new UnconfirmedAccountDeletionError();
    }
    if (raw !== null && marker === null) throw new UnconfirmedAccountDeletionError();
  };

  const checkDeletionOwner = async (marker: PendingResetMarker): Promise<void> => {
    if (!marker.deletedOwnerId) throw new UnconfirmedAccountDeletionError();
    const raw = await backend.getItem(USER_STATE_KEY);
    if (raw === null) throw new UnconfirmedAccountDeletionError();
    let saved: ParsedStoredState;
    try { saved = parseStoredState(raw); } catch { throw new UnconfirmedAccountDeletionError(); }
    if (saved.ownerId !== marker.deletedOwnerId) {
      throw new UnconfirmedAccountDeletionError();
    }
  };

  // Confirmed deletion removes only copies whose parsed envelope names the
  // deleted owner. Unreadable, unknown-owner and other-owner copies stay for
  // TEM-325 Option A (decision 4). Removal is idempotent so a restart can retry.
  const removeOwnedArchiveCopies = async (ownerId: string): Promise<void> => {
    for (const key of await listPreservedKeys(backend, USER_STATE_ARCHIVE_KEY)) {
      const raw = await backend.getItem(key);
      if (raw === null) continue;
      let parsed: ParsedStoredState;
      try { parsed = parseStoredState(raw); } catch { continue; }
      if (parsed.ownerId !== ownerId) continue;
      await backend.removeItem(key);
      if (await backend.getItem(key) !== null) throw new UnconfirmedAccountDeletionError();
    }
  };

  const runConfirmedDeletionCleanup = async (marker: PendingResetMarker, confirmedMarker: string): Promise<void> => {
    const deletedOwnerId = marker.deletedOwnerId;
    if (!deletedOwnerId) throw new UnconfirmedAccountDeletionError();
    if (options.clearActiveRepForDeletion) {
      await options.clearActiveRepForDeletion(deletedOwnerId, confirmedMarker);
    }
    await removeOwnedArchiveCopies(deletedOwnerId);
    if (options.clearSecondaryCopiesForDeletion) {
      await options.clearSecondaryCopiesForDeletion(deletedOwnerId, confirmedMarker);
    }
  };

  const preservePendingConflict = async (): Promise<void> => {
    if (pendingConflictCopy === null) return;
    try {
      const raw = pendingConflictCopy;
      const key = await savePreservedCopy(backend, USER_STATE_ARCHIVE_KEY, raw);
      if (await backend.getItem(key) !== raw) throw new Error('copy verification failed');
      pendingConflictCopy = null;
      cacheConflictError = new UserStateCacheConflictError('user-state cache changed during save');
    } catch {
      cacheConflictError = new UserStateCacheConflictError('user-state cache changed during save; pending copy could not be confirmed');
    }
  };

  // TEM-324: a cache owned by another account, or unowned guest data, is kept as a verified copy
  // before a signed-in save replaces it. Unreadable caches are left to the existing quarantine path.
  const keepSupersededOwnerCache = async (
    ownerId: string,
    previousRaw: string | null,
    previous: LoadedUserState | null,
    attemptedRaw: string,
  ): Promise<void> => {
    const raw = await backend.getItem(USER_STATE_KEY);
    if (raw !== previousRaw) {
      cacheConflictError = new UserStateCacheConflictError('user-state cache changed during save');
      pendingConflictCopy = attemptedRaw;
      await preservePendingConflict();
      if (raw !== null) await parseSavedState(raw);
      throw cacheConflictError;
    }
    if (raw === null || previous === null) return;
    if (previous.ownerId === 'legacy-unknown' || previous.ownerId === ownerId) return;
    const key = await savePreservedCopy(backend, USER_STATE_ARCHIVE_KEY, raw);
    if (await backend.getItem(key) !== raw) throw new Error('superseded cache verification failed');
  };

  // An interrupted sign-out can leave a reset marker behind. Keep the signed-in cache as a verified copy before the reset replaces it.
  const archiveSignedInCacheBeforeReset = async (): Promise<void> => {
    const raw = await backend.getItem(USER_STATE_KEY);
    if (raw === null || signedInOwnerOf(raw) === null) return;
    const key = await savePreservedCopy(backend, USER_STATE_ARCHIVE_KEY, raw);
    if (await backend.getItem(key) !== raw) throw new Error('reset archive verification failed');
  };

  const refusePendingDeletion = async (): Promise<void> => {
    await refuseUnconfirmedRecovery();
    const raw = await backend.getItem(ACCOUNT_RESET_PENDING_KEY);
    assertNoPendingDeletion(raw);
  };

  const assertMarkerUnchanged = async (expected: string | null): Promise<void> => {
    if (await backend.getItem(ACCOUNT_RESET_PENDING_KEY) !== expected) {
      throw new UnconfirmedAccountDeletionError();
    }
  };

  const save = async (state: UserState, ownerId: CacheOwner = null, expectedDeletionMarker?: string): Promise<void> => {
    stateGeneration++;
    await refuseUnconfirmedRecovery();
    if (cacheConflictError) {
      await preservePendingConflict();
      throw cacheConflictError;
    }
    if (expectedDeletionMarker) {
      const raw = await backend.getItem(ACCOUNT_RESET_PENDING_KEY);
      const marker = raw === null ? null : parseResetMarker(raw);
      if (raw !== expectedDeletionMarker || marker?.status !== 'pending' || !marker.deletesAccount || !marker.deletionConfirmed || !marker.deletedOwnerId) {
        throw new UnconfirmedAccountDeletionError();
      }
    } else {
      assertNoPendingDeletion(await backend.getItem(ACCOUNT_RESET_PENDING_KEY));
    }
    if (unreadableStateError) throw unreadableStateError;
    // F-058: an old cache with no recorded owner is not overwritten with another
    // owner's data until a copy of it is stored. If the copy fails, the save fails
    // and the old cache stays in place.
    const previousRaw = await backend.getItem(USER_STATE_KEY);
    const previous = previousRaw === null ? null : await parseSavedState(previousRaw);
    {
      if (previousRaw === null) {
        const quarantined = await existingQuarantineRaw();
        if (quarantined !== null && !recoveryCleared) return failForExistingQuarantine(quarantined);
      }
      if (ownerId !== 'legacy-unknown' && previous?.ownerId === 'legacy-unknown') {
        const backup = await legacyBackups.saveReplacedCache({
          legacy: previous.state,
          ownerId,
          account: state,
          savedAt: Date.now(),
        });
        const copies = await listLegacyCopies(backend, LEGACY_BACKUP_KEY);
        if (copies.some(copy => copy.key === LEGACY_BACKUP_KEY && copy.backup === null) ||
            !(await Promise.all(copies.map(async copy => copy.backup !== null && await backend.getItem(copy.key) === JSON.stringify(backup)))).some(Boolean)) {
          throw new Error('legacy backup is not accessible through the primary reader');
        }
        options.onLegacyBackupCreated?.(backup);
      }
    }
    const serialized = JSON.stringify({ version: STORAGE_VERSION, state, ownerId });
    if (ownerId !== null && ownerId !== 'legacy-unknown') {
      await keepSupersededOwnerCache(ownerId, previousRaw, previous, serialized);
    }
    await backend.setItem(USER_STATE_KEY, serialized);
    recoveryCleared = false;
  };

  return {
    refusePendingDeletion,
    /** Preserve the latest in-memory owner state, including edits since the last primary save. */
    async archiveSnapshot(state: UserState, ownerId: CacheOwner): Promise<void> {
      if (cacheConflictError) throw cacheConflictError;
      await refusePendingDeletion();
      if (unreadableStateError) throw unreadableStateError;
      const primary = await backend.getItem(USER_STATE_KEY);
      if (primary !== null) await parseSavedState(primary);
      else {
        const quarantined = await existingQuarantineRaw();
        if (quarantined !== null && !recoveryCleared) return failForExistingQuarantine(quarantined);
      }
      const raw = JSON.stringify({ version: STORAGE_VERSION, state, ownerId });
      // Never archive an invalid or mislabelled envelope as an apparently recoverable copy.
      const parsed = parseStoredState(raw);
      if (parsed.ownerId !== ownerId) throw new Error('Archive owner mismatch');
      const key = await savePreservedCopy(backend, USER_STATE_ARCHIVE_KEY, raw);
      if (await backend.getItem(key) !== raw) throw new Error('owner snapshot archive verification failed');
    },
    async listOwnedArchives(ownerId: string, isCurrent: () => boolean): Promise<{ key: string; state: UserState }[]> {
      if (!ownerId || ownerId === 'legacy-unknown' || !isCurrent()) throw new Error('Review account changed');
      const result: { key: string; state: UserState }[] = [];
      const keys = await listPreservedKeys(backend, USER_STATE_ARCHIVE_KEY);
      for (const key of keys) {
        if (!isCurrent()) throw new Error('Review account changed');
        const raw = await backend.getItem(key);
        if (!isCurrent()) throw new Error('Review account changed');
        if (raw === null) continue;
        try {
          const parsed = parseStoredState(raw);
          if (parsed.ownerId === ownerId) result.push({ key, state: parsed.state });
        } catch (error) {
          if (!(error instanceof UnreadableUserStateError)) throw error;
        }
      }
      if (!isCurrent()) throw new Error('Review account changed');
      return result;
    },
    async load(): Promise<LoadedUserState | null> {
      // A failed marker read lands on the unreadable boundary like the other launch reads.
      await refuseUnconfirmedRecovery().catch(error => {
        if (error instanceof UnconfirmedLocalRecoveryError) throw error;
        throw new LocalStorageReadError(error);
      });
      let resetPending: string | null;
      try {
        resetPending = await backend.getItem(ACCOUNT_RESET_PENDING_KEY);
      } catch (error) {
        throw new LocalStorageReadError(error);
      }
      if (resetPending !== null) checkUnconfirmedDeletion(resetPending);
      if (unreadableStateError) {
        const failedError = unreadableStateError;
        const marker = resetPending === null ? null : parseResetMarker(resetPending);
        if (marker?.status === 'pending' && marker.deletesAccount) throw new UnconfirmedAccountDeletionError();
        const failedRaw = normalizationFailureRaw;
        if (failedRaw === null) throw failedError;
        const primary = await backend.getItem(USER_STATE_KEY).catch(error => { throw new LocalStorageReadError(error); });
        if (primary !== failedRaw) throw failedError;
        const loaded = await parseSavedState(primary);
        const latestMarker = await backend.getItem(ACCOUNT_RESET_PENDING_KEY).catch(error => { throw new LocalStorageReadError(error); });
        if (latestMarker !== null) {
          checkUnconfirmedDeletion(latestMarker);
          const latest = parseResetMarker(latestMarker);
          if (latest?.status === 'pending' && latest.deletesAccount) throw new UnconfirmedAccountDeletionError();
        }
        const latestPrimary = await backend.getItem(USER_STATE_KEY).catch(error => { throw new LocalStorageReadError(error); });
        if (latestMarker !== resetPending || latestPrimary !== failedRaw ||
            unreadableStateError !== failedError || normalizationFailureRaw !== failedRaw) throw unreadableStateError ?? failedError;
        unreadableStateError = null;
        normalizationFailureRaw = null;
        if (resetPending === null) return loaded;
      }
      if (resetPending !== null) {
        const marker = parseResetMarker(resetPending);
        if (marker?.status === 'cancelled') {
          try {
            await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
          } catch {
            // Safe to retain: the marker still says cancelled on the next load.
          }
        } else if (marker?.status === 'pending') {
          try {
            // Partial cleanup recovery: a crash after the fresh-state write but
            // before the marker removal leaves a confirmed marker over an
            // already-fresh primary. Finish the idempotent owner-bound cleanup
            // (rep and attributable archives) instead of locking the device.
            if (marker.deletesAccount && marker.deletionConfirmed && marker.deletedOwnerId) {
              const primaryRaw = await backend.getItem(USER_STATE_KEY);
              let primaryState: ParsedStoredState | null = null;
              try { primaryState = primaryRaw === null ? null : parseStoredState(primaryRaw); } catch { primaryState = null; }
              if (primaryState?.ownerId === null
                && JSON.stringify(primaryState.state) === JSON.stringify(marker.freshState)) {
                await runConfirmedDeletionCleanup(marker, resetPending);
                await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
                return completedResetResult(marker.freshState);
              }
            }
            if (marker.deletesAccount) await checkDeletionOwner(marker);
            else await archiveSignedInCacheBeforeReset();
            // A confirmed deletion finishes its owner-bound cleanup before the
            // fresh state replaces the primary. A failed step leaves the marker
            // in place, so the next load retries the same confirmed operation.
            if (marker.deletesAccount && marker.deletionConfirmed && marker.deletedOwnerId) {
              await runConfirmedDeletionCleanup(marker, resetPending);
            }
            await save(marker.freshState, null, marker.deletesAccount ? resetPending : undefined);
            if (marker.deletesAccount && marker.deletionConfirmed && marker.deletedOwnerId) {
              await assertMarkerUnchanged(resetPending);
            }
            // The legacy copy's ownerId identifies the sign-in, not the copied data's owner.
            await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
          } catch (error) {
            if (marker.deletesAccount) throw new UnconfirmedAccountDeletionError();
            if (error instanceof UnreadableUserStateError) throw error;
            throw new PendingResetLoadError(error);
          }
          return completedResetResult(marker.freshState);
        } else {
          throw new UnconfirmedAccountDeletionError();
        }
      }
      const saved = await backend.getItem(USER_STATE_KEY).catch(error => { throw new LocalStorageReadError(error); });
      if (saved !== null) {
        recoveryCleared = false;
        return parseSavedState(saved);
      }
      const quarantined = await existingQuarantineRaw().catch(error => { throw new LocalStorageReadError(error); });
      if (quarantined !== null && !recoveryCleared) return failForExistingQuarantine(quarantined);
      return null;
    },
    save: (state: UserState, ownerId: CacheOwner = null) => save(state, ownerId),
    async prepareAccountReset(freshState: UserState, resetOptions: { deletesAccount?: boolean; deletedOwnerId?: string; operationId?: string } = {}): Promise<void> {
      stateGeneration++;
      if (cacheConflictError) throw cacheConflictError;
      await refusePendingDeletion();
      const existingRaw = await backend.getItem(ACCOUNT_RESET_PENDING_KEY);
      const existing = existingRaw === null ? null : parseResetMarker(existingRaw);
      if (existing?.status === 'pending' && existing.deletesAccount) {
        throw new UnconfirmedAccountDeletionError();
      }
      const deletesAccount = resetOptions.deletesAccount === true;
      // An unbound deletion marker could never be safely completed or cancelled.
      if (deletesAccount && (
        !resetOptions.deletedOwnerId ||
        !resetOptions.operationId ||
        !isAccountDeletionOperationId(resetOptions.operationId)
      )) {
        throw new UnconfirmedAccountDeletionError();
      }
      const marker = JSON.stringify({
        version: RESET_MARKER_VERSION,
        status: 'pending',
        freshState,
        deletesAccount,
        deletedOwnerId: resetOptions.deletedOwnerId,
        ...(deletesAccount ? { operationId: resetOptions.operationId } : {}),
      } satisfies PendingResetMarker);
      await backend.setItem(ACCOUNT_RESET_PENDING_KEY, marker);
    },
    async cancelAccountReset(operationId?: string): Promise<void> {
      stateGeneration++;
      await refuseUnconfirmedRecovery();
      const current = await backend.getItem(ACCOUNT_RESET_PENDING_KEY);
      const existing = current === null ? null : parseResetMarker(current);
      // Unreadable bytes are never overwritten by a cancel.
      if (current !== null && existing === null) throw new UnconfirmedAccountDeletionError();
      if (existing?.status === 'pending' && existing.deletesAccount) {
        // Only the operation that prepared the marker may cancel it, and a
        // confirmed deletion can never be downgraded to a failed one.
        if (existing.deletionConfirmed || !operationId || existing.operationId !== operationId) {
          throw new UnconfirmedAccountDeletionError();
        }
      }
      // Narrow the replacement window before a non-destructive overwrite. This
      // is check-then-write, not compare-and-swap; AsyncStorage has no CAS.
      await assertMarkerUnchanged(current);
      const cancelledMarker = JSON.stringify({
        version: RESET_MARKER_VERSION,
        status: 'cancelled',
      } satisfies CancelledResetMarker);
      try {
        await backend.setItem(ACCOUNT_RESET_PENDING_KEY, cancelledMarker);
      } catch (writeError) {
        // If overwrite is unavailable, direct removal is still a safe cancel,
        // but only for the exact marker this call read.
        try {
          if (await backend.getItem(ACCOUNT_RESET_PENDING_KEY) === current) {
            await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
            return;
          }
        } catch {
          throw writeError;
        }
        throw writeError;
      }
      try {
        // A replacement written after our cancel owns the key now; keep it.
        if (await backend.getItem(ACCOUNT_RESET_PENDING_KEY) !== cancelledMarker) return;
        await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
      } catch {
        // The durable cancelled state is sufficient; cleanup can retry later.
      }
    },
    /** Remove only this operation's still-pending marker, when a confirmed
     *  outcome cannot be applied to the local state because another owner is
     *  active. Never removes a confirmed or replacement operation. */
    async discardAccountDeletionMarker(operationId: string): Promise<void> {
      const raw = await backend.getItem(ACCOUNT_RESET_PENDING_KEY);
      if (raw === null) return;
      const marker = parseResetMarker(raw);
      if (marker?.status !== 'pending' || !marker.deletesAccount || marker.deletionConfirmed || marker.operationId !== operationId) return;
      if (await backend.getItem(ACCOUNT_RESET_PENDING_KEY) !== raw) return;
      await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
    },
    async completeAccountReset(freshState: UserState): Promise<void> {
      await refuseUnconfirmedRecovery();
      await save(freshState, null);
      await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
    },
    async completeAccountDeletion(freshState: UserState, operationId: string): Promise<void> {
      await refuseUnconfirmedRecovery();
      if (cacheConflictError) throw cacheConflictError;
      const rawMarker = await backend.getItem(ACCOUNT_RESET_PENDING_KEY);
      const marker = rawMarker === null ? null : parseResetMarker(rawMarker);
      if (marker?.status !== 'pending' || !marker.deletesAccount || !marker.deletedOwnerId
        || !operationId || marker.operationId !== operationId) {
        throw new UnconfirmedAccountDeletionError();
      }
      await checkDeletionOwner(marker);
      await assertMarkerUnchanged(rawMarker);
      const confirmedMarker = JSON.stringify({ ...marker, deletionConfirmed: true });
      await backend.setItem(ACCOUNT_RESET_PENDING_KEY, confirmedMarker);
      await assertMarkerUnchanged(confirmedMarker);
      await runConfirmedDeletionCleanup(marker, confirmedMarker);
      await save(freshState, null, confirmedMarker);
      await assertMarkerUnchanged(confirmedMarker);
      // The legacy copy's ownerId identifies the sign-in, not the copied data's owner.
      await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
    },
    async prepareRecovery(options: PrepareRecoveryOptions = {}): Promise<RecoverySnapshot> {
      if (cacheConflictError) throw cacheConflictError;
      await refuseUnconfirmedRecovery();
      // Read the account marker once and snapshot exactly what the preflight asserted.
      // A separate read after the assertion let a marker appearing in that window be
      // adopted and later deleted instead of aborting.
      const accountMarker = await backend.getItem(ACCOUNT_RESET_PENDING_KEY);
      assertNoPendingDeletion(accountMarker);
      const primaryRaw = await backend.getItem(USER_STATE_KEY);
      const primary = primaryRaw === null ? null : observeSource(USER_STATE_KEY, primaryRaw);
      // Trusted authority is checked before anything is written or archived.
      if (primary !== null && options.expectedOwnerId !== undefined) assertExpectedOwner(primary, options.expectedOwnerId);
      const quarantine: RecoverySnapshot['quarantine'] = [];
      const archive = async (source: RecoverySource): Promise<void> => {
        const key = await savePreservedCopy(backend, USER_STATE_ARCHIVE_KEY, source.raw);
        if (await backend.getItem(key) !== source.raw) throw new Error('archive verification failed');
      };
      if (primary !== null) await archive(primary);
      for (const key of await listPreservedKeys(backend, USER_STATE_QUARANTINE_KEY)) {
        const raw = await backend.getItem(key);
        if (raw === null) throw new Error('quarantine copy missing');
        const source = observeSource(key, raw);
        if (options.expectedOwnerId !== undefined) assertExpectedOwner(source, options.expectedOwnerId);
        await archive(source);
        quarantine.push(source);
      }
      if (await backend.getItem(USER_STATE_KEY) !== primaryRaw || await backend.getItem(ACCOUNT_RESET_PENDING_KEY) !== accountMarker) {
        throw new UnconfirmedLocalRecoveryError();
      }
      const archives: RecoverySnapshot['archives'] = [];
      for (const key of await listPreservedKeys(backend, USER_STATE_ARCHIVE_KEY)) {
        const raw = await backend.getItem(key);
        if (raw === null) throw new UnconfirmedLocalRecoveryError();
        archives.push(observeSource(key, raw));
      }
      // Durable marker makes a crash or ambiguous remove fail closed on next launch.
      const marker = JSON.stringify({ version: 1, token: `${Date.now()}:${Math.random()}` });
      await backend.setItem(LOCAL_RECOVERY_PENDING_KEY, marker);
      if (await backend.getItem(LOCAL_RECOVERY_PENDING_KEY) !== marker) throw new UnconfirmedLocalRecoveryError();
      return { marker, accountMarker, primary, quarantine, archives, generation: stateGeneration };
    },
    async finishRecovery(snapshot: RecoverySnapshot): Promise<void> {
      // Bytes are re-derived at commit time, not trusted from prepare. Cross-runtime
      // compare-and-delete is not available from AsyncStorage, so this sequence is
      // check-then-remove: a writer that bypasses this runtime can still land between
      // the final check and removeItem. Any mismatch leaves the durable marker on.
      const confirm = async (): Promise<void> => {
        if (stateGeneration !== snapshot.generation
          || await backend.getItem(LOCAL_RECOVERY_PENDING_KEY) !== snapshot.marker
          || await backend.getItem(ACCOUNT_RESET_PENDING_KEY) !== snapshot.accountMarker
          || await backend.getItem(USER_STATE_KEY) !== (snapshot.primary?.raw ?? null)) throw new UnconfirmedLocalRecoveryError();
        const quarantineKeys = await listPreservedKeys(backend, USER_STATE_QUARANTINE_KEY);
        const archiveKeys = await listPreservedKeys(backend, USER_STATE_ARCHIVE_KEY);
        if (quarantineKeys.join('\0') !== snapshot.quarantine.map(copy => copy.key).join('\0')
          || archiveKeys.join('\0') !== snapshot.archives.map(copy => copy.key).join('\0')) throw new UnconfirmedLocalRecoveryError();
        for (const copy of [...snapshot.quarantine, ...snapshot.archives]) {
          const current = await backend.getItem(copy.key);
          if (current !== copy.raw) throw new UnconfirmedLocalRecoveryError();
          // The recorded identity must still describe the bytes present at commit.
          if (copy.readable) {
            const observedNow = observeSource(copy.key, current);
            if (!observedNow.readable || observedNow.ownerId !== copy.ownerId) throw new UnconfirmedLocalRecoveryError();
          }
        }
      };
      await confirm();
      // Every disappearing source has a verified, separately keyed archive.
      // Recheck each source immediately before removal.
      for (const copy of snapshot.quarantine) {
        if (await backend.getItem(copy.key) !== copy.raw || await backend.getItem(LOCAL_RECOVERY_PENDING_KEY) !== snapshot.marker) throw new UnconfirmedLocalRecoveryError();
        await backend.removeItem(copy.key);
        if (await backend.getItem(copy.key) !== null) throw new UnconfirmedLocalRecoveryError();
      }
      if (await backend.getItem(USER_STATE_KEY) !== (snapshot.primary?.raw ?? null) || await backend.getItem(LOCAL_RECOVERY_PENDING_KEY) !== snapshot.marker) {
        throw new UnconfirmedLocalRecoveryError();
      }
      if (snapshot.primary !== null) {
        await backend.removeItem(USER_STATE_KEY);
        if (await backend.getItem(USER_STATE_KEY) !== null) throw new UnconfirmedLocalRecoveryError();
      }
      if (snapshot.accountMarker !== null) {
        if (await backend.getItem(ACCOUNT_RESET_PENDING_KEY) !== snapshot.accountMarker) throw new UnconfirmedLocalRecoveryError();
        await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
        if (await backend.getItem(ACCOUNT_RESET_PENDING_KEY) !== null) throw new UnconfirmedLocalRecoveryError();
      }
      await backend.removeItem(LOCAL_RECOVERY_PENDING_KEY);
      if (await backend.getItem(LOCAL_RECOVERY_PENDING_KEY) !== null) throw new UnconfirmedLocalRecoveryError();
      recoveryCleared = true;
      unreadableStateError = null;
      normalizationFailureRaw = null;
    },
    async clearForRecovery(clearRep?: (recoveryMarker: string) => Promise<void>, options: PrepareRecoveryOptions = {}): Promise<void> {
      const snapshot = await this.prepareRecovery(options);
      // The callback runs outside every queue; it may re-enter state or rep storage.
      if (clearRep) await clearRep(snapshot.marker);
      await this.finishRecovery(snapshot);
    },
  };
}
