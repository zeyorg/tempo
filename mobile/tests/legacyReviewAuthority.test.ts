import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';
import { completeLegacyBackupAdd } from '../src/shared/lib/legacyBackup';
import { buildLegacyCopyReview, showLegacyBackupPrompt as realLegacyPrompt } from '../src/shared/lib/legacyBackupPrompt';
import { createLegacyBackupStore, LEGACY_BACKUP_KEY, keepLegacyCopy, deleteLegacyCopy } from '../src/storage/legacyBackupStore';
import { serializeCopy } from '../src/storage/preservedCopies';
import type { LegacyBackup } from '../src/storage/legacyBackupStore';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');
const flushReview = () => new Promise<void>(resolve => setImmediate(resolve));

function reviewHarness(mismatchedPrimary = false, removeMismatchGuard = false, keptPrimary = false, mismatchedSecondary = false, secondaryCount = 0, useRealPrompt = false, unreadableOnly = false, terminalFailure = false, removeSecondaryErrorGuard = false, removeNextAuthGuard = false, removeDeleteAuthGuard = false, removeSecondaryAuthGuard = false, removeBusyGuard = false) {
  let source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8').replace(/\r\n/g, '\n');
  if (removeBusyGuard) {
    const guard = 'if (legacyReviewBusyRef.current > 0) { legacyReviewRearmPendingRef.current = true; return; }';
    assert.ok(source.includes(guard), 'busy-guard mutant must target the actual guard');
    source = source.replace(guard, '');
  }
  if (removeSecondaryAuthGuard) {
    const guard = 'const isReviewCurrent = () => !legacyBackupUncertainRef.current && active && ownerIdRef.current === signedInOwner && hasReviewAuth();';
    assert.ok(source.includes(guard));
    source = source.replace(guard, 'const isReviewCurrent = () => !legacyBackupUncertainRef.current && active && ownerIdRef.current === signedInOwner;');
  }
  if (removeDeleteAuthGuard) {
    const guard = 'deleteLegacyBackup(entries, () => !legacyBackupUncertainRef.current && active && ownerIdRef.current === signedInOwner && hasReviewAuth())';
    assert.ok(source.includes(guard));
    source = source.replace(guard, 'deleteLegacyBackup(entries, () => !legacyBackupUncertainRef.current && active && ownerIdRef.current === signedInOwner)');
  }
  if (removeNextAuthGuard) {
    const guard = "if (option.action !== 'deleteAll' && hasReviewAuth()) showStep(index + 1);";
    assert.ok(source.includes(guard));
    source = source.replace(guard, "if (option.action !== 'deleteAll') showStep(index + 1);");
  }
  if (removeSecondaryErrorGuard) {
    const guard = "if (active && ownerIdRef.current === signedInOwner && hasReviewAuth()) presentLegacyDialog('Could not update the old copies'";
    assert.ok(source.includes(guard), 'mutation must target the secondary error guard');
    source = source.replace(guard, "if (hasReviewAuth()) presentLegacyDialog('Could not update the old copies'");
  }
  if (removeMismatchGuard) {
    const guard = 'if (entries.some(copy => copy.backup && copy.backup.ownerId !== null && copy.backup.ownerId !== signedInOwner)) {';
    assert.ok(source.includes(guard), 'mutation must target the actual mismatch guard');
    source = source.replace(guard, 'if (false) {');
  }
  const start = source.indexOf('  useEffect(() => {\n    if (loading || legacyBackupPromptShownRef.current) return;');
  const end = source.indexOf('\n  }, [loading, legacyBackupCheck, prepareUserState, schedulePersistenceRetry, setUserStateAndRef]);', start);
  assert.ok(start >= 0 && end > start);
  const js = ts.transpile(source.slice(start, end) + '\n  }, [loading, legacyBackupCheck, prepareUserState, schedulePersistenceRetry, setUserStateAndRef]);');
  const ownerIdRef = { current: 'owner-a' };
  const authenticatedOwnerIdRef = { current: 'owner-a' as string | null };
  const authIdentityResolvedRef = { current: true };
  const revenueCatAccountGenerationRef = { current: 0 };
  const activeRepGenerationRef = { current: 0 };
  const ast = ts.createSourceFile('AppRoot.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let observer: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'observeAuthenticatedOwner'
      && node.initializer && ts.isCallExpression(node.initializer)) {
      const callback = node.initializer.arguments[0];
      if (ts.isArrowFunction(callback)) observer = callback;
    }
    ts.forEachChild(node, visit);
  };
  visit(ast);
  assert.ok(observer, 'expected the real auth-owner observer');
  const observerScope = {
    authIdentityResolvedRef, authenticatedOwnerIdRef, revenueCatAccountGenerationRef, activeRepGenerationRef,
    refreshRevenueCatEntitlement: () => Promise.resolve(), setRevenueCatEntitlement: () => {},
    setRevenueCatPlanDetails: () => {}, setActiveRepGenerationVersion: () => {}, PAYWALL_LIVE: false,
  };
  const observerJs = ts.transpile(`return (${observer.getText(ast)});`);
  // Only the local application callback is evaluated; test inputs are not executable source.
  const observeOwner: (owner: string | null) => void = new Function(...Object.keys(observerScope), observerJs)(...Object.values(observerScope));
  const backup: LegacyBackup = { version: 1, ownerId: mismatchedPrimary ? 'owner-b' : null, status: keptPrimary ? 'kept' : 'pending', savedAt: 1, missingReps: 1, missingNotes: 0, legacy: { sessions: [], onboardingComplete: true } as LegacyBackup['legacy'] };
  const currentCopy = { current: backup };
  const userStateRef = { current: { sessions: [], onboardingComplete: true } as LegacyBackup['legacy'] };
  const calls = { saves: 0, keeps: 0, deletes: 0 };
  const shown = { current: false };
  const alerts: string[] = [];
  const dialogs: Array<{ title: string; body: string; buttons: Array<{ text: string; onPress?: () => void }> }> = [];
  let extraCopies: Array<{ key: string; index: number; backup: LegacyBackup | null }> = Array.from({ length: secondaryCount }, (_, i) => ({ key: `${LEGACY_BACKUP_KEY}:preserved:${i + 1}`, index: i + 1, backup: { ...backup, status: 'pending' as const, savedAt: i + 2 } }));
  let choices!: { onAdd: () => void; onKeepAccountOnly: () => void; onCancel?: () => void };
  let onSave = async () => {};
  let onKeep = async () => {};
  let onDeleteCopy = async () => {};
  let loadError: Error | null = null;
  let onDelete = async (_expected?: readonly { key: string; raw: string | null }[], _isCurrent?: () => boolean) => {};
  let deleteExpected: readonly { key: string; raw: string | null }[] | undefined;
  let deleteIsCurrent: (() => boolean) | undefined;
  let copyIsCurrent: (() => boolean) | undefined;
  let cleanup: (() => void) | undefined;
  let copyCreated: (() => void) | undefined;
  let check = 0;
  const listedCounts: number[] = [];
  let activeDialog: typeof dialogs[number] | undefined;
  let overlaps = 0;
  const dialogQueue: typeof dialogs = [];
  // Mirrors the app-controlled modal: the queue head is the one visible dialog and later prompts wait in order.
  const syncVisibleDialog = () => {
    const head = dialogQueue[0];
    if (head === activeDialog) return;
    if (activeDialog && head) overlaps++;
    activeDialog = head;
    if (head) { alerts.push(head.title); dialogs.push(head); }
  };
  const presentDialog = (title: string, body: string, buttons: typeof dialogs[number]['buttons']) => {
    dialogQueue.push({ title, body, buttons });
    syncVisibleDialog();
  };
  let runEffect = () => {};
  const rearmPending = { current: false };
  const barrier = createPersistenceBarrier(() => terminalFailure);
  barrier.markLoadSucceeded();
  const bindings = {
    setUserStateAndRef: () => {},
    useEffect: (fn: () => void | (() => void)) => { cleanup = fn() || undefined; }, loading: false, legacyBackupPromptShownRef: shown, legacyBackupUncertainRef: { current: false }, legacyReviewRearmPendingRef: rearmPending, legacyReviewBusyRef: { current: 0 },
    legacyBackupCheck: 0, setLegacyBackupCheck: (update: (count: number) => number) => {
      check = update(check);
      setImmediate(() => { cleanup?.(); runEffect(); });
    }, prepareUserState: (_previous: unknown, next: unknown) => next, schedulePersistenceRetry: () => {},
    ownerIdRef, userStateRef, revenueCatAccountGenerationRef, authIdentityResolvedRef, authenticatedOwnerIdRef,
    listLegacyCopies: async () => { listedCounts.push(extraCopies.length); return unreadableOnly ? [{ key: LEGACY_BACKUP_KEY, index: 0, backup: null, raw: 'unreadable bytes' }] : mismatchedPrimary || mismatchedSecondary ? [
      { key: LEGACY_BACKUP_KEY, index: 0, backup },
      { key: `${LEGACY_BACKUP_KEY}:preserved:1`, index: 1, backup: { ...backup, ownerId: mismatchedSecondary ? 'owner-b' : null } },
      { key: `${LEGACY_BACKUP_KEY}:preserved:2`, index: 2, backup: null },
    ] : [{ key: LEGACY_BACKUP_KEY, index: 0, backup, raw: JSON.stringify(backup) }, ...extraCopies.map(copy => ({ ...copy, raw: copy.backup ? JSON.stringify(copy.backup) : 'unreadable' }))]; },
    loadLegacyBackup: async () => { if (loadError) throw loadError; return currentCopy.current; },
    buildLegacyCopyReview: mismatchedPrimary || mismatchedSecondary || secondaryCount || unreadableOnly ? buildLegacyCopyReview : () => [{ key: LEGACY_BACKUP_KEY, options: [{ action: 'add' }] }],
    showLegacyBackupPrompt: useRealPrompt ? realLegacyPrompt : (_backup: unknown, next: typeof choices) => { alerts.push('primary'); choices = next; },
    addLegacyItemsToAccount: (state: unknown) => state,
    completeLegacyBackupAdd,
    keepLegacyBackup: async (_backup: unknown, isCurrent?: () => boolean) => { calls.keeps++; copyIsCurrent = isCurrent; await onKeep(); },
    deleteLegacyBackup: async (expected?: typeof deleteExpected, isCurrent?: () => boolean) => { calls.deletes++; deleteExpected = expected; deleteIsCurrent = isCurrent; await onDelete(expected, isCurrent); },
    deleteLegacyCopy: async (_key: string, _backup: unknown, isCurrent?: () => boolean) => { calls.deletes++; copyIsCurrent = isCurrent; await onDeleteCopy(); },
    keepLegacyCopy: async (_key: string, _backup: unknown, isCurrent?: () => boolean) => { calls.keeps++; copyIsCurrent = isCurrent; await onKeep(); },
    saveUserState: async () => { calls.saves++; await onSave(); },
    persistenceBarrierRef: { current: barrier },
    setUserStateRaw: (next: typeof userStateRef.current) => { userStateRef.current = next; },
    Alert: { alert: (title: string, body: string, buttons: Array<{ text: string; onPress?: () => void }>) => presentDialog(title, body, buttons) },
    presentLegacyDialog: (title: string, body: string, buttons: Array<{ text: string; onPress?: () => void }>) => presentDialog(title, body, buttons),
  };
  // Only trusted, checked-in application source is evaluated by this test harness.
  runEffect = () => new Function(...Object.keys(bindings), js)(...Object.values(bindings));
  const subscription = 'useEffect(() => subscribeLegacyBackupCreated(() => {\n    legacyReviewRearmPendingRef.current = true;\n    setLegacyBackupCheck(count => count + 1);\n  }), []);';
  assert.ok(source.includes(subscription));
  new Function('useEffect', 'subscribeLegacyBackupCreated', 'setLegacyBackupCheck', 'legacyReviewRearmPendingRef', ts.transpile(subscription))(
    (fn: () => unknown) => fn(), (listener: () => void) => { copyCreated = listener; return () => {}; }, bindings.setLegacyBackupCheck, rearmPending,
  );
  runEffect();
  const press = (label: string) => {
    assert.ok(activeDialog, 'expected an active alert');
    const button = activeDialog.buttons.find(item => item.text === label);
    assert.ok(button, `missing alert button: ${label}`);
    dialogQueue.shift();
    activeDialog = undefined;
    button.onPress?.();
    syncVisibleDialog();
  };
  return { ownerIdRef, observeOwner, barrier, currentCopy, backup, userStateRef, calls, shown, alerts, dialogs, listedCounts, choices: () => choices, deleteExpected: () => deleteExpected, deleteIsCurrent: () => deleteIsCurrent, copyIsCurrent: () => copyIsCurrent, notifyCopyCreated: () => { assert.ok(copyCreated); copyCreated(); }, press, overlaps: () => overlaps, onSave: (fn: () => Promise<void>) => { onSave = fn; }, onKeep: (fn: () => Promise<void>) => { onKeep = fn; }, onDeleteCopy: (fn: () => Promise<void>) => { onDeleteCopy = fn; }, setLoadError: (error: Error | null) => { loadError = error; }, onDelete: (fn: typeof onDelete) => { onDelete = fn; }, setExtraCopies: (copies: typeof extraCopies) => { extraCopies = copies; } };
}

