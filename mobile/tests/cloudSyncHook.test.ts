import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'supabase', 'useCloudSync.ts'), 'utf8');

test('debounced pushes stay blocked until account ownership was verified by a successful pull', () => {
  assert.match(source, /cloudSyncAuthorization\.verify\(result\.userId\)/);
  assert.match(source, /cloudSyncAuthorization\.isVerifiedFor\(userId\)/);
  assert.match(source, /if \(!result\.verified\)/);
});

test('the hook receives shared authorization so a successful AppRoot sign-in unlocks later pushes', () => {
  assert.match(source, /cloudSyncAuthorization: CloudSyncAuthorization/);
  assert.doesNotMatch(source, /ownershipVerifiedRef/);
});

test('foreground results are discarded when an auth boundary supersedes their revision', () => {
  assert.match(source, /const reconciliationRevision = cloudSyncAuthorization\.captureRevision\(\)/);
  assert.match(source, /if \(!cloudSyncAuthorization\.isCurrentRevision\(reconciliationRevision\)\) return;/);
});

test('ownership verification is replayed after account-boundary cleanup releases its lock', () => {
  const initialPull = source.slice(source.indexOf('// Pull + merge once'), source.indexOf('// Debounced push'));
  const foreground = source.slice(source.indexOf('// On returning to the foreground'), source.indexOf('return () => sub.remove();'));

  for (const reconciliation of [initialPull, foreground]) {
    const commitStart = reconciliation.indexOf('const commitAdoption = () => {');
    const commitEnd = reconciliation.indexOf('};', commitStart);
    const cleanup = reconciliation.indexOf('commitOwnerChangeAfterCleanup(');
    const committedGuard = reconciliation.indexOf('if (!committed) return;', cleanup);
    const ownershipVerification = reconciliation.indexOf('onOwnershipVerified?.(');

    assert.ok(commitStart >= 0 && commitEnd > commitStart);
    assert.ok(cleanup > commitEnd && committedGuard > cleanup);
    assert.ok(ownershipVerification > committedGuard);
  }
});

test('pull and push failures publish a user-visible sync error state', () => {
  assert.match(source, /onStatusChange\?: \(status: CloudSyncStatus\) => void/);
  assert.match(source, /kind: 'error'/);
  assert.match(source, /kind: 'synced'/);
});

test('debounced owner-check failures are caught and surfaced as sync errors', () => {
  const debounce = source.slice(
    source.indexOf('getSyncUserId().then(userId =>'),
    source.indexOf('}, PUSH_DEBOUNCE_MS);'),
  );
  assert.ok(debounce.indexOf("console.warn('[tempo] cloud push owner check failed:'")
    > debounce.indexOf('pushState(userState, userId)'));
  assert.match(debounce, /finishStatusOperation\(statusOperation, \{ kind: 'error' \}\)/);
});

test('foreground reconciliation merges into the latest React state and never replaces it with a captured snapshot', () => {
  assert.match(source, /foregroundReconcileInFlightRef/);
  assert.match(source, /setUserState\(prev\s*=>\s*resolveForegroundState\(prev, result\)\)/);
  assert.doesNotMatch(source, /setUserState\(next\)/);
});

test('debounced pushes stay paused while a foreground pull is in flight', () => {
  assert.match(source, /setTimeout\(\(\) => \{\s*if \(foregroundReconcileInFlightRef\.current\) return;/);
});
