const Module = require('module');
const originalLoad = Module._load;
const state = {
  userId: 'account-a' as string | null,
  deviceId: 'device-abcdefgh',
  configured: true,
  syncUserIdPromise: null as Promise<string | null> | null,
  deviceIdPromise: null as Promise<string> | null,
  rows: [] as Array<Record<string, any>>,
  upserts: [] as any[],
  updates: [] as Array<Record<string, unknown>>,
  invocations: [] as any[],
  deactivatedAt: '2026-10-18T10:00:00.000Z',
  rollbackToken: `eyJ2IjoxfQ.${'b'.repeat(64)}`,
  updateError: null as { message: string } | null,
  updateStatus: 500,
  upsertError: null as { message: string } | null,
  updateRejection: null as Error | null,
  deviceError: null as Error | null,
  invokeError: null as Error | null,
  sessionError: null as Error | null,
  nativeEnds: [] as string[],
  beforeUpsertCommit: null as null | (() => Promise<void>),
  upsertSignal: null as AbortSignal | null,
  afterDeviceLookup: undefined as (() => void) | undefined,
};

const supabaseMock = {
  from(table: string) {
    assert.strictEqual(table, 'live_activity_push_tokens');
    return {
      upsert(row: Record<string, unknown>) {
        let signal: AbortSignal | undefined;
        return {
          abortSignal(nextSignal: AbortSignal) { signal = nextSignal; state.upsertSignal = nextSignal; return this; },
          then(resolve: (value: unknown) => void, reject: (reason: unknown) => void) {
            const work = (async () => {
              if (state.upsertError) return { error: state.upsertError };
              const beforeCommit = state.beforeUpsertCommit?.();
              if (signal && beforeCommit) {
                let onAbort!: () => void;
                const aborted = new Promise<void>(resolveAbort => {
                  onAbort = () => resolveAbort();
                  signal!.addEventListener('abort', onAbort, { once: true });
                });
                try {
                  await Promise.race([beforeCommit, aborted]);
                } finally {
                  signal.removeEventListener('abort', onAbort);
                }
              } else {
                await beforeCommit;
              }
              if (signal?.aborted) return { error: { message: 'aborted' } };
              state.upserts.push(row);
              state.rows = [...state.rows.filter(candidate => candidate.activity_id !== row.activity_id), { ...row }];
              return { error: null };
            })();
            return work.then(resolve, reject);
          },
        };
      },
      update(values: Record<string, unknown>) {
        const filters: Array<[string, string, unknown]> = [];
        const apply = () => {
          if (state.updateError) return { data: null, error: state.updateError, status: state.updateStatus };
          state.updates.push(values);
          const rows = state.rows.filter(candidate => filters.every(([column, , value]) => candidate[column] === value));
          rows.forEach(row => Object.assign(row, values));
          return { data: rows.map(row => ({ activity_id: row.activity_id })), error: null };
        };
        return {
          signal: undefined as AbortSignal | undefined,
          abortSignal(signal: AbortSignal) { this.signal = signal; return this; },
          eq(column: string, value: unknown) { filters.push([column, 'eq', value]); return this; },
          is(column: string, value: unknown) { filters.push([column, 'is', value]); return this; },
          select: async () => apply(),
          // Awaiting the chain without select() (as cancelLiveActivityPush does) must also apply the update.
          then(resolve: (value: unknown) => void, reject: (reason: unknown) => void) {
            if (state.updateRejection) return Promise.reject(state.updateRejection).then(resolve, reject);
            return Promise.resolve(this.signal?.aborted ? { error: { message: 'aborted' } } : apply()).then(resolve, reject);
          },
        };
      },
    };
  },
  functions: {
    invoke: async (name: string, options: { body?: { operation?: string } }) => {
      state.invocations.push({ name, options });
      return {
        data: options.body?.operation === 'restore' ? { restored: true } : {
          deactivatedAt: state.deactivatedAt,
          rollbackToken: state.rollbackToken,
        },
        error: state.invokeError,
      };
    },
  },
};

