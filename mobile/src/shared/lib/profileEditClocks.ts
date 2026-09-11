import { UserPreferences, UserState } from '../types';

function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function latestProfileEditClock(state: UserState): number {
  return Math.max(
    0,
    state.syncMetadata?.tomorrowsTaskUpdatedAt ?? 0,
    ...Object.values(state.syncMetadata?.preferenceUpdatedAt ?? {}),
  );
}

/**
 * Stamp profile-backed edits made through AppRoot while preserving clocks that
 * arrived as part of a cloud reconciliation or account replacement.
 */
export function stampLocalProfileEdits(
  previous: UserState,
  next: UserState,
  editTime: number,
): UserState {
  const previousClocks = previous.syncMetadata?.preferenceUpdatedAt ?? {};
  const nextClocks = next.syncMetadata?.preferenceUpdatedAt ?? {};
  const preferenceKeys = new Set<keyof UserPreferences>([
    ...Object.keys(previous.preferences ?? {}) as (keyof UserPreferences)[],
    ...Object.keys(next.preferences ?? {}) as (keyof UserPreferences)[],
    ...Object.keys(previousClocks) as (keyof UserPreferences)[],
    ...Object.keys(nextClocks) as (keyof UserPreferences)[],
  ]);
  let preferenceUpdatedAt = nextClocks;
  let changed = false;

  for (const key of preferenceKeys) {
    if (sameValue(previous.preferences?.[key], next.preferences?.[key])) continue;
    const previousClock = previousClocks[key] ?? 0;
    const nextClock = nextClocks[key] ?? 0;
    if (nextClock !== previousClock) continue;
    if (!changed) preferenceUpdatedAt = { ...nextClocks };
    preferenceUpdatedAt[key] = Math.max(editTime, previousClock + 1);
    changed = true;
  }

  let tomorrowsTaskUpdatedAt = next.syncMetadata?.tomorrowsTaskUpdatedAt;
  if (!sameValue(previous.tomorrowsTask, next.tomorrowsTask)) {
    const previousClock = previous.syncMetadata?.tomorrowsTaskUpdatedAt ?? 0;
    const nextClock = tomorrowsTaskUpdatedAt ?? 0;
    if (nextClock === previousClock) {
      tomorrowsTaskUpdatedAt = Math.max(editTime, previousClock + 1);
      changed = true;
    }
  }

  if (!changed) return next;
  return {
    ...next,
    syncMetadata: {
      ...next.syncMetadata,
      preferenceUpdatedAt,
      ...(tomorrowsTaskUpdatedAt === undefined ? {} : { tomorrowsTaskUpdatedAt }),
    },
  };
}