test('a new copy is reconsidered after dismissing a different-owner notice', async () => {
  const h = reviewHarness(true);
  await flushReview();
  h.notifyCopyCreated();
  await flushReview();
  const listedBeforeDismiss = h.listedCounts.length;
  h.press('OK');
  await flushReview();
  await flushReview();
  assert.ok(h.listedCounts.length > listedBeforeDismiss, 'dismissing the notice must trigger a fresh listing');
});

test('a notification before the primary delete confirmation does not overlap a replacement review', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  await flushReview();
  h.notifyCopyCreated();
  h.press('Keep my account only');
  assert.strictEqual(h.dialogs.at(-1)?.title, 'Keep my account only?', 'the delete confirmation should appear');
  await flushReview();
  await flushReview();
  assert.strictEqual(h.overlaps(), 0, 'a replacement review must wait for the confirmation to close');
  assert.strictEqual(h.calls.deletes, 0);
});

test('a cancelled Add waiting in the queue does not suppress later review', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  let started!: () => void;
  let release!: () => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const pending = new Promise<void>(resolve => { release = resolve; });
  await flushReview();
  const blocker = h.barrier.runExact(async () => { started(); await pending; });
  await entered;
  h.press('Add to my account');
  h.observeOwner('owner-b');
  h.ownerIdRef.current = 'owner-b';
  release();
  await blocker;
  await flushReview();
  await flushReview();
  assert.strictEqual(h.calls.saves, 0, 'the cancelled Add must not dispatch a save');
  h.shown.current = false;
  h.notifyCopyCreated();
  await flushReview();
  await flushReview();
  assert.ok(h.dialogs.length > 1, 'another account can review copies after a confirmed no-write cancellation');
});

