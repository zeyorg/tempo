import { UserState } from '../shared/types';
import { isValidPlannedRep, isValidSessionPlanReference } from '../shared/lib/plannedReps';
import { createLegacyBackupStore } from './legacyBackupStore';
import type { LegacyBackup } from './legacyBackupStore';

export const USER_STATE_KEY = 'tempo_user_state';
export const USER_STATE_QUARANTINE_KEY = 'tempo_user_state_quarantine';
export const ACCOUNT_RESET_PENDING_KEY = 'tempo_account_reset_pending';

const STORAGE_VERSION = 2;
const RESET_MARKER_VERSION = 1;
export type CacheOwner = string | null | 'legacy-unknown';

interface PendingResetMarker {
  version: 1;
  status: 'pending';
  freshState: UserState;
  /** Set when the reset finishes an account deletion, which also removes the old-cache copy (F-058). */
  deletesAccount?: boolean;
}

interface CancelledResetMarker {
  version: 1;
  status: 'cancelled';
}

export interface LoadedUserState {
  state: UserState;
  ownerId: CacheOwner;
}

export type UnreadableUserStateReason = 'malformed-json' | 'unsupported-format';

export class UnreadableUserStateError extends Error {
  readonly name = 'UnreadableUserStateError';

  constructor(
    readonly reason: UnreadableUserStateReason,
    readonly quarantineCopied = false,
  ) {
    super(reason === 'malformed-json'
      ? 'Saved local user state is malformed.'
      : 'Saved local user state uses an unsupported format.');
  }
}

