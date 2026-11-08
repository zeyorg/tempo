// F-058: the app wiring. AppRoot cannot be rendered by this repo's test runner, so the
// connections are checked against the source (same approach as notificationAccountLifecycleRegression).
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const read = (relative: string) => fs.readFileSync(path.join(__dirname, relative), 'utf8');

test('F-058: review starts from the copy review model, including unreadable-only entries', () => {
  const appRoot = read('../src/app/AppRoot.tsx');
  assert.match(appRoot, /listLegacyCopies\(\)/);
  assert.match(appRoot, /buildLegacyCopyReview\(entries\)/);
});

test('F-058: an unreadable-only review can be deferred without changing storage', async () => {
  const source = read('../src/app/AppRoot.tsx').replace(/\r\n/g, '\n');
  const start = source.indexOf('  useEffect(() => {\n    if (loading || legacyBackupPromptShownRef.current) return;');
  const end = source.indexOf('\n  }, [loading, legacyBackupCheck, prepareUserState, schedulePersistenceRetry, setUserStateAndRef]);', start);
  assert.ok(start >= 0 && end > start, 'legacy effect must be present');
  const effect = source.slice(start, end) + '\n  }, [loading, legacyBackupCheck, prepareUserState, schedulePersistenceRetry, setUserStateAndRef]);';
  const ts = require('typescript') as typeof import('typescript');
  const js = ts.transpile(effect, { target: ts.ScriptTarget.ES2020 });
  const prompts: { title: string; buttons: { text: string; onPress?: () => void }[] }[] = [];
  let writes = 0;
  const shown = { current: false };
  const bindings = {
    setUserStateAndRef: () => {},
    useEffect: (fn: () => void) => fn(), loading: false, legacyBackupPromptShownRef: shown, legacyBackupUncertainRef: { current: false }, legacyReviewBusyRef: { current: 0 }, legacyReviewRearmPendingRef: { current: false },
    legacyBackupCheck: 0, prepareUserState: () => {}, schedulePersistenceRetry: () => {},
    ownerIdRef: { current: 'owner' }, revenueCatAccountGenerationRef: { current: 0 }, authIdentityResolvedRef: { current: true }, authenticatedOwnerIdRef: { current: 'owner' },
    loadLegacyBackup: async () => null,
    listLegacyCopies: async () => [{ key: 'broken', index: 0, backup: null }],
    ...require('../src/shared/lib/legacyBackupPrompt'),
    deleteLegacyBackup: async () => { writes++; },
    keepLegacyCopy: async () => { writes++; }, deleteLegacyCopy: async () => { writes++; },
    Alert: { alert: (title: string, _message: string, buttons: typeof prompts[number]['buttons']) => prompts.push({ title, buttons }) },
    presentLegacyDialog: (title: string, _message: string, buttons: typeof prompts[number]['buttons']) => { prompts.push({ title, buttons }); },
  };
  new Function(...Object.keys(bindings), js)(...Object.values(bindings));
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(prompts.length, 1, 'unreadable copies must open a review');
  const later = prompts[0].buttons.find(button => button.text === 'Not now');
  assert.ok(later, 'unreadable review must allow deferral');
  later?.onPress?.();
  assert.equal(writes, 0);
  assert.equal(shown.current, true);
});

