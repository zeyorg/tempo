// F-058: helpers for the copy of an old, unowned local cache.
declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const lib = () => require('../src/shared/lib/legacyBackup');
const prompt = () => require('../src/shared/lib/legacyBackupPrompt');

const rep = (id: string) => ({ id, startTime: 1_000, endTime: 2_000 });
const note = (id: string) => ({ id, date: '2026-10-01', firstTask: 'Read', openLoops: [], createdAt: 1 });
const state = (overrides: Record<string, unknown> = {}) => ({
  sessions: [],
  shutdownNotes: [],
  onboardingComplete: true,
  ...overrides,
});

test('missingLegacyItems offers only the reps and notes the account does not have', () => {
  const account = state({ sessions: [rep('a'), rep('b')], shutdownNotes: [note('n1')] });
  const legacy = state({ sessions: [rep('a'), rep('c')], shutdownNotes: [note('n1'), note('n2')] });
  const missing = lib().missingLegacyItems(account, legacy);
  assert.deepStrictEqual(missing.reps.map((item: { id: string }) => item.id), ['c']);
  assert.deepStrictEqual(missing.notes.map((item: { id: string }) => item.id), ['n2']);
});

test('missingLegacyItems does not offer back a rep the account deleted', () => {
  const account = state({ sessionTombstones: [{ id: 'gone', deletedAt: 9 }] });
  const legacy = state({ sessions: [rep('gone'), rep('kept')] });
  const missing = lib().missingLegacyItems(account, legacy);
  assert.deepStrictEqual(missing.reps.map((item: { id: string }) => item.id), ['kept']);
});

test('addLegacyItemsToAccount appends the missing items and leaves the rest of the account as it was', () => {
  const account = state({
    sessions: [rep('a')],
    preferences: { notificationsEnabled: true },
    repCategories: [{ id: 'cat' }],
  });
  const legacy = state({
    sessions: [rep('a'), rep('c')],
    preferences: { notificationsEnabled: false },
    repCategories: [{ id: 'old' }],
  });
  const merged = lib().addLegacyItemsToAccount(account, legacy);
  assert.deepStrictEqual(merged.sessions.map((item: { id: string }) => item.id), ['a', 'c']);
  assert.deepStrictEqual(merged.preferences, { notificationsEnabled: true });
  assert.deepStrictEqual(merged.repCategories, [{ id: 'cat' }]);
});

test('addLegacyItemsToAccount does nothing the second time', () => {
  const account = state({ sessions: [rep('a')] });
  const legacy = state({ sessions: [rep('a'), rep('c')] });
  const once = lib().addLegacyItemsToAccount(account, legacy);
  const twice = lib().addLegacyItemsToAccount(once, legacy);
  assert.deepStrictEqual(twice.sessions.map((item: { id: string }) => item.id), ['a', 'c']);
});

test('describeLegacyItems pluralizes reps and notes', () => {
  assert.strictEqual(lib().describeLegacyItems({ reps: 1, notes: 0 }), '1 rep');
  assert.strictEqual(lib().describeLegacyItems({ reps: 2, notes: 0 }), '2 reps');
  assert.strictEqual(lib().describeLegacyItems({ reps: 0, notes: 1 }), '1 end-of-day note');
  assert.strictEqual(lib().describeLegacyItems({ reps: 2, notes: 3 }), '2 reps and 3 end-of-day notes');
});

test('the prompt says what is missing and that a copy stays until the user deletes it', () => {
  const text = prompt().legacyBackupPromptText({ reps: 2, notes: 1 });
  assert.strictEqual(text.title, 'Old data on this phone');
  assert.match(text.message, /Found 2 reps and 1 end-of-day note saved on this phone before you signed in\./);
  assert.match(text.message, /A copy stays on this phone; deleting your account removes it\./);
});
