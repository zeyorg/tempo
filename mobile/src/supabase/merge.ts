// Pure merge of cloud state into local state. No imports beyond types so it
// stays unit-testable. Local is the device's source of truth (local-first); the
// cloud fills in anything local is missing.
//
// Last-write-wins per row using client-authored semantic edit clocks. This is
// intentionally simpler than per-field vector clocks but prevents an older
// offline edit from replacing a newer edit made on another device.
import { UserState, UserPreferences, SessionData, SessionTombstone, ShutdownNote, ChallengeProgress, RepCategory } from '../shared/types';
import { isSyntheticDefaultCategoryId } from '../shared/constants/categories';
import { normalizeCategoryRecords } from '../shared/lib/categories';

/** Union two lists of {id} records, preferring `primary` on id collision. */
function unionById<T extends { id: string }>(primary: T[] = [], secondary: T[] = []): T[] {
  const byId = new Map<string, T>();
  for (const item of secondary) byId.set(item.id, item);
  for (const item of primary) byId.set(item.id, item); // primary overwrites
  return Array.from(byId.values());
}

/**
 * ORDERING CONTRACT: `UserState.sessions` is always oldest-to-newest by
 * `startTime`. Recommendation, Quick Rep, recovery and recent-failure logic all
 * read the tail of this array (`slice(-n)`, `[length - 1]`), so a cloud pull
 * that returned rows in another order silently made "recent" mean "arbitrary".
 * Sorting here enforces the contract at the one boundary where it can break.
 * Ties on equal `startTime` keep their relative order (Array#sort is stable).
 */
