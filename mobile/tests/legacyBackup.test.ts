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

test('old-copy Add does not resurrect reps excluded by an account history reset', () => {
  const account = state({ sessionHistoryResetAt: 1_000 });
  const legacy = state({ sessions: [{ ...rep('before'), startTime: 999 }, rep('at-cutoff'), { ...rep('after'), startTime: 1_001 }], shutdownNotes: [note('n1')] });
  const merged = lib().addLegacyItemsToAccount(account, legacy);
  assert.deepStrictEqual(merged.sessions.map((item: { id: string }) => item.id), ['after']);
  assert.deepStrictEqual(merged.shutdownNotes, [note('n1')], 'history reset does not delete end-of-day notes');
  assert.strictEqual(merged.sessionHistoryResetAt, 1_000);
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

test('the prompt explains what Add and Keep do to the old copy', () => {
  const text = prompt().legacyBackupPromptText({ reps: 2, notes: 1 });
  assert.strictEqual(text.title, 'Old data on this phone');
  assert.match(text.message, /Found 2 reps and 1 end-of-day note saved on this phone before you signed in\./);
  assert.match(text.message, /Add to my account adds only the reps and end-of-day notes it is missing\. The old copies stay on this phone\./);
  assert.match(text.message, /Keep my account only deletes all old copies from this phone\./);
});

test('the Keep my account only confirmation warns that the old copy is deleted, not merged', () => {
  const confirmation = prompt().legacyBackupKeepOnlyConfirmationText();
  assert.strictEqual(confirmation.title, 'Keep my account only?');
  assert.match(confirmation.message, /permanently deletes all old copies from this phone/i);
  assert.match(confirmation.message, /data that was not added to your account/i);
  assert.match(confirmation.message, /account data is not affected/i);
  assert.match(confirmation.message, /can't be undone/i);
});

test('Add to my account copies the missing items without deleting the backup', () => {
  const calls: Array<{ title: string; buttons?: Array<{ text: string; onPress?: () => void }> }> = [];
  let added = 0;
  prompt().showLegacyBackupPrompt(
    { version: 1, status: 'pending', ownerId: 'user-a', savedAt: 1, missingReps: 2, missingNotes: 1, legacy: state() },
    { onAdd: () => { added += 1; }, onKeepAccountOnly: () => {} },
    (title: string, _message: string, buttons: Array<{ text: string; onPress?: () => void }>) => {
      calls.push({ title, buttons });
    },
  );

  assert.deepStrictEqual(calls[0].buttons?.map(button => button.text), ['Add to my account', 'Keep my account only']);
  calls[0].buttons?.find(button => button.text === 'Add to my account')?.onPress?.();
  assert.strictEqual(added, 1);
  assert.strictEqual(calls.length, 1);
});

test('legacy Add persists the merged account state before marking the backup kept', async () => {
  const order: string[] = [];
  const merged = state({ sessions: [rep('old-rep')] });

  await lib().completeLegacyBackupAdd(
    merged,
    async (savedState: { sessions: Array<{ id: string }> }) => {
      order.push('persist');
      assert.deepStrictEqual(savedState.sessions.map(session => session.id), ['old-rep']);
      return true;
    },
    async () => { order.push('kept'); },
  );

  assert.deepStrictEqual(order, ['persist', 'kept']);
});

test('legacy Add does not mark the backup kept when persistence fails', async () => {
  let kept = false;
  await assert.rejects(
    lib().completeLegacyBackupAdd(
      state(),
      async () => { throw new Error('disk busy'); },
      async () => { kept = true; },
    ),
    /disk busy/,
  );
  assert.strictEqual(kept, false);
});

test('legacy Add does not mark the backup kept when the persistence barrier refuses the write', async () => {
  let kept = false;
  await assert.rejects(
    lib().completeLegacyBackupAdd(state(), async () => false, async () => { kept = true; }),
    /not persisted/,
  );
  assert.strictEqual(kept, false);
});

test('cancelling the primary deletion confirmation returns to review without deleting', () => {
  const calls: Array<{ buttons?: Array<{ text: string; onPress?: () => void }> }> = [];
  let cancelled = 0;
  let deleted = 0;
  prompt().showLegacyBackupPrompt(
    { version: 1, status: 'pending', ownerId: 'user-a', savedAt: 1, missingReps: 2, missingNotes: 1, legacy: state() },
    { onAdd: () => {}, onKeepAccountOnly: () => { deleted++; }, onCancel: () => { cancelled++; } },
    (_title: string, _message: string, buttons: Array<{ text: string; onPress?: () => void }>) => { calls.push({ buttons }); },
  );
  calls[0].buttons?.find(button => button.text === 'Keep my account only')?.onPress?.();
  calls[1].buttons?.find(button => button.text === 'Cancel')?.onPress?.();
  assert.strictEqual(cancelled, 1);
  assert.strictEqual(deleted, 0);
});

test('Keep my account only deletes all old copies after confirmation', () => {
  const calls: Array<{ title: string; message?: string; buttons?: Array<{ text: string; onPress?: () => void }> }> = [];
  let kept = 0;
  const show = () => prompt().showLegacyBackupPrompt(
    { version: 1, status: 'pending', ownerId: 'user-a', savedAt: 1, missingReps: 2, missingNotes: 1, legacy: state() },
    { onAdd: () => {}, onKeepAccountOnly: () => { kept += 1; } },
    (title: string, message: string, buttons: Array<{ text: string; onPress?: () => void }>) => {
      calls.push({ title, message, buttons });
    },
  );

  show();
  calls[0].buttons?.find(button => button.text === 'Keep my account only')?.onPress?.();
  assert.strictEqual(calls[1].title, 'Keep my account only?');
  assert.strictEqual(kept, 0);
  calls[1].buttons?.find(button => button.text === 'Cancel')?.onPress?.();
  assert.strictEqual(kept, 0);

  show();
  calls[2].buttons?.find(button => button.text === 'Keep my account only')?.onPress?.();
  calls[3].buttons?.find(button => button.text === 'Delete all old copies')?.onPress?.();
  assert.strictEqual(kept, 1);
});