export interface UserStateStorageBackend {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface UserStateStoreOptions {
  /** Called after an old unowned cache was copied aside, before it is overwritten (F-058). */
  onLegacyBackupCreated?: (backup: LegacyBackup) => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRecordArray(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value) && value.every(isRecord);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isOptionalFieldsValid(
  record: Record<string, unknown>,
  keys: string[],
  isValid: (value: unknown) => boolean,
): boolean {
  return keys.every(key => record[key] === undefined || isValid(record[key]));
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(isFiniteNumber);
}

function isStringArray(value: unknown): boolean {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function isNumberRecord(value: unknown): boolean {
  return isRecord(value) && Object.values(value).every(isFiniteNumber);
}

function isScheduledRep(value: unknown): boolean {
  return isRecord(value) &&
    typeof value.id === 'string' &&
    isFiniteNumber(value.hour) && Number.isInteger(value.hour) && value.hour >= 0 && value.hour <= 23 &&
    isFiniteNumber(value.minute) && Number.isInteger(value.minute) && value.minute >= 0 && value.minute <= 59 &&
    isNumberArray(value.daysOfWeek) &&
    value.daysOfWeek.every(day => Number.isInteger(day) && day >= 0 && day <= 6) &&
    isFiniteNumber(value.durationMinutes) &&
    typeof value.enabled === 'boolean' &&
    isOptionalFieldsValid(value, ['mode', 'depth', 'category', 'label', 'escapeRoute'], item => typeof item === 'string');
}

function isPauseBlock(value: unknown): boolean {
  return isRecord(value) &&
    (value.type === 'urge' || value.type === 'valid' || value.type === 'background') &&
    (value.reason === undefined || value.reason === null || value.reason === 'distraction' || value.reason === 'valid') &&
    isFiniteNumber(value.startTime) &&
    isFiniteNumber(value.durationSeconds) &&
    isOptionalFieldsValid(value, ['pausedAtElapsedSeconds', 'returnedToFocusAtElapsedSeconds'], isFiniteNumber) &&
    isOptionalFieldsValid(value, ['category', 'note'], item => typeof item === 'string') &&
    isOptionalFieldsValid(value, ['recalled'], item => typeof item === 'boolean');
}

function isParkedThought(value: unknown): boolean {
  return isRecord(value) &&
    typeof value.text === 'string' &&
    isFiniteNumber(value.capturedAtSeconds);
}

function isSessionRecord(value: unknown): value is Record<string, unknown> {
  return isRecord(value) &&
    (value.planReference === undefined || isValidSessionPlanReference(value.planReference)) &&
    (value.pauses === undefined || (Array.isArray(value.pauses) && value.pauses.every(isPauseBlock))) &&
    (value.parkedThoughts === undefined ||
      (Array.isArray(value.parkedThoughts) && value.parkedThoughts.every(isParkedThought)));
}

function isUserPreferences(value: unknown): boolean {
  if (!isRecord(value)) return false;

  const booleanKeys = [
    'soundEnabled', 'hapticsEnabled', 'notificationsEnabled', 'notificationsAsked', 'idleReminderEnabled',
    'leaveMirrorEnabled', 'pushPermissionAsked', 'notificationsDeferred', 'hasCompletedWarmup',
    'hasFirstRealReturn', 'achievementHistoryBackfilled', 'hasSeenOvertimeReassurance', 'hasSeenRingCoachmark',
    'ratingPrompted', 'morningReminderEnabled',
  ];
  const stringKeys = [
    'defaultEscapeRoute', 'customDefaultEscapeRoute', 'onboardingPaywallChoice', 'trainingTime', 'focusGoal',
    'focusArchetype', 'ratingPromptedVersion',
  ];
  const numberKeys = ['seenLadderLevel', 'trainingFrequency', 'ratingPromptedAt'];
  if (!isOptionalFieldsValid(value, booleanKeys, item => typeof item === 'boolean') ||
      !isOptionalFieldsValid(value, stringKeys, item => typeof item === 'string') ||
      !isOptionalFieldsValid(value, numberKeys, isFiniteNumber)) return false;

  const stringArrayKeys = ['defaultEscapeRoutes', 'customReflectionTags', 'urgeCategories'];
  const numberArrayKeys = ['customDurations', 'trainingDays'];
  if (!isOptionalFieldsValid(value, stringArrayKeys, isStringArray) ||
      !isOptionalFieldsValid(value, numberArrayKeys, isNumberArray)) return false;

  if (value.scheduledReps !== undefined &&
      (!Array.isArray(value.scheduledReps) || !value.scheduledReps.every(isScheduledRep))) return false;
  if (value.trainingFrequencyHistory !== undefined &&
      (!isRecordArray(value.trainingFrequencyHistory) || !value.trainingFrequencyHistory.every(entry =>
        isFiniteNumber(entry.effectiveFromWeekStart) && isFiniteNumber(entry.targetDays)))) return false;
  if (value.achievementUnlockedAt !== undefined && !isNumberRecord(value.achievementUnlockedAt)) return false;
  if (value.customRitualItems !== undefined &&
      (!isRecordArray(value.customRitualItems) || !value.customRitualItems.every(item =>
        typeof item.id === 'string' && typeof item.label === 'string' &&
        (item.sub === undefined || typeof item.sub === 'string')))) return false;

  return true;
}

function isSyncMetadata(value: unknown): boolean {
  return isRecord(value) &&
    isOptionalFieldsValid(value, ['tomorrowsTaskUpdatedAt'], isFiniteNumber) &&
    isOptionalFieldsValid(value, ['preferenceUpdatedAt'], isNumberRecord);
}

function isUserState(value: unknown): value is UserState {
  if (!isRecord(value) || !Array.isArray(value.sessions) || !value.sessions.every(isSessionRecord) ||
      typeof value.onboardingComplete !== 'boolean') return false;

  const recordArrayKeys = ['sessionTombstones', 'repCategories', 'shutdownNotes', 'activeChallenges', 'completedChallenges'];
  if (!recordArrayKeys.every(key => value[key] === undefined || isRecordArray(value[key]))) return false;
  if (value.plannedReps !== undefined) {
    if (!Array.isArray(value.plannedReps)) return false;
    const plannedRepIds = new Set<string>();
    for (const record of value.plannedReps) {
      if (!isValidPlannedRep(record) || plannedRepIds.has(record.id)) return false;
      plannedRepIds.add(record.id);
    }
  }

  const recordKeys = ['tomorrowsTask', 'tomorrowsTaskBeforeShutdown'];
  if (!recordKeys.every(key => value[key] === undefined || isRecord(value[key]))) return false;
  if (value.preferences !== undefined && !isUserPreferences(value.preferences)) return false;

  const syncMetadata = value.syncMetadata;
  return syncMetadata === undefined || isSyncMetadata(syncMetadata);
}

function parseOwner(value: unknown): CacheOwner | undefined {
  return value === null || value === 'legacy-unknown' || typeof value === 'string'
    ? value
    : undefined;
}

function parseStoredState(saved: string): LoadedUserState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(saved) as unknown;
  } catch {
    throw new UnreadableUserStateError('malformed-json');
  }

