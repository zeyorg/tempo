import { createUserStateStore, USER_STATE_KEY } from '../src/storage/userStateStore';
import { LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

const legacy = { sessions: [{ id: 'old', startTime: 1, endTime: 2 }] as never[], onboardingComplete: true };
const account = { sessions: [] as never[], onboardingComplete: true };
const original = JSON.stringify({ version: 1, state: legacy });
const reordered = JSON.stringify({ legacy: { onboardingComplete: true, sessions: [{ endTime: 2, startTime: 1, id: 'old' }] }, missingNotes: 0, missingReps: 1, savedAt: 10, ownerId: 'user-a', status: 'pending', version: 1 });

function backendFor(items: Map<string, string>) {
  return {
    getItem: async (key: string) => items.get(key) ?? null,
    getAllKeys: async () => [...items.keys()],
    setItem: async (key: string, value: string) => { items.set(key, value); },
    removeItem: async (key: string) => { items.delete(key); },
  };
}

test('save restores missing readable primary when matching secondary exists', async () => {
  const secondary = `${LEGACY_BACKUP_KEY}:preserved:2`;
  const matching = JSON.stringify({ version: 1, status: 'pending', ownerId: 'user-a', savedAt: 10, missingReps: 1, missingNotes: 0, legacy });
  const items = new Map([[USER_STATE_KEY, original], [secondary, matching]]);
  await createUserStateStore(backendFor(items)).save(account, 'user-a');
  assert.strictEqual(items.get(secondary), matching);
  assert.ok(items.get(LEGACY_BACKUP_KEY));
  assert.deepStrictEqual(JSON.parse(items.get(USER_STATE_KEY)!).state, account);
});

test('save reuses primary backup with reordered object keys', async () => {
  const items = new Map([[USER_STATE_KEY, original], [LEGACY_BACKUP_KEY, reordered]]);
  await createUserStateStore(backendFor(items)).save(account, 'user-a');
  assert.strictEqual(items.get(LEGACY_BACKUP_KEY), reordered);
  assert.deepStrictEqual([...items.keys()].sort(), [LEGACY_BACKUP_KEY, USER_STATE_KEY].sort());
  assert.deepStrictEqual(JSON.parse(items.get(USER_STATE_KEY)!).state, account);
});

test('missing primary preserves malformed and metadata-distinct secondary copies', async () => {
  const malformedKey = `${LEGACY_BACKUP_KEY}:preserved:1`;
  const distinctKey = `${LEGACY_BACKUP_KEY}:preserved:2`;
  const distinct = JSON.stringify({ version: 1, status: 'kept', ownerId: 'user-b', savedAt: 10, missingReps: 1, missingNotes: 0, legacy });
  const items = new Map([[USER_STATE_KEY, original], [malformedKey, '{bad'], [distinctKey, distinct]]);
  await createUserStateStore(backendFor(items)).save(account, 'user-a');
  assert.strictEqual(items.get(malformedKey), '{bad');
  assert.strictEqual(items.get(distinctKey), distinct);
  const primary = JSON.parse(items.get(LEGACY_BACKUP_KEY)!);
  assert.strictEqual(primary.ownerId, 'user-a');
  assert.strictEqual(primary.status, 'pending');
});

test('failed or ambiguous primary restoration preserves original and secondary copies', async () => {
  for (const failure of ['list', 'secondary-read', 'write-before', 'write-after', 'readback', 'corrupt']) {
    const secondary = `${LEGACY_BACKUP_KEY}:preserved:2`;
    const items = new Map([[USER_STATE_KEY, original], [secondary, reordered], [`${LEGACY_BACKUP_KEY}:preserved:4`, '{bad']]);
    const base = backendFor(items);
    let written = false;
    const backend = {
      ...base,
      getAllKeys: async () => { if (failure === 'list') throw new Error('list'); return base.getAllKeys(); },
      getItem: async (key: string) => {
        if (failure === 'secondary-read' && key === secondary) throw new Error('read');
        if (failure === 'readback' && key === LEGACY_BACKUP_KEY && written) throw new Error('readback');
        return base.getItem(key);
      },
      setItem: async (key: string, value: string) => {
        if (key === LEGACY_BACKUP_KEY) {
          if (failure === 'write-before') throw new Error('write');
          written = true;
          await base.setItem(key, failure === 'corrupt' ? 'corrupt' : value);
          if (failure === 'write-after') throw new Error('write');
          return;
        }
        await base.setItem(key, value);
      },
    };
    await assert.rejects(createUserStateStore(backend).save(account, 'user-a'), Error, failure);
    assert.strictEqual(items.get(USER_STATE_KEY), original, failure);
    assert.strictEqual(items.get(secondary), reordered, failure);
    assert.strictEqual(items.get(`${LEGACY_BACKUP_KEY}:preserved:4`), '{bad', failure);
  }
});

test('retry after a primary write commits then rejects reuses the committed bytes', async () => {
  const secondary = `${LEGACY_BACKUP_KEY}:preserved:2`;
  const items = new Map([[USER_STATE_KEY, original], [secondary, reordered]]);
  const base = backendFor(items);
  let fail = true;
  const backend = {
    ...base,
    setItem: async (key: string, value: string) => {
      await base.setItem(key, value);
      if (key === LEGACY_BACKUP_KEY && fail) { fail = false; throw new Error('unknown write outcome'); }
    },
  };
  await assert.rejects(createUserStateStore(backend).save(account, 'user-a'), /unknown write outcome/);
  assert.strictEqual(items.get(USER_STATE_KEY), original);
  assert.strictEqual(items.get(LEGACY_BACKUP_KEY), reordered);
  await createUserStateStore(backend).save(account, 'user-a');
  assert.strictEqual(items.get(LEGACY_BACKUP_KEY), reordered);
  assert.strictEqual(items.get(secondary), reordered);
  assert.deepStrictEqual([...items.keys()].sort(), [LEGACY_BACKUP_KEY, USER_STATE_KEY, secondary].sort());
  assert.deepStrictEqual(JSON.parse(items.get(USER_STATE_KEY)!).state, account);
});
