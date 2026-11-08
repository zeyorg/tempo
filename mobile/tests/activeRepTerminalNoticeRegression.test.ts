import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { isTerminalStorageError, UnconfirmedAccountDeletionError, UnconfirmedLocalRecoveryError, UserStateCacheConflictError } from '../src/storage/userStateStore';

function createNoticeHarness(errors: (Error | null)[], guardedWrite: () => Promise<boolean> = async () => false, beforeWrite: () => Promise<void> = async () => {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('  const activeRepWriteSequenceRef = useRef(0);');
  const endMarker = '  writeActiveRepWithNoticeRef.current = writeActiveRepWithNotice;';
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start);
  const code = ts.transpileModule(`${source.slice(start, end + endMarker.length)}\nreturn { writeActiveRepWithNotice, writeActiveRep, writeActiveRepForCurrentOwner, activeRepWriteRetryActionRef, latestActiveRepWriteRef };`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const notices: string[] = [];
  const writes: unknown[] = [];
  const scope = {
    useRef: (current: unknown) => ({ current }),
    useState: (current: unknown) => [current, (value: string) => notices.push(value)],
    useCallback: (callback: unknown) => callback,
    saveActiveRepToStorage: async (data: unknown) => { writes.push(data); await beforeWrite(); const error = errors.shift(); if (error) throw error; },
    saveActiveRepIfCurrent: guardedWrite,
    getSyncUserId: async () => null,
    observeAuthenticatedOwner: () => {},
    isActiveRepOwnerCurrentForStorageWrite: () => true,
    ownerIdRef: { current: null },
    Platform: { OS: 'ios' },
    Alert: { alert: () => {} },
    console: { warn: () => {} },
    UnconfirmedAccountDeletionError,
    UnconfirmedLocalRecoveryError,
    UserStateCacheConflictError,
    isTerminalStorageError,
  };
  // This evaluates only the checked-in AppRoot callback, never user input.
  const callbacks = new Function(...Object.keys(scope), code)(...Object.values(scope));
  return { ...callbacks, notices, writes, source };
}

test('superseded terminal refusal shows support without replacing the recovery retry', async () => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const rep = { version: 1, ownerId: 'owner-a' };
  const harness = createNoticeHarness([new UnconfirmedAccountDeletionError()], async () => false, () => pending);
  const first = harness.writeActiveRepWithNotice(rep);
  const retry = () => {};
  harness.activeRepWriteRetryActionRef.current = retry;
  assert.strictEqual(await harness.writeActiveRepForCurrentOwner({ version: 1, ownerId: 'owner-b' }), false);
  release();
  await first;
  assert.deepStrictEqual(harness.notices, ['support']);
  assert.strictEqual(harness.latestActiveRepWriteRef.current, rep);
  assert.strictEqual(harness.activeRepWriteRetryActionRef.current, retry);
});

test('a terminal background save failure shows the support notice instead of only logging', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  assert.match(source, /persistUserState\(ownerIdRef\.current\)\.catch\(err => \{[\s\S]*?if \(persistenceBarrierRef\.current\.hasTerminalError\(\)\) showActiveRepWriteFailure\(err\);/);
  assert.match(source, /persistenceBarrierRef\.current\.retry\(\)\.catch\(err => \{[\s\S]*?if \(persistenceBarrierRef\.current\.hasTerminalError\(\)\) showActiveRepWriteFailure\(err\);/);
});

test('a cache conflict shows the terminal support notice instead of a retry', async () => {
  const harness = createNoticeHarness([new UserStateCacheConflictError('user-state cache changed during save')]);
  await harness.writeActiveRepWithNotice({ version: 1 });
  assert.deepStrictEqual(harness.notices, ['support']);
});

test('a recovery-marker refusal shows the terminal support notice instead of a retry', async () => {
  const harness = createNoticeHarness([new UnconfirmedLocalRecoveryError()]);
  await harness.writeActiveRepWithNotice({ version: 1 });
  assert.deepStrictEqual(harness.notices, ['support']);
});

test('terminal rep refusal replaces an open retry notice and preserves the latest rep', async () => {
  const rep = { version: 1 };
  const harness = createNoticeHarness([new Error('storage'), new UnconfirmedAccountDeletionError()]);
  await harness.writeActiveRepWithNotice(rep);
  await harness.writeActiveRepWithNotice(rep);
  assert.deepStrictEqual(harness.notices, ['retry', 'support']);
  assert.strictEqual(harness.latestActiveRepWriteRef.current, rep);
  assert.match(harness.source, /support@focustempo\.app/);
  assert.match(harness.source, /activeRepWriteNotice === 'retry' && <Button/);
});

test('transient failure does not replace an open terminal warning', async () => {
  const harness = createNoticeHarness([new UnconfirmedAccountDeletionError(), new Error('storage')]);
  await harness.writeActiveRepWithNotice({ version: 1 });
  await harness.writeActiveRepWithNotice({ version: 1 });
  assert.deepStrictEqual(harness.notices, ['support']);
});

test('transient rep failure retries the latest snapshot successfully', async () => {
  const rep = { version: 1 };
  const harness = createNoticeHarness([new Error('storage'), null]);
  await harness.writeActiveRepWithNotice(rep);
  assert.deepStrictEqual(harness.notices, ['retry']);
  harness.activeRepWriteRetryActionRef.current();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepStrictEqual(harness.writes, [rep, rep]);
});

test('retry after failed boundary clear uses the successfully restored snapshot', async () => {
  const rep = { version: 1, ownerId: null };
  const harness = createNoticeHarness([new Error('save'), new Error('clear'), null], async () => true);
  await harness.writeActiveRepWithNotice(rep);
  await assert.rejects(harness.writeActiveRep(null));
  assert.strictEqual(await harness.writeActiveRepForCurrentOwner(rep), true);
  harness.activeRepWriteRetryActionRef.current();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepStrictEqual(harness.writes, [rep, null, rep]);
});
