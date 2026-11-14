declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const DELETE_OPERATION = 'del-test-operation-1';

test('deleteAccount returns deleted only for a matching operation-bound success', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = true;
  client.supabase = {
    functions: { invoke: async () => ({ data: { ok: true, outcome: 'deleted', operationId: DELETE_OPERATION }, error: null }) },
  };

  try {
    const { deleteAccount } = require('../src/supabase/auth');
    const outcome = await deleteAccount(DELETE_OPERATION);
    assert.deepStrictEqual(outcome, { status: 'deleted', operationId: DELETE_OPERATION });
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('deleteAccount treats an unattributable function error as unknown', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = true;
  client.supabase = {
    functions: { invoke: async () => ({ error: { message: 'boom' } }) },
  };

  try {
    const { deleteAccount } = require('../src/supabase/auth');
    const outcome = await deleteAccount(DELETE_OPERATION);
    assert.strictEqual(outcome.status, 'unknown');
    assert.strictEqual(outcome.operationId, DELETE_OPERATION);
    assert.match(outcome.message, /could not confirm whether your account was deleted/i);
    assert.match(outcome.message, /support@focustempo\.app/);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('deleteAccount reports not-deleted without dispatching when Supabase is not configured', async () => {
  const client = require('../src/supabase/client');
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = false;

  try {
    const { deleteAccount } = require('../src/supabase/auth');
    const outcome = await deleteAccount(DELETE_OPERATION);
    assert.deepStrictEqual(outcome, {
      status: 'not-deleted',
      operationId: DELETE_OPERATION,
      code: 'not_configured',
      message: 'Account deletion is unavailable right now. Nothing was deleted.',
    });
  } finally {
    client.isSupabaseConfigured = originalConfigured;
  }
});

// Runs one test against a stubbed Supabase client, then restores the shared client.
async function withStubbedClient(stub: unknown, run: () => Promise<void>, configured = true) {
  const client = require('../src/supabase/client');
  const original = { supabase: client.supabase, configured: client.isSupabaseConfigured };
  client.isSupabaseConfigured = configured;
  client.supabase = stub;
  try {
    await run();
  } finally {
    client.supabase = original.supabase;
    client.isSupabaseConfigured = original.configured;
  }
}

// Fails the way supabase-js reports a non-2xx reply: FunctionsHttpError.context is the fetch Response.
async function deleteFailure(body: unknown, status = 400): Promise<unknown> {
  const { FunctionsHttpError } = require('@supabase/supabase-js');
  let outcome: unknown;
  await withStubbedClient({
    functions: {
      invoke: async () => ({ data: null, error: new FunctionsHttpError(new Response(JSON.stringify(body), { status })) }),
    },
  }, async () => {
    outcome = await require('../src/supabase/auth').deleteAccount(DELETE_OPERATION);
  });
  return outcome;
}

test('deleteAccount logs only the outcome category, never a code or provider message', async () => {
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    assert.deepStrictEqual(await deleteFailure({ code: 'sensitive-response-code', message: 'sensitive-response-message' }), {
      status: 'unknown',
      operationId: DELETE_OPERATION,
      message: 'Tempo could not confirm whether your account was deleted. Your local data has been kept. Contact support@focustempo.app before trying again.',
    });
    await withStubbedClient({ functions: { invoke: async () => ({ error: { message: 'sensitive-provider-message' } }) } }, async () => {
      assert.strictEqual((await require('../src/supabase/auth').deleteAccount(DELETE_OPERATION)).status, 'unknown');
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.deepStrictEqual(warnings, [
    ['[tempo] account deletion outcome: unknown'],
    ['[tempo] account deletion outcome: unknown'],
  ]);
});

test('deleteAccount sends the operation id and Apple authorization code in one body', async () => {
  const calls: unknown[][] = [];
  await withStubbedClient({
    functions: { invoke: async (...args: unknown[]) => { calls.push(args); return { data: { ok: true, outcome: 'deleted', operationId: DELETE_OPERATION }, error: null }; } },
  }, async () => {
    const { deleteAccount } = require('../src/supabase/auth');
    assert.strictEqual((await deleteAccount(DELETE_OPERATION, 'code-123')).status, 'deleted');
  });
  assert.deepStrictEqual(calls, [['delete-account', { body: { operationId: DELETE_OPERATION, authorizationCode: 'code-123' } }]]);
});

test('deleteAccount always sends the operation id, even without an Apple code', async () => {
  const calls: unknown[][] = [];
  await withStubbedClient({
    functions: { invoke: async (...args: unknown[]) => { calls.push(args); return { data: { ok: true, outcome: 'deleted', operationId: DELETE_OPERATION }, error: null }; } },
  }, async () => {
    const { deleteAccount } = require('../src/supabase/auth');
    assert.strictEqual((await deleteAccount(DELETE_OPERATION)).status, 'deleted');
  });
  assert.deepStrictEqual(calls, [['delete-account', { body: { operationId: DELETE_OPERATION } }]]);
});

function notDeleted(operationId = DELETE_OPERATION) {
  return { ok: false, outcome: 'not_deleted', operationId };
}

test('deleteAccount maps apple_reauth_required to the confirm-with-Apple message', async () => {
  assert.deepStrictEqual(await deleteFailure({ ...notDeleted(), code: 'apple_reauth_required' }), {
    status: 'not-deleted',
    operationId: DELETE_OPERATION,
    code: 'apple_reauth_required',
    message: 'Confirm with Apple to delete your account. Nothing was deleted.',
  });
});

test('deleteAccount maps apple_account_mismatch to the wrong-Apple-ID message', async () => {
  assert.deepStrictEqual(await deleteFailure({ ...notDeleted(), code: 'apple_account_mismatch' }), {
    status: 'not-deleted',
    operationId: DELETE_OPERATION,
    code: 'apple_account_mismatch',
    message: 'That Apple ID does not match this account. Nothing was deleted.',
  });
});

test('deleteAccount maps apple_revocation_failed to the partial-analytics message', async () => {
  assert.deepStrictEqual(await deleteFailure({ ...notDeleted(), code: 'apple_revocation_failed' }), {
    status: 'not-deleted',
    operationId: DELETE_OPERATION,
    code: 'apple_revocation_failed',
    message: 'Tempo could not disconnect your Apple ID right now. Your account was not deleted, but some analytics data may already have been removed. Please try again.',
  });
});

test('deleteAccount maps analytics_delete_failed to the partial-analytics message', async () => {
  assert.deepStrictEqual(await deleteFailure({ ...notDeleted(), code: 'analytics_delete_failed' }, 502), {
    status: 'not-deleted',
    operationId: DELETE_OPERATION,
    code: 'analytics_delete_failed',
    message: 'Could not delete your account. Some analytics data may already have been removed. Please try again.',
  });
});

test('deleteAccount maps not_configured to the unavailable message', async () => {
  assert.deepStrictEqual(await deleteFailure({ ...notDeleted(), code: 'not_configured' }, 500), {
    status: 'not-deleted',
    operationId: DELETE_OPERATION,
    code: 'not_configured',
    message: 'Account deletion is unavailable right now. Nothing was deleted.',
  });
});

test('deleteAccount treats a success without an outcome or matching operation as unknown', async () => {
  const cases: unknown[] = [
    { ok: true },
    { ok: true, outcome: 'deleted' },
    { ok: true, outcome: 'deleted', operationId: 'del-another-operation' },
    { ok: true, outcome: 'not_deleted', operationId: DELETE_OPERATION },
    { ok: false, outcome: 'deleted', operationId: DELETE_OPERATION },
  ];
  for (const data of cases) {
    await withStubbedClient({ functions: { invoke: async () => ({ data, error: null }) } }, async () => {
      const outcome = await require('../src/supabase/auth').deleteAccount(DELETE_OPERATION);
      assert.strictEqual(outcome.status, 'unknown', JSON.stringify(data));
    });
  }
});

test('deleteAccount treats malformed, contradictory and mismatched negatives as unknown', async () => {
  const cases: unknown[] = [
    { ok: false, outcome: 'not_deleted', code: 'not_configured' },
    { ok: false, outcome: 'not_deleted', code: 'not_configured', operationId: 'del-another-operation' },
    { ok: true, outcome: 'not_deleted', code: 'not_configured', operationId: DELETE_OPERATION },
    { ok: false, outcome: 'not_deleted', code: '', operationId: DELETE_OPERATION },
    { ok: false, outcome: 'unknown', operationId: DELETE_OPERATION },
    { ok: false, outcome: 'deleted', operationId: DELETE_OPERATION },
  ];
  for (const body of cases) {
    assert.strictEqual((await deleteFailure(body, 500) as { status: string }).status, 'unknown', JSON.stringify(body));
  }
});

test('deleteAccount treats a malformed JSON response as unknown', async () => {
  const { FunctionsHttpError } = require('@supabase/supabase-js');
  let outcome: unknown;
  await withStubbedClient({
    functions: { invoke: async () => ({ error: new FunctionsHttpError(new Response('<html>gateway</html>', { status: 502 })) }) },
  }, async () => {
    outcome = await require('../src/supabase/auth').deleteAccount(DELETE_OPERATION);
  });
  assert.strictEqual((outcome as { status: string }).status, 'unknown');
});

test('deleteAccount passes through the server unknown outcome without implying deletion', async () => {
  assert.deepStrictEqual(await deleteFailure({ ok: false, outcome: 'unknown', operationId: DELETE_OPERATION }, 500), {
    status: 'unknown',
    operationId: DELETE_OPERATION,
    message: 'Tempo could not confirm whether your account was deleted. Your local data has been kept. Contact support@focustempo.app before trying again.',
  });
});

test('permanent auth identity does not require email and rejects anonymous or missing users', () => {
  const { isPermanentAuthUser } = require('../src/supabase/auth');

  assert.strictEqual(typeof isPermanentAuthUser, 'function');
  assert.strictEqual(isPermanentAuthUser({ id: 'account-no-email', is_anonymous: false }), true);
  assert.strictEqual(isPermanentAuthUser({ id: 'anonymous', is_anonymous: true }), false);
  assert.strictEqual(isPermanentAuthUser({ id: '', is_anonymous: false }), false);
  assert.strictEqual(isPermanentAuthUser(null), false);
});

test('auth callback parser recognizes only canonical Tempo routes and preserves recovery precedence', () => {
  const { getAuthCallbackKind } = require('../src/supabase/auth');

  assert.strictEqual(getAuthCallbackKind('tempo://reset-password?code=pkce'), 'recovery');
  assert.strictEqual(getAuthCallbackKind('tempo://auth/callback?type=recovery&token_hash=abc'), 'recovery');
  assert.strictEqual(getAuthCallbackKind('tempo://auth/callback?type=signup&token_hash=abc'), 'confirmation');
  assert.strictEqual(getAuthCallbackKind('tempo://auth/callback?type=email_change&token_hash=abc'), 'confirmation');
  assert.strictEqual(getAuthCallbackKind('tempo://auth-callback?code=oauth'), 'confirmation');
  assert.strictEqual(getAuthCallbackKind('exp+tempo://auth-callback?code=oauth'), 'confirmation');
  assert.strictEqual(getAuthCallbackKind('tempo://profile'), null);
  assert.strictEqual(getAuthCallbackKind('tempo://profile?type=recovery'), null);
  assert.strictEqual(getAuthCallbackKind('https://outside.example/auth/callback?type=signup'), null);
  assert.strictEqual(getAuthCallbackKind('tempo://outside.example/auth/callback?type=recovery'), null);
  assert.strictEqual(getAuthCallbackKind('tempo://reset-password?type=signup'), 'recovery');
  assert.strictEqual(getAuthCallbackKind('tempo://auth-callback?type=recovery&code=x'), 'recovery');
  assert.strictEqual(getAuthCallbackKind('tempo://auth/callback#type=recovery'), 'recovery');
  assert.strictEqual(getAuthCallbackKind('tempo://user@auth-callback?code=x'), null);
  assert.strictEqual(getAuthCallbackKind('tempo://auth-callback:8080?code=x'), null);
  assert.strictEqual(getAuthCallbackKind('tempo://auth/callback/'), 'confirmation');
});

test('OAuth auth-callback fallback without a type verifies the exchanged session', async () => {
  let exchangedCode: string | undefined;
  await withStubbedClient({
    auth: {
      exchangeCodeForSession: async (code: string) => {
        exchangedCode = code;
        return { data: { session: { user: { id: 'account-a' } } }, error: null };
      },
      getUser: async () => ({ data: { user: { id: 'account-a', email: null, is_anonymous: false } }, error: null }),
    },
  }, async () => {
    const { establishSessionFromUrl } = require('../src/supabase/auth');
    assert.deepStrictEqual(await establishSessionFromUrl('tempo://auth-callback?code=oauth-code'), {
      ok: true,
      kind: 'confirmation',
      userId: 'account-a',
      email: null,
    });
  });
  assert.strictEqual(exchangedCode, 'oauth-code');
});

test('email-confirmation and recovery PKCE links establish their verified sessions', async () => {
  const exchangedCodes: string[] = [];
  let sessionUserId = '';
  const users: Record<string, { id: string; email: string }> = {
    'confirmation-code': { id: 'confirmed-account', email: 'confirmed@example.com' },
    'recovery-code': { id: 'recovered-account', email: 'recovered@example.com' },
  };
  await withStubbedClient({
    auth: {
      exchangeCodeForSession: async (code: string) => {
        exchangedCodes.push(code);
        sessionUserId = users[code].id;
        return { data: { session: { user: { id: sessionUserId } } }, error: null };
      },
      getUser: async () => ({ data: { user: { ...Object.values(users).find(user => user.id === sessionUserId), is_anonymous: false } }, error: null }),
    },
  }, async () => {
    const { establishSessionFromUrl } = require('../src/supabase/auth');
    assert.deepStrictEqual(await establishSessionFromUrl('tempo://auth/callback?code=confirmation-code'), {
      ok: true, kind: 'confirmation', userId: 'confirmed-account', email: 'confirmed@example.com',
    });
    assert.deepStrictEqual(await establishSessionFromUrl('tempo://reset-password?code=recovery-code'), {
      ok: true, kind: 'recovery', userId: 'recovered-account', email: 'recovered@example.com',
    });
  });
  assert.deepStrictEqual(exchangedCodes, ['confirmation-code', 'recovery-code']);
});

test('a token-hash email confirmation remains a verified permanent-user session', async () => {
  const otpRequests: unknown[] = [];
  await withStubbedClient({
    auth: {
      verifyOtp: async (request: unknown) => {
        otpRequests.push(request);
        return { data: { session: { user: { id: 'confirmed-account' } } }, error: null };
      },
      getUser: async () => ({ data: { user: { id: 'confirmed-account', email: 'confirmed@example.com', is_anonymous: false } }, error: null }),
    },
  }, async () => {
    const { establishSessionFromUrl } = require('../src/supabase/auth');
    assert.deepStrictEqual(await establishSessionFromUrl('tempo://auth/callback?type=signup&token_hash=confirmation-hash'), {
      ok: true, kind: 'confirmation', userId: 'confirmed-account', email: 'confirmed@example.com',
    });
  });
  assert.deepStrictEqual(otpRequests, [{ token_hash: 'confirmation-hash', type: 'signup' }]);
});

test('the auth-callback route accepts only a code, so hash tokens and token_hash cannot set a session', async () => {
  let setSessionCalls = 0;
  let verifyOtpCalls = 0;
  await withStubbedClient({
    auth: {
      setSession: async () => {
        setSessionCalls += 1;
        return { data: { session: { user: { id: 'attacker-account' } } }, error: null };
      },
      verifyOtp: async () => {
        verifyOtpCalls += 1;
        return { data: { session: { user: { id: 'attacker-account' } } }, error: null };
      },
      getUser: async () => ({ data: { user: { id: 'attacker-account', email: null, is_anonymous: false } }, error: null }),
    },
  }, async () => {
    const { establishSessionFromUrl } = require('../src/supabase/auth');
    const incomplete = { ok: false, message: 'This account link is incomplete or expired. Request a new link.' };
    assert.deepStrictEqual(await establishSessionFromUrl('tempo://auth-callback#access_token=A&refresh_token=R'), incomplete);
    assert.deepStrictEqual(await establishSessionFromUrl('tempo://auth-callback?token_hash=abc&type=signup'), incomplete);
  });
  assert.strictEqual(setSessionCalls, 0);
  assert.strictEqual(verifyOtpCalls, 0);
});

test('a URL on the auth-callback route with no code and no tokens is rejected without any session call', async () => {
  const calls: string[] = [];
  const recordCall = (name: string) => async () => { calls.push(name); return { data: { session: null, user: null }, error: null }; };
  await withStubbedClient({
    auth: {
      exchangeCodeForSession: recordCall('exchangeCodeForSession'),
      verifyOtp: recordCall('verifyOtp'),
      setSession: recordCall('setSession'),
      getUser: recordCall('getUser'),
    },
  }, async () => {
    const { establishSessionFromUrl } = require('../src/supabase/auth');
    assert.deepStrictEqual(await establishSessionFromUrl('tempo://auth-callback?error=access_denied&error_description=x'), {
      ok: false,
      message: 'This account link is incomplete or expired. Request a new link.',
    });
  });
  assert.deepStrictEqual(calls, []);
});

test('OAuth callback failures log static markers instead of redirect values', async () => {
  const callbacks = [
    {
      url: 'tempo://auth-callback?state=opaque-code-value&nonce=opaque-token-value',
      outcome: { ok: false, message: 'No authorization code returned.' },
      warning: '[tempo] OAuth redirect had no code and no error',
    },
    {
      url: 'tempo://auth-callback?error_description=opaque-code-value',
      outcome: { ok: false, message: 'Sign-in failed. Please try again.' },
      warning: '[tempo] OAuth redirect returned an error',
    },
    {
      url: 'tempo://auth-callback?code=opaque-code-value',
      outcome: { ok: false, message: 'Sign-in failed. Please try again.' },
      warning: '[tempo] OAuth code exchange failed',
    },
  ];
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    await withStubbedClient({
      auth: {
        signInWithOAuth: async () => ({ data: { url: 'https://appleid.example/authorize' }, error: null }),
        exchangeCodeForSession: async () => ({
          data: { session: null }, error: { message: 'Rejected opaque-code-value opaque-token-value' },
        }),
      },
    }, async () => {
      for (const callback of callbacks) {
        const { signInWithOAuth } = loadAuth({
          openAuthSessionAsync: async () => ({ type: 'success', url: callback.url }),
        });
        assert.deepStrictEqual(await signInWithOAuth('apple'), callback.outcome);
      }
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.ok(
    warnings.length === callbacks.length && callbacks.every((callback, index) =>
      warnings[index]?.length === 1 && warnings[index][0] === callback.warning),
    'OAuth callback warnings contain static markers only',
  );
});

test('OAuth browser redirects with raw session fields do not exchange a mixed PKCE code', async () => {
  const exchanges: string[] = [];
  const callbacks = [
    'tempo://auth-callback?code=pkce-code&access_token=raw-access-token',
    'tempo://auth-callback?code=pkce-code&refresh_token=raw-refresh-token',
    'tempo://auth-callback?code=pkce-code&token_type=bearer',
    'tempo://auth-callback?code=pkce-code#access_token=raw-access-token',
    'tempo://auth-callback?code=pkce-code#refresh_token=raw-refresh-token',
    'tempo://auth-callback?code=pkce-code#token_type=bearer',
  ];
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    await withStubbedClient({
      auth: {
        signInWithOAuth: async () => ({ data: { url: 'https://appleid.example/authorize' }, error: null }),
        exchangeCodeForSession: async (code: string) => {
          exchanges.push(code);
          return { data: { session: { user: { id: 'url-account' } } }, error: null };
        },
      },
    }, async () => {
      for (const url of callbacks) {
        const { signInWithOAuth: signIn } = loadAuth({
          openAuthSessionAsync: async () => ({ type: 'success', url }),
        });
        assert.deepStrictEqual(await signIn('apple'), { ok: false, message: 'Sign-in failed. Please try again.' });
      }
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.deepStrictEqual(exchanges, []);
  assert.ok(
    warnings.length === callbacks.length && warnings.every(parts =>
      parts.length === 1 && parts[0] === '[tempo] OAuth redirect contained raw session token parameters'),
    'mixed OAuth callbacks log static markers only',
  );
});

test('OAuth browser success exchanges only callbacks matching the exact generated return URL route', async () => {
  const redirects = [
    { redirectTo: 'tempo://auth-callback', callback: 'tempo://auth-callback?code=tempo-code', code: 'tempo-code' },
    { redirectTo: 'exp+tempo://auth-callback', callback: 'exp+tempo://auth-callback?code=dev-code', code: 'dev-code' },
    {
      redirectTo: 'exp://192.168.1.20:8081/--/auth-callback?release-channel=dev',
      callback: 'exp://192.168.1.20:8081/--/auth-callback?release-channel=dev&code=expo-go-code',
      code: 'expo-go-code',
    },
  ];

  for (const { redirectTo, callback, code } of redirects) {
    const exchanges: string[] = [];
    let requestedRedirect: string | undefined;
    await withStubbedClient({
      auth: {
        signInWithOAuth: async (request: unknown) => {
          requestedRedirect = (request as { options: { redirectTo: string } }).options.redirectTo;
          return { data: { url: 'https://appleid.example/authorize' }, error: null };
        },
        exchangeCodeForSession: async (receivedCode: string) => {
          exchanges.push(receivedCode);
          return { data: { session: { user: { id: `account-${receivedCode}` } } }, error: null };
        },
      },
    }, async () => {
      const { signInWithOAuth } = loadAuth({
        createURL: path => {
          assert.strictEqual(path, 'auth-callback');
          return redirectTo;
        },
        openAuthSessionAsync: async () => ({ type: 'success', url: callback }),
      });
      assert.deepStrictEqual(await signInWithOAuth('apple'), { ok: true, userId: `account-${code}` });
    });
    assert.strictEqual(requestedRedirect, redirectTo);
    assert.deepStrictEqual(exchanges, [code]);
  }
});

test('OAuth browser callbacks with a mismatched route or unrelated auth type never mutate session state', async () => {
  const callbacks = [
    { redirectTo: 'tempo://auth-callback', url: 'https://auth-callback?code=bad-scheme' },
    { redirectTo: 'tempo://auth-callback', url: 'evil+tempo://auth-callback?code=bad-protocol' },
    { redirectTo: 'tempo://auth-callback', url: 'tempo://wrong-host/auth-callback?code=bad-host' },
    { redirectTo: 'tempo://auth-callback', url: 'tempo://auth-callback.evil?code=suffix-lookalike' },
    { redirectTo: 'tempo://auth-callback', url: 'tempo://auth-callback/extra?code=bad-path' },
    { redirectTo: 'tempo://auth-callback', url: 'tempo://user@auth-callback?code=user-info' },
    { redirectTo: 'tempo://auth-callback', url: 'tempo://auth-callback:8080?code=bad-port' },
    { redirectTo: 'tempo://auth-callback', url: 'tempo://auth/callback?code=email-confirmation-route' },
    { redirectTo: 'tempo://auth-callback', url: 'tempo://reset-password?code=recovery-route' },
    { redirectTo: 'tempo://auth-callback', url: 'tempo://auth-callback?type=recovery&code=recovery-type' },
    { redirectTo: 'tempo://auth-callback', url: 'tempo://auth-callback?type=signup&code=signup-type' },
    { redirectTo: 'tempo://auth-callback', url: 'tempo://auth-callback?code=hash-signup-type#type=signup' },
    { redirectTo: 'tempo://auth-callback', url: 'tempo://auth-callback?type=email_change&code=email-change-type' },
    { redirectTo: 'tempo://auth-callback', url: 'tempo://other-route?redirect_to=tempo://auth-callback&code=query-cannot-set-route' },
    { redirectTo: 'tempo://auth-callback', url: 'exp+tempo://auth-callback?code=wrong-configured-scheme' },
    {
      redirectTo: 'exp://192.168.1.20:8081/--/auth-callback',
      url: 'exp://192.168.1.20:8082/--/auth-callback?code=wrong-expo-go-port',
    },
    {
      redirectTo: 'exp://192.168.1.20:8081/--/auth-callback',
      url: 'exp://192.168.1.20:8081/--/auth-callback-extra?code=wrong-expo-go-path',
    },
    {
      redirectTo: 'exp://192.168.1.20:8081/--/auth-callback',
      url: 'exp://192.168.1.21:8081/--/auth-callback?code=wrong-expo-go-host',
    },
  ];
  const exchanges: string[] = [];
  const sessionMutations: string[] = [];
  const outcomes: unknown[] = [];
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    await withStubbedClient({
      auth: {
        signInWithOAuth: async () => ({ data: { url: 'https://appleid.example/authorize' }, error: null }),
        exchangeCodeForSession: async (code: string) => {
          exchanges.push(code);
          return { data: { session: { user: { id: 'unexpected-session' } } }, error: null };
        },
        setSession: async () => {
          sessionMutations.push('setSession');
          return { data: { session: null }, error: null };
        },
        verifyOtp: async () => {
          sessionMutations.push('verifyOtp');
          return { data: { session: null }, error: null };
        },
      },
    }, async () => {
      for (const { redirectTo, url } of callbacks) {
        const { signInWithOAuth } = loadAuth({
          createURL: () => redirectTo,
          openAuthSessionAsync: async () => ({ type: 'success', url }),
        });
        outcomes.push(await signInWithOAuth('apple'));
      }
    });
  } finally {
    console.warn = originalWarn;
  }

  assert.deepStrictEqual(exchanges, []);
  assert.deepStrictEqual(sessionMutations, []);
  assert.deepStrictEqual(outcomes, callbacks.map(() => ({ ok: false, message: 'Sign-in failed. Please try again.' })));
  assert.ok(
    warnings.length === callbacks.length && warnings.every(parts =>
      parts.length === 1 && parts[0] === '[tempo] OAuth redirect did not match the expected callback route'),
    'invalid OAuth callback warnings contain static markers only',
  );
});

test('Apple browser fallback returns a generic failure for a malformed callback without changing auth state', async () => {
  const callbackUrl = 'tempo://auth-callback:bad?code=opaque-code';
  const sessionCalls: string[] = [];
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  let outcome: unknown;
  try {
    await withStubbedClient({
      auth: {
        signInWithOAuth: async () => ({ data: { url: 'https://appleid.example/authorize' }, error: null }),
        exchangeCodeForSession: async () => { sessionCalls.push('exchangeCodeForSession'); return { data: { session: null }, error: null }; },
        setSession: async () => { sessionCalls.push('setSession'); return { data: { session: null }, error: null }; },
        verifyOtp: async () => { sessionCalls.push('verifyOtp'); return { data: { session: null }, error: null }; },
      },
    }, async () => {
      const { signInWithAppleNative } = loadAuth({
        os: 'android',
        openAuthSessionAsync: async () => ({ type: 'success', url: callbackUrl }),
      });
      outcome = await signInWithAppleNative();
      assert.deepStrictEqual(outcome, { ok: false, message: 'Sign-in failed. Please try again.' });
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.deepStrictEqual(sessionCalls, []);
  assert.doesNotMatch(`${JSON.stringify(outcome)} ${warnings.flat().join(' ')}`, /tempo:\/\/auth-callback:bad|opaque-code/);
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

test('raw auth tokens are rejected on every callback route before changing the session', async () => {
  const calls: string[] = [];
  let sessionUserId = 'existing-account';
  const mutateSession = (method: string) => async () => {
    calls.push(method);
    sessionUserId = 'url-account';
    return { data: { session: { user: { id: sessionUserId } } }, error: null };
  };
  await withStubbedClient({
    auth: {
      exchangeCodeForSession: mutateSession('exchangeCodeForSession'),
      verifyOtp: mutateSession('verifyOtp'),
      setSession: mutateSession('setSession'),
      signOut: async () => { calls.push('signOut'); sessionUserId = ''; return { error: null }; },
      getUser: async () => {
        calls.push('getUser');
        return { data: { user: { id: sessionUserId, email: null, is_anonymous: false } }, error: null };
      },
    },
  }, async () => {
    const { establishSessionFromUrl } = require('../src/supabase/auth');
    const incomplete = { ok: false, message: 'This account link is incomplete or expired. Request a new link.' };
    const routes = [
      'tempo://auth/callback', 'tempo://auth/callback/',
      'tempo://reset-password', 'tempo://reset-password/',
      'tempo://auth-callback', 'tempo://auth-callback/',
      'exp+tempo://auth/callback', 'exp+tempo://auth/callback/',
      'exp+tempo://reset-password', 'exp+tempo://reset-password/',
      'exp+tempo://auth-callback', 'exp+tempo://auth-callback/',
    ];
    const rawFields = [
      'access_token=raw-access-token',
      'refresh_token=raw-refresh-token',
      'token_type=bearer',
    ];
    const validCredentials = ['code=pkce-code', 'token_hash=one-time-hash&type=signup'];
    const urls: string[] = [];
    for (const route of routes) {
      urls.push(`${route}#access_token=raw-access-token&refresh_token=raw-refresh-token`);
      for (const field of rawFields) {
        urls.push(`${route}?${field}`, `${route}#${field}`);
        for (const credential of validCredentials) {
          urls.push(`${route}?${field}&${credential}`, `${route}?${credential}#${field}`);
        }
      }
    }
    for (const url of urls) assert.deepStrictEqual(await establishSessionFromUrl(url), incomplete);
  });
  assert.deepStrictEqual(calls, []);
  assert.strictEqual(sessionUserId, 'existing-account');
});

test('sign-up failure warns without provider details', async () => {
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    await withStubbedClient({ auth: {
      getUser: async () => ({ data: { user: null } }),
      signUp: async () => ({ data: null, error: { message: 'sensitive-signup-error' } }),
    } }, async () => {
      assert.deepStrictEqual(await require('../src/supabase/auth').signUpOrLinkEmail('test@example.com', 'test-password'), {
        ok: false, message: 'Sign-up failed. Please try again.',
      });
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.deepStrictEqual(warnings, [['[tempo] auth error']]);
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

// TEM-286: production requires email confirmation, so an unverified sign-up gets no session.
// With no session there is no permanent auth user, so Settings never offers Delete account.
// Its defined outcome is: verify, then delete; or the dormant 30-day purge once activated.
test('an unverified email sign-up gets no session and so cannot reach account deletion', async () => {
  await withStubbedClient({
    auth: {
      getUser: async () => ({ data: { user: null } }),
      signUp: async () => ({ data: { user: { id: 'unverified-user', is_anonymous: false }, session: null }, error: null }),
    },
  }, async () => {
    const { signUpOrLinkEmail, isPermanentAuthUser } = require('../src/supabase/auth');
    const outcome = await signUpOrLinkEmail('person@example.com', 'password123');
    assert.deepStrictEqual(outcome, { ok: true, needsEmailConfirmation: true });
    const sessionUser = null; // what onAuthStateChange sees while unverified
    assert.strictEqual(isPermanentAuthUser(sessionUser), false);
  });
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
  const otpRequests: unknown[] = [];
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: {
      verifyOtp: async (request: unknown) => {
        otpRequests.push(request);
        return {
          data: { user: { id: 'account-a' }, session: { user: { id: 'account-a' } } },
          error: null,
        };
      },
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
    assert.deepStrictEqual(otpRequests, [{ token_hash: 'abc', type: 'recovery' }]);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('expired PKCE and OTP links fail without returning or logging their credentials', async () => {
  const calls: string[] = [];
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    await withStubbedClient({
      auth: {
        exchangeCodeForSession: async () => {
          calls.push('exchangeCodeForSession');
          return { data: { session: null }, error: { message: 'Expired code: expired-pkce-code' } };
        },
        verifyOtp: async () => {
          calls.push('verifyOtp');
          return { data: { session: null }, error: { message: 'Expired token hash: expired-otp-hash' } };
        },
        getUser: async () => { calls.push('getUser'); return { data: { user: null }, error: null }; },
      },
    }, async () => {
      const { establishSessionFromUrl } = require('../src/supabase/auth');
      const failed = { ok: false, message: 'Could not verify this account link. Request a new link and try again.' };
      assert.deepStrictEqual(await establishSessionFromUrl('tempo://auth/callback?code=expired-pkce-code'), failed);
      assert.deepStrictEqual(await establishSessionFromUrl('tempo://auth/callback?type=signup&token_hash=expired-otp-hash'), failed);
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.deepStrictEqual(calls, ['exchangeCodeForSession', 'verifyOtp']);
  assert.strictEqual(warnings.flat().some(value => /expired-pkce-code|expired-otp-hash/.test(String(value))), false);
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

test('sign-out local failure warns without error details', async () => {
  const client = require('../src/supabase/client');
  const originalStorage = client.authStorage;
  const originalWarn = console.warn;
  const warnings: unknown[][] = [];
  let calls = 0;
  client.authStorage = { removeItem: async () => { throw new Error('sensitive-local-error'); } };
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    await withStubbedClient({ auth: { signOut: async () => {
      calls += 1;
      return { error: { message: 'sensitive-server-error' } };
    } } }, async () => {
      assert.deepStrictEqual(await require('../src/supabase/auth').signOut(), {
        ok: false, message: 'Sign-out failed. Please try again.',
      });
    });
  } finally {
    client.authStorage = originalStorage;
    console.warn = originalWarn;
  }
  assert.strictEqual(calls, 1);
  assert.deepStrictEqual(warnings, [['[tempo] local sign-out failed'], ['[tempo] auth error']]);
});

test('sign-out server failure warns without provider details after local success', async () => {
  const client = require('../src/supabase/client');
  const originalStorage = client.authStorage;
  const originalWarn = console.warn;
  const warnings: unknown[][] = [];
  let calls = 0;
  client.authStorage = { removeItem: async () => {} };
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    await withStubbedClient({ auth: { signOut: async () => {
      calls += 1;
      return { error: calls === 1 ? { message: 'sensitive-server-error' } : null };
    } } }, async () => {
      assert.deepStrictEqual(await require('../src/supabase/auth').signOut(), { ok: true, serverRevoked: false });
    });
  } finally {
    client.authStorage = originalStorage;
    console.warn = originalWarn;
  }
  assert.strictEqual(calls, 2);
  assert.deepStrictEqual(warnings, [['[tempo] server sign-out failed; signed out on this device only']]);
});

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

// getAppleAuthModule() requires expo-apple-authentication on first use. A cached stand-in keeps the
// native package out of the test run; each test sets what signInAsync does.
const appleAuthentication: {
  AppleAuthenticationScope: Record<string, string>;
  signInAsync: (options: unknown) => Promise<unknown>;
} = {
  AppleAuthenticationScope: { FULL_NAME: 'FULL_NAME', EMAIL: 'EMAIL' },
  signInAsync: async () => { throw new Error('signInAsync was not stubbed'); },
};
const appleAuthPath = require.resolve('expo-apple-authentication');
const appleAuthStub = new (require('module'))(appleAuthPath);
appleAuthStub.exports = appleAuthentication;
appleAuthStub.loaded = true;
require.cache[appleAuthPath] = appleAuthStub;

// Loads a private copy of auth.ts with the native modules a test needs. The runner's stubs are fresh
// per require and lack what auth.ts calls: Platform.OS, Crypto nonces and the browser session.
function loadAuth({ os = 'ios', openAuthSessionAsync = async () => ({ type: 'cancel' }), createURL }: {
  os?: string;
  openAuthSessionAsync?: () => Promise<unknown>;
  createURL?: (path: string) => string;
} = {}) {
  const nodeModule = require('module');
  const authPath = require.resolve('../src/supabase/auth');
  const load = nodeModule._load;
  nodeModule._load = function patchedLoad(this: unknown, request: string, ...rest: unknown[]) {
    const mod = load.call(this, request, ...rest);
    if (request === 'react-native') return { ...mod, Platform: { ...mod.Platform, OS: os } };
    if (request === 'expo-crypto') {
      return {
        ...mod,
        randomUUID: () => 'raw-nonce',
        digestStringAsync: async (_algorithm: string, value: string) => `digest(${value})`,
        CryptoDigestAlgorithm: { SHA256: 'SHA256' },
      };
    }
    if (request === 'expo-web-browser') return { ...mod, openAuthSessionAsync };
    if (request === 'expo-linking' && createURL) return { ...mod, createURL };
    return mod;
  };
  delete require.cache[authPath];
  try {
    return require(authPath);
  } finally {
    nodeModule._load = load;
    delete require.cache[authPath];
  }
}

test('signInWithAppleNative reports a dismissed Apple sheet as cancelled', async () => {
  appleAuthentication.signInAsync = async () => {
    throw Object.assign(new Error('canceled'), { code: 'ERR_REQUEST_CANCELED' });
  };
  await withStubbedClient({}, async () => {
    const { signInWithAppleNative } = loadAuth();
    assert.deepStrictEqual(await signInWithAppleNative(), {
      ok: false,
      cancelled: true,
      message: 'Sign in was cancelled.',
    });
  });
});

test('signInWithAppleNative returns the Supabase session user id on success', async () => {
  appleAuthentication.signInAsync = async () => ({ identityToken: 'apple-token', authorizationCode: 'code-1', fullName: null });
  await withStubbedClient({
    auth: {
      signInWithIdToken: async () => ({
        data: { user: { id: 'user-apple' }, session: { user: { id: 'user-apple' } } },
        error: null,
      }),
    },
  }, async () => {
    const { signInWithAppleNative } = loadAuth();
    assert.deepStrictEqual(await signInWithAppleNative(), { ok: true, userId: 'user-apple' });
  });
});

test('signInWithAppleNative reports a dismissed browser fallback as cancelled', async () => {
  await withStubbedClient({
    auth: { signInWithOAuth: async () => ({ data: { url: 'https://appleid.example/authorize' }, error: null }) },
  }, async () => {
    const { signInWithAppleNative } = loadAuth({ os: 'android' });
    assert.deepStrictEqual(await signInWithAppleNative(), {
      ok: false,
      cancelled: true,
      message: 'Sign-in was cancelled.',
    });
  });
});

test('signInWithAppleNative returns the session user id from the browser fallback', async () => {
  await withStubbedClient({
    auth: {
      signInWithOAuth: async () => ({ data: { url: 'https://appleid.example/authorize' }, error: null }),
      exchangeCodeForSession: async (code: string) => ({
        data: { session: { user: { id: `user-${code}` } } },
        error: null,
      }),
    },
  }, async () => {
    const { signInWithAppleNative } = loadAuth({
      os: 'android',
      openAuthSessionAsync: async () => ({ type: 'success', url: 'tempo://auth-callback?code=abc' }),
    });
    assert.deepStrictEqual(await signInWithAppleNative(), { ok: true, userId: 'user-abc' });
  });
});

test('a PKCE code reaching both the browser result and the deep-link listener is exchanged once', async () => {
  for (const order of ['browser-first', 'listener-first'] as const) {
    const exchanges: string[] = [];
    await withStubbedClient({
      auth: {
        signInWithOAuth: async () => ({ data: { url: 'https://appleid.example/authorize' }, error: null }),
        exchangeCodeForSession: async (code: string) => {
          exchanges.push(code);
          // PKCE codes are single-use: a second exchange of the same code is rejected.
          if (exchanges.filter(sent => sent === code).length > 1) {
            return { data: { session: null }, error: { message: 'code already used' } };
          }
          return { data: { session: { user: { id: 'account-e' } } }, error: null };
        },
        getUser: async () => ({ data: { user: { id: 'account-e', email: 'e@example.com', is_anonymous: false } }, error: null }),
      },
    }, async () => {
      const callbackUrl = 'tempo://auth-callback?code=android-code';
      const { signInWithOAuth, establishSessionFromUrl } = loadAuth({
        os: 'android',
        openAuthSessionAsync: async () => ({ type: 'success', url: callbackUrl }),
      });
      const listenerOutcome = { ok: true, kind: 'confirmation', userId: 'account-e', email: 'e@example.com' };
      const browserOutcome = { ok: true, userId: 'account-e' };
      if (order === 'browser-first') {
        assert.deepStrictEqual(await signInWithOAuth('apple'), browserOutcome, order);
        assert.deepStrictEqual(await establishSessionFromUrl(callbackUrl), listenerOutcome, order);
      } else {
        assert.deepStrictEqual(await establishSessionFromUrl(callbackUrl), listenerOutcome, order);
        assert.deepStrictEqual(await signInWithOAuth('apple'), browserOutcome, order);
      }
    });
    assert.deepStrictEqual(exchanges, ['android-code'], order);
  }
});

test('a replayed recovery code is exchanged again and rejected, never answered from a memo', async () => {
  const exchanges: string[] = [];
  await withStubbedClient({
    auth: {
      exchangeCodeForSession: async (code: string) => {
        exchanges.push(code);
        // PKCE codes are single-use: a second exchange of the same code is rejected.
        if (exchanges.filter(sent => sent === code).length > 1) {
          return { data: { session: null, user: null }, error: { message: 'code already used' } };
        }
        return { data: { session: { user: { id: 'account-r' } } }, error: null };
      },
      getUser: async () => ({ data: { user: { id: 'account-r', email: 'r@example.com', is_anonymous: false } }, error: null }),
    },
  }, async () => {
    const { establishSessionFromUrl } = loadAuth();
    const url = 'tempo://reset-password?code=R';
    assert.strictEqual((await establishSessionFromUrl(url)).ok, true);
    assert.strictEqual((await establishSessionFromUrl(url)).ok, false);
  });
  assert.deepStrictEqual(exchanges, ['R', 'R']);
});

test('a failed OAuth code exchange is not memoized, so the next delivery of that code exchanges again', async () => {
  const exchanges: string[] = [];
  await withStubbedClient({
    auth: {
      exchangeCodeForSession: async (code: string) => {
        exchanges.push(code);
        if (exchanges.length === 1) return { data: { session: null, user: null }, error: { message: 'network unavailable' } };
        return { data: { session: { user: { id: 'account-f' } } }, error: null };
      },
      getUser: async () => ({ data: { user: { id: 'account-f', email: 'f@example.com', is_anonymous: false } }, error: null }),
    },
  }, async () => {
    const { establishSessionFromUrl } = loadAuth();
    const url = 'tempo://auth-callback?code=retry-code';
    assert.strictEqual((await establishSessionFromUrl(url)).ok, false);
    assert.deepStrictEqual(await establishSessionFromUrl(url), { ok: true, kind: 'confirmation', userId: 'account-f', email: 'f@example.com' });
  });
  assert.deepStrictEqual(exchanges, ['retry-code', 'retry-code']);
});

test('a typed replay of an OAuth code is exchanged again, never answered from the memo', async () => {
  for (const replayUrl of [
    'tempo://auth-callback?code=C1&type=recovery',
    'tempo://auth-callback?code=C1&type=signup',
    'tempo://auth-callback?code=C1#type=email_change',
    'tempo://auth-callback?code=C1&type=',
  ]) {
    const exchanges: string[] = [];
    await withStubbedClient({
      auth: {
        exchangeCodeForSession: async (code: string) => {
          exchanges.push(code);
          // PKCE codes are single-use: a second exchange of the same code is rejected.
          if (exchanges.length > 1) return { data: { session: null, user: null }, error: { message: 'code already used' } };
          return { data: { session: { user: { id: 'account-t' } } }, error: null };
        },
        getUser: async () => ({ data: { user: { id: 'account-t', email: 't@example.com', is_anonymous: false } }, error: null }),
      },
    }, async () => {
      const { establishSessionFromUrl } = loadAuth();
      assert.strictEqual((await establishSessionFromUrl('tempo://auth-callback?code=C1')).ok, true, replayUrl);
      assert.strictEqual((await establishSessionFromUrl(replayUrl)).ok, false, replayUrl);
    });
    assert.deepStrictEqual(exchanges, ['C1', 'C1'], replayUrl);
  }
});

test('a rejected OAuth code exchange is forgotten, so the next delivery of that code exchanges again', async () => {
  const exchanges: string[] = [];
  await withStubbedClient({
    auth: {
      exchangeCodeForSession: async (code: string) => {
        exchanges.push(code);
        if (exchanges.length === 1) throw new Error('network dropped');
        return { data: { session: { user: { id: 'account-r1' } } }, error: null };
      },
      getUser: async () => ({ data: { user: { id: 'account-r1', email: 'r1@example.com', is_anonymous: false } }, error: null }),
    },
  }, async () => {
    const { establishSessionFromUrl } = loadAuth();
    const url = 'tempo://auth-callback?code=R1';
    // The exchange throws, so this call rejects (the test maps that to false); the memo still forgets R1.
    assert.strictEqual(await establishSessionFromUrl(url).then((outcome: { ok: boolean }) => outcome.ok, () => false), false);
    assert.deepStrictEqual(await establishSessionFromUrl(url), { ok: true, kind: 'confirmation', userId: 'account-r1', email: 'r1@example.com' });
  });
  assert.deepStrictEqual(exchanges, ['R1', 'R1']);
});

test('two deliveries of one OAuth code while its exchange is in flight share one exchange and one user', async () => {
  const exchanges: string[] = [];
  let markExchangeStarted = () => {};
  const exchangeStarted = new Promise<void>(resolve => { markExchangeStarted = () => resolve(); });
  let finishExchange = (_value: unknown) => {};
  const exchangeDone = new Promise<unknown>(resolve => { finishExchange = resolve; });
  await withStubbedClient({
    auth: {
      signInWithOAuth: async () => ({ data: { url: 'https://appleid.example/authorize' }, error: null }),
      exchangeCodeForSession: async (code: string) => {
        exchanges.push(code);
        markExchangeStarted();
        return exchangeDone;
      },
      getUser: async () => ({ data: { user: { id: 'account-d1', email: 'd1@example.com', is_anonymous: false } }, error: null }),
    },
  }, async () => {
    const { signInWithOAuth, establishSessionFromUrl } = loadAuth({
      openAuthSessionAsync: async () => ({ type: 'success', url: 'tempo://auth-callback?code=D1' }),
    });
    const browser = signInWithOAuth('apple');
    await exchangeStarted;
    const listener = establishSessionFromUrl('tempo://auth-callback?code=D1');
    assert.deepStrictEqual(exchanges, ['D1'], 'the second delivery must join the exchange already in flight');
    finishExchange({ data: { session: { user: { id: 'account-d1' } } }, error: null });
    assert.deepStrictEqual(await browser, { ok: true, userId: 'account-d1' });
    assert.deepStrictEqual(await listener, { ok: true, kind: 'confirmation', userId: 'account-d1', email: 'd1@example.com' });
  });
});

test('a sign-in whose exchange returns neither a user nor an error gets the generic failure', async () => {
  await withStubbedClient({
    auth: {
      signInWithOAuth: async () => ({ data: { url: 'https://appleid.example/authorize' }, error: null }),
      exchangeCodeForSession: async () => ({ data: { session: null }, error: null }),
    },
  }, async () => {
    const { signInWithOAuth } = loadAuth({
      openAuthSessionAsync: async () => ({ type: 'success', url: 'tempo://auth-callback?code=N1' }),
    });
    assert.deepStrictEqual(await signInWithOAuth('apple'), { ok: false, message: 'Sign-in failed. Please try again.' });
  });
});

// Source-text check, since the memo's Map is module-private: it must declare only the user id and error, never a session.
test('the OAuth code memo declares only the user id and error, never a session', () => {
  const fs = require('fs');
  const path = require('path');
  const lines: string[] = fs.readFileSync(path.join(__dirname, '../src/supabase/auth.ts'), 'utf8').split(/\r?\n/);
  assert.ok(lines.includes('type CodeExchange = { userId: string | undefined; error: { message: string } | null };'), 'CodeExchange must keep only the user id and error');
  assert.ok(lines.includes('const codeExchanges = new Map<string, Promise<CodeExchange>>();'), 'the OAuth code memo must store CodeExchange values');
  assert.ok(lines.includes('  return { userId: data.session?.user.id, error };'), 'exchangeCode must return only the user id and error');
});

test('reauthenticateWithAppleForDeletion returns the authorization code and leaves the session alone', async () => {
  const requests: string[] = [];
  let options: unknown;
  appleAuthentication.signInAsync = async (value: unknown) => {
    options = value;
    return { authorizationCode: 'code-123', identityToken: 'unused' };
  };
  await withSignedInDevice(recordingFetch(requests), async device => {
    const { reauthenticateWithAppleForDeletion } = loadAuth();
    const { supabase, authStorageKey } = require('../src/supabase/client');
    assert.deepStrictEqual(await reauthenticateWithAppleForDeletion(), { ok: true, authorizationCode: 'code-123' });
    assert.deepStrictEqual(options, { requestedScopes: [] });
    assert.deepStrictEqual(requests, []);
    assert.strictEqual(device.items.has(authStorageKey), true);
    assert.ok((await supabase.auth.getSession()).data.session);
  });
});

test('reauthenticateWithAppleForDeletion reports a dismissed Apple sheet as cancelled', async () => {
  appleAuthentication.signInAsync = async () => {
    throw Object.assign(new Error('canceled'), { code: 'ERR_REQUEST_CANCELED' });
  };
  assert.deepStrictEqual(await loadAuth().reauthenticateWithAppleForDeletion(), {
    ok: false,
    cancelled: true,
    message: 'Confirmation was cancelled. Nothing was deleted.',
  });
});

test('reauthenticateWithAppleForDeletion fails when Apple returns no authorization code', async () => {
  appleAuthentication.signInAsync = async () => ({ identityToken: 'unused', authorizationCode: null });
  assert.deepStrictEqual(await loadAuth().reauthenticateWithAppleForDeletion(), {
    ok: false,
    message: 'Apple did not confirm your account. Nothing was deleted.',
  });
});

test('reauthenticateWithAppleForDeletion fails when Apple rejects the request', async () => {
  appleAuthentication.signInAsync = async () => {
    throw Object.assign(new Error('The credential is missing required fields.'), { code: 'ERR_REQUEST_FAILED' });
  };
  assert.deepStrictEqual(await loadAuth().reauthenticateWithAppleForDeletion(), {
    ok: false,
    message: 'Apple did not confirm your account. Nothing was deleted.',
  });
});

test('Apple deletion reauthentication logs no provider values and keeps cancellation silent', async () => {
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  const originalSignInAsync = appleAuthentication.signInAsync;
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    appleAuthentication.signInAsync = async () => {
      throw Object.assign(new Error('sensitive-apple-message'), { code: 'sensitive-apple-code' });
    };
    assert.deepStrictEqual(await loadAuth().reauthenticateWithAppleForDeletion(), {
      ok: false, message: 'Apple did not confirm your account. Nothing was deleted.',
    });
    appleAuthentication.signInAsync = async () => {
      throw Object.assign(new Error('sensitive-cancellation-message'), { code: 'ERR_REQUEST_CANCELED' });
    };
    assert.deepStrictEqual(await loadAuth().reauthenticateWithAppleForDeletion(), {
      ok: false, cancelled: true, message: 'Confirmation was cancelled. Nothing was deleted.',
    });
  } finally {
    console.warn = originalWarn;
    appleAuthentication.signInAsync = originalSignInAsync;
  }
  assert.deepStrictEqual(warnings, [['[tempo] Apple deletion confirmation failed']]);
});

test('reauthenticateWithAppleForDeletion needs no confirmation off iOS and never calls Apple', async () => {
  let calls = 0;
  appleAuthentication.signInAsync = async () => {
    calls += 1;
    return { authorizationCode: 'code-123' };
  };
  for (const os of ['android', 'web']) {
    const result = await loadAuth({ os }).reauthenticateWithAppleForDeletion();
    // No code is returned, so deleteAccount omits it and the server deletes without Apple revocation.
    assert.deepStrictEqual(result, { ok: true });
    assert.strictEqual('authorizationCode' in result, false);
  }
  assert.strictEqual(calls, 0);
});

test('isAppleAccount is false when signed out', async () => {
  await withStubbedClient({
    auth: { getSession: async () => ({ data: { session: null }, error: null }) },
  }, async () => {
    const { isAppleAccount } = require('../src/supabase/auth');
    assert.strictEqual(await isAppleAccount(), false);
  });
});

test('isAppleAccount is true when the account has an Apple identity', async () => {
  await withStubbedClient({
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: 'user-1', identities: [{ provider: 'email' }, { provider: 'apple' }] } } },
        error: null,
      }),
    },
  }, async () => {
    const { isAppleAccount } = require('../src/supabase/auth');
    assert.strictEqual(await isAppleAccount(), true);
  });
});

test('isAppleAccount is false for an email-only account', async () => {
  await withStubbedClient({
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: 'user-1', identities: [{ provider: 'email' }] } } },
        error: null,
      }),
    },
  }, async () => {
    const { isAppleAccount } = require('../src/supabase/auth');
    assert.strictEqual(await isAppleAccount(), false);
  });
});

test('isAppleAccount is false when Supabase is not configured', async () => {
  await withStubbedClient({}, async () => {
    const { isAppleAccount } = require('../src/supabase/auth');
    assert.strictEqual(await isAppleAccount(), false);
  }, false);
});

test('isAppleAccount never throws when the session cannot be read', async () => {
  await withStubbedClient({
    auth: { getSession: async () => { throw new Error('storage unavailable'); } },
  }, async () => {
    const { isAppleAccount } = require('../src/supabase/auth');
    assert.strictEqual(await isAppleAccount(), false);
  });
});

test('auth.ts keeps no Google sign-in code', () => {
  const fs = require('fs');
  const path = require('path');
  const source = fs.readFileSync(path.join(__dirname, '../src/supabase/auth.ts'), 'utf8');
  assert.doesNotMatch(source, /google/i);
});
