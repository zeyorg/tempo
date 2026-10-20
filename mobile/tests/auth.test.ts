declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('deleteAccount returns ok on success', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = true;
  client.supabase = {
    functions: { invoke: async () => ({ error: null }) },
  };

  try {
    const { deleteAccount } = require('../src/supabase/auth');
    const outcome = await deleteAccount();
    assert.deepStrictEqual(outcome, { ok: true });
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('deleteAccount maps a function error to a friendly message', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = true;
  client.supabase = {
    functions: { invoke: async () => ({ error: { message: 'boom' } }) },
  };

  try {
    const { deleteAccount } = require('../src/supabase/auth');
    const outcome = await deleteAccount();
    assert.deepStrictEqual(outcome, { ok: false, message: 'Could not delete your account. Please try again.' });
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('deleteAccount no-ops when Supabase is not configured', async () => {
  const client = require('../src/supabase/client');
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = false;

  try {
    const { deleteAccount } = require('../src/supabase/auth');
    const outcome = await deleteAccount();
    assert.strictEqual(outcome.ok, false);
  } finally {
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('auth callback parser distinguishes recovery from email confirmation links', () => {
  const { getAuthCallbackKind } = require('../src/supabase/auth');

  assert.strictEqual(getAuthCallbackKind('tempo://reset-password?code=pkce'), 'recovery');
  assert.strictEqual(getAuthCallbackKind('tempo://auth/callback?type=recovery&token_hash=abc'), 'recovery');
  assert.strictEqual(getAuthCallbackKind('tempo://auth/callback?type=signup&token_hash=abc'), 'confirmation');
  assert.strictEqual(getAuthCallbackKind('tempo://auth/callback?type=email_change&token_hash=abc'), 'confirmation');
  assert.strictEqual(getAuthCallbackKind('tempo://profile'), null);
});

test('unverified callback outcomes retain the identity of the session they established', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: {
      verifyOtp: async () => ({
        data: { user: { id: 'account-b' }, session: { user: { id: 'account-b' } } },
        error: null,
      }),
      getUser: async () => ({ data: { user: null }, error: { message: 'verification unavailable' } }),
    },
  };

  try {
    const { establishSessionFromUrl } = require('../src/supabase/auth');
    const outcome = await establishSessionFromUrl('tempo://auth/callback?type=signup&token_hash=example');
    assert.deepStrictEqual(outcome, {
      ok: false,
      message: 'This account link did not establish a verified account session.',
      sessionUserId: 'account-b',
    });
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('callback verification rejects a live user that differs from the exchanged session', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: {
      verifyOtp: async () => ({
        data: { user: { id: 'account-b' }, session: { user: { id: 'account-b' } } },
        error: null,
      }),
      getUser: async () => ({ data: { user: { id: 'account-c' } }, error: null }),
    },
  };

  try {
    const { establishSessionFromUrl } = require('../src/supabase/auth');
    const outcome = await establishSessionFromUrl('tempo://auth/callback?type=signup&token_hash=example');
    assert.strictEqual(outcome.ok, false);
    assert.strictEqual(outcome.sessionUserId, 'account-b');
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('unverified PKCE callbacks retain the exchanged session identity', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: {
      exchangeCodeForSession: async () => ({
        data: { user: { id: 'account-c' }, session: { user: { id: 'account-c' } } },
        error: null,
      }),
      getUser: async () => ({ data: { user: null }, error: { message: 'verification unavailable' } }),
    },
  };

  try {
    const { establishSessionFromUrl } = require('../src/supabase/auth');
    const outcome = await establishSessionFromUrl('tempo://reset-password?code=example');
    assert.strictEqual(outcome.ok, false);
    assert.strictEqual(outcome.sessionUserId, 'account-c');
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('unverified implicit callbacks retain the set session identity', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: {
      setSession: async () => ({
        data: { user: { id: 'account-d' }, session: { user: { id: 'account-d' } } },
        error: null,
      }),
      getUser: async () => ({ data: { user: null }, error: { message: 'verification unavailable' } }),
    },
  };

  try {
    const { establishSessionFromUrl } = require('../src/supabase/auth');
    const outcome = await establishSessionFromUrl('tempo://auth/callback#access_token=access&refresh_token=refresh');
    assert.strictEqual(outcome.ok, false);
    assert.strictEqual(outcome.sessionUserId, 'account-d');
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('email signup supplies the in-app confirmation redirect', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  let request: unknown;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: {
      getUser: async () => ({ data: { user: null } }),
      signUp: async (value: unknown) => {
        request = value;
        return { data: { session: null }, error: null };
      },
    },
  };

  try {
    const { AUTH_CALLBACK_URL, signUpOrLinkEmail } = require('../src/supabase/auth');
    const outcome = await signUpOrLinkEmail('person@example.com', 'password123');
    assert.strictEqual(outcome.ok, true);
    assert.deepStrictEqual(request, {
      email: 'person@example.com',
      password: 'password123',
      options: { emailRedirectTo: AUTH_CALLBACK_URL },
    });
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('anonymous account upgrade supplies the in-app email-change redirect', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  let attributes: unknown;
  let options: unknown;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: {
      getUser: async () => ({ data: { user: { id: 'anon-a', is_anonymous: true } } }),
      updateUser: async (nextAttributes: unknown, nextOptions: unknown) => {
        attributes = nextAttributes;
        options = nextOptions;
        return { data: { user: { id: 'anon-a', is_anonymous: true } }, error: null };
      },
    },
  };

  try {
    const { AUTH_CALLBACK_URL, signUpOrLinkEmail } = require('../src/supabase/auth');
    const outcome = await signUpOrLinkEmail('person@example.com', 'password123');
    assert.strictEqual(outcome.ok, true);
    assert.deepStrictEqual(attributes, { email: 'person@example.com', password: 'password123' });
    assert.deepStrictEqual(options, { emailRedirectTo: AUTH_CALLBACK_URL });
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('a plain recovery route cannot authorize a password update', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  let updates = 0;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: {
      getUser: async () => ({ data: { user: { id: 'account-b', email: 'b@example.com' } }, error: null }),
      updateUser: async () => { updates += 1; return { error: null }; },
    },
  };

  try {
    const { establishSessionFromUrl, updatePassword } = require('../src/supabase/auth');
    const link = await establishSessionFromUrl('tempo://reset-password');
    const update = await updatePassword('password123', 'account-a');
    assert.strictEqual(link.ok, false);
    assert.strictEqual(update.ok, false);
    assert.strictEqual(updates, 0);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('verified recovery returns the exact session user required by password update', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  const updates: unknown[] = [];
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: {
      verifyOtp: async () => ({
        data: { user: { id: 'account-a' }, session: { user: { id: 'account-a' } } },
        error: null,
      }),
      getUser: async () => ({ data: { user: { id: 'account-a', email: 'a@example.com' } }, error: null }),
      updateUser: async (value: unknown) => { updates.push(value); return { error: null }; },
    },
  };

  try {
    const { establishSessionFromUrl, updatePassword } = require('../src/supabase/auth');
    const link = await establishSessionFromUrl('tempo://reset-password?token_hash=abc&type=recovery');
    assert.deepStrictEqual(link, { ok: true, kind: 'recovery', userId: 'account-a', email: 'a@example.com' });
    assert.deepStrictEqual(await updatePassword('password123', link.userId), { ok: true });
    assert.deepStrictEqual(updates, [{ password: 'password123' }]);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('sign-in distinguishes credentials, rate limits, connectivity, and unknown failures', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  let nextError: Record<string, unknown>;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: {
      signInWithPassword: async () => ({ error: nextError }),
    },
  };

  try {
    const { signInWithEmail } = require('../src/supabase/auth');
    nextError = { code: 'invalid_credentials', status: 400, message: 'Invalid login credentials' };
    assert.deepStrictEqual(await signInWithEmail('zey@example.com', 'password123'), {
      ok: false,
      message: 'Incorrect email or password.',
    });

    nextError = { code: 'over_request_rate_limit', status: 429, message: 'Too many requests' };
    assert.deepStrictEqual(await signInWithEmail('zey@example.com', 'password123'), {
      ok: false,
      message: 'Too many sign-in attempts. Wait a few minutes and try again.',
    });

    nextError = { name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' };
    assert.deepStrictEqual(await signInWithEmail('zey@example.com', 'password123'), {
      ok: false,
      message: 'Could not reach Tempo. Check your connection and try again.',
    });

    nextError = { code: 'unexpected_failure', status: 500, message: 'Server error' };
    assert.deepStrictEqual(await signInWithEmail('zey@example.com', 'password123'), {
      ok: false,
      message: 'Sign-in failed. Please try again.',
    });
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

// Device-local auth storage. `failRemove` simulates a keychain/disk failure on removal.
function deviceStorage() {
  const items = new Map<string, string>();
  const device = {
    items,
    failRemove: false,
    getItem: async (key: string) => items.get(key) ?? null,
    setItem: async (key: string, value: string) => { items.set(key, value); },
    removeItem: async (key: string) => {
      if (device.failRemove) throw new Error('keychain unavailable');
      items.delete(key);
    },
  };
  return device;
}

type DeviceStorage = ReturnType<typeof deviceStorage>;

const offlineFetch = async (): Promise<Response> => {
  throw new TypeError('Network request failed');
};

function recordingFetch(requests: string[]) {
  return async (url: string): Promise<Response> => {
    requests.push(String(url));
    return new Response(null, { status: 204 });
  };
}

// A real supabase-js client over the device storage, so auth-js's own sign-out runs.
function deviceClient(device: DeviceStorage, fetchImpl: (url: string) => Promise<Response>) {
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

// Stored in the shape supabase-js persists, far from expiry so no refresh runs.
function seedSession(device: DeviceStorage, storageKey: string) {
  device.items.set(storageKey, JSON.stringify({
    access_token: 'access-token',
    refresh_token: 'refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: 'user-1', aud: 'authenticated', email: 'zey@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00.000Z' },
  }));
}

// Swaps in a signed-in device for one test, then restores the shared client.
async function withSignedInDevice(
  fetchImpl: (url: string) => Promise<Response>,
  run: (device: DeviceStorage) => Promise<void>,
) {
  const client = require('../src/supabase/client');
  const original = { supabase: client.supabase, configured: client.isSupabaseConfigured, storage: client.authStorage };
  const device = deviceStorage();
  seedSession(device, client.authStorageKey);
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

test('signOut uses current-session scope and keeps the online sign-out path', async () => {
  const requests: string[] = [];
  await withSignedInDevice(recordingFetch(requests), async device => {
    const { signOut } = require('../src/supabase/auth');
    const { supabase, authStorageKey } = require('../src/supabase/client');
    await supabase.auth.getSession();
    let signedOut = 0;
    supabase.auth.onAuthStateChange((event: string) => { if (event === 'SIGNED_OUT') signedOut += 1; });

    assert.deepStrictEqual(await signOut(), { ok: true, serverRevoked: true });
    assert.strictEqual(requests.length, 1);
    assert.ok(requests[0].includes('/auth/v1/logout?scope=local'), requests[0]);
    assert.strictEqual(device.items.has(authStorageKey), false);
    assert.strictEqual(signedOut, 1);
  });
});

test('offline signOut clears this device session and emits SIGNED_OUT', async () => {
  await withSignedInDevice(offlineFetch, async device => {
    const { signOut } = require('../src/supabase/auth');
    const { supabase, authStorageKey } = require('../src/supabase/client');
    await supabase.auth.getSession();
    let signedOut = 0;
    supabase.auth.onAuthStateChange((event: string) => { if (event === 'SIGNED_OUT') signedOut += 1; });

    assert.deepStrictEqual(await signOut(), { ok: true, serverRevoked: false });
    assert.strictEqual(device.items.has(authStorageKey), false);
    assert.strictEqual(signedOut, 1);
    assert.strictEqual((await supabase.auth.getSession()).data.session, null);
  });
});

test('a sign-out that cannot clear this device keeps the session and reports failure', async () => {
  await withSignedInDevice(offlineFetch, async device => {
    const { signOut } = require('../src/supabase/auth');
    const { supabase, authStorageKey } = require('../src/supabase/client');
    await supabase.auth.getSession();
    let signedOut = 0;
    supabase.auth.onAuthStateChange((event: string) => { if (event === 'SIGNED_OUT') signedOut += 1; });
    device.failRemove = true;

    assert.deepStrictEqual(await signOut(), { ok: false, message: 'Sign-out failed. Please try again.' });
    assert.strictEqual(device.items.has(authStorageKey), true);
    assert.strictEqual(signedOut, 0);
    assert.ok((await supabase.auth.getSession()).data.session);
  });
});

test('a device signed out offline stays signed out after relaunch', async () => {
  await withSignedInDevice(offlineFetch, async device => {
    const { signOut } = require('../src/supabase/auth');
    // A fresh client over the same device storage stands in for the app relaunching.
    const relaunch = async () => (await deviceClient(device, offlineFetch).auth.getSession()).data.session;

    assert.ok(await relaunch(), 'precondition: the session is persisted');
    await signOut();
    assert.strictEqual(await relaunch(), null);
  });
});
