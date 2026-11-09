import fs from 'fs';
import path from 'path';
import vm from 'vm';
import ts from 'typescript';
import { createCloudSyncAuthorization } from '../src/supabase/cloudSyncAuthorization';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';
import { createRepSaveHarness } from './repSaveHarness';

declare const test: (name: string, fn: () => unknown) => void;
declare const assert: typeof import('assert');

test('characterizes foreground adoption while an old-owner rep write is held', async () => {
  const owner = { current: 'owner-p' };
  const initial: any = { sessions: [], preferences: {}, onboardingComplete: true };
  const current = { current: initial };
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let live = 'owner-p';
  let disk: any = null;
  const writes: { state: any; ownerId: string }[] = [];
  let release!: () => void;
  let entered!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  const save = createRepSaveHarness({ integration: {
    ratingOwnerId: 'owner-p', ownerIdRef: owner, userStateRef: current,
    persistenceBarrierRef: { current: barrier },
    ratingOperationGuard: () => live === 'owner-p' && owner.current === 'owner-p',
    saveUserState: async (state: unknown, writtenOwner: string) => {
      entered();
      await held;
      disk = { state, ownerId: writtenOwner };
      writes.push(disk);
    },
    setUserStateRaw: (state: unknown) => { current.current = state; },
  } });
  const refs: { current: any }[] = [];
  const effects: (() => unknown)[] = [];
  let cursor = 0;
  let foreground: ((status: string) => void) | undefined;
  let adoptionCount = 0;
  const remote: any = { sessions: [{ id: 'account-a' }], preferences: {}, onboardingComplete: true };
  const react = {
    useRef: (value: unknown) => refs[cursor++] ?? (refs[cursor - 1] = { current: value }),
    useCallback: <T,>(callback: T) => callback,
    useEffect: (effect: () => unknown) => effects.push(effect),
  };
  const sync = {
    fetchAccountReconciliation: async () => ({ verified: true, userId: 'owner-p', sameOwner: true, remote: initial }),
    reconcileForegroundState: async () => ({ verified: true, userId: 'owner-a', sameOwner: false, remote }),
    getSyncUserId: async () => live,
    pushState: async () => {},
    resolveForegroundState: (_previous: unknown, result: { remote: unknown }) => result.remote,
  };
  const file = path.join(__dirname, '../src/supabase/useCloudSync.ts');
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} as any };
  const sandboxRequire = (name: string) => {
    if (name === 'react') return react;
    if (name === 'react-native') return { AppState: { addEventListener: (_: string, callback: (status: string) => void) => { foreground = callback; return { remove() {} }; } } };
    if (name === './client') return { isSupabaseConfigured: true };
    if (name === './sync') return sync;
    if (name === './merge') return { mergeState: (previous: unknown) => previous };
    if (name === './cloudSyncAuthorization') return require('../src/supabase/cloudSyncAuthorization');
    throw new Error(`Unexpected import ${name}`);
  };
  vm.runInNewContext(output, { exports: module.exports, module, require: sandboxRequire, console, setTimeout, clearTimeout }, { filename: file });
  const authorization = createCloudSyncAuthorization();
  module.exports.useCloudSync(initial, (update: any) => {
    current.current = typeof update === 'function' ? update(current.current) : update;
  }, false, owner, authorization, undefined, undefined, undefined, async (_user: string, commit: () => void) => {
    adoptionCount++;
    commit();
  });
  effects.forEach(effect => effect());
  const settle = () => new Promise<void>(resolve => setImmediate(resolve));
  await settle();
  assert.strictEqual(authorization.isVerifiedFor('owner-p'), true);
  assert.ok(foreground);
  const saving = save.save();
  await started;
  live = 'owner-a';
  foreground?.('active');
  await settle();
  assert.strictEqual(adoptionCount, 1, 'fake owner cleanup must call the real foreground commit');
  assert.strictEqual(owner.current, 'owner-a');
  assert.strictEqual(current.current.sessions[0].id, 'account-a');
  const appFile = path.join(__dirname, '../src/app/AppRoot.tsx');
  const app = ts.createSourceFile(appFile, fs.readFileSync(appFile, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let initializer: ts.Expression | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.name.getText(app) === 'persistUserState') initializer = node.initializer;
    ts.forEachChild(node, visit);
  };
  visit(app);
  assert.ok(initializer, 'AppRoot persistence callback must exist');
  // Only trusted repository source is evaluated, in this offline test fixture.
  const persistCode = ts.transpileModule(`return (${initializer!.getText(app)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const persist = new Function('useCallback', 'persistenceBarrierRef', 'ownerIdRef', 'userStateRef', 'saveUserState', persistCode)(
    (callback: unknown) => callback, { current: barrier }, owner, current,
    async (state: unknown, writtenOwner: string) => { disk = { state, ownerId: writtenOwner }; writes.push(disk); },
  ) as (writtenOwner: string) => Promise<boolean>;
  const persistA = persist('owner-a');
  release();
  assert.strictEqual(await saving, 'saved-stopped');
  assert.strictEqual(await persistA, true);
  assert.deepStrictEqual(writes.map(write => write.ownerId), ['owner-p', 'owner-a']);
  assert.ok(writes[0].state.sessions.some((session: any) => session.id === 'rep-1'), 'the old write reached fake disk after adoption');
  assert.strictEqual(disk.ownerId, 'owner-a');
  assert.ok(!disk.state.sessions.some((session: any) => session.id === 'rep-1'), 'the later primary write replaced the old rep');
  assert.strictEqual(save.calls.sessionCleared, 0);
  assert.strictEqual(save.calls.navigations, 0);
});
