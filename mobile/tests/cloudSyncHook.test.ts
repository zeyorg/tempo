import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'supabase', 'useCloudSync.ts'), 'utf8');

test('debounced pushes stay blocked until account ownership was verified by a successful pull', () => {
  assert.match(source, /cloudSyncAuthorization\.verify\(result\.userId\)/);
  assert.match(source, /cloudSyncAuthorization\.isVerifiedFor\(userId\)/);
  assert.match(source, /if \(!result\.verified\) return;/);
});

test('the hook receives shared authorization so a successful AppRoot sign-in unlocks later pushes', () => {
  assert.match(source, /cloudSyncAuthorization: CloudSyncAuthorization/);
  assert.doesNotMatch(source, /ownershipVerifiedRef/);
});

test('foreground reconciliation merges into the latest React state and never replaces it with a captured snapshot', () => {
  assert.match(source, /foregroundReconcileInFlightRef/);
  assert.match(source, /setUserState\(prev\s*=>\s*resolveForegroundState\(prev, result\)\)/);
  assert.doesNotMatch(source, /setUserState\(next\)/);
});

test('debounced pushes stay paused while a foreground pull is in flight', () => {
  assert.match(source, /setTimeout\(\(\) => \{\s*if \(foregroundReconcileInFlightRef\.current\) return;/);
});