  if (isRecord(parsed) && parsed.version === STORAGE_VERSION && isUserState(parsed.state)) {
    const ownerId = parseOwner(parsed.ownerId);
    if (ownerId !== undefined) return { state: parsed.state, ownerId };
  }
  if (isRecord(parsed) && parsed.version === 1 && isUserState(parsed.state)) {
    const hasOwner = Object.prototype.hasOwnProperty.call(parsed, 'ownerId');
    const ownerId = hasOwner ? parseOwner(parsed.ownerId) : 'legacy-unknown';
    if (ownerId !== undefined) return { state: parsed.state, ownerId };
  }
  // Pre-envelope builds also cannot prove that a cache was never account-linked.
  if (isUserState(parsed)) return { state: parsed, ownerId: 'legacy-unknown' };
  throw new UnreadableUserStateError('unsupported-format');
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
    if (parsed.status === 'cancelled') return { version: 1, status: 'cancelled' };
    if (parsed.status === 'pending' && isUserState(parsed.freshState)) {
      return {
        version: 1,
        status: 'pending',
        freshState: parsed.freshState,
        deletesAccount: parsed.deletesAccount === true,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function createUserStateStore(backend: UserStateStorageBackend, options: UserStateStoreOptions = {}) {
  const legacyBackups = createLegacyBackupStore(backend);
  // Owner of the cache as this store last wrote it. Undefined until the first save.
  let storedOwner: CacheOwner | undefined;
  let unreadableStateError: UnreadableUserStateError | null = null;

  const failForExistingQuarantine = async (raw: string): Promise<never> => {
    let reason: UnreadableUserStateReason = 'unsupported-format';
    try {
      parseStoredState(raw);
    } catch (error) {
      if (error instanceof UnreadableUserStateError) reason = error.reason;
      else throw error;
    }
    unreadableStateError = new UnreadableUserStateError(reason, true);
    throw unreadableStateError;
  };

  const quarantineUnreadableState = async (
    raw: string,
    reason: UnreadableUserStateReason,
  ): Promise<never> => {
    let quarantineCopied = false;
    try {
      const existing = await backend.getItem(USER_STATE_QUARANTINE_KEY);
      if (existing === null) {
        await backend.setItem(USER_STATE_QUARANTINE_KEY, raw);
        quarantineCopied = true;
      } else {
        quarantineCopied = existing === raw;
      }
    } catch {
      // The original remains untouched in USER_STATE_KEY if copying is unavailable.
    }
    unreadableStateError = new UnreadableUserStateError(reason, quarantineCopied);
    throw unreadableStateError;
  };

  const parseSavedState = async (raw: string): Promise<LoadedUserState> => {
    try {
      return parseStoredState(raw);
    } catch (error) {
      if (error instanceof UnreadableUserStateError) {
        return quarantineUnreadableState(raw, error.reason);
      }
      throw error;
    }
  };

  const save = async (state: UserState, ownerId: CacheOwner = null): Promise<void> => {
    if (unreadableStateError) throw unreadableStateError;
    // F-058: an old cache with no recorded owner is not overwritten with another
    // owner's data until a copy of it is stored. If the copy fails, the save fails
    // and the old cache stays in place.
    if (storedOwner === undefined || storedOwner === 'legacy-unknown') {
      const previousRaw = await backend.getItem(USER_STATE_KEY);
      const previous = previousRaw === null ? null : await parseSavedState(previousRaw);
      if (previousRaw === null) {
        const quarantined = await backend.getItem(USER_STATE_QUARANTINE_KEY);
        if (quarantined !== null) return failForExistingQuarantine(quarantined);
      }
      if (ownerId !== 'legacy-unknown' && previous?.ownerId === 'legacy-unknown') {
        const backup = await legacyBackups.saveReplacedCache({
          legacy: previous.state,
          ownerId,
          account: state,
          savedAt: Date.now(),
        });
        options.onLegacyBackupCreated?.(backup);
      }
    }
    await backend.setItem(USER_STATE_KEY, JSON.stringify({
      version: STORAGE_VERSION,
      state,
      ownerId,
    }));
    storedOwner = ownerId;
  };

  return {
    async load(): Promise<LoadedUserState | null> {
      const resetPending = await backend.getItem(ACCOUNT_RESET_PENDING_KEY);
      if (resetPending) {
        const marker = parseResetMarker(resetPending);
        if (marker?.status === 'cancelled') {
          try {
            await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
          } catch {
            // Safe to retain: the marker still says cancelled on the next load.
          }
          const saved = await backend.getItem(USER_STATE_KEY);
          return saved === null ? null : parseSavedState(saved);
        }
        if (marker?.status === 'pending') {
          try {
            await save(marker.freshState, null);
            if (marker.deletesAccount) await legacyBackups.clear();
            await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
          } catch (error) {
            if (error instanceof UnreadableUserStateError) throw error;
            // The marker retains the intended replacement for the next launch.
          }
          return { state: marker.freshState, ownerId: null };
        }
        // Never reveal a pre-reset cache after an interrupted sign-out/delete.
        // Legacy timestamp markers lack a replacement state, so preserve the
        // prior privacy-safe behavior while upgrading from the first build.
        try {
          const saved = await backend.getItem(USER_STATE_KEY);
          // Unreadable state is quarantined and thrown, never deleted unseen.
          if (saved !== null) await parseSavedState(saved);
          await backend.removeItem(USER_STATE_KEY);
          await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
        } catch (error) {
          if (error instanceof UnreadableUserStateError) throw error;
          // Returning null remains privacy-safe and lets AppRoot write fresh state.
        }
        return null;
      }
      const saved = await backend.getItem(USER_STATE_KEY);
      if (saved !== null) return parseSavedState(saved);
      const quarantined = await backend.getItem(USER_STATE_QUARANTINE_KEY);
      if (quarantined !== null) return failForExistingQuarantine(quarantined);
      return null;
    },
    save,
    async prepareAccountReset(freshState: UserState, resetOptions: { deletesAccount?: boolean } = {}): Promise<void> {
      await backend.setItem(ACCOUNT_RESET_PENDING_KEY, JSON.stringify({
        version: RESET_MARKER_VERSION,
        status: 'pending',
        freshState,
        deletesAccount: resetOptions.deletesAccount === true,
      } satisfies PendingResetMarker));
    },
    async cancelAccountReset(): Promise<void> {
      try {
        await backend.setItem(ACCOUNT_RESET_PENDING_KEY, JSON.stringify({
          version: RESET_MARKER_VERSION,
          status: 'cancelled',
        } satisfies CancelledResetMarker));
      } catch (writeError) {
        // If overwrite is unavailable, direct removal is still a safe cancel.
        try {
          await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
          return;
        } catch {
          throw writeError;
        }
      }
      try {
        await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
      } catch {
        // The durable cancelled state is sufficient; cleanup can retry later.
      }
    },
    async completeAccountReset(freshState: UserState): Promise<void> {
      await save(freshState, null);
      await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
    },
    async completeAccountDeletion(freshState: UserState): Promise<void> {
      await save(freshState, null);
      // A deleted account leaves nothing behind on the phone, including the old-cache copy.
      await legacyBackups.clear();
      // Keep the marker until every deletion has succeeded so a restart retries
      // backup cleanup instead of treating the partial wipe as complete.
      await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
    },
    async clearForRecovery(): Promise<void> {
      // Remove the potentially corrupt primary payload first. A leftover reset
      // marker can only restore its explicit fresh state or remain cancelled.
      await backend.removeItem(USER_STATE_KEY);
      await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
      await backend.removeItem(USER_STATE_QUARANTINE_KEY);
      unreadableStateError = null;
      storedOwner = undefined;
    },
  };
}
