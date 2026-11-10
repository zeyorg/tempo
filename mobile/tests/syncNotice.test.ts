import { shouldShowHistoryRestoreNotice } from '../src/shared/lib/syncNotice';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

// Home must not present an empty history as final while a signed-in account's
// copy is still unreachable, but the notice may never appear for a new account
// whose first pull is simply still running.

test('history restore notice: signed in, empty history, and a failed pull', () => {
  assert.strictEqual(shouldShowHistoryRestoreNotice({ signedIn: true, sessionCount: 0, syncFailed: true }), true);
});

test('history restore notice: a new account whose pull is only pending does not see it', () => {
  assert.strictEqual(shouldShowHistoryRestoreNotice({ signedIn: true, sessionCount: 0, syncFailed: false }), false);
});

test('history restore notice: local reps mean nothing is missing', () => {
  assert.strictEqual(shouldShowHistoryRestoreNotice({ signedIn: true, sessionCount: 3, syncFailed: true }), false);
});

test('history restore notice: a signed-out device has no account history to restore', () => {
  assert.strictEqual(shouldShowHistoryRestoreNotice({ signedIn: false, sessionCount: 0, syncFailed: true }), false);
});