test('a transient old-copy read failure keeps Add queued until retry', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  await flushReview();
  h.setLoadError(new Error('fake read failure'));
  h.press('Add to my account');
  await flushReview();
  assert.strictEqual(h.calls.saves, 0);
  assert.strictEqual(h.barrier.hasPending(), true);
  assert.ok(!h.alerts.includes('Could not add the old data'), 'current behavior does not report a pending read failure');
  h.setLoadError(null);
  await h.barrier.retry();
  await flushReview();
  assert.strictEqual(h.calls.saves, 1);
  assert.strictEqual(h.calls.keeps, 1);
  assert.strictEqual(h.barrier.hasPending(), false);
});

test('a changed source copy before the first Add save triggers a fresh review', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  await flushReview();
  h.currentCopy.current = { ...h.backup, savedAt: h.backup.savedAt + 1 };
  const listingsBefore = h.listedCounts.length;
  h.press('Add to my account');
  await flushReview();
  await flushReview();
  assert.strictEqual(h.calls.saves, 0);
  assert.strictEqual(h.calls.keeps, 0);
  assert.ok(h.listedCounts.length > listingsBefore, 'the changed copy should be listed again');
  assert.ok(!h.alerts.includes('Could not add the old data'), 'a confirmed no-write mismatch is not an uncertain write');
});

test('a changed source copy after an Add save keeps the uncertain outcome warning', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  h.onSave(async () => {
    h.currentCopy.current = { ...h.backup, savedAt: h.backup.savedAt + 1 };
    h.userStateRef.current = { ...h.userStateRef.current };
  });
  await flushReview();
  h.press('Add to my account');
  await flushReview();
  await flushReview();
  assert.strictEqual(h.calls.saves, 1);
  assert.strictEqual(h.calls.keeps, 0);
  assert.ok(h.alerts.includes('Could not add the old data'), 'a dispatched save must retain uncertain-outcome containment');
});

test('Add refuses a review from an earlier auth generation', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  await flushReview();
  h.observeOwner('owner-b');
  h.observeOwner('owner-a');
  h.press('Add to my account');
  await flushReview();
  await flushReview();
  assert.strictEqual(h.calls.saves, 0, 'a stale review must not dispatch Add');
  assert.strictEqual(h.calls.keeps, 0);
});

test('Add refuses while the authenticated account differs from the displayed cache owner', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  await flushReview();
  h.observeOwner('owner-b');
  h.press('Add to my account');
  await flushReview();
  await flushReview();
  assert.strictEqual(h.calls.saves, 0, 'a mismatched authenticated account must not dispatch the Add');
  assert.strictEqual(h.calls.keeps, 0);
  assert.ok(h.alerts.includes('Account not ready'), 'the user must be told why the Add did not start');
});

test('a held Add cannot mark an old copy kept after an A-to-B-to-A owner transition', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  let started!: () => void;
  let release!: () => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const pending = new Promise<void>(resolve => { release = resolve; });
  h.onSave(async () => { started(); await pending; });
  await flushReview();
  h.press('Add to my account');
  await entered;
  h.observeOwner('owner-b');
  h.ownerIdRef.current = 'owner-b';
  h.observeOwner('owner-a');
  h.ownerIdRef.current = 'owner-a';
  release();
  await flushReview();
  await flushReview();
  assert.strictEqual(h.calls.keeps, 0, 'a stale Add must not mark the copy kept');
  assert.ok(!h.alerts.includes('Could not add the old data'), 'a stale Add must not display an error to the new session');
});

for (const mutant of [false, true]) test(`a successful stale secondary Keep is contained (mutant=${mutant})`, async () => {
  const h = reviewHarness(false, false, true, false, 2, false, false, false, false, mutant);
  let started!: () => void;
  let release!: () => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const pending = new Promise<void>(resolve => { release = resolve; });
  h.onKeep(async () => { started(); await pending; });
  await flushReview();
  h.press('Keep');
  await entered;
  h.observeOwner('owner-b');
  h.observeOwner('owner-a');
  release();
  await flushReview();
  await flushReview();
  assert.strictEqual(h.dialogs.length, mutant ? 2 : 1, 'a stale completion must not show another copy without the guard');
});

for (const action of ['primary-delete', 'secondary-keep'] as const) {
  test(`${action} does not display an error after auth A-to-B-to-A`, async () => {
    const h = action === 'primary-delete' ? reviewHarness(false, false, false, false, 0, true) : reviewHarness(false, false, true, false, 1);
    let started!: () => void;
    let reject!: (error: Error) => void;
    const entered = new Promise<void>(resolve => { started = resolve; });
    const pending = new Promise<void>((_resolve, fail) => { reject = fail; });
    if (action === 'primary-delete') h.onDelete(async () => { started(); await pending; });
    else h.onKeep(async () => { started(); await pending; });
    await flushReview();
    if (action === 'primary-delete') { h.press('Keep my account only'); h.press('Delete all old copies'); }
    else h.press('Keep');
    await entered;
    h.observeOwner('owner-b');
    h.observeOwner('owner-a');
    reject(new Error('fake failure'));
    await flushReview();
    await flushReview();
    assert.ok(!h.alerts.includes(action === 'primary-delete' ? 'Could not delete the old copies' : 'Could not update the old copies'));
  });
}

test('a failed secondary-copy update displays its error only to the reviewing owner', async () => {
  for (const [switchOwner, mutant] of [[false, false], [true, false], [true, true]]) {
    const h = reviewHarness(false, false, true, false, 1, false, false, false, mutant);
    let started!: () => void;
    let reject!: (error: Error) => void;
    const entered = new Promise<void>(resolve => { started = resolve; });
    const pending = new Promise<void>((_resolve, fail) => { reject = fail; });
    h.onKeep(async () => { started(); await pending; });
    await flushReview();
    h.press('Keep');
    await entered;
    if (switchOwner) h.ownerIdRef.current = 'owner-b';
    reject(new Error('failed'));
    await flushReview();
    await flushReview();
    assert.strictEqual(h.alerts.includes('Could not update the old copies'), !switchOwner || mutant);
  }
});

