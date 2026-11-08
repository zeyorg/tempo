// TEM-341: run AppRoot's real sign-out handler body (from the TEM-316 release queue
// through the post-sign-out confirm) against recorded fakes, instead of checking
// the order of lines in the source.
import fs from 'fs';
import path from 'path';
import ts from 'typescript';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
const handler = appRoot.slice(appRoot.indexOf('const handleSignOut'), appRoot.indexOf('const handleDeleteAccount'));
const start = handler.indexOf('    // TEM-316: set when the server was unreachable');
const end = handler.indexOf('    // auth-js may have released its lock');
const source = ts.transpileModule(`async function run() { ${handler.slice(start, end)} }`, {
  compilerOptions: { target: ts.ScriptTarget.ES2020 },
}).outputText;

class LiveActivityPushOfflineError extends Error {}
class UnconfirmedAccountDeletionError extends Error {}

const ACTIVITY = 'activity-synthetic';
const SNAPSHOT = { ownerId: 'owner-a', liveActivityId: ACTIVITY };

type Options = {
  /** How the pre-sign-out push deactivation ends. */
  deactivate?: 'ok' | 'offline' | 'server-error';
  hasKey?: boolean;
  signOutOk?: boolean;
  /** Results of successive isInitiatingAccountCurrent() calls; later calls repeat the last one. */
  ownerChecks?: boolean[];
};

async function runSignOut({ deactivate = 'offline', hasKey = true, signOutOk = true, ownerChecks = [true] }: Options = {}) {
  const events: string[] = [];
  const alerts: string[] = [];
  let ownerCall = 0;
  const record = (name: string) => async (...args: unknown[]) => {
    events.push(args.length ? `${name}:${args.map(value => (value === null ? 'null' : typeof value === 'object' ? 'obj' : String(value))).join(',')}` : name);
  };
  const scope = {
    initiatingUserId: 'owner-a',
    accountResetPrepared: false,
    activeRepCleanupContextRef: { current: { timerResumeState: null, staleRecovery: null } },
    createFreshSignedOutState: () => ({ preferences: {}, sessions: [] }),
    loadActiveRep: async () => SNAPSHOT,
    latestActiveRepWriteRef: { current: null },
    selectActiveRepSnapshotForRollback: (loaded: unknown) => loaded,
    setActiveRepBoundaryInProgress: (value: boolean) => events.push(`boundary:${value}`),
    Alert: { alert: (title: string, message: string) => alerts.push(`${title}: ${message}`) },
    isInitiatingAccountCurrent: async () => ownerChecks[Math.min(ownerCall++, ownerChecks.length - 1)],
    yieldToNewerOwner: async () => false,
    deactivateLiveActivityPushBeforeSignOut: async (id: string) => {
      events.push(`deactivate:${id}`);
      if (deactivate === 'offline') throw new LiveActivityPushOfflineError('offline');
      if (deactivate === 'server-error') throw new Error('server');
      return '2026-11-09T00:00:00.000Z';
    },
    LiveActivityPushOfflineError,
    hasLiveActivityReleaseKey: async () => hasKey,
    queueLiveActivityRelease: record('queue'),
    discardLiveActivityRelease: record('discard'),
    confirmLiveActivityRelease: record('confirm'),
    flushLiveActivityReleases: record('flush'),
    restoreLiveActivityPushAfterFailedSignOut: record('restore-push'),
    // Mirrors AppRoot's helper: put the rep back, then restore its push row through restorePush.
    restoreActiveRepAfterFailedAccountExit: async (
      persisted: unknown,
      activityId: string | null,
      deactivatedAt: string | null,
      restorePush: (id: string, at: string | null) => Promise<void>,
    ) => {
      if (persisted) events.push('restore-rep');
      if (activityId) await restorePush(activityId, deactivatedAt);
      return false;
    },
    prepareLocalAccountReset: record('prepare-reset'),
    cancelLocalAccountReset: record('cancel-reset'),
    writeActiveRep: record('write-rep'),
    UnconfirmedAccountDeletionError,
    showActiveRepWriteFailure: () => events.push('write-failure'),
    authSignOut: async () => {
      events.push('signout');
      return signOutOk ? { ok: true } : { ok: false, message: 'Sign-out failed. Your session was kept.' };
    },
    console: { warn: () => {} },
  };
  const run = new Function(...Object.keys(scope), `${source}; return run();`) as (...args: unknown[]) => Promise<void>;
  await run(...Object.values(scope));
  // Let the fire-and-forget confirm and flush settle.
  for (let i = 0; i < 5; i++) await Promise.resolve();
  return { events, alerts };
}

