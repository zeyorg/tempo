import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import React from 'react';
import { createUserStateStore, UnconfirmedAccountDeletionError, USER_STATE_KEY, ACCOUNT_RESET_PENDING_KEY } from '../src/storage/userStateStore';
import { LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

test('the production error boundary blocks an attempted reset after an unconfirmed deletion restart', async () => {
  const values = new Map<string, string>([
    [USER_STATE_KEY, '{"version":2,"ownerId":"a","state":{"sessions":[]}}'],
    [LEGACY_BACKUP_KEY, 'legacy bytes'],
    ['tempo_user_state_quarantine', 'quarantine bytes'],
    ['tempo_active_rep', 'rep bytes'],
  ]);
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  await createUserStateStore(backend).prepareAccountReset({ sessions: [], onboardingComplete: false } as never, { deletesAccount: true, deletedOwnerId: 'a', operationId: 'del-test-operation' });
  const before = new Map(values);
  const restarted = createUserStateStore(backend);
  let startupError: unknown;
  try { await restarted.load(); } catch (error) { startupError = error; }
  assert.ok(startupError instanceof UnconfirmedAccountDeletionError);
  assert.ok(values.has(ACCOUNT_RESET_PENDING_KEY));

  const source = fs.readFileSync(path.join(__dirname, '../src/shared/components/ErrorBoundary.tsx'), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText;
  const module = { exports: {} as Record<string, any> };
  const fakeRequire = (name: string) => {
    if (name === 'react') return React;
    if (name === 'react-native') return { Alert: {}, Platform: { OS: 'web' }, StyleSheet: { create: (x: unknown) => x }, Text: 'Text', View: 'View' };
    if (name === '../../components') return { Button: 'Button' };
    if (name === '../../storage') return { UnconfirmedAccountDeletionError, clearLocalUserStateForRecovery: (clearRep: () => Promise<void>) => restarted.clearForRecovery(clearRep) };
    if (name === '../../storage/activeRep') return { saveActiveRep: async () => { values.delete('tempo_active_rep'); } };
    if (name === '../lib/posthog') return { captureAnalyticsException: () => {} };
    throw new Error(`Unexpected import: ${name}`);
  };
  new Function('require', 'module', 'exports', compiled)(fakeRequire, module, module.exports);
  const Boundary = module.exports.ErrorBoundary;
  const boundary = new Boundary({ children: null });
  boundary.setState = (change: object) => { boundary.state = { ...boundary.state, ...change }; };
  boundary.state = { ...boundary.state, ...Boundary.getDerivedStateFromError(startupError) };
  const rendered = JSON.stringify(boundary.render());
  assert.match(rendered, /support@focustempo\.app/);
  assert.match(rendered, /Account deletion needs attention/);
  assert.doesNotMatch(rendered, /Reset Local Data|Try Again/);
  await assert.rejects(restarted.clearForRecovery(async () => { values.delete('tempo_active_rep'); }), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(values, before);
  assert.strictEqual(boundary.state.unconfirmedDeletion, true);
});