// TEM-326: a secondary copy that fails to keep must stay in front of the user. Advancing here
// would hide the failure behind the next copy's prompt.
test('a failed secondary Keep does not advance to the next copy', async () => {
  const h = reviewHarness(false, false, true, false, 2);
  let started!: () => void;
  let reject!: (error: Error) => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const pending = new Promise<void>((_resolve, fail) => { reject = fail; });
  h.onKeep(async () => { started(); await pending; });
  await flushReview();
  assert.strictEqual(h.dialogs[0].title, 'Another old copy');
  h.press('Keep');
  await entered;
  reject(new Error('failed'));
  await flushReview();
  await flushReview();
  assert.deepStrictEqual(h.dialogs.map(dialog => dialog.title), ['Another old copy', 'Could not update the old copies']);
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 1, deletes: 0 });
});

// TEM-326: the same rule for a confirmed deletion, which has one more dialog in front of it.
test('a failed secondary Delete does not advance to the next copy', async () => {
  const h = reviewHarness(false, false, true, false, 2);
  let started!: () => void;
  let reject!: (error: Error) => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const pending = new Promise<void>((_resolve, fail) => { reject = fail; });
  h.onDeleteCopy(async () => { started(); await pending; });
  await flushReview();
  h.press('Delete');
  assert.strictEqual(h.dialogs[1].title, 'Delete this old copy?');
  h.press('Delete');
  await entered;
  reject(new Error('failed'));
  await flushReview();
  await flushReview();
  assert.deepStrictEqual(h.dialogs.map(dialog => dialog.title), ['Another old copy', 'Delete this old copy?', 'Could not update the old copies']);
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 1 });
});

test('a failed old-owner deletion does not display its error to the next owner', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  let started!: () => void;
  let reject!: (error: Error) => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const pending = new Promise<void>((_resolve, fail) => { reject = fail; });
  h.onDelete(async () => { started(); await pending; });
  await flushReview();
  h.press('Keep my account only');
  h.press('Delete all old copies');
  await entered;
  h.ownerIdRef.current = 'owner-b';
  reject(new Error('failed'));
  await flushReview();
  await flushReview();
  assert.ok(!h.alerts.includes('Could not delete the old copies'));
});

test('primary review adds the old data when no notification interrupts it', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  await flushReview();
  h.press('Add to my account');
  await flushReview();
  await flushReview();
  assert.strictEqual(h.calls.saves, 1);
  assert.strictEqual(h.calls.keeps, 1);
});

test('an unconfirmed old-data add reports uncertainty instead of promising no data was lost', async () => {
  const h = reviewHarness(false, false, false, false, 0, true, false, true);
  await flushReview();
  h.onSave(async () => { throw new Error('write outcome unknown'); });
  h.press('Add to my account');
  await flushReview();
  await flushReview();
  const notice = h.dialogs.find(dialog => dialog.title === 'Could not add the old data');
  assert.ok(notice, 'expected the add failure notice');
  assert.doesNotMatch(notice.body, /nothing is lost/i);
  assert.match(notice.body, /check|uncertain|confirm/i);
  assert.strictEqual(h.calls.keeps, 0);
  const count = h.dialogs.length;
  h.press('OK');
  await flushReview();
  await flushReview();
  assert.strictEqual(h.dialogs.length, count, 'a terminal save failure must not reopen an unusable Add action');
});

test('an unconfirmed old-copy update does not reopen destructive choices', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  await flushReview();
  h.onKeep(async () => { throw new Error('copy update failed'); });
  h.press('Add to my account');
  await flushReview();
  await flushReview();
  assert.strictEqual(h.dialogs.at(-1)?.title, 'Could not add the old data');
  const count = h.dialogs.length;
  h.press('OK');
  await flushReview();
  await flushReview();
  assert.strictEqual(h.dialogs.length, count, 'an uncertain update must not offer bulk deletion');
  h.ownerIdRef.current = 'owner-b';
  h.shown.current = false;
  h.notifyCopyCreated();
  await flushReview();
  await flushReview();
  assert.strictEqual(h.dialogs.length, count, 'a later owner and notification must not bypass the uncertainty latch');
});

test('a stale Add failure does not show an alert to the next owner or reopen review', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  await flushReview();
  let started!: () => void;
  let fail!: (error: Error) => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const pending = new Promise<void>((_resolve, reject) => { fail = reject; });
  h.onKeep(async () => { started(); await pending; });
  h.press('Add to my account');
  await entered;
  h.ownerIdRef.current = 'owner-b';
  fail(new Error('copy update outcome unknown'));
  await flushReview();
  await flushReview();
  assert.strictEqual(h.dialogs.length, 1, 'the next owner must not see the old owner\'s failure');
  h.shown.current = false;
  h.notifyCopyCreated();
  await flushReview();
  await flushReview();
  assert.strictEqual(h.dialogs.length, 1, 'a stale failure must still prevent destructive review');
});

test('a replacement review waits for a pending primary bulk deletion', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  await flushReview();
  let started!: () => void;
  let release!: () => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  h.onDelete(async () => { started(); await held; });
  h.press('Keep my account only');
  h.press('Delete all old copies');
  await entered;
  h.ownerIdRef.current = 'owner-b';
  h.shown.current = false;
  h.notifyCopyCreated();
  await flushReview();
  const countWhilePending = h.dialogs.length;
  release();
  await flushReview();
  await flushReview();
  assert.strictEqual(countWhilePending, 2, 'relisting must wait for bulk deletion');
});