Module._load = function patchedLoad(request: string, parent: NodeModule | null, isMain: boolean) {
  if (parent?.filename.endsWith('src\\supabase\\pushTokens.ts') || parent?.filename.endsWith('src/supabase/pushTokens.ts')) {
    if (request === './client') return { supabase: supabaseMock, isSupabaseConfigured: state.configured };
    if (request === './sync') return { getSyncUserId: async () => {
      if (state.sessionError) throw state.sessionError;
      const pending = state.syncUserIdPromise;
      state.syncUserIdPromise = null;
      return pending ?? state.userId;
    } };
    if (request === '../storage/deviceId') return { getDeviceId: async () => {
      if (state.deviceError) throw state.deviceError;
      state.afterDeviceLookup?.();
      const pending = state.deviceIdPromise;
      state.deviceIdPromise = null;
      return pending ?? state.deviceId;
    } };
    if (request === '../modules/liveActivity') return { endLiveActivity: (activityId: string) => { state.nativeEnds.push(activityId); } };
    if (request === './liveActivityRelease') return { getLiveActivityReleaseKeyHash: async (activityId: string) => `hash-${activityId}` };
  }
  return originalLoad.call(this, request, parent, isMain);
};
let pushTokens: typeof import('../src/supabase/pushTokens');
try {
  delete require.cache[require.resolve('../src/supabase/pushTokens')];
  pushTokens = require('../src/supabase/pushTokens');
} finally {
  Module._load = originalLoad;
}

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

function reset() {
  state.userId = 'account-a';
  state.deviceId = 'device-abcdefgh';
  state.configured = true;
  state.syncUserIdPromise = null;
  state.deviceIdPromise = null;
  state.rows = [{ activity_id: 'activity-abcdefgh', user_id: 'account-a', device_id: 'device-abcdefgh', sent_at: null }];
  state.upserts = [];
  state.updates = [];
  state.invocations = [];
  state.updateError = null;
  state.updateStatus = 500;
  state.upsertError = null;
  state.updateRejection = null;
  state.deviceError = null;
  state.invokeError = null;
  state.sessionError = null;
  state.nativeEnds = [];
  state.upsertSignal = null;
}

test('ending a rep ends its native activity and deactivates only its own active row', async () => {
  reset();
  state.rows = [
    { activity_id: 'activity-abcdefgh', user_id: 'account-a', device_id: 'device-abcdefgh', sent_at: null },
    { activity_id: 'activity-other00', user_id: 'account-a', device_id: 'device-abcdefgh', sent_at: null },
  ];
  await pushTokens.endRepLiveActivity('activity-abcdefgh');
  assert.deepStrictEqual(state.nativeEnds, ['activity-abcdefgh']);
  assert.strictEqual(typeof state.rows[0].sent_at, 'string');
  assert.strictEqual(state.rows[1].sent_at, null);
});

test('deactivating an already-deactivated row keeps its first deactivation time', async () => {
  reset();
  state.rows[0].sent_at = '2026-10-18T10:00:00.000Z';
  await pushTokens.endRepLiveActivity('activity-abcdefgh');
  assert.strictEqual(state.rows[0].sent_at, '2026-10-18T10:00:00.000Z');
});

test('a failed deactivation logs no backend details and never blocks the native end', async () => {
  reset();
  state.updateError = { message: 'synthetic-private-backend-detail' };
  const warnings: string[] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args.join(' ')); };
  try {
    await pushTokens.endRepLiveActivity('activity-abcdefgh');
  } finally {
    console.warn = originalWarn;
  }
  assert.deepStrictEqual(state.nativeEnds, ['activity-abcdefgh']);
  assert.ok(warnings.some(text => text.includes('failed to cancel live activity push token')));
  assert.ok(warnings.every(text => !text.includes('synthetic-private-backend-detail')));
  assert.strictEqual(state.rows[0].sent_at, null);
});

test('Live Activity push failures do not log synthetic exception details', async () => {
  const secret = ['synthetic', 'private', 'exception', 'detail'].join('-');
  const warnings: string[] = [];
  const originalWarn = console.warn;
  const registration = { activityId: 'activity-abcdefgh', token: 'a'.repeat(64), virtualStartDate: new Date(1_700_000_000_000), targetMinutes: 25, expectedUserId: 'account-a' };
  console.warn = (...args: unknown[]) => { warnings.push(args.join(' ')); };
  try {
    reset();
    state.sessionError = new Error(secret);
    await pushTokens.registerLiveActivityPushToken(registration);
    await pushTokens.endRepLiveActivity(registration.activityId);
    reset();
    state.deviceError = new Error(secret);
    await pushTokens.registerLiveActivityPushToken(registration);
    reset();
    state.upsertError = { message: secret };
    await pushTokens.registerLiveActivityPushToken(registration);
    reset();
    state.updateRejection = new Error(secret);
    await pushTokens.endRepLiveActivity(registration.activityId);
    assert.deepStrictEqual(state.nativeEnds, [registration.activityId]);
    assert.strictEqual(state.rows[0].sent_at, null);
  } finally {
    console.warn = originalWarn;
    reset();
  }
  assert.strictEqual(warnings.length, 5);
  assert.ok(warnings.every(text => !text.includes(secret)));
});

