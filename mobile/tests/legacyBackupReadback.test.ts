import { createUserStateStore, USER_STATE_KEY } from '../src/storage/userStateStore';
import { LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const legacy = { sessions: [{ id: 'old', startTime: 1000, endTime: 2000 }], shutdownNotes: [], onboardingComplete: true };
const account = { sessions: [], shutdownNotes: [], onboardingComplete: true };

function setup(mode: 'corrupt' | 'missing' | 'reject' | 'normal', existingBackup?: string) {
  const original = JSON.stringify({ version: 1, state: legacy });
  const items = new Map<string, string>([[USER_STATE_KEY, original]]);
  if (existingBackup !== undefined) items.set(LEGACY_BACKUP_KEY, existingBackup);
  let backupWrites = 0;
  let notifications = 0;
  const backend = {
    async getItem(key: string) { return items.get(key) ?? null; },
    async getAllKeys() { return [...items.keys()]; },
    async removeItem(key: string) { items.delete(key); },
    async setItem(key: string, value: string) {
      if ((key === LEGACY_BACKUP_KEY || key.startsWith(`${LEGACY_BACKUP_KEY}:preserved:`)) && ++backupWrites === 1) {
        if (mode === 'corrupt') { items.set(key, 'corrupted'); return; }
        if (mode === 'missing') { items.delete(key); return; }
        if (mode === 'reject') { items.set(key, value); throw new Error('write rejected'); }
      }
      items.set(key, value);
    },
  };
  const store = createUserStateStore(backend, { onLegacyBackupCreated: () => { notifications++; } });
  return { items, original, store, get backupWrites() { return backupWrites; }, get notifications() { return notifications; } };
}

for (const mode of ['corrupt', 'missing', 'reject'] as const) {
  test(`legacy replacement preserves primary when initial backup write is ${mode}`, async () => {
    const fixture = setup(mode);
    await assert.rejects(() => fixture.store.save(account, 'user-a'));
    assert.strictEqual(fixture.backupWrites, 1);
    assert.strictEqual(fixture.items.get(USER_STATE_KEY), fixture.original);
    assert.strictEqual(fixture.notifications, 0);
  });

  test(`legacy replacement preserves primary and matching backup when new backup write is ${mode}`, async () => {
    const existing = JSON.stringify({ version: 1, status: 'kept', ownerId: 'previous', savedAt: 1, missingReps: 0, missingNotes: 0, legacy });
    const fixture = setup(mode, existing);
    await assert.rejects(() => fixture.store.save(account, 'user-a'));
    assert.strictEqual(fixture.backupWrites, 1);
    assert.strictEqual(fixture.items.get(USER_STATE_KEY), fixture.original);
    assert.strictEqual(fixture.items.get(LEGACY_BACKUP_KEY), existing);
    assert.strictEqual(fixture.notifications, 0);
  });
}

for (const status of ['pending', 'kept'] as const) {
  test(`legacy replacement accepts a hidden backup behind an existing ${status} primary and preserves copies on retry`, async () => {
    const existing = JSON.stringify({ version: 1, status, ownerId: 'previous', savedAt: 1, missingReps: 0, missingNotes: 0, legacy: account });
    const fixture = setup('normal', existing);
    await fixture.store.save(account, 'user-a');
    assert.strictEqual(JSON.parse(fixture.items.get(USER_STATE_KEY)!).ownerId, 'user-a');
    assert.strictEqual(fixture.items.get(LEGACY_BACKUP_KEY), existing);
    assert.strictEqual(fixture.notifications, 1);
    assert.ok([...fixture.items.keys()].some(key => key.startsWith(`${LEGACY_BACKUP_KEY}:preserved:`)));
    const afterSave = new Map(fixture.items);
    await fixture.store.save(account, 'user-a');
    assert.deepStrictEqual(fixture.items, afterSave);
  });
}

test('legacy replacement refuses retry after a corrupt primary backup without changing any saved bytes', async () => {
  const fixture = setup('corrupt');
  await assert.rejects(() => fixture.store.save(account, 'user-a'));
  const damaged = fixture.items.get(LEGACY_BACKUP_KEY);
  await assert.rejects(() => fixture.store.save(account, 'user-a'));
  assert.strictEqual(fixture.items.get(USER_STATE_KEY), fixture.original);
  assert.strictEqual(fixture.items.get(LEGACY_BACKUP_KEY), damaged);
  assert.strictEqual(fixture.notifications, 0);
  assert.ok([...fixture.items.keys()].some(key => key.startsWith(`${LEGACY_BACKUP_KEY}:preserved:`)));
});

test('legacy replacement accepts an exact matching secondary behind a different primary and preserves copies on retry', async () => {
  const now = Date.now;
  Date.now = () => 123;
  try {
    const primary = JSON.stringify({ version: 1, status: 'kept', ownerId: 'other', savedAt: 1, missingReps: 0, missingNotes: 0, legacy: account });
    const secondary = JSON.stringify({ version: 1, status: 'pending', ownerId: 'user-a', savedAt: 123, missingReps: 1, missingNotes: 0, legacy });
    const fixture = setup('normal', primary);
    const key = `${LEGACY_BACKUP_KEY}:preserved:2`;
    fixture.items.set(key, secondary);
    await fixture.store.save(account, 'user-a');
    assert.strictEqual(JSON.parse(fixture.items.get(USER_STATE_KEY)!).ownerId, 'user-a');
    assert.strictEqual(fixture.items.get(LEGACY_BACKUP_KEY), primary);
    assert.strictEqual(fixture.items.get(key), secondary);
    assert.strictEqual(fixture.notifications, 1);
    const afterSave = new Map(fixture.items);
    assert.strictEqual(fixture.backupWrites, 0);
    await fixture.store.save(account, 'user-a');
    assert.deepStrictEqual(fixture.items, afterSave);
  } finally { Date.now = now; }
});

test('legacy replacement retries a missing backup and preserves a pre-existing secondary', async () => {
  const fixture = setup('missing');
  const key = `${LEGACY_BACKUP_KEY}:preserved:2`;
  fixture.items.set(key, 'older secondary bytes');
  await assert.rejects(() => fixture.store.save(account, 'user-a'));
  assert.strictEqual(fixture.items.get(USER_STATE_KEY), fixture.original);
  await fixture.store.save(account, 'user-a');
  assert.strictEqual(fixture.items.get(key), 'older secondary bytes');
  assert.strictEqual(JSON.parse(fixture.items.get(LEGACY_BACKUP_KEY)!).legacy.sessions[0].id, 'old');
  assert.strictEqual(JSON.parse(fixture.items.get(USER_STATE_KEY)!).ownerId, 'user-a');
  assert.strictEqual(fixture.notifications, 1);
});

test('legacy replacement accepts the exact backup already readable at the primary key', async () => {
  const now = Date.now;
  Date.now = () => 123;
  try {
    const existing = JSON.stringify({ version: 1, status: 'pending', ownerId: 'user-a', savedAt: 123, missingReps: 1, missingNotes: 0, legacy });
    const fixture = setup('normal', existing);
    await fixture.store.save(account, 'user-a');
    assert.strictEqual(fixture.items.get(LEGACY_BACKUP_KEY), existing);
    assert.strictEqual(fixture.backupWrites, 0);
    assert.strictEqual(JSON.parse(fixture.items.get(USER_STATE_KEY)!).ownerId, 'user-a');
    assert.strictEqual(fixture.notifications, 1);
  } finally { Date.now = now; }
});

test('legacy replacement saves a verified backup before replacing primary', async () => {
  const fixture = setup('normal');
  await fixture.store.save(account, 'user-a');
  assert.strictEqual(fixture.backupWrites, 1);
  assert.strictEqual(JSON.parse(fixture.items.get(LEGACY_BACKUP_KEY)!).legacy.sessions[0].id, 'old');
  assert.strictEqual(JSON.parse(fixture.items.get(USER_STATE_KEY)!).ownerId, 'user-a');
  assert.strictEqual(fixture.notifications, 1);
});
