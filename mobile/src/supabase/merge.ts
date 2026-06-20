// Pure merge of cloud state into local state. No imports beyond types so it
// stays unit-testable. Local is the device's source of truth (local-first); the
// cloud fills in anything local is missing.
//
// ponytail: last-write-wins per row, no per-field vector clocks. Correct for
// single-user / multi-device-after-linking, which is all this app needs. Upgrade
// path if true concurrent-edit conflict resolution is ever required: add an
// `updated_at` to local SessionData and compare instead of "local wins".
import { UserState, SessionData, ShutdownNote, ChallengeProgress } from '../shared/types';

/** Union two lists of {id} records, preferring `primary` on id collision. */
function unionById<T extends { id: string }>(primary: T[] = [], secondary: T[] = []): T[] {
  const byId = new Map<string, T>();
  for (const item of secondary) byId.set(item.id, item);
  for (const item of primary) byId.set(item.id, item); // primary overwrites
  return Array.from(byId.values());
}

export function mergeSessions(local: SessionData[] = [], remote: SessionData[] = []): SessionData[] {
  return unionById(local, remote);
}

/** Merge cloud-pulled state into local. Local wins on conflict. */
export function mergeState(local: UserState, remote: UserState): UserState {
  return {
    sessions: mergeSessions(local.sessions, remote.sessions),
    // Once onboarded on any device, stay onboarded.
    onboardingComplete: local.onboardingComplete || remote.onboardingComplete,
    // Local-preferred for the rest; fall back to cloud when local is unset.
    preferences: local.preferences ?? remote.preferences,
    tomorrowsTask: local.tomorrowsTask ?? remote.tomorrowsTask,
    lastShutdownDate: local.lastShutdownDate ?? remote.lastShutdownDate,
    shutdownNotes: unionById<ShutdownNote>(local.shutdownNotes, remote.shutdownNotes),
    activeChallenges: unionById<ChallengeProgress>(local.activeChallenges, remote.activeChallenges),
    completedChallenges: unionById<ChallengeProgress>(
      local.completedChallenges,
      remote.completedChallenges
    ),
  };
}