test('a signed-out rep still ends natively and writes no push row', async () => {
  reset();
  state.userId = null;
  await pushTokens.endRepLiveActivity('activity-abcdefgh');
  assert.deepStrictEqual(state.nativeEnds, ['activity-abcdefgh']);
  assert.strictEqual(state.rows[0].sent_at, null);
});

test('a rep that ends while its registration is in flight stays deactivated', async () => {
  reset();
  state.rows = [];
  let current = true;
  let cancellation: Promise<void> | undefined;
  state.beforeUpsertCommit = async () => {
    // The rep ends mid-upsert: its deactivation runs before the row exists.
    current = false;
    cancellation = pushTokens.cancelLiveActivityPush('activity-abcdefgh');
  };
  try {
    await pushTokens.registerLiveActivityPushToken({
      activityId: 'activity-abcdefgh',
      token: 'a'.repeat(64),
      virtualStartDate: new Date(1_700_000_000_000),
      targetMinutes: 25,
      expectedUserId: 'account-a',
      isStillCurrent: () => current,
    });
    await cancellation;
  } finally {
    state.beforeUpsertCommit = null;
  }
  assert.strictEqual(state.rows.length, 1);
  assert.strictEqual(typeof state.rows[0].sent_at, 'string', 'the late row is deactivated again');
});

test('cancellation requested during an in-flight registration runs after its upsert', async () => {
  reset();
  state.rows = [];
  let releaseUpsert!: () => void;
  let notifyUpsertStarted!: () => void;
  const upsertStarted = new Promise<void>(resolve => { notifyUpsertStarted = resolve; });
  const heldUpsert = new Promise<void>(resolve => { releaseUpsert = resolve; });
  state.beforeUpsertCommit = async () => {
    notifyUpsertStarted();
    await heldUpsert;
  };
  let updatesBeforeRelease = -1;
  try {
    const registration = pushTokens.registerLiveActivityPushToken({
      activityId: 'activity-abcdefgh',
      token: 'a'.repeat(64),
      virtualStartDate: new Date(1_700_000_000_000),
      targetMinutes: 25,
      expectedUserId: 'account-a',
      isStillCurrent: () => true,
    });
    await upsertStarted;
    const cancellation = pushTokens.cancelLiveActivityPush('activity-abcdefgh');
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    updatesBeforeRelease = state.updates.length;
    releaseUpsert();
    await Promise.all([registration, cancellation]);
  } finally {
    releaseUpsert();
    state.beforeUpsertCommit = null;
  }
  assert.strictEqual(updatesBeforeRelease, 0, 'cancellation must wait behind the pending registration');
  assert.strictEqual(state.rows.length, 1);
  assert.strictEqual(typeof state.rows[0].sent_at, 'string', 'the final row is deactivated');
});

