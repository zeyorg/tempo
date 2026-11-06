import type { UserState } from '../shared/types';
import { missingLegacyItems } from '../shared/lib/legacyBackup';
import type { UserStateStorageBackend } from './userStateStore';
import { copyIndex, deletePreservedCopies, listPreservedKeys, savePreservedCopyUnlocked, serializeCopy } from './preservedCopies';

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

export async function listLegacyCopies(backend: UserStateStorageBackend, primary: string) {
  const keys = await listPreservedKeys(backend, primary);
  return Promise.all(keys.map(async key => {
    const raw = await backend.getItem(key);
    return { key, index: copyIndex(primary, key)!, backup: raw === null ? null : parseBackup(raw), raw };
  }));
}

export async function hasPendingLegacyCopy(backend: UserStateStorageBackend): Promise<boolean> {
  return (await listLegacyCopies(backend, LEGACY_BACKUP_KEY)).some(copy => copy.backup?.status === 'pending');
}

async function mutateLegacyCopy(backend: UserStateStorageBackend, key: string, raw: string, updated: string | null): Promise<void> {
  try {
    if (updated === null) await backend.removeItem(key);
    else await backend.setItem(key, updated);
    if (await backend.getItem(key) !== updated) throw new Error('legacy copy verification failed');
  } catch (error) {
    try {
      const current = await backend.getItem(key);
      if (current !== undefined && current !== null && current !== raw && current !== updated && parseBackup(current)) {
        // A distinct readable replacement is not this mutation's rollback target.
        await savePreservedCopyUnlocked(backend, LEGACY_BACKUP_KEY, raw);
      } else {
        if (current !== undefined && current !== null && current !== raw && current !== updated) {
          // An unreadable result could be a replacement, so preserve it before restoring.
          await savePreservedCopyUnlocked(backend, LEGACY_BACKUP_KEY, current, () => false);
        }
        if (current !== raw) await backend.setItem(key, raw);
        if (await backend.getItem(key) !== raw) throw new Error('legacy copy restore verification failed');
      }
    } catch (restoreError) {
      throw Object.assign(new Error('legacy copy restore failed'), { errors: [error, restoreError] });
    }
    throw error;
  }
}

export async function keepLegacyCopy(backend: UserStateStorageBackend, key: string, expected?: LegacyBackup, isCurrent?: () => boolean): Promise<void> {
  return serializeCopy(LEGACY_BACKUP_KEY, async () => {
    if (key === LEGACY_BACKUP_KEY || copyIndex(LEGACY_BACKUP_KEY, key) === null) throw new Error('invalid legacy copy');
    const raw = await backend.getItem(key);
    const backup = raw === null ? null : parseBackup(raw);
    if (!backup) throw new Error('unreadable legacy copy');
    if (expected && JSON.stringify(backup) !== JSON.stringify(expected)) throw new Error('Reviewed legacy copy changed');
    const updated = JSON.stringify({ ...backup, status: 'kept' });
    if (isCurrent && !isCurrent()) throw new Error('Review account changed');
    await mutateLegacyCopy(backend, key, raw!, updated);
  });
}

export async function deleteLegacyCopy(backend: UserStateStorageBackend, key: string, expected?: LegacyBackup, isCurrent?: () => boolean): Promise<void> {
  return serializeCopy(LEGACY_BACKUP_KEY, async () => {
    if (key === LEGACY_BACKUP_KEY || copyIndex(LEGACY_BACKUP_KEY, key) === null) throw new Error('invalid legacy copy');
    const raw = await backend.getItem(key);
    if (raw === null || !parseBackup(raw)) throw new Error('unreadable legacy copy');
    if (expected && JSON.stringify(parseBackup(raw)) !== JSON.stringify(expected)) throw new Error('Reviewed legacy copy changed');
    if (isCurrent && !isCurrent()) throw new Error('Review account changed');
    await mutateLegacyCopy(backend, key, raw, null);
  });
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
      const raw = JSON.stringify(backup);
      const canonical = (value: unknown): string => JSON.stringify(value, (_key, item) =>
        item !== null && typeof item === 'object' && !Array.isArray(item)
          ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
          : item,
      );
      const matches = (existing: string): boolean => {
        const parsed = parseBackup(existing);
        return parsed !== null && canonical({ ...parsed, savedAt }) === canonical(backup);
      };
      return serializeCopy(LEGACY_BACKUP_KEY, async () => {
        const key = await savePreservedCopyUnlocked(backend, LEGACY_BACKUP_KEY, raw, matches, true);
        const saved = await backend.getItem(key);
        if (saved === null || !matches(saved)) throw new Error('legacy backup verification failed');
        return JSON.parse(saved) as LegacyBackup;
      });
    },
    async markKept(expected?: LegacyBackup, isCurrent?: () => boolean): Promise<void> {
      return serializeCopy(LEGACY_BACKUP_KEY, async () => {
        const raw = await backend.getItem(LEGACY_BACKUP_KEY);
        const current = raw === null ? null : parseBackup(raw);
        if (expected && JSON.stringify(current) !== JSON.stringify(expected)) throw new Error('Reviewed legacy copy changed');
        if (isCurrent && !isCurrent()) throw new Error('Review account changed');
        if (!current || raw === null) return;
        await mutateLegacyCopy(backend, LEGACY_BACKUP_KEY, raw, JSON.stringify({ ...current, status: 'kept' }));
      });
    },
    async clear(expected?: readonly { key: string; raw: string | null }[], isCurrent?: () => boolean): Promise<void> {
      await deletePreservedCopies(backend, LEGACY_BACKUP_KEY, expected, isCurrent);
    },
  };
}