for (const operation of ['keep', 'delete'] as const) {
  test(`a replacement review waits for a pending secondary ${operation}`, async () => {
    const h = reviewHarness(false, false, true, false, 1);
    await flushReview();
    let started!: () => void;
    let release!: () => void;
    const entered = new Promise<void>(resolve => { started = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    if (operation === 'keep') h.onKeep(async () => { started(); await held; });
    else h.onDeleteCopy(async () => { started(); await held; });
    h.press(operation === 'keep' ? 'Keep' : 'Delete');
    if (operation === 'delete') h.press('Delete');
    await entered;
    h.ownerIdRef.current = 'owner-b';
    h.shown.current = false;
    h.notifyCopyCreated();
    await flushReview();
    const countWhilePending = h.dialogs.length;
    release();
    await flushReview();
    await flushReview();
    assert.strictEqual(countWhilePending, operation === 'keep' ? 1 : 2, 'relisting must wait for the operation');
  });
}

test('a replacement review waits until a dispatched Add has settled', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  await flushReview();
  let entered!: () => void;
  let fail!: (error: Error) => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const held = new Promise<void>((_resolve, reject) => { fail = reject; });
  h.onKeep(async () => { entered(); await held; });
  h.press('Add to my account');
  await started;
  h.ownerIdRef.current = 'owner-b';
  h.shown.current = false;
  h.notifyCopyCreated();
  await flushReview();
  const displayedWhilePending = h.dialogs.length;
  fail(new Error('copy update outcome unknown'));
  await flushReview();
  await flushReview();
  assert.strictEqual(displayedWhilePending, 1, 'a new review must not be offered while Add is unresolved');
  assert.strictEqual(h.calls.deletes, 0);
  assert.strictEqual(h.dialogs.length, 1, 'an uncertain Add must keep later destructive review closed');
});

test('a delayed Add failure disables a later review if the busy guard is removed', async () => {
  const h = reviewHarness(false, false, false, false, 0, true, false, false, false, false, false, false, true);
  await flushReview();
  let started!: () => void;
  let fail!: (error: Error) => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const pending = new Promise<void>((_resolve, reject) => { fail = reject; });
  h.onKeep(async () => { started(); await pending; });
  h.press('Add to my account');
  await entered;
  h.ownerIdRef.current = 'owner-b';
  h.observeOwner('owner-b');
  h.shown.current = false;
  h.notifyCopyCreated();
  await flushReview();
  assert.strictEqual(h.dialogs.length, 2, 'the later review must actually be displayed');
  fail(new Error('copy update outcome unknown'));
  await flushReview();
  const count = h.dialogs.length;
  h.press('Keep my account only');
  await flushReview();
  assert.strictEqual(h.dialogs.length, count, 'an uncertainty latch must stop even the confirmation');
  assert.strictEqual(h.calls.deletes, 0);
});

test('a delayed Add failure invalidates an open later confirmation if the busy guard is removed', async () => {
  const h = reviewHarness(false, false, false, false, 0, true, false, false, false, false, false, false, true);
  await flushReview();
  let started!: () => void;
  let fail!: (error: Error) => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const pending = new Promise<void>((_resolve, reject) => { fail = reject; });
  h.onKeep(async () => { started(); await pending; });
  h.press('Add to my account');
  await entered;
  h.ownerIdRef.current = 'owner-b';
  h.observeOwner('owner-b');
  h.shown.current = false;
  h.notifyCopyCreated();
  await flushReview();
  h.press('Keep my account only');
  assert.strictEqual(h.dialogs.at(-1)?.title, 'Keep my account only?');
  fail(new Error('copy update outcome unknown'));
  await flushReview();
  h.press('Delete all old copies');
  await flushReview();
  assert.strictEqual(h.calls.deletes, 0);
});

test('a copy notification during a running Add reopens the replacement review when the Add completes', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  await flushReview();
  let release!: () => void;
  let entered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  h.onSave(async () => { entered(); await gate; });
  h.press('Add to my account');
  await started;
  h.notifyCopyCreated();
  await flushReview();
  const before = h.dialogs.length;
  assert.strictEqual(h.overlaps(), 0);
  release();
  for (let i = 0; i < 4; i++) await flushReview();
  assert.strictEqual(h.dialogs.length, before + 1, 'the replacement review must open once the Add settles');
  assert.strictEqual(h.overlaps(), 0);
});

test('new-copy notification rearms stale review after the old alert is dismissed', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  await flushReview();
  assert.strictEqual(h.dialogs.length, 1);
  h.setExtraCopies([{ key: `${LEGACY_BACKUP_KEY}:preserved:1`, index: 1, backup: { ...h.backup, savedAt: 2 } }]);
  h.notifyCopyCreated();
  await flushReview();
  assert.strictEqual(h.dialogs.length, 1, 'a replacement must not overlap the displayed alert');
  h.press('Add to my account');
  await flushReview();
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
  assert.strictEqual(h.overlaps(), 0);
  assert.strictEqual(h.dialogs.length, 2, 'dismissal should trigger a fresh review');
  assert.strictEqual(h.listedCounts.at(-1), 1, 'fresh review must list the added copy');
});

for (const label of ['Cancel', 'Delete all old copies']) {
  test(`new-copy notification rearms a stale primary confirmation on ${label}`, async () => {
    const h = reviewHarness(false, false, false, false, 0, true);
    await flushReview();
    h.press('Keep my account only');
    assert.strictEqual(h.dialogs.length, 2);
    h.setExtraCopies([{ key: `${LEGACY_BACKUP_KEY}:preserved:1`, index: 1, backup: { ...h.backup, savedAt: 2 } }]);
    h.notifyCopyCreated();
    await flushReview();
    assert.strictEqual(h.dialogs.length, 2);
    h.press(label);
    await flushReview();
    assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
    assert.strictEqual(h.overlaps(), 0);
    assert.strictEqual(h.dialogs.length, 3, 'dismissal should trigger a fresh review');
    assert.strictEqual(h.listedCounts.at(-1), 1, 'fresh review must list the added copy');
  });
}

for (const label of ['Keep', 'Delete']) {
  test(`new-copy notification rearms a stale secondary review on ${label}`, async () => {
    const h = reviewHarness(false, false, true, false, 1, true);
    await flushReview();
    assert.strictEqual(h.dialogs[0].title, 'Another old copy');
    h.setExtraCopies([
      { key: `${LEGACY_BACKUP_KEY}:preserved:1`, index: 1, backup: { ...h.backup, status: 'pending' } },
      { key: `${LEGACY_BACKUP_KEY}:preserved:2`, index: 2, backup: { ...h.backup, status: 'pending', savedAt: 2 } },
    ]);
    h.notifyCopyCreated();
    await flushReview();
    assert.strictEqual(h.dialogs.length, 1);
    h.press(label);
    await flushReview();
    assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
    assert.strictEqual(h.overlaps(), 0);
    assert.strictEqual(h.dialogs.length, 2);
    assert.strictEqual(h.listedCounts.at(-1), 2);
  });
}

for (const action of ['primary-add', 'secondary-keep', 'secondary-delete'] as const) {
  test(`${action} forwards a live owner guard to storage`, async () => {
    const h = action === 'primary-add' ? reviewHarness() : reviewHarness(false, false, true, false, 1);
    await flushReview();
    if (action === 'primary-add') h.choices().onAdd();
    else {
      h.press(action === 'secondary-keep' ? 'Keep' : 'Delete');
      if (action === 'secondary-delete') h.press('Delete');
    }
    await flushReview();
    assert.strictEqual(h.copyIsCurrent()?.(), true);
    h.ownerIdRef.current = 'owner-b';
    assert.strictEqual(h.copyIsCurrent()?.(), false);
  });
}

test('primary bulk confirmation forwards exact reviewed bytes to storage', async () => {
  const h = reviewHarness();
  await flushReview();
  h.choices().onKeepAccountOnly();
  await flushReview();
  assert.deepStrictEqual(h.deleteExpected()?.map(({ key, raw }) => ({ key, raw })), [{ key: LEGACY_BACKUP_KEY, raw: JSON.stringify(h.backup) }]);
  assert.strictEqual(h.deleteIsCurrent()?.(), true);
  h.ownerIdRef.current = 'owner-b';
  assert.strictEqual(h.deleteIsCurrent()?.(), false);
});