test('a timed-out registration keeps queued cancellation behind its in-flight upsert', async () => {
  reset();
  let releaseUpsert!: () => void;
  let notifyUpsertStarted!: () => void;
  let cancellation: Promise<void> | undefined;
  let timedOut = false;
  let updatesBeforeRelease = -1;
  let signalAtTimeout: AbortSignal | null = null;
  const upsertStarted = new Promise<void>(resolve => { notifyUpsertStarted = resolve; });
  const heldUpsert = new Promise<void>(resolve => { releaseUpsert = resolve; });
  state.beforeUpsertCommit = async () => {
    notifyUpsertStarted();
    cancellation = pushTokens.cancelLiveActivityPush('activity-abcdefgh');
    await heldUpsert;
  };
  const nativeSetTimeout = globalThis.setTimeout;
  const nativeClearTimeout = globalThis.clearTimeout;
  try {
    (globalThis as any).setTimeout = (callback: (...args: any[]) => void) => nativeSetTimeout(() => {
      timedOut = true;
      callback();
    }, 0);
    const registration = pushTokens.registerLiveActivityPushToken({
      activityId: 'activity-abcdefgh',
      token: 'a'.repeat(64),
      virtualStartDate: new Date(1_700_000_000_000),
      targetMinutes: 25,
      expectedUserId: 'account-a',
    });
    await upsertStarted;
    await new Promise<void>(resolve => nativeSetTimeout(resolve, 10));
    updatesBeforeRelease = state.updates.length;
    signalAtTimeout = state.upsertSignal;
    releaseUpsert();
    await Promise.all([registration, cancellation!]);
    await new Promise<void>(resolve => nativeSetTimeout(resolve, 0));
  } finally {
    releaseUpsert();
    globalThis.setTimeout = nativeSetTimeout;
    globalThis.clearTimeout = nativeClearTimeout;
    state.beforeUpsertCommit = null;
  }
  assert.strictEqual(timedOut, true, 'the mutation deadline elapsed while the upsert was in flight');
  assert.strictEqual(signalAtTimeout?.aborted, false, 'client timeout does not abort a request that may still commit remotely');
  assert.strictEqual(updatesBeforeRelease, 0, 'queued cancellation waits until the in-flight upsert settles');
  assert.strictEqual(state.upserts.length, 1, 'the settled upsert is followed by queued cancellation');
  assert.strictEqual(typeof state.rows[0].sent_at, 'string', 'the queued cancellation leaves the row inactive');
});

test('post-upsert owner verification gets a fresh deadline and releases the activity queue', async () => {
  reset();
  state.rows = [];
  let current = true;
  let releaseUpsert!: () => void;
  let resolveOwner!: (userId: string | null) => void;
  let notifyUpsertStarted!: () => void;
  const heldUpsert = new Promise<void>(resolve => { releaseUpsert = resolve; });
  const heldOwner = new Promise<string | null>(resolve => { resolveOwner = resolve; });
  const upsertStarted = new Promise<void>(resolve => { notifyUpsertStarted = resolve; });
  let notifyMutationTimeout!: () => void;
  const mutationTimedOut = new Promise<void>(resolve => { notifyMutationTimeout = resolve; });
  const nativeSetTimeout = globalThis.setTimeout;
  const originalWarn = console.warn;
  let registration: Promise<void> | undefined;
  let settledWithinDeadline = false;
  let updatesBeforeOwnerRelease = -1;

  state.beforeUpsertCommit = async () => {
    current = false;
    state.syncUserIdPromise = heldOwner;
    notifyUpsertStarted();
    await heldUpsert;
  };

  try {
    (globalThis as any).setTimeout = (callback: (...args: any[]) => void, delay?: number, ...args: any[]) => nativeSetTimeout(() => {
      if (delay === 10_000) notifyMutationTimeout();
      callback(...args);
    }, delay === 10_000 ? 0 : delay, ...args);
    console.warn = () => {};
    const currentRegistration = pushTokens.registerLiveActivityPushToken({
      activityId: 'activity-abcdefgh',
      token: 'a'.repeat(64),
      virtualStartDate: new Date(1_700_000_000_000),
      targetMinutes: 25,
      expectedUserId: 'account-a',
      isStillCurrent: () => current,
    });
    registration = currentRegistration;
    await upsertStarted;
    await mutationTimedOut;
    releaseUpsert();
    settledWithinDeadline = await Promise.race([
      currentRegistration.then(() => true),
      new Promise<boolean>(resolve => nativeSetTimeout(() => resolve(false), 100)),
    ]);
    updatesBeforeOwnerRelease = state.updates.length;
  } finally {
    releaseUpsert();
    globalThis.setTimeout = nativeSetTimeout;
    console.warn = originalWarn;
    state.beforeUpsertCommit = null;
    resolveOwner('account-a');
  }

  await registration;
  await pushTokens.cancelLiveActivityPush('activity-abcdefgh');
  assert.strictEqual(settledWithinDeadline, true, 'a timed-out fallback owner lookup must not hold the activity queue');
  assert.strictEqual(updatesBeforeOwnerRelease, 0, 'the timed-out fallback must not start a deactivation with unverified ownership');
  assert.strictEqual(state.updates.length, 1, 'a later verified cancellation can still deactivate the row');
  assert.strictEqual(typeof state.rows[0].sent_at, 'string');
});