test('F-058: Add publishes no merged state until its save is confirmed', async () => {
  const source = read('../src/app/AppRoot.tsx').replace(/\r\n/g, '\n');
  const start = source.indexOf('  useEffect(() => {\n    if (loading || legacyBackupPromptShownRef.current) return;');
  const end = source.indexOf('\n  }, [loading, legacyBackupCheck, prepareUserState, schedulePersistenceRetry, setUserStateAndRef]);', start);
  assert.ok(start >= 0 && end > start);
  const effect = source.slice(start, end) + '\n  }, [loading, legacyBackupCheck, prepareUserState, schedulePersistenceRetry, setUserStateAndRef]);';
  const ts = require('typescript') as typeof import('typescript');
  const js = ts.transpile(effect, { target: ts.ScriptTarget.ES2020 });
  let resolveSave: () => void = () => {};
  const saved = new Promise<void>(resolve => { resolveSave = resolve; });
  const shown: unknown[] = [];
  let add: () => void = () => {};
  const backup = { status: 'pending', ownerId: null, legacy: {}, missingReps: 1, missingNotes: 0 };
  const previous = { marker: 'old' };
  const next = { marker: 'merged' };
  const userStateRef = { current: previous };
  const bindings = {
    setUserStateAndRef: () => {},
    useEffect: (fn: () => void) => fn(), loading: false, legacyBackupPromptShownRef: { current: false }, legacyBackupUncertainRef: { current: false }, legacyReviewBusyRef: { current: 0 }, legacyReviewRearmPendingRef: { current: false }, setLegacyBackupCheck: () => {},
    legacyBackupCheck: 0, prepareUserState: () => next, schedulePersistenceRetry: () => {},
    ownerIdRef: { current: 'owner' }, userStateRef, revenueCatAccountGenerationRef: { current: 0 }, authIdentityResolvedRef: { current: true }, authenticatedOwnerIdRef: { current: 'owner' },
    loadLegacyBackup: async () => backup,
    listLegacyCopies: async () => [{ key: 'primary', index: 0, backup }],
    buildLegacyCopyReview: () => [{ key: 'primary', options: [{ action: 'add' }] }],
    showLegacyBackupPrompt: (_backup: unknown, choices: { onAdd: () => void }) => { add = choices.onAdd; },
    addLegacyItemsToAccount: () => next,
    completeLegacyBackupAdd: require('../src/shared/lib/legacyBackup').completeLegacyBackupAdd,
    keepLegacyBackup: async () => {}, saveUserState: async () => saved,
    persistenceBarrierRef: { current: { runExact: async (fn: () => Promise<void>) => { await fn(); return true; }, hasPending: () => false } },
    setUserStateRaw: (state: unknown) => shown.push(state),
    publishUserState: (state: typeof previous) => { userStateRef.current = state; shown.push(state); },
    Alert: { alert: () => {} }, presentLegacyDialog: () => {},
  };
  new Function(...Object.keys(bindings), js)(...Object.values(bindings));
  await new Promise<void>(resolve => setImmediate(resolve));
  add();
  assert.deepEqual(shown, [], 'state must not be published during the pending save');
  assert.equal(userStateRef.current, previous);
  resolveSave();
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.deepEqual(shown, [next]);
  assert.equal(userStateRef.current, next);
});

test('F-058: Add retries and preserves edits made during its save', async () => {
  const source = read('../src/app/AppRoot.tsx').replace(/\r\n/g, '\n');
  const start = source.indexOf('  useEffect(() => {\n    if (loading || legacyBackupPromptShownRef.current) return;');
  const end = source.indexOf('\n  }, [loading, legacyBackupCheck, prepareUserState, schedulePersistenceRetry, setUserStateAndRef]);', start);
  assert.ok(start >= 0 && end > start);
  const js = require('typescript').transpile(source.slice(start, end) + '\n  }, [loading, legacyBackupCheck, prepareUserState, schedulePersistenceRetry, setUserStateAndRef]);');
  const barrier = require('../src/shared/lib/persistenceBarrier').createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const old = { edit: 0, merged: false };
  const current = { current: old };
  const writes: typeof old[] = [];
  const shown: typeof old[] = [];
  let add = () => {};
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let retryScheduled = 0;
  let kept = 0;
  const backup = { ownerId: null, legacy: {} };
  const bindings = {
    setUserStateAndRef: () => {},
    useEffect: (fn: () => void) => fn(), loading: false, legacyBackupPromptShownRef: { current: false }, legacyBackupUncertainRef: { current: false }, legacyReviewBusyRef: { current: 0 }, legacyReviewRearmPendingRef: { current: false }, setLegacyBackupCheck: () => {},
    legacyBackupCheck: 0, prepareUserState: (_previous: typeof old, next: typeof old) => next,
    schedulePersistenceRetry: () => { retryScheduled++; }, ownerIdRef: { current: 'owner' }, userStateRef: current, revenueCatAccountGenerationRef: { current: 0 }, authIdentityResolvedRef: { current: true }, authenticatedOwnerIdRef: { current: 'owner' },
    loadLegacyBackup: async () => backup,
    listLegacyCopies: async () => [{ key: 'primary', index: 0, backup }],
    buildLegacyCopyReview: () => [{ key: 'primary', options: [{ action: 'add' }] }],
    showLegacyBackupPrompt: (_backup: unknown, choices: { onAdd: () => void }) => { add = choices.onAdd; },
    addLegacyItemsToAccount: (state: typeof old) => ({ ...state, merged: true }),
    completeLegacyBackupAdd: require('../src/shared/lib/legacyBackup').completeLegacyBackupAdd,
    keepLegacyBackup: async () => { kept++; },
    saveUserState: async (state: typeof old) => {
      writes.push(state);
      if (writes.length === 1) throw new Error('temporary write failure');
      if (writes.length === 2) await held;
    },
    persistenceBarrierRef: { current: barrier },
    setUserStateRaw: (state: typeof old) => shown.push(state),
    publishUserState: (state: typeof old) => { current.current = state; shown.push(state); },
    Alert: { alert: () => {} }, presentLegacyDialog: () => {},
  };
  new Function(...Object.keys(bindings), js)(...Object.values(bindings));
  await new Promise<void>(resolve => setImmediate(resolve));
  add();
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(retryScheduled, 1);
  assert.deepEqual(shown, []);
  const retry = barrier.retry();
  await new Promise<void>(resolve => setImmediate(resolve));
  current.current = { edit: 1, merged: false };
  release();
  await retry;
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.deepEqual(writes, [{ edit: 0, merged: true }, { edit: 0, merged: true }, { edit: 1, merged: true }]);
  assert.deepEqual(shown, [{ edit: 1, merged: true }]);
  assert.deepEqual(current.current, { edit: 1, merged: true });
  assert.equal(kept, 1);
});