export function mergeSessions(local: SessionData[] = [], remote: SessionData[] = []): SessionData[] {
  const byId = new Map<string, SessionData>();
  for (const session of remote) byId.set(session.id, session);
  for (const session of local) {
    const existing = byId.get(session.id);
    if (!existing || sessionEditTime(session) > sessionEditTime(existing)) {
      byId.set(session.id, session);
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.startTime - b.startTime);
}

export function sessionEditTime(session: SessionData): number {
  return session.updatedAt ?? session.endTime ?? session.startTime;
}

function mergeSessionTombstones(
  local: SessionTombstone[] = [],
  remote: SessionTombstone[] = [],
): SessionTombstone[] {
  const byId = new Map<string, SessionTombstone>();
  for (const tombstone of [...remote, ...local]) {
    const existing = byId.get(tombstone.id);
    if (!existing || tombstone.deletedAt > existing.deletedAt) byId.set(tombstone.id, tombstone);
  }
  return Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Custom categories are an ordered, user-edited list, so they cannot be
 * blind-unioned by name — that would resurrect deleted categories and scramble
 * order. MERGE RULE: the local list is authoritative whenever it has entries
 * (this device's order, names and colors win, and a deletion here stays
 * deleted); the remote list is adopted only when local has none at all, which
 * is exactly the fresh-install / new-device restore case. Consequence, by
 * design: the most recently synced device defines the list for all devices.
 */
function mergeRepCategories(
  local?: RepCategory[],
  remote?: RepCategory[]
): RepCategory[] | undefined {
  if (!local && !remote) return undefined;
  const byId = new Map<string, RepCategory>();
  for (const category of normalizeCategoryRecords(remote)) byId.set(category.id, category);
  for (const category of normalizeCategoryRecords(local)) {
    const existing = byId.get(category.id);
    byId.set(category.id, existing ? newestCategoryRecord(category, existing) : category);
  }

  // Fresh installs use deterministic synthetic ids for the built-in list. If
  // an older account already has the same default category under its original
  // random id, preserve that established id instead of duplicating the label.
  const records = Array.from(byId.values());
  for (const synthetic of records.filter(category => isSyntheticDefaultCategoryId(category.id))) {
    const established = records.find(category =>
      category.id !== synthetic.id &&
      !isSyntheticDefaultCategoryId(category.id) &&
      category.name.trim().toLowerCase() === synthetic.name.trim().toLowerCase(),
    );
    if (established) byId.delete(synthetic.id);
  }

  return Array.from(byId.values()).sort((a, b) =>
    (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id.localeCompare(b.id));
}

function newestCategoryRecord(local: RepCategory, remote: RepCategory): RepCategory {
  const localTime = local.updatedAt ?? 0;
  const remoteTime = remote.updatedAt ?? 0;
  if (localTime !== remoteTime) return localTime > remoteTime ? local : remote;
  if (Boolean(local.deletedAt) !== Boolean(remote.deletedAt)) {
    return local.deletedAt ? local : remote;
  }
  return categoryTieKey(local) >= categoryTieKey(remote) ? local : remote;
}

function categoryTieKey(category: RepCategory): string {
  return JSON.stringify([
    category.name,
    category.color,
    category.sortOrder ?? 0,
    category.deletedAt ?? null,
  ]);
}

// Field-level merge for preferences, local-preferred, EXCEPT onboardingPaywallChoice:
// a fresh reinstall's onboarding always writes a defined local preferences object
// (even a plain "Continue Free" choice), which under whole-object "local wins" would
// silently discard a real paid entitlement already synced to the cloud. Guard against
// that specific downgrade -- local otherwise still wins on every other field.
function mergePreferences(
  local: UserState,
  remote: UserState,
): {
  preferences: UserState['preferences'];
  preferenceUpdatedAt: NonNullable<UserState['syncMetadata']>['preferenceUpdatedAt'];
} {
  const localPreferences = local.preferences;
  const remotePreferences = remote.preferences;
  if (!localPreferences && !remotePreferences) {
    return {
      preferences: undefined,
      preferenceUpdatedAt: {
        ...remote.syncMetadata?.preferenceUpdatedAt,
        ...local.syncMetadata?.preferenceUpdatedAt,
      },
    };
  }
  const localClocks = local.syncMetadata?.preferenceUpdatedAt ?? {};
  const remoteClocks = remote.syncMetadata?.preferenceUpdatedAt ?? {};
  const keys = new Set<keyof UserPreferences>([
    ...Object.keys(localPreferences ?? {}) as (keyof UserPreferences)[],
    ...Object.keys(remotePreferences ?? {}) as (keyof UserPreferences)[],
    ...Object.keys(localClocks) as (keyof UserPreferences)[],
    ...Object.keys(remoteClocks) as (keyof UserPreferences)[],
  ]);
  const merged: UserPreferences = {};
  const preferenceUpdatedAt: Partial<Record<keyof UserPreferences, number>> = {};
  for (const key of keys) {
    const localClock = localClocks[key] ?? 0;
    const remoteClock = remoteClocks[key] ?? 0;
    const localOwnsTie = Object.prototype.hasOwnProperty.call(localPreferences ?? {}, key);
    const value = remoteClock > localClock || (remoteClock === localClock && !localOwnsTie)
      ? remotePreferences?.[key]
      : localPreferences?.[key];
    if (value !== undefined) {
      (merged as Record<keyof UserPreferences, UserPreferences[keyof UserPreferences]>)[key] = value;
    }
    if (localClock || remoteClock) preferenceUpdatedAt[key] = Math.max(localClock, remoteClock);
  }
  const isPremium = (p?: UserState['preferences']) =>
    Boolean(p?.onboardingPaywallChoice && p.onboardingPaywallChoice !== 'free');
  if (isPremium(remotePreferences) && !isPremium(localPreferences)) {
    merged.onboardingPaywallChoice = remotePreferences!.onboardingPaywallChoice;
  }
  return { preferences: merged, preferenceUpdatedAt };
}

function mergeTomorrowsTask(local: UserState, remote: UserState) {
  const localClock = local.syncMetadata?.tomorrowsTaskUpdatedAt ?? 0;
  const remoteClock = remote.syncMetadata?.tomorrowsTaskUpdatedAt ?? 0;
  if (localClock === 0 && remoteClock === 0) {
    return { value: local.tomorrowsTask ?? remote.tomorrowsTask, updatedAt: undefined };
  }
  return remoteClock > localClock
    ? { value: remote.tomorrowsTask, updatedAt: remoteClock }
    : { value: local.tomorrowsTask, updatedAt: localClock };
}

/** Merge cloud-pulled state into local. Local wins on conflict. */
export function mergeState(local: UserState, remote: UserState): UserState {
  const sessionTombstones = mergeSessionTombstones(
    local.sessionTombstones,
    remote.sessionTombstones,
  );
  const deletedSessionIds = new Set(sessionTombstones.map(tombstone => tombstone.id));
  const hasSessionHistoryReset =
    local.sessionHistoryResetAt !== undefined || remote.sessionHistoryResetAt !== undefined;
  const sessionHistoryResetAt = hasSessionHistoryReset
    ? Math.max(local.sessionHistoryResetAt ?? 0, remote.sessionHistoryResetAt ?? 0)
    : undefined;
  const { preferences, preferenceUpdatedAt } = mergePreferences(local, remote);
  const tomorrowsTask = mergeTomorrowsTask(local, remote);
  const completedChallenges = unionById<ChallengeProgress>(
    local.completedChallenges,
    remote.completedChallenges,
  );
  const completedChallengeIds = new Set(completedChallenges.map(challenge => challenge.id));
  return {
    sessions: mergeSessions(local.sessions, remote.sessions)
      .filter(session =>
        !deletedSessionIds.has(session.id) &&
        (sessionHistoryResetAt === undefined || session.startTime > sessionHistoryResetAt)
      ),
    sessionTombstones,
    sessionHistoryResetAt,
    repCategories: mergeRepCategories(local.repCategories, remote.repCategories),
    // Once onboarded on any device, stay onboarded.
    onboardingComplete: local.onboardingComplete || remote.onboardingComplete,
    preferences,
    tomorrowsTask: tomorrowsTask.value,
    // Local-only (mapper.ts never maps it to/from the cloud row, so `remote`
    // never carries a value here). The note ID is retained locally, then
    // validated against the fully merged same-day notes before Undo is offered.
    tomorrowsTaskBeforeShutdown: local.tomorrowsTaskBeforeShutdown,
    shutdownUndoOnThisPhone: local.shutdownUndoOnThisPhone,
    // Shutdown dates use ISO YYYY-MM-DD keys, so lexical max is chronological.
    lastShutdownDate: local.lastShutdownDate && remote.lastShutdownDate
      ? (local.lastShutdownDate >= remote.lastShutdownDate ? local.lastShutdownDate : remote.lastShutdownDate)
      : local.lastShutdownDate ?? remote.lastShutdownDate,
    shutdownNotes: unionById<ShutdownNote>(local.shutdownNotes, remote.shutdownNotes),
    activeChallenges: unionById<ChallengeProgress>(local.activeChallenges, remote.activeChallenges)
      .filter(challenge => !completedChallengeIds.has(challenge.id)),
    completedChallenges,
    syncMetadata: {
      preferenceUpdatedAt,
      ...(tomorrowsTask.updatedAt === undefined
        ? {}
        : { tomorrowsTaskUpdatedAt: tomorrowsTask.updatedAt }),
    },
  };
}