test('timed-out expected-owner lookup releases the queue for a queued cancellation', async () => {
  reset();
  let resolveOwner!: (userId: string | null) => void;
  const expectedUserId = new Promise<string | null>(resolve => { resolveOwner = resolve; });
  const nativeSetTimeout = globalThis.setTimeout;
  let settledWithinDeadline = false;
  let registration: Promise<void> | undefined;
  let cancellation: Promise<void> | undefined;
  try {
    (globalThis as any).setTimeout = (callback: (...args: any[]) => void) => nativeSetTimeout(callback, 0);
    registration = pushTokens.registerLiveActivityPushToken({
      activityId: 'activity-abcdefgh',
      token: 'a'.repeat(64),
      virtualStartDate: new Date(1_700_000_000_000),
      targetMinutes: 25,
      expectedUserId,
    });
    cancellation = pushTokens.cancelLiveActivityPush('activity-abcdefgh');
    settledWithinDeadline = await Promise.race([
      Promise.all([registration, cancellation]).then(() => true),
      new Promise<boolean>(resolve => nativeSetTimeout(() => resolve(false), 100)),
    ]);
  } finally {
    globalThis.setTimeout = nativeSetTimeout;
    resolveOwner('account-a');
  }
  await Promise.all([registration, cancellation]);
  assert.strictEqual(settledWithinDeadline, true, 'a timed-out preflight must not block queued cancellation');
  assert.strictEqual(state.upserts.length, 0, 'a timed-out preflight must not start the upsert');
  assert.strictEqual(typeof state.rows[0].sent_at, 'string', 'the queued cancellation leaves the row inactive');
});

test('timed-out current-owner verification releases the queue for a queued cancellation', async () => {
  reset();
  let resolveUserId!: (userId: string | null) => void;
  state.syncUserIdPromise = new Promise(resolve => { resolveUserId = resolve; });
  const nativeSetTimeout = globalThis.setTimeout;
  let registration: Promise<void> | undefined;
  let cancellation: Promise<void> | undefined;
  let settledWithinDeadline = false;
  try {
    (globalThis as any).setTimeout = (callback: (...args: any[]) => void) => nativeSetTimeout(callback, 0);
    registration = pushTokens.registerLiveActivityPushToken({
      activityId: 'activity-abcdefgh',
      token: 'a'.repeat(64),
      virtualStartDate: new Date(1_700_000_000_000),
      targetMinutes: 25,
      expectedUserId: 'account-a',
    });
    cancellation = pushTokens.cancelLiveActivityPush('activity-abcdefgh');
    settledWithinDeadline = await Promise.race([
      Promise.all([registration, cancellation]).then(() => true),
      new Promise<boolean>(resolve => nativeSetTimeout(() => resolve(false), 100)),
    ]);
  } finally {
    globalThis.setTimeout = nativeSetTimeout;
    resolveUserId('account-a');
  }
  await Promise.all([registration, cancellation]);
  assert.strictEqual(settledWithinDeadline, true, 'timed-out current-owner lookup must release the queue');
  assert.strictEqual(state.upserts.length, 0, 'a timed-out owner verification must not start registration');
  assert.strictEqual(typeof state.rows[0].sent_at, 'string', 'queued cancellation uses the now-verified owner');
});

test('timed-out device lookup releases the queue for a queued cancellation', async () => {
  reset();
  let resolveDeviceId!: (deviceId: string) => void;
  state.deviceIdPromise = new Promise(resolve => { resolveDeviceId = resolve; });
  const nativeSetTimeout = globalThis.setTimeout;
  let registration: Promise<void> | undefined;
  let cancellation: Promise<void> | undefined;
  let settledWithinDeadline = false;
  try {
    (globalThis as any).setTimeout = (callback: (...args: any[]) => void) => nativeSetTimeout(callback, 0);
    registration = pushTokens.registerLiveActivityPushToken({
      activityId: 'activity-abcdefgh',
      token: 'a'.repeat(64),
      virtualStartDate: new Date(1_700_000_000_000),
      targetMinutes: 25,
      expectedUserId: 'account-a',
    });
    cancellation = pushTokens.cancelLiveActivityPush('activity-abcdefgh');
    settledWithinDeadline = await Promise.race([
      Promise.all([registration, cancellation]).then(() => true),
      new Promise<boolean>(resolve => nativeSetTimeout(() => resolve(false), 100)),
    ]);
  } finally {
    globalThis.setTimeout = nativeSetTimeout;
    resolveDeviceId('device-abcdefgh');
  }
  await Promise.all([registration, cancellation]);
  assert.strictEqual(settledWithinDeadline, true, 'timed-out device lookup must release the queue');
  assert.strictEqual(state.upserts.length, 0, 'a timed-out device lookup must not start registration');
  assert.strictEqual(typeof state.rows[0].sent_at, 'string', 'queued cancellation follows the timed-out device lookup');
});