for (const mutant of [false, true]) test(`queued bulk deletion checks auth after A-to-B-to-A (mutant=${mutant})`, async () => {
  const h = reviewHarness(false, false, false, false, 0, true, false, false, false, false, mutant);
  const raw = JSON.stringify(h.backup);
  const values = new Map([[LEGACY_BACKUP_KEY, raw]]);
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key: string, value: string) => { values.set(key, value); },
    removeItem: async (key: string) => { values.delete(key); },
  };
  let entered!: () => void;
  let release!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const hold = new Promise<void>(resolve => { release = resolve; });
  const blocker = serializeCopy(LEGACY_BACKUP_KEY, async () => { entered(); await hold; });
  await started;
  h.onDelete((expected, isCurrent) => createLegacyBackupStore(backend).clear(expected, isCurrent));
  await flushReview();
  h.press('Keep my account only');
  h.press('Delete all old copies');
  h.observeOwner('owner-b');
  h.observeOwner('owner-a');
  release();
  await blocker;
  await flushReview();
  await flushReview();
  assert.strictEqual(values.get(LEGACY_BACKUP_KEY), mutant ? undefined : raw);
  assert.strictEqual(values.size, mutant ? 0 : 1);
});

for (const action of ['Keep', 'Delete'] as const) for (const mutant of [false, true]) test(`queued secondary ${action} checks auth after A-to-B-to-A (mutant=${mutant})`, async () => {
  const h = reviewHarness(false, false, true, false, 1, false, false, false, false, false, false, mutant);
  const key = `${LEGACY_BACKUP_KEY}:preserved:1`;
  const copy: LegacyBackup = { ...h.backup, status: 'pending', savedAt: 2 };
  const raw = JSON.stringify(copy);
  const values = new Map([[key, raw]]);
  const backend = {
    getItem: async (item: string) => values.get(item) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (item: string, value: string) => { values.set(item, value); },
    removeItem: async (item: string) => { values.delete(item); },
  };
  let entered!: () => void;
  let release!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const hold = new Promise<void>(resolve => { release = resolve; });
  const blocker = serializeCopy(LEGACY_BACKUP_KEY, async () => { entered(); await hold; });
  await started;
  if (action === 'Keep') h.onKeep(() => keepLegacyCopy(backend, key, copy, h.copyIsCurrent()));
  else h.onDeleteCopy(() => deleteLegacyCopy(backend, key, copy, h.copyIsCurrent()));
  await flushReview();
  h.press(action);
  if (action === 'Delete') h.press('Delete');
  h.observeOwner('owner-b');
  h.observeOwner('owner-a');
  release();
  await blocker;
  await flushReview();
  await flushReview();
  assert.strictEqual(values.get(key), mutant ? (action === 'Keep' ? JSON.stringify({ ...copy, status: 'kept' }) : undefined) : raw);
});

test('an auth transition invalidates the live bulk-delete predicate after dispatch', async () => {
  const h = reviewHarness(false, false, false, false, 0, true);
  let started!: () => void;
  let release!: () => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const pending = new Promise<void>(resolve => { release = resolve; });
  h.onDelete(async () => { started(); await pending; });
  await flushReview();
  h.press('Keep my account only');
  h.press('Delete all old copies');
  await entered;
  assert.strictEqual(h.deleteIsCurrent()?.(), true);
  h.observeOwner('owner-b');
  h.observeOwner('owner-a');
  assert.strictEqual(h.deleteIsCurrent()?.(), false);
  release();
  await flushReview();
});

for (const action of ['primary', 'secondary'] as const) {
  test(`${action} deletion confirmation rejects an auth-only A-to-B-to-A transition`, async () => {
    const h = action === 'primary' ? reviewHarness(false, false, false, false, 0, true) : reviewHarness(false, false, true, false, 1);
    await flushReview();
    h.press(action === 'primary' ? 'Keep my account only' : 'Delete');
    h.observeOwner('owner-b');
    h.observeOwner('owner-a');
    h.press(action === 'primary' ? 'Delete all old copies' : 'Delete');
    await flushReview();
    assert.strictEqual(h.calls.deletes, 0, 'a stale confirmation must not dispatch deletion');
  });
}

test('unreadable-only bulk confirmation forwards exact reviewed bytes to storage', async () => {
  const h = reviewHarness(false, false, false, false, 0, false, true);
  await flushReview();
  h.press('Keep my account only');
  h.press('Delete all old copies');
  await flushReview();
  assert.deepStrictEqual(h.deleteExpected()?.map(({ key, raw }) => ({ key, raw })), [{ key: LEGACY_BACKUP_KEY, raw: 'unreadable bytes' }]);
  assert.strictEqual(h.deleteIsCurrent()?.(), true);
  h.ownerIdRef.current = 'owner-b';
  assert.strictEqual(h.deleteIsCurrent()?.(), false);
});

test('primary confirmation displays its destructive warning through the AppRoot wrapper', async () => {
  const h = reviewHarness(false, false, false, false, 1, true);
  await flushReview();
  assert.strictEqual(h.dialogs[0].title, 'Old data on this phone');
  h.press('Keep my account only');
  assert.strictEqual(h.dialogs[1].title, 'Keep my account only?');
  assert.match(h.dialogs[1].body, /permanently deletes all old copies/i);
  assert.match(h.dialogs[1].body, /including any data that was not added/i);
  assert.match(h.dialogs[1].body, /can't be undone/i);
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
});

test('cancelling secondary deletion returns to that copy and can continue review', async () => {
  const h = reviewHarness(false, false, true, false, 2);
  await flushReview();
  assert.strictEqual(h.dialogs[0].title, 'Another old copy');
  h.press('Delete');
  assert.strictEqual(h.dialogs[1].title, 'Delete this old copy?');
  h.press('Cancel');
  assert.strictEqual(h.dialogs[2]?.title, 'Another old copy');
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
  h.press('Keep');
  await flushReview();
  assert.strictEqual(h.calls.keeps, 1);
  assert.strictEqual(h.dialogs[3]?.title, 'Another old copy');
});

test('primary cancel reopens only while the reviewed owner remains current', async () => {
  const h = reviewHarness();
  await flushReview();
  assert.deepStrictEqual(h.alerts, ['primary']);
  h.choices().onCancel?.();
  assert.deepStrictEqual(h.alerts, ['primary', 'primary']);
  h.ownerIdRef.current = 'owner-b';
  h.choices().onCancel?.();
  assert.deepStrictEqual(h.alerts, ['primary', 'primary']);
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
});

test('secondary cancel does not reopen after an owner change', async () => {
  const h = reviewHarness(false, false, true, false, 1);
  await flushReview();
  h.press('Delete');
  assert.strictEqual(h.dialogs[1].title, 'Delete this old copy?');
  h.ownerIdRef.current = 'owner-b';
  h.press('Cancel');
  assert.strictEqual(h.dialogs.length, 2);
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
});

test('real store refuses a late different-owner copy through the review callback', async () => {
  const h = reviewHarness();
  const secondary = `${LEGACY_BACKUP_KEY}:preserved:1`;
  const values = new Map([[LEGACY_BACKUP_KEY, JSON.stringify(h.backup)]]);
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key: string, value: string) => { values.set(key, value); },
    removeItem: async (key: string) => { values.delete(key); },
  };
  const store = createLegacyBackupStore(backend);
  h.onDelete((expected, isCurrent) => store.clear(expected, isCurrent));
  await flushReview();
  const late = { ...h.backup, ownerId: 'owner-b' };
  values.set(secondary, JSON.stringify(late));
  h.setExtraCopies([{ key: secondary, index: 1, backup: late }]);
  h.choices().onKeepAccountOnly();
  await flushReview();
  await flushReview();
  assert.strictEqual(h.calls.deletes, 1);
  assert.strictEqual(values.get(secondary), JSON.stringify(late));
  assert.strictEqual(values.get(LEGACY_BACKUP_KEY), JSON.stringify(h.backup));
});

