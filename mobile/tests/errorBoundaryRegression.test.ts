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

test('a repeated render failure offers an explicitly confirmed local-data reset', () => {
  assert.ok(source.includes('Reset Local Data'));
  assert.match(source, /Alert\.alert\(\s*'Reset local data\?'/);
  assert.ok(source.includes('clearLocalUserStateForRecovery'));
  assert.ok(source.includes('saveActiveRep(null)'));
  assert.ok(source.includes('<Button'));
  assert.ok(source.includes('accessibilityRole="alert"'));
});
