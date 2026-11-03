import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import React from 'react';
import { UnconfirmedAccountDeletionError } from '../src/storage/userStateStore';

declare const test: (name: string, fn: () => void) => void;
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