test('the sign-out seam slice is found and compiles', () => {
  assert.ok(start > 0 && end > start, 'slice markers moved; update the seam');
  assert.ok(source.includes('queueLiveActivityRelease'));
});

test('offline sign-out queues, clears the rep, signs out, then confirms and flushes the release', async () => {
  const { events, alerts } = await runSignOut();
  assert.deepStrictEqual(alerts, []);
  assert.deepStrictEqual(events, [
    `deactivate:${ACTIVITY}`,
    `queue:${ACTIVITY}`,
    'prepare-reset:obj',
    'write-rep:null',
    'signout',
    `confirm:${ACTIVITY}`,
    'flush',
  ]);
});

test('online sign-out turns the row off directly and queues nothing', async () => {
  const { events } = await runSignOut({ deactivate: 'ok' });
  assert.ok(!events.some(event => /^(queue|confirm|flush|discard)/.test(event)), events.join(' '));
  assert.ok(events.includes('signout'));
});

test('a failed sign-out after queuing discards the release, restores the push row and keeps the rep', async () => {
  const { events, alerts } = await runSignOut({ signOutOk: false });
  assert.ok(events.includes('restore-rep'), 'the rep snapshot is put back (TEM-285)');
  assert.ok(events.includes(`discard:${ACTIVITY}`));
  assert.ok(events.indexOf(`discard:${ACTIVITY}`) < events.indexOf(`restore-push:${ACTIVITY},null,owner-a`));
  assert.ok(!events.some(event => event.startsWith('confirm') || event === 'flush'), 'nothing is sent for a kept account');
  assert.deepStrictEqual(alerts, ['Sign-out failed: Sign-out failed. Your session was kept.']);
});

test('an account change during cleanup discards the release and never confirms it', async () => {
  const { events, alerts } = await runSignOut({ ownerChecks: [true, false] });
  assert.ok(events.includes(`queue:${ACTIVITY}`));
  assert.ok(events.includes(`discard:${ACTIVITY}`));
  assert.ok(!events.includes('signout'), 'no sign-out for a changed account');
  assert.ok(!events.some(event => event.startsWith('confirm') || event === 'flush'));
  assert.strictEqual(alerts.length, 1);
  assert.match(alerts[0], /account changed during cleanup/);
});

test('an account change right before the sign-out call discards the release', async () => {
  const { events } = await runSignOut({ ownerChecks: [true, true, false] });
  assert.ok(!events.includes('signout'));
  assert.ok(events.includes(`discard:${ACTIVITY}`));
  assert.ok(!events.some(event => event.startsWith('confirm')));
});

test('offline sign-out for a row with no release key still refuses and changes nothing', async () => {
  const { events, alerts } = await runSignOut({ hasKey: false });
  assert.deepStrictEqual(events, [`deactivate:${ACTIVITY}`, 'boundary:false']);
  assert.strictEqual(alerts.length, 1);
  assert.match(alerts[0], /could not safely deactivate/);
});

test('a server error (not offline) still refuses even when a key exists', async () => {
  const { events, alerts } = await runSignOut({ deactivate: 'server-error' });
  assert.ok(!events.some(event => event.startsWith('queue') || event === 'signout'));
  assert.strictEqual(alerts.length, 1);
});