test('registration reserves its queue slot before owner verification resolves', async () => {
  reset();
  state.rows = [];
  let resolveOwner!: (userId: string | null) => void;
  const expectedUserId = new Promise<string | null>(resolve => { resolveOwner = resolve; });
  const registration = pushTokens.registerLiveActivityPushToken({
    activityId: 'activity-abcdefgh',
    token: 'a'.repeat(64),
    virtualStartDate: new Date(1_700_000_000_000),
    targetMinutes: 25,
    expectedUserId,
    isStillCurrent: () => true,
  });
  const cancellation = pushTokens.cancelLiveActivityPush('activity-abcdefgh');
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  const updatesBeforeOwner = state.updates.length;
  resolveOwner('account-a');
  await Promise.all([registration, cancellation]);
  assert.strictEqual(updatesBeforeOwner, 0, 'cancellation must wait behind owner verification and registration');
  assert.strictEqual(state.upserts.length, 1);
  assert.strictEqual(typeof state.rows[0].sent_at, 'string', 'the final row is deactivated');
});

test('corrected registration requested during an older upsert is written last', async () => {
  reset();
  state.rows = [];
  let releaseFirstUpsert!: () => void;
  let notifyFirstUpsertStarted!: () => void;
  let upsertCalls = 0;
  const firstUpsertStarted = new Promise<void>(resolve => { notifyFirstUpsertStarted = resolve; });
  const heldFirstUpsert = new Promise<void>(resolve => { releaseFirstUpsert = resolve; });
  state.beforeUpsertCommit = async () => {
    upsertCalls += 1;
    if (upsertCalls === 1) {
      notifyFirstUpsertStarted();
      await heldFirstUpsert;
    }
  };
  const correctedStart = new Date(1_700_000_060_000);
  let upsertsBeforeRelease = -1;
  try {
    const original = pushTokens.registerLiveActivityPushToken({
      activityId: 'activity-abcdefgh',
      token: 'a'.repeat(64),
      virtualStartDate: new Date(1_700_000_000_000),
      targetMinutes: 25,
      expectedUserId: 'account-a',
      isStillCurrent: () => true,
    });
    await firstUpsertStarted;
    const corrected = pushTokens.registerLiveActivityPushToken({
      activityId: 'activity-abcdefgh',
      token: 'a'.repeat(64),
      virtualStartDate: correctedStart,
      targetMinutes: 23,
      expectedUserId: 'account-a',
      isStillCurrent: () => true,
    });
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    upsertsBeforeRelease = state.upserts.length;
    releaseFirstUpsert();
    await Promise.all([original, corrected]);
  } finally {
    releaseFirstUpsert();
    state.beforeUpsertCommit = null;
  }
  assert.strictEqual(upsertsBeforeRelease, 0, 'the corrected upsert must wait behind the original');
  assert.strictEqual(state.rows[0].virtual_start_date, correctedStart.toISOString());
  assert.strictEqual(state.rows[0].target_minutes, 23);
  assert.strictEqual(state.rows[0].target_at, new Date(correctedStart.getTime() + 23 * 60_000).toISOString());
});

test('Live Activity registration binds the row to a stable per-install id', async () => {
  reset();
  await pushTokens.registerLiveActivityPushToken({
    activityId: 'activity-abcdefgh',
    token: 'a'.repeat(64),
    virtualStartDate: new Date(1_700_000_000_000),
    targetMinutes: 25,
    expectedUserId: 'account-a',
  });
  assert.strictEqual(state.upserts[0].device_id, 'device-abcdefgh');
});

test('a push token from a replaced owner is never registered under the current account', async () => {
  reset();
  await pushTokens.registerLiveActivityPushToken({
    activityId: 'activity-abcdefgh',
    token: 'a'.repeat(64),
    virtualStartDate: new Date(1_700_000_000_000),
    targetMinutes: 25,
    expectedUserId: 'account-z',
  });
  assert.deepStrictEqual(state.upserts, []);
});

