import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const source = fs.readFileSync(
  path.join(__dirname, '..', 'src', 'shared', 'components', 'ErrorBoundary.tsx'),
  'utf8',
);

test('the first render failure offers one truthful retry without promising restart success', () => {
  assert.ok(source.includes('retryAttempted'));
  assert.ok(source.includes('Try Again'));
  assert.ok(!source.includes('Restarting the app should fix this'));
});

test('a repeated render failure offers support without local reset', () => {
  assert.match(source, /support@focustempo\.app/);
  assert.match(source, /Do not reset or reinstall/);
  assert.ok(!source.includes('clearLocalUserStateForRecovery'));
  assert.ok(!source.includes('saveActiveRep'));
  assert.ok(!source.includes('Reset Local Data'));
});

test('unconfirmed account deletion shows support without retry or reset', () => {
  assert.match(source, /error instanceof UnconfirmedAccountDeletionError/);
  assert.match(source, /support@focustempo\.app/);
  assert.match(source, /if \(this\.state\.unconfirmedDeletion\)/);
});

test('render errors are captured without replacing the existing recovery boundary', () => {
  const componentDidCatch = source.slice(source.indexOf('componentDidCatch'), source.indexOf('private retry'));
  assert.ok(componentDidCatch.includes('captureAnalyticsException(error)'));
  assert.ok(componentDidCatch.includes('console.error('));
  assert.ok(source.includes("if (!this.state.hasError) return this.props.children;"));
});