test('F-058: AppRoot offers the old-data copy, merges only on the user\'s choice, and deletes accounts through the copy-aware path', () => {
  const appRoot = read('../src/app/AppRoot.tsx');
  assert.match(appRoot, /subscribeLegacyBackupCreated\(\(\) => \{[\s\S]*?setLegacyBackupCheck/);
  assert.match(appRoot, /listLegacyCopies\(\)/);
  assert.match(appRoot, /buildLegacyCopyReview\(entries\)/);
  assert.match(appRoot, /showLegacyBackupPrompt\(backup, \{/);
  assert.match(appRoot, /addLegacyItemsToAccount\(previous, backup\.legacy\)/);
  assert.match(appRoot, /completeLegacyBackupAdd\(/);
  assert.match(appRoot, /completeLocalAccountDeletion\(freshState, deletionOperationId\)/);
  assert.match(appRoot, /prepareLocalAccountReset\(freshState, \{\s*deletesAccount: true,\s*deletedOwnerId: initiatingUserId,\s*operationId: deletionOperationId,/);
});

test('F-058: Add keeps the backup, while Keep my account only deletes it', () => {
  const appRoot = read('../src/app/AppRoot.tsx').replace(/\r\n/g, '\n');
  const addChoice = appRoot.match(/onAdd:\s*\(\)\s*=>\s*\{([\s\S]*?)(?=\n\s*onKeepAccountOnly:)/)?.[1];
  const keepStart = appRoot.indexOf('onKeepAccountOnly:');
  const keepEnd = appRoot.indexOf('\n          },\n        }', keepStart);
  const keepChoice = keepStart >= 0 && keepEnd > keepStart ? appRoot.slice(keepStart, keepEnd) : undefined;
  assert.ok(addChoice, 'Add to my account must have its own callback');
  assert.ok(keepChoice, 'Keep my account only must have its own callback');
  assert.match(addChoice, /addLegacyItemsToAccount\(previous, backup\.legacy\)/);
  assert.match(addChoice, /completeLegacyBackupAdd\(/);
  assert.match(addChoice, /persistenceBarrierRef\.current\.runExact/);
  assert.match(addChoice, /keepLegacyBackup/);
  assert.match(keepChoice, /deleteLegacyBackup\(entries, \(\) => !legacyBackupUncertainRef\.current && active && ownerIdRef\.current === signedInOwner && hasReviewAuth\(\)\)/);
  assert.doesNotMatch(keepChoice, /keepLegacyBackup\(\)/);
});

test('F-058: failed keep-only cleanup tells the user the copy remains on this phone', () => {
  const appRoot = read('../src/app/AppRoot.tsx');
  assert.match(appRoot, /deleteLegacyBackup\(entries, \(\) => !legacyBackupUncertainRef\.current && active && ownerIdRef\.current === signedInOwner && hasReviewAuth\(\)\)\.then\(rearmReview\)\.catch\(err => \{/);
  assert.match(appRoot, /presentLegacyDialog\(\s*'Could not delete the old copies'/);
  assert.match(appRoot, /Some old copies may still be on this phone\. Your account is unchanged\./);
});

test('F-058: the prompt confirms Keep my account only as a destructive choice', () => {
  const prompt = read('../src/shared/lib/legacyBackupPrompt.ts');
  assert.match(prompt, /cancelable: false/);
  assert.match(prompt, /style: 'destructive'/);
  assert.match(prompt, /confirmKeepOnly\(choices\.onKeepAccountOnly, showAlert, choices\.onCancel\)/);
  assert.doesNotMatch(prompt, /text: 'Delete the old data'/);
});

test('F-058: storage exposes the copy-aware deletion and the change listener to the app', () => {
  const storageIndex = read('../src/storage/index.ts');
  assert.match(storageIndex, /export function subscribeLegacyBackupCreated/);
  assert.match(storageIndex, /export async function completeLocalAccountDeletion/);
});