test('a push token is not written once its rep is no longer current, even after the owner check passes', async () => {
  reset();
  await pushTokens.registerLiveActivityPushToken({
    activityId: 'activity-abcdefgh',
    token: 'a'.repeat(64),
    virtualStartDate: new Date(1_700_000_000_000),
    targetMinutes: 25,
    expectedUserId: 'account-a',
    isStillCurrent: () => false,
  });
  assert.deepStrictEqual(state.upserts, []);
  await pushTokens.registerLiveActivityPushToken({
    activityId: 'activity-abcdefgh',
    token: 'a'.repeat(64),
    virtualStartDate: new Date(1_700_000_000_000),
    targetMinutes: 25,
    expectedUserId: 'account-a',
    isStillCurrent: () => true,
  });
  assert.strictEqual(state.upserts.length, 1);
});

test('a push token is not written if its rep stops being current during the device lookup', async () => {
  reset();
  let current = true;
  state.afterDeviceLookup = () => { current = false; };
  try {
    await pushTokens.registerLiveActivityPushToken({
      activityId: 'activity-abcdefgh',
      token: 'a'.repeat(64),
      virtualStartDate: new Date(1_700_000_000_000),
      targetMinutes: 25,
      expectedUserId: 'account-a',
      isStillCurrent: () => current,
    });
  } finally {
    state.afterDeviceLookup = undefined;
  }
  assert.deepStrictEqual(state.upserts, []);
});

test('non-blocking Live Activity push updates skip when session ownership cannot be verified', async () => {
  reset();
  state.sessionError = new Error('session refresh failed');
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    await pushTokens.registerLiveActivityPushToken({
      activityId: 'activity-abcdefgh',
      token: 'a'.repeat(64),
      virtualStartDate: new Date(1_700_000_000_000),
      targetMinutes: 25,
      expectedUserId: 'account-a',
    });
    await pushTokens.cancelLiveActivityPush('activity-abcdefgh');
  } finally {
    console.warn = originalWarn;
  }
  assert.deepStrictEqual(state.upserts, []);
  assert.strictEqual(state.rows[0].sent_at, null);
});

test('sign-out preflight deactivates only the old account active row and returns its timestamp', async () => {
  reset();
  const deactivatedAt = await pushTokens.deactivateLiveActivityPushBeforeSignOut('activity-abcdefgh', 'account-a');
  assert.strictEqual(typeof deactivatedAt, 'string');
  assert.strictEqual(state.rows[0].sent_at, deactivatedAt);
});

test('TEM-316: an unreachable server is reported as offline, a server error is not', async () => {
  reset();
  state.updateError = { message: 'TypeError: Network request failed' };
  state.updateStatus = 0;
  await assert.rejects(
    pushTokens.deactivateLiveActivityPushBeforeSignOut('activity-abcdefgh', 'account-a'),
    (error: unknown) => error instanceof pushTokens.LiveActivityPushOfflineError,
  );
  state.updateStatus = 503;
  await assert.rejects(
    pushTokens.deactivateLiveActivityPushBeforeSignOut('activity-abcdefgh', 'account-a'),
    (error: unknown) => !(error instanceof pushTokens.LiveActivityPushOfflineError),
  );
});

test('TEM-316: registration stores the release key hash with the row', async () => {
  reset();
  await pushTokens.registerLiveActivityPushToken({
    activityId: 'activity-abcdefgh',
    token: 'a'.repeat(64),
    virtualStartDate: new Date(1_700_000_000_000),
    targetMinutes: 25,
    expectedUserId: 'account-a',
  });
  assert.strictEqual(state.upserts[0].release_key_hash, 'hash-activity-abcdefgh');
});

test('sign-out preflight refuses to deactivate a replacement account row', async () => {
  reset();
  state.userId = 'account-b';
  state.rows[0].user_id = 'account-b';
  await assert.rejects(
    pushTokens.deactivateLiveActivityPushBeforeSignOut('activity-abcdefgh', 'account-a'),
    /account changed/i,
  );
  assert.strictEqual(state.rows[0].sent_at, null);
});

