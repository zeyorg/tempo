import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import React from 'react';
import { ACCOUNT_RESET_PENDING_KEY, createUserStateStore, UnconfirmedAccountDeletionError, USER_STATE_KEY } from '../src/storage/userStateStore';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';
import { hydrateUserStateForApp } from '../src/shared/lib/userStateHydration';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('recovery retries repeated errors without exposing local reset or storage calls', () => {
  let storageCalls = 0;
  const source = fs.readFileSync(path.join(__dirname, '../src/shared/components/ErrorBoundary.tsx'), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText;
  const mod = { exports: {} as Record<string, any> };
  const fakeRequire = (name: string) => {
    if (name === 'react') return React;
    if (name === 'react-native') return { Alert: { alert: () => { storageCalls++; } }, Platform: { OS: 'ios' }, StyleSheet: { create: (x: unknown) => x }, Text: 'Text', View: 'View' };
    if (name === '../../components') return { Button: 'Button' };
    if (name === '../../storage') return { UnconfirmedAccountDeletionError, clearLocalUserStateForRecovery: () => { storageCalls++; } };
    if (name === '../../storage/activeRep') return { saveActiveRep: () => { storageCalls++; } };
    if (name === '../lib/posthog') return { captureAnalyticsException: () => {} };
    throw new Error(`Unexpected import: ${name}`);
  };
  new Function('require', 'module', 'exports', compiled)(fakeRequire, mod, mod.exports);
  const Boundary = mod.exports.ErrorBoundary;
  const boundary = new Boundary({ children: 'child' });
  boundary.setState = (change: object) => { boundary.state = { ...boundary.state, ...change }; };
  const buttons = (node: any): any[] => {
    if (!node || typeof node !== 'object') return [];
    return [...(node.type === 'Button' ? [node] : []), ...React.Children.toArray(node.props?.children).flatMap(buttons)];
  };
  boundary.state = { ...boundary.state, ...Boundary.getDerivedStateFromError(new Error('first')) };
  let controls = buttons(boundary.render());
  assert.strictEqual(controls.length, 1);
  assert.strictEqual(controls[0].props.children, 'Try Again');
  controls[0].props.onPress();
  assert.strictEqual(boundary.render(), 'child');
  boundary.state = { ...boundary.state, ...Boundary.getDerivedStateFromError(new Error('repeat')) };
  const repeated = boundary.render();
  controls = buttons(repeated);
  assert.strictEqual(controls.length, 1);
  assert.strictEqual(controls[0].props.children, 'Try Again');
  assert.match(JSON.stringify(repeated), /support@focustempo\.app/);
  assert.match(JSON.stringify(repeated), /Do not reset or reinstall/i);
  controls[0].props.onPress();
  boundary.state = { ...boundary.state, ...Boundary.getDerivedStateFromError(new UnconfirmedAccountDeletionError()) };
  const deletion = boundary.render();
  assert.match(JSON.stringify(deletion), /support@focustempo\.app/);
  assert.strictEqual(buttons(deletion).length, 0);
  assert.strictEqual(boundary.resetLocalData, undefined);
  assert.strictEqual(boundary.performLocalReset, undefined);
  assert.strictEqual(storageCalls, 0);
});

test('pending reset failure offers the real boundary retry before a successful reload', async () => {
  const values = new Map<string, string>();
  let fail = false;
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key: string, raw: string) => {
      if (fail && key === USER_STATE_KEY) throw new Error('disk busy');
      values.set(key, raw);
    },
    removeItem: async (key: string) => { values.delete(key); },
  };
  const state = { sessions: [], shutdownNotes: [], onboardingComplete: true };
  const store = createUserStateStore(backend);
  await store.prepareAccountReset(state);
  fail = true;
  const barrier = createPersistenceBarrier();
  const result = await hydrateUserStateForApp(() => store.load(), barrier);
  assert.strictEqual(result.status, 'unreadable');
  if (result.status !== 'unreadable') throw new Error('expected recovery boundary error');
  assert.strictEqual(barrier.hasLoadSucceeded(), false);
  assert.ok(values.has(ACCOUNT_RESET_PENDING_KEY));

  const source = fs.readFileSync(path.join(__dirname, '../src/shared/components/ErrorBoundary.tsx'), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText;
  const mod = { exports: {} as Record<string, any> };
  const fakeRequire = (name: string): unknown => {
    if (name === 'react') return React;
    if (name === 'react-native') return { StyleSheet: { create: (x: unknown) => x }, Text: 'Text', View: 'View' };
    if (name === '../../components') return { Button: 'Button' };
    if (name === '../../storage') return { UnconfirmedAccountDeletionError };
    if (name === '../lib/posthog') return { captureAnalyticsException: () => {} };
    throw new Error(`Unexpected import: ${name}`);
  };
  // This evaluates only the checked-in ErrorBoundary source, not user input.
  new Function('require', 'module', 'exports', compiled)(fakeRequire, mod, mod.exports);
  const Boundary = mod.exports.ErrorBoundary;
  const boundary = new Boundary({ children: 'app' });
  boundary.setState = (change: object) => { boundary.state = { ...boundary.state, ...change }; };
  boundary.state = { ...boundary.state, ...Boundary.getDerivedStateFromError(result.error) };
  const buttons = (node: any): any[] => !node || typeof node !== 'object' ? []
    : [...(node.type === 'Button' ? [node] : []), ...React.Children.toArray(node.props?.children).flatMap(buttons)];
  const controls = buttons(boundary.render());
  assert.strictEqual(controls.length, 1);
  assert.strictEqual(controls[0].props.children, 'Try Again');
  fail = false;
  controls[0].props.onPress();
  assert.strictEqual(boundary.render(), 'app');
  const retry = await hydrateUserStateForApp(() => createUserStateStore(backend).load(), createPersistenceBarrier());
  assert.deepStrictEqual(retry, { status: 'loaded', loaded: { state, ownerId: null } });
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
});