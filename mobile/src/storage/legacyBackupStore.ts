import type { UserState } from '../shared/types';
import { missingLegacyItems } from '../shared/lib/legacyBackup';
import type { UserStateStorageBackend } from './userStateStore';

// F-058: a copy of an old, unowned local cache, kept before an account replaced it.
export const LEGACY_BACKUP_KEY = 'tempo_legacy_local_backup';
const LEGACY_BACKUP_VERSION = 1;

export interface LegacyBackup {
  version: 1;
  /**
   * 'pending': some old items are not in the account, and the user has not chosen yet.
   * 'kept': nothing is missing, or the user resolved the prompt while keeping this local copy.
   */
  status: 'pending' | 'kept';
  /** The account whose sign-in made the copy. null if no account was signed in. */
  ownerId: string | null;
  savedAt: number;
  missingReps: number;
  missingNotes: number;
  /** The old cache exactly as it was. */
  legacy: UserState;
}

export interface SaveReplacedCacheInput {
  legacy: UserState;
  ownerId: string | null;
  account: UserState;
  savedAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStateLike(value: unknown): value is UserState {
  return isRecord(value) && Array.isArray(value.sessions) && typeof value.onboardingComplete === 'boolean';
}

function parseBackup(raw: string): LegacyBackup | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || parsed.version !== LEGACY_BACKUP_VERSION) return null;
    if (parsed.status !== 'pending' && parsed.status !== 'kept') return null;
    if (parsed.ownerId !== null && typeof parsed.ownerId !== 'string') return null;
    if (typeof parsed.savedAt !== 'number') return null;
    if (typeof parsed.missingReps !== 'number' || typeof parsed.missingNotes !== 'number') return null;
    if (!isStateLike(parsed.legacy)) return null;
    return parsed as unknown as LegacyBackup;
  } catch {
    return null;
  }
}

export function createLegacyBackupStore(backend: UserStateStorageBackend) {
  const load = async (): Promise<LegacyBackup | null> => {
    const raw = await backend.getItem(LEGACY_BACKUP_KEY);
    return raw ? parseBackup(raw) : null;
  };

  return {
    load,
    async saveReplacedCache({ legacy, ownerId, account, savedAt }: SaveReplacedCacheInput): Promise<LegacyBackup> {
      const missing = missingLegacyItems(account, legacy);
      const backup: LegacyBackup = {
        version: LEGACY_BACKUP_VERSION,
        status: missing.reps.length + missing.notes.length > 0 ? 'pending' : 'kept',
        ownerId,
        savedAt,
        missingReps: missing.reps.length,
        missingNotes: missing.notes.length,
        legacy,
      };
      await backend.setItem(LEGACY_BACKUP_KEY, JSON.stringify(backup));
      return backup;
    },
    async markKept(): Promise<void> {
      const current = await load();
      if (!current) return;
      await backend.setItem(LEGACY_BACKUP_KEY, JSON.stringify({ ...current, status: 'kept' }));
    },
    async clear(): Promise<void> {
      await backend.removeItem(LEGACY_BACKUP_KEY);
    },
  };
}