test('failed sign-out restores only the exact row version deactivated by preflight', async () => {
  reset();
  const deactivatedAt = await pushTokens.deactivateLiveActivityPushBeforeSignOut('activity-abcdefgh', 'account-a');
  await pushTokens.restoreLiveActivityPushAfterFailedSignOut('activity-abcdefgh', deactivatedAt, 'account-a');
  assert.strictEqual(state.rows[0].sent_at, null);
  state.rows[0].sent_at = 'a-later-sender-write';
  await pushTokens.restoreLiveActivityPushAfterFailedSignOut('activity-abcdefgh', deactivatedAt, 'account-a');
  assert.strictEqual(state.rows[0].sent_at, 'a-later-sender-write');
});

test('failed sign-out never restores the replacement account row', async () => {
  reset();
  state.userId = 'account-b';
  state.rows[0].user_id = 'account-b';
  state.rows[0].sent_at = state.deactivatedAt;
  await pushTokens.restoreLiveActivityPushAfterFailedSignOut('activity-abcdefgh', state.deactivatedAt, 'account-a');
  assert.strictEqual(state.rows[0].sent_at, state.deactivatedAt);
});

test('account adoption deactivates the matching device/activity row through the authenticated function', async () => {
  reset();
  const rollback = await pushTokens.deactivateLiveActivityPushForAccountChange('activity-abcdefgh');
  assert.deepStrictEqual(rollback, {
    deactivatedAt: state.deactivatedAt,
    rollbackToken: state.rollbackToken,
  });
  assert.deepStrictEqual(state.invocations, [{
    name: 'deactivate-live-activity-push',
    options: { body: { activityId: 'activity-abcdefgh', deviceId: 'device-abcdefgh' } },
  }]);
});

test('account-adoption cleanup failure is surfaced so local ownership is not adopted', async () => {
  reset();
  state.invokeError = new Error('edge function unavailable');
  await assert.rejects(
    pushTokens.deactivateLiveActivityPushForAccountChange('activity-abcdefgh'),
    /edge function unavailable/,
  );
});

test('account-adoption cleanup aborts when session ownership cannot be verified', async () => {
  reset();
  state.sessionError = new Error('session refresh failed');
  await assert.rejects(
    pushTokens.deactivateLiveActivityPushForAccountChange('activity-abcdefgh'),
    /session refresh failed/,
  );
  assert.deepStrictEqual(state.invocations, []);
});

test('account-adoption rollback sends the exact row tuple and rollback token', async () => {
  reset();
  state.userId = 'account-b';
  const rollback = await pushTokens.deactivateLiveActivityPushForAccountChange('activity-abcdefgh');
  assert.deepStrictEqual(rollback, {
    deactivatedAt: state.deactivatedAt,
    rollbackToken: state.rollbackToken,
  });
  state.userId = 'account-a';
  await pushTokens.restoreLiveActivityPushAfterFailedAccountChange('activity-abcdefgh', rollback);
  assert.deepStrictEqual(state.invocations[1], {
    name: 'deactivate-live-activity-push',
    options: { body: {
      operation: 'restore',
      activityId: 'activity-abcdefgh',
      deviceId: 'device-abcdefgh',
      deactivatedAt: state.deactivatedAt,
      rollbackToken: state.rollbackToken,
    } },
  });
});

test('a rejected owner check does not block a later cancellation for the same activity', async () => {
  reset();
  const ownerCheck = Promise.reject(new Error('owner lookup failed'));
  ownerCheck.catch(() => undefined);
  let surfaced = false;
  try {
    await pushTokens.registerLiveActivityPushToken({
      activityId: 'activity-abcdefgh',
      token: 'a'.repeat(64),
      virtualStartDate: new Date(1_700_000_000_000),
      targetMinutes: 25,
      expectedUserId: ownerCheck,
    });
  } catch (error) {
    surfaced = error instanceof Error && error.message === 'owner lookup failed';
  }
  assert.ok(surfaced, 'the rejected owner check reaches the registration caller');
  await pushTokens.cancelLiveActivityPush('activity-abcdefgh');
  assert.strictEqual(typeof state.rows[0].sent_at, 'string', 'the queued cancellation still runs after the rejection');
});

test('local-only rep cleanup does not touch account-owned server rows', async () => {
  reset();
  state.userId = null;
  assert.strictEqual(await pushTokens.deactivateLiveActivityPushBeforeSignOut('activity-abcdefgh', 'account-a'), null);
  await pushTokens.deactivateLiveActivityPushForAccountChange('activity-abcdefgh');
  assert.deepStrictEqual(state.invocations, []);
});
