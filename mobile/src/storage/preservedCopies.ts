import type { UserStateStorageBackend } from './userStateStore';

const pending = new Map<string, Promise<void>>();

// Index of a copy: 0 for the primary key, N for `${primary}:preserved:N`, null for any other key.
export function copyIndex(primary: string, key: string): number | null {
  if (key === primary) return 0;
  const prefix = `${primary}:preserved:`;
  if (!key.startsWith(prefix)) return null;
  const digits = key.slice(prefix.length);
  return /^[1-9]\d*$/.test(digits) && Number.isSafeInteger(Number(digits)) ? Number(digits) : null;
}

// Lists copies from the storage key index, so a copy stays visible even when a lower index is missing.
export async function listPreservedKeys(backend: UserStateStorageBackend, primary: string): Promise<string[]> {
  const indexed: { key: string; index: number }[] = [];
  for (const key of await backend.getAllKeys()) {
    const index = copyIndex(primary, key);
    if (index !== null) indexed.push({ key, index });
  }
  return indexed.sort((a, b) => a.key === primary ? -1 : b.key === primary ? 1 : a.index - b.index).map(entry => entry.key);
}

export function serializeCopy<T>(primary: string, run: () => Promise<T>): Promise<T> {
  const operation = (pending.get(primary) ?? Promise.resolve()).then(run);
  const tail = operation.then(() => {}, () => {});
  pending.set(primary, tail);
  void tail.then(() => { if (pending.get(primary) === tail) pending.delete(primary); });
  return operation;
}

export async function deletePreservedCopies(backend: UserStateStorageBackend, primary: string, expected?: readonly { key: string; raw: string | null }[], isCurrent?: () => boolean): Promise<void> {
  return serializeCopy(primary, async () => {
    const keys = await listPreservedKeys(backend, primary);
    if (expected) {
      if (keys.length !== expected.length) throw new Error('Reviewed copies changed');
      for (let index = 0; index < keys.length; index++) {
        if (keys[index] !== expected[index].key || expected[index].raw === null || await backend.getItem(keys[index]) !== expected[index].raw) {
          throw new Error('Reviewed copies changed');
        }
      }
    }
    if (isCurrent && !isCurrent()) throw new Error('Review account changed');
    for (const key of [...keys.filter(key => key !== primary).reverse(), ...keys.filter(key => key === primary)]) {
      if (isCurrent && !isCurrent()) throw new Error('Review account changed');
      await backend.removeItem(key);
      if (await backend.getItem(key) !== null) throw new Error('preserved copy removal verification failed');
    }
  });
}

export async function savePreservedCopyUnlocked(backend: UserStateStorageBackend, primary: string, raw: string, matches: (existing: string) => boolean = existing => existing === raw, requirePrimary = false): Promise<string> {
    const keys = await listPreservedKeys(backend, primary);
    let matchingRaw: string | undefined;
    for (const key of keys) {
      const existing = await backend.getItem(key);
      if (existing !== null && matches(existing)) {
        if (!requirePrimary || keys.includes(primary)) {
          if (await backend.getItem(key) !== existing) throw new Error('preserved copy verification failed');
          return key;
        }
        matchingRaw = existing;
        break;
      }
    }
    if (!keys.includes(primary)) {
      const primaryRaw = matchingRaw ?? raw;
      await backend.setItem(primary, primaryRaw);
      if (await backend.getItem(primary) !== primaryRaw) throw new Error('preserved copy verification failed');
      return primary;
    }
    // One above the highest copy, so a copy behind a gap is never overwritten.
    const highest = Math.max(...keys.map(key => copyIndex(primary, key) ?? 0));
    const next = highest + 1;
    // Past 2^53 the number rounds, so `next` could name an existing copy. Refuse the write instead.
    if (!Number.isSafeInteger(next)) throw new Error('no safe preserved copy index is free');
    const key = `${primary}:preserved:${next}`;
    await backend.setItem(key, raw);
    if (await backend.getItem(key) !== raw) throw new Error('preserved copy verification failed');
    return key;
}

export function savePreservedCopy(backend: UserStateStorageBackend, primary: string, raw: string, matches?: (existing: string) => boolean, requirePrimary = false): Promise<string> {
  return serializeCopy(primary, () => savePreservedCopyUnlocked(backend, primary, raw, matches, requirePrimary));
}