test('characterizes bulk deletion requested after a different-owner copy appears', async () => {
  const h = reviewHarness();
  await flushReview();
  h.setExtraCopies([{ key: `${LEGACY_BACKUP_KEY}:preserved:1`, index: 1, backup: { ...h.backup, ownerId: 'owner-b' } }]);
  h.choices().onKeepAccountOnly();
  await flushReview();
  assert.strictEqual(h.calls.deletes, 1, 'the current callback requests bulk deletion without relisting copies');
});

test('changing the adopted owner rearms copy review without repeating for same-owner edits', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const ast = ts.createSourceFile('AppRoot.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const effects: ts.ArrowFunction[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect'
      && node.arguments[0] && ts.isArrowFunction(node.arguments[0])
      && node.arguments[0].getText(ast).includes('legacyBackupReviewOwnerRef')) effects.push(node.arguments[0]);
    ts.forEachChild(node, visit);
  };
  visit(ast);
  assert.strictEqual(effects.length, 1, 'owner changes must rearm the review effect');
  const code = ts.transpile(`return (${effects[0].getText(ast)});`);
  const ownerIdRef = { current: 'owner-a' };
  const legacyBackupReviewOwnerRef = { current: 'owner-a' };
  const legacyBackupPromptShownRef = { current: true };
  let checks = 0;
  const run = Function('ownerIdRef', 'legacyBackupReviewOwnerRef', 'legacyBackupPromptShownRef', 'setLegacyBackupCheck', code)(
    ownerIdRef, legacyBackupReviewOwnerRef, legacyBackupPromptShownRef, () => { checks++; },
  ) as () => void;
  run();
  assert.strictEqual(checks, 0);
  ownerIdRef.current = 'owner-b';
  run();
  assert.strictEqual(legacyBackupPromptShownRef.current, false);
  assert.strictEqual(checks, 1);
  legacyBackupPromptShownRef.current = true;
  run();
  assert.strictEqual(checks, 1);
  assert.strictEqual(legacyBackupPromptShownRef.current, true);
  const effectText = effects[0].getText(ast);
  assert.ok(effectText.includes('setLegacyBackupCheck(count => count + 1)'));
  const mutantCode = ts.transpile(`return (${effectText.replace('setLegacyBackupCheck(count => count + 1)', 'undefined')});`);
  legacyBackupReviewOwnerRef.current = 'owner-a';
  const mutant = Function('ownerIdRef', 'legacyBackupReviewOwnerRef', 'legacyBackupPromptShownRef', 'setLegacyBackupCheck', mutantCode)(
    ownerIdRef, legacyBackupReviewOwnerRef, legacyBackupPromptShownRef, () => { checks++; },
  ) as () => void;
  mutant();
  assert.strictEqual(checks, 1, 'without the recheck trigger the corrected-owner review remains suppressed');
});

test('mismatched secondary never exposes bulk delete from a matching primary', async () => {
  const h = reviewHarness(false, false, false, true);
  await flushReview();
  assert.strictEqual(h.dialogs.length, 1);
  assert.deepStrictEqual(h.dialogs[0].buttons.map(button => button.text), ['OK']);
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
});

test('kept mismatched primary and unreadable copy never offer bulk deletion', async () => {
  const h = reviewHarness(true, false, true);
  await flushReview();
  assert.strictEqual(h.dialogs.length, 1);
  assert.ok(h.dialogs[0].body.includes('1 old copy cannot be read'));
  assert.ok(h.dialogs[0].buttons.every(button => !/delete|add|account only/i.test(button.text)));
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
});

test('mismatched primary warns about unreadable copies without offering deletion', async () => {
  const h = reviewHarness(true);
  await flushReview();
  assert.strictEqual(h.dialogs.length, 1, 'show a notice rather than silently stopping');
  assert.ok(h.dialogs[0].body.includes('1 old copy cannot be read'));
  assert.ok(h.dialogs[0].body.includes('stay on this phone'));
  assert.ok(h.dialogs[0].body.includes('for later review'));
  assert.deepStrictEqual(h.dialogs[0].buttons.map(button => button.text), ['OK']);
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
});

test('mismatch notice has no callback that could act after the account changes', async () => {
  const h = reviewHarness(true);
  await flushReview();
  assert.strictEqual(h.dialogs.length, 1);
  h.ownerIdRef.current = 'owner-c';
  h.dialogs[0].buttons[0].onPress?.();
  assert.strictEqual(h.dialogs.length, 1);
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
});

test('removing the mismatch guard exposes the primary prompt instead of the safe notice', async () => {
  const h = reviewHarness(true, true);
  await flushReview();
  assert.deepStrictEqual(h.alerts, ['primary']);
  assert.strictEqual(h.dialogs.length, 0);
});

test('mismatched legacy review shows a notice without changing any copy', async () => {
  const h = reviewHarness(true);
  await flushReview();
  assert.strictEqual(h.shown.current, true);
  assert.deepStrictEqual(h.alerts, ['Old data on this phone']);
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
});

test('legacy main review callbacks cannot act after their displayed account changes', async () => {
  const h = reviewHarness();
  await flushReview();
  h.ownerIdRef.current = 'owner-b';
  h.choices().onAdd();
  h.choices().onKeepAccountOnly();
  await flushReview();
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
});

test('legacy Add refuses a source copy replaced after the prompt was displayed', async () => {
  const h = reviewHarness();
  await flushReview();
  h.currentCopy.current = { ...h.backup, savedAt: 2 };
  h.choices().onAdd();
  await flushReview();
  assert.deepStrictEqual(h.calls, { saves: 0, keeps: 0, deletes: 0 });
});

test('legacy Add does not mark a replacement copy kept after a pending save', async () => {
  const h = reviewHarness();
  await flushReview();
  h.onSave(async () => { h.currentCopy.current = { ...h.backup, savedAt: 2 }; });
  h.choices().onAdd();
  await flushReview();
  assert.strictEqual(h.calls.saves, 1);
  assert.strictEqual(h.calls.keeps, 0);
});

test('legacy Add still saves and marks an unchanged reviewed copy kept', async () => {
  const h = reviewHarness();
  await flushReview();
  h.choices().onAdd();
  await flushReview();
  assert.deepStrictEqual(h.calls, { saves: 1, keeps: 1, deletes: 0 });
});

