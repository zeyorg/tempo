import type { SessionData, UserState } from '../types';
import type { CacheOwner } from '../../storage/userStateStore';

export type RepSaveMergeResult =
  | { status: 'merged'; state: UserState }
  | { status: 'unchanged'; state: UserState }
  | { status: 'conflict' }
  | { status: 'owner-changed' };

function sameContent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  return aKeys.length === bKeys.length && aKeys.every(key =>
    Object.prototype.hasOwnProperty.call(b, key) &&
    sameContent((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  );
}

export function decideRepSavePublication({
  writtenOwnerId,
  currentOwnerId,
  boundaryInProgress,
  memoryChangedSinceMerge,
}: {
  writtenOwnerId: CacheOwner;
  currentOwnerId: CacheOwner;
  boundaryInProgress: boolean;
  memoryChangedSinceMerge: boolean;
}): 'owner-changed' | 'boundary' | 'merge-again' | 'publish' {
  if (currentOwnerId !== writtenOwnerId) return 'owner-changed';
  if (boundaryInProgress) return 'boundary';
  if (memoryChangedSinceMerge) return 'merge-again';
  return 'publish';
}

export function mergeRepSave(
  latest: UserState,
  capturedOwner: CacheOwner,
  latestOwner: CacheOwner,
  rep: SessionData,
): RepSaveMergeResult {
  if (capturedOwner !== latestOwner) return { status: 'owner-changed' };
  // Cloud reconciliation can deliver a deletion while a local save is pending.
  if (latest.sessionTombstones?.some(tombstone => tombstone.id === rep.id)
    || (latest.sessionHistoryResetAt !== undefined && rep.startTime <= latest.sessionHistoryResetAt)) {
    return { status: 'conflict' };
  }
  const existing = latest.sessions.filter(session => session.id === rep.id);
  if (existing.length) {
    return existing.every(session => sameContent(session, rep))
      ? { status: 'unchanged', state: latest }
      : { status: 'conflict' };
  }
  return { status: 'merged', state: { ...latest, sessions: [...latest.sessions, rep] } };
}
