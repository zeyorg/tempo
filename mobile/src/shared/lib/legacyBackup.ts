import type { SessionData, ShutdownNote, UserState } from '../types';

/** F-058: how many items of each kind an old, unowned cache holds that the account lacks. */
export interface LegacyItemCounts {
  reps: number;
  notes: number;
}

/**
 * Reps and end-of-day notes from an old cache that the account does not have.
 * A rep the account deleted (tombstoned) stays deleted and is not offered back.
 */
export function missingLegacyItems(
  account: UserState,
  legacy: UserState,
): { reps: SessionData[]; notes: ShutdownNote[] } {
  const accountRepIds = new Set(account.sessions.map(session => session.id));
  const deletedRepIds = new Set((account.sessionTombstones ?? []).map(tombstone => tombstone.id));
  const accountNoteIds = new Set((account.shutdownNotes ?? []).map(note => note.id));
  return {
    reps: legacy.sessions.filter(session => !accountRepIds.has(session.id) && !deletedRepIds.has(session.id)
      && (account.sessionHistoryResetAt === undefined || session.startTime > account.sessionHistoryResetAt)),
    notes: (legacy.shutdownNotes ?? []).filter(note => !accountNoteIds.has(note.id)),
  };
}

/**
 * The account with the missing old items appended. Everything else in the account
 * (preferences, categories, the account's own items) stays as it was.
 */
export function addLegacyItemsToAccount(account: UserState, legacy: UserState): UserState {
  const missing = missingLegacyItems(account, legacy);
  if (missing.reps.length === 0 && missing.notes.length === 0) return account;
  return {
    ...account,
    sessions: [...account.sessions, ...missing.reps],
    shutdownNotes: [...(account.shutdownNotes ?? []), ...missing.notes],
  };
}

/** e.g. "2 reps and 1 end-of-day note" */
export function describeLegacyItems({ reps, notes }: LegacyItemCounts): string {
  const parts: string[] = [];
  if (reps > 0) parts.push(`${reps} ${reps === 1 ? 'rep' : 'reps'}`);
  if (notes > 0) parts.push(`${notes} end-of-day ${notes === 1 ? 'note' : 'notes'}`);
  return parts.join(' and ');
}

/** Do not resolve the backup prompt until the account copy is durably saved. */
export async function completeLegacyBackupAdd(
  nextState: UserState,
  persist: (state: UserState) => Promise<boolean | void>,
  markKept: () => Promise<void>,
): Promise<void> {
  const saved = await persist(nextState);
  if (saved === false) throw new Error('Legacy backup merge was not persisted');
  await markKept();
}