for (const operation of ['primary', 'keep', 'delete'] as const) {
  test(`legacy ${operation} rollback preserves both a replacement and the reviewed bytes`, async () => {
    const h = reviewHarness();
    await flushReview();
    const key = operation === 'primary' ? LEGACY_BACKUP_KEY : `${LEGACY_BACKUP_KEY}:preserved:1`;
    const original = JSON.stringify(h.backup);
    const replacement = JSON.stringify({ ...h.backup, savedAt: 2 });
    const values = new Map([[key, original]]);
    let fail = true;
    const backend = {
      getItem: async (k: string) => values.get(k) ?? null,
      setItem: async (k: string, raw: string) => {
        if (k === key && fail && operation !== 'delete') {
          fail = false;
          values.set(k, replacement);
          throw new Error('unknown write result with replacement');
        }
        values.set(k, raw);
      },
      removeItem: async (k: string) => {
        if (k === key && fail) {
          fail = false;
          values.set(k, replacement);
          throw new Error('unknown delete result with replacement');
        }
        values.delete(k);
      },
      getAllKeys: async () => [...values.keys()],
    };
    const action = operation === 'primary' ? createLegacyBackupStore(backend).markKept(h.backup)
      : (operation === 'keep' ? keepLegacyCopy : deleteLegacyCopy)(backend, key, h.backup);
    await assert.rejects(action);
    assert.strictEqual(values.get(key), replacement, 'rollback must not overwrite a distinct replacement');
    assert.ok([...values.values()].includes(original), 'retain the originally reviewed bytes as a separate copy');
  });
}

for (const operation of ['primary', 'keep', 'delete'] as const) {
  test(`legacy ${operation} rollback preserves unreadable replacement bytes`, async () => {
    const h = reviewHarness();
    await flushReview();
    const key = operation === 'primary' ? LEGACY_BACKUP_KEY : `${LEGACY_BACKUP_KEY}:preserved:1`;
    const original = JSON.stringify(h.backup);
    const replacement = 'unreadable replacement bytes';
    const values = new Map([[key, original]]);
    let fail = true;
    const backend = {
      getItem: async (k: string) => values.get(k) ?? null,
      setItem: async (k: string, value: string) => {
        if (k === key && fail && operation !== 'delete') {
          fail = false;
          values.set(k, replacement);
          throw new Error('unknown write result with replacement');
        }
        values.set(k, value);
      },
      removeItem: async (k: string) => {
        if (k === key && fail) {
          fail = false;
          values.set(k, replacement);
          throw new Error('unknown delete result with replacement');
        }
        values.delete(k);
      },
      getAllKeys: async () => [...values.keys()],
    };
    const action = operation === 'primary' ? createLegacyBackupStore(backend).markKept(h.backup)
      : (operation === 'keep' ? keepLegacyCopy : deleteLegacyCopy)(backend, key, h.backup);
    await assert.rejects(action);
    assert.ok([...values.values()].includes(original), 'reviewed bytes must remain');
    assert.ok([...values.values()].includes(replacement), 'unreadable replacement bytes must remain');
  });
}

test('legacy rollback refuses to overwrite an unreadable replacement when its read fails', async () => {
  const h = reviewHarness();
  const original = JSON.stringify(h.backup);
  const values = new Map([[LEGACY_BACKUP_KEY, original]]);
  let readFailure = false;
  let updateAttempted = false;
  const backend = {
    getItem: async (key: string) => {
      if (readFailure) { readFailure = false; throw new Error('rollback read failed'); }
      return values.get(key) ?? null;
    },
    getAllKeys: async () => [...values.keys()],
    setItem: async (key: string, value: string) => {
      if (!updateAttempted) {
        updateAttempted = true;
        values.set(key, 'unreadable replacement bytes');
        readFailure = true;
        throw new Error('unknown write result');
      }
      values.set(key, value);
    },
    removeItem: async (key: string) => { values.delete(key); },
  };
  await assert.rejects(createLegacyBackupStore(backend).markKept(h.backup), /restore failed/);
  assert.strictEqual(values.get(LEGACY_BACKUP_KEY), 'unreadable replacement bytes');
});

test('legacy rollback does not overwrite unreadable bytes when preserving them fails', async () => {
  const h = reviewHarness();
  const original = JSON.stringify(h.backup);
  const values = new Map([[LEGACY_BACKUP_KEY, original]]);
  let failedUpdate = false;
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key: string, value: string) => {
      if (!failedUpdate) {
        failedUpdate = true;
        values.set(key, 'unreadable replacement bytes');
        throw new Error('unknown write result');
      }
      if (key !== LEGACY_BACKUP_KEY) throw new Error('preservation failed');
      values.set(key, value);
    },
    removeItem: async (key: string) => { values.delete(key); },
  };
  await assert.rejects(createLegacyBackupStore(backend).markKept(h.backup), /restore failed/);
  assert.strictEqual(values.get(LEGACY_BACKUP_KEY), 'unreadable replacement bytes');
});

for (const failure of ['corrupt', 'write-then-reject'] as const) {
  test(`legacy primary marking restores reviewed bytes after ${failure}`, async () => {
    const h = reviewHarness();
    await flushReview();
    const original = JSON.stringify(h.backup);
    const values = new Map([[LEGACY_BACKUP_KEY, original]]);
    let fail = true;
    const backend = {
      getItem: async (key: string) => values.get(key) ?? null,
      setItem: async (key: string, raw: string) => {
        if (fail) {
          fail = false;
          values.set(key, failure === 'corrupt' ? 'damaged bytes' : raw);
          if (failure === 'write-then-reject') throw new Error('write result unknown');
          return;
        }
        values.set(key, raw);
      },
      removeItem: async (key: string) => { values.delete(key); },
      getAllKeys: async () => [...values.keys()],
    };
    await assert.rejects(createLegacyBackupStore(backend).markKept(h.backup));
    assert.strictEqual(values.get(LEGACY_BACKUP_KEY), original);
  });
}

for (const operation of ['keep', 'delete', 'primary'] as const) {
  test(`legacy ${operation} refuses replacement bytes under the reviewed key`, async () => {
    const h = reviewHarness();
    await flushReview();
    const key = operation === 'primary' ? LEGACY_BACKUP_KEY : `${LEGACY_BACKUP_KEY}:preserved:1`;
    const replacement = JSON.stringify({ ...h.backup, savedAt: 2 });
    const values = new Map([[key, replacement]]);
    const backend = {
      getItem: async (k: string) => values.get(k) ?? null,
      setItem: async (k: string, value: string) => { values.set(k, value); },
      removeItem: async (k: string) => { values.delete(k); },
      getAllKeys: async () => [...values.keys()],
    };
    // The review identity is optional for existing callers, supplied by the UI.
    if (operation === 'primary') {
      await assert.rejects(createLegacyBackupStore(backend).markKept(h.backup), /changed/i);
    } else {
      await assert.rejects((operation === 'keep' ? keepLegacyCopy : deleteLegacyCopy)(backend, key, h.backup), /changed/i);
    }
    assert.strictEqual(values.get(key), replacement);
  });
}
