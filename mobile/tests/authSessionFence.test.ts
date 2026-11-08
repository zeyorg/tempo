import { resetAuthSessionFenceForTests } from '../src/supabase/authSessionFence';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

type DeviceStorage = {
  items: Map<string, string>;
  failRemove: boolean;
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

function deviceStorage(): DeviceStorage {
  const items = new Map<string, string>();
  const device: DeviceStorage = {
    items,
    failRemove: false,
    getItem: async key => items.get(key) ?? null,
    setItem: async (key, value) => { items.set(key, value); },
    removeItem: async key => {
      if (device.failRemove) throw new Error('keychain unavailable');
      items.delete(key);
    },
  };
  return device;
}

const USER_A = { id: 'account-a', aud: 'authenticated', email: 'a@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00.000Z' };
const USER_B = { id: 'account-b', aud: 'authenticated', email: 'b@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00.000Z' };

function sessionFor(user: typeof USER_A, suffix: string) {
  return {
    access_token: `access-${suffix}`,
    refresh_token: `refresh-${suffix}`,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user,
  };
}

function seedSession(device: DeviceStorage, storageKey: string, user: typeof USER_A, suffix: string) {
  device.items.set(storageKey, JSON.stringify(sessionFor(user, suffix)));
}

function storedUser(device: DeviceStorage, storageKey: string): string | null {
  const raw = device.items.get(storageKey);
  return raw ? JSON.parse(raw).user?.id ?? null : null;
}

function deviceClient(device: DeviceStorage, fetchImpl: (url: string, init?: RequestInit) => Promise<Response>) {
  const { createClient } = require('@supabase/supabase-js');
  const { authStorageKey } = require('../src/supabase/client');
  return createClient('https://tempo-test.supabase.co', 'publishable-test-key', {
    auth: {
      storage: device,
      storageKey: authStorageKey,
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
    global: { fetch: fetchImpl },
  });
}

async function withDevice(
  fetchImpl: (url: string, init?: RequestInit) => Promise<Response>,
  run: (device: DeviceStorage) => Promise<void>,
) {
  const client = require('../src/supabase/client');
  const original = { supabase: client.supabase, configured: client.isSupabaseConfigured, storage: client.authStorage };
  const device = deviceStorage();
  seedSession(device, client.authStorageKey, USER_A, 'a');
  client.isSupabaseConfigured = true;
  client.authStorage = device;
  client.supabase = deviceClient(device, fetchImpl);
  try {
    await run(device);
  } finally {
    client.supabase = original.supabase;
    client.isSupabaseConfigured = original.configured;
    client.authStorage = original.storage;
  }
}

function heldLogout() {
  let release!: () => void;
  let entered!: () => void;
  const released = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  return { release, started, wait: released, markStarted: entered };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function verifyFailure(): Response {
  return json({ error: 'invalid', error_description: 'Token has expired or is invalid', msg: 'Token has expired or is invalid' }, 400);
}

function authFetch(overrides: {
  logout?: () => Promise<Response>;
  verify?: () => Promise<Response>;
  refresh?: () => Promise<Response>;
} = {}) {
  return async (url: string): Promise<Response> => {
    const target = String(url);
    if (target.includes('/auth/v1/logout')) {
      return overrides.logout ? overrides.logout() : new Response(null, { status: 204 });
    }
    if (target.includes('/auth/v1/token')) {
      return overrides.refresh ? overrides.refresh() : json(sessionFor(USER_A, 'a-refreshed'));
    }
    if (target.includes('/auth/v1/verify')) {
      return overrides.verify ? overrides.verify() : json(sessionFor(USER_B, 'b'));
    }
    if (target.includes('/auth/v1/user')) {
      return json(USER_B);
    }
    throw new Error(`unexpected auth request: ${target}`);
  };
}

const B_LINK = 'tempo://auth/callback?type=signup&token_hash=token-b';

test('auth fence: raw SDK still loses a newer OTP session to a held logout (characterization)', async () => {
  resetAuthSessionFenceForTests();
  const held = heldLogout();
  await withDevice(authFetch({ logout: async () => { held.markStarted(); await held.wait; return new Response(null, { status: 204 }); } }), async device => {
    const { supabase, authStorageKey } = require('../src/supabase/client');
    await supabase.auth.getSession();
    const signingOut = supabase.auth.signOut({ scope: 'local' });
    await held.started;
    await supabase.auth.verifyOtp({ token_hash: 'token-b', type: 'signup' });
    assert.strictEqual(storedUser(device, authStorageKey), USER_B.id, 'precondition: B was written while A logout was held');
    held.release();
    await signingOut;
    assert.strictEqual(storedUser(device, authStorageKey), null, 'control: the raw SDK removes B');
  });
});

test('auth fence: a held A logout cannot remove a newer OTP session established through auth.ts', async () => {
  resetAuthSessionFenceForTests();
  const held = heldLogout();
  await withDevice(authFetch({ logout: async () => { held.markStarted(); await held.wait; return new Response(null, { status: 204 }); } }), async device => {
    const { supabase, authStorageKey } = require('../src/supabase/client');
    const auth = require('../src/supabase/auth');
    await supabase.auth.getSession();

    const signingOut = auth.signOut();
    await held.started;
    const verifying = auth.establishSessionFromUrl(B_LINK);
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.strictEqual(storedUser(device, authStorageKey), USER_A.id, 'B must wait for the in-flight A logout');

    held.release();
    const [outcome, verified] = await Promise.all([signingOut, verifying]);
    assert.deepStrictEqual(outcome, { ok: true, serverRevoked: true });
    assert.strictEqual(verified.ok, true);
    assert.strictEqual(storedUser(device, authStorageKey), USER_B.id, 'B survives after callbacks settle');
    assert.strictEqual((await supabase.auth.getSession()).data.session?.user.id, USER_B.id);
  });
});

test('auth fence: sign-out requested during an already-started verification is superseded and B survives', async () => {
  resetAuthSessionFenceForTests();
  let releaseVerify!: () => void;
  let verifyEntered!: () => void;
  const verifyGate = new Promise<void>(resolve => { releaseVerify = resolve; });
  const verifyingStarted = new Promise<void>(resolve => { verifyEntered = resolve; });
  await withDevice(authFetch({ verify: async () => { verifyEntered(); await verifyGate; return json(sessionFor(USER_B, 'b')); } }), async device => {
    const { supabase, authStorageKey } = require('../src/supabase/client');
    const auth = require('../src/supabase/auth');
    await supabase.auth.getSession();

    const verifying = auth.establishSessionFromUrl(B_LINK);
    await verifyingStarted;
    const signingOut = auth.signOut();
    await new Promise<void>(resolve => setImmediate(resolve));
    releaseVerify();

    const [verified, outcome] = await Promise.all([verifying, signingOut]);
    assert.strictEqual(verified.ok, true);
    assert.deepStrictEqual(outcome, {
      ok: false,
      superseded: true,
      message: 'Another sign-in attempt is still finishing. Try signing out again.',
    });
    assert.strictEqual(storedUser(device, authStorageKey), USER_B.id, 'the newer session is authoritative');
  });
});

test('auth fence: a serial sign-out requested after B signs in removes B (explicit newer sign-out wins)', async () => {
  resetAuthSessionFenceForTests();
  await withDevice(authFetch(), async device => {
    const { supabase, authStorageKey } = require('../src/supabase/client');
    const auth = require('../src/supabase/auth');
    await supabase.auth.getSession();

    const verified = await auth.establishSessionFromUrl(B_LINK);
    assert.strictEqual(verified.ok, true);
    assert.strictEqual(storedUser(device, authStorageKey), USER_B.id);

    const outcome = await auth.signOut();
    assert.deepStrictEqual(outcome, { ok: true, serverRevoked: true });
    assert.strictEqual(storedUser(device, authStorageKey), null);
  });
});

test('auth fence: a failed verification leaves the current session intact', async () => {
  resetAuthSessionFenceForTests();
  await withDevice(authFetch({ verify: async () => verifyFailure() }), async device => {
    const { supabase, authStorageKey } = require('../src/supabase/client');
    const auth = require('../src/supabase/auth');
    await supabase.auth.getSession();

    const verified = await auth.establishSessionFromUrl(B_LINK);
    assert.strictEqual(verified.ok, false);
    assert.strictEqual(storedUser(device, authStorageKey), USER_A.id, 'A survives a failed B verification');
    assert.strictEqual((await supabase.auth.getSession()).data.session?.user.id, USER_A.id);
  });
});

test('auth fence: a failed B verification does not block a sign-out that was waiting behind it', async () => {
  resetAuthSessionFenceForTests();
  let releaseVerify!: () => void;
  let verifyEntered!: () => void;
  const verifyGate = new Promise<void>(resolve => { releaseVerify = resolve; });
  const verifyingStarted = new Promise<void>(resolve => { verifyEntered = resolve; });
  await withDevice(authFetch({ verify: async () => { verifyEntered(); await verifyGate; return verifyFailure(); } }), async device => {
    const { supabase, authStorageKey } = require('../src/supabase/client');
    const auth = require('../src/supabase/auth');
    await supabase.auth.getSession();

    const verifying = auth.establishSessionFromUrl(B_LINK);
    await verifyingStarted;
    const signingOut = auth.signOut();
    releaseVerify();

    const [verified, outcome] = await Promise.all([verifying, signingOut]);
    assert.strictEqual(verified.ok, false);
    assert.deepStrictEqual(outcome, { ok: true, serverRevoked: true }, 'a failed attempt does not fence an explicit sign-out');
    assert.strictEqual(storedUser(device, authStorageKey), null);
  });
});

test('auth fence: a held raw A refresh overwrites a direct OTP session (characterization)', async () => {
  resetAuthSessionFenceForTests();
  let releaseRefresh!: () => void;
  let refreshEntered!: () => void;
  const refreshGate = new Promise<void>(resolve => { releaseRefresh = resolve; });
  const refreshStarted = new Promise<void>(resolve => { refreshEntered = resolve; });
  await withDevice(authFetch({ refresh: async () => { refreshEntered(); await refreshGate; return json(sessionFor(USER_A, 'a-refreshed')); } }), async device => {
    const { supabase, authStorageKey } = require('../src/supabase/client');
    await supabase.auth.getSession();

    const refreshing = supabase.auth.refreshSession();
    await refreshStarted;
    await supabase.auth.verifyOtp({ token_hash: 'token-b', type: 'signup' });
    assert.strictEqual(storedUser(device, authStorageKey), USER_B.id, 'precondition: B was written while A refresh was held');
    releaseRefresh();
    await refreshing;
    assert.strictEqual(storedUser(device, authStorageKey), USER_A.id, 'control: the raw SDK refresh overwrites B');
  });
});

test('auth fence: a held A refresh cannot overwrite B established through auth.ts', async () => {
  resetAuthSessionFenceForTests();
  let releaseRefresh!: () => void;
  let refreshEntered!: () => void;
  const refreshGate = new Promise<void>(resolve => { releaseRefresh = resolve; });
  const refreshStarted = new Promise<void>(resolve => { refreshEntered = resolve; });
  await withDevice(authFetch({ refresh: async () => { refreshEntered(); await refreshGate; return json(sessionFor(USER_A, 'a-refreshed')); } }), async device => {
    const { supabase, authStorageKey } = require('../src/supabase/client');
    const auth = require('../src/supabase/auth');
    await supabase.auth.getSession();

    const refreshing = supabase.auth.refreshSession();
    await refreshStarted;
    const verifying = auth.establishSessionFromUrl(B_LINK);
    await new Promise<void>(resolve => setImmediate(resolve));
    releaseRefresh();

    const [refreshed, verified] = await Promise.all([refreshing, verifying]);
    assert.strictEqual(refreshed.error, null);
    assert.strictEqual(verified.ok, true);
    assert.strictEqual(storedUser(device, authStorageKey), USER_B.id, 'the drained refresh cannot overwrite B');
    assert.strictEqual((await supabase.auth.getSession()).data.session?.user.id, USER_B.id);
  });
});
