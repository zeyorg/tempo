const Module = require('module');
const originalLoad = Module._load;
const state = {
  userId: 'account-a',
  deviceId: 'device-abcdefgh',
  configured: true,
  rows: [],
  upserts: [],
  invocations: [],
  deactivatedAt: '2026-10-18T10:00:00.000Z',
  rollbackToken: `eyJ2IjoxfQ.${'b'.repeat(64)}`,
  updateError: null,
  invokeError: null,
  sessionError: null,
};

const supabaseMock = {
  from(table) {
    assert.strictEqual(table, 'live_activity_push_tokens');
    return {
      upsert: async row => {
        state.upserts.push(row);
        return { error: null };
      },
      update(values) {
        const filters = [];
        return {
          eq(column, value) { filters.push([column, 'eq', value]); return this; },
          is(column, value) { filters.push([column, 'is', value]); return this; },
          select: async () => {
            if (state.updateError) return { data: null, error: state.updateError };
            const row = state.rows.find(candidate => filters.every(([column, op, value]) =>
              op === 'eq' ? candidate[column] === value : candidate[column] === value));
            if (!row) return { data: [], error: null };
            Object.assign(row, values);
            return { data: [{ activity_id: row.activity_id }], error: null };
          },
        };
      },
    };
  },
  functions: {
    invoke: async (name, options) => {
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

Module._load = function patchedLoad(request, parent, isMain) {
  if (parent?.filename.endsWith('src\\supabase\\pushTokens.ts') || parent?.filename.endsWith('src/supabase/pushTokens.ts')) {
    if (request === './client') return { supabase: supabaseMock, isSupabaseConfigured: state.configured };
    if (request === './sync') return { getSyncUserId: async () => {
      if (state.sessionError) throw state.sessionError;
      return state.userId;
    } };
    if (request === '../storage/deviceId') return { getDeviceId: async () => { state.afterDeviceLookup?.(); return state.deviceId; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
let pushTokens;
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
  state.rows = [{ activity_id: 'activity-abcdefgh', user_id: 'account-a', device_id: 'device-abcdefgh', sent_at: null }];
  state.upserts = [];
  state.invocations = [];
  state.updateError = null;
  state.invokeError = null;
  state.sessionError = null;
}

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

test('local-only rep cleanup does not touch account-owned server rows', async () => {
  reset();
  state.userId = null;
  assert.strictEqual(await pushTokens.deactivateLiveActivityPushBeforeSignOut('activity-abcdefgh', 'account-a'), null);
  await pushTokens.deactivateLiveActivityPushForAccountChange('activity-abcdefgh');
  assert.deepStrictEqual(state.invocations, []);
});
