import assert from 'assert';

declare const test: (name: string, fn: () => void | Promise<void>) => void;

type QueryResponse = { data: unknown; error: unknown };

async function readWithFixture(options: {
  sessionUserIds?: Array<string | null>;
  anonymous?: boolean;
  configured?: boolean;
  authError?: unknown;
  response?: QueryResponse | (() => QueryResponse | Promise<QueryResponse>);
} = {}) {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  const queries: Array<{ table: string; columns?: string; owner?: string }> = [];
  const sessionUserIds = options.sessionUserIds ?? ['owner-a', 'owner-a'];
  let sessionReads = 0;

  client.isSupabaseConfigured = options.configured ?? true;
  client.supabase = {
    auth: {
      getSession: async () => {
        if (options.authError) return { data: { session: null }, error: options.authError };
        const userId = sessionUserIds[Math.min(sessionReads++, sessionUserIds.length - 1)];
        return {
          data: { session: userId ? { user: { id: userId, is_anonymous: options.anonymous ?? false } } : null },
          error: null,
        };
      },
    },
    from: (table: string) => ({
      select: (columns: string) => {
        const query = { table, columns } as { table: string; columns?: string; owner?: string };
        queries.push(query);
        return {
          eq: (column: string, owner: string) => {
            assert.strictEqual(column, 'user_id');
            query.owner = owner;
            return {
              maybeSingle: async () => {
                const response = options.response ?? {
                  data: {
                    user_id: 'owner-a',
                    entitlement_id: 'tempo_premium',
                    is_active: true,
                    expires_at: '2099-01-01T00:00:00.000Z',
                  },
                  error: null,
                };
                return typeof response === 'function' ? response() : response;
              },
            };
          },
        };
      },
    }),
  };

  try {
    const { readCurrentPremiumEntitlement } = require('../src/supabase/entitlements');
    const result = await readCurrentPremiumEntitlement();
    return { result, queries };
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
}

test('reader scopes the effective entitlement query to the authenticated owner', async () => {
  const { result, queries } = await readWithFixture();
  assert.deepStrictEqual(result, {
    state: 'active',
    userId: 'owner-a',
    expiresAt: '2099-01-01T00:00:00.000Z',
  });
  assert.deepStrictEqual(queries, [{
    table: 'current_user_entitlements',
    columns: 'user_id,entitlement_id,is_active,expires_at',
    owner: 'owner-a',
  }]);
});

test('reader returns unknown and makes no query without a configured permanent owner', async () => {
  const signedOut = await readWithFixture({ sessionUserIds: [null] });
  assert.deepStrictEqual(signedOut.result, { state: 'unknown', reason: 'signed-out' });
  assert.deepStrictEqual(signedOut.queries, []);

  const anonymous = await readWithFixture({ anonymous: true });
  assert.deepStrictEqual(anonymous.result, { state: 'unknown', reason: 'signed-out' });
  assert.deepStrictEqual(anonymous.queries, []);

  const unconfigured = await readWithFixture({ configured: false });
  assert.deepStrictEqual(unconfigured.result, { state: 'unknown', reason: 'not-configured' });
  assert.deepStrictEqual(unconfigured.queries, []);
});

test('reader distinguishes an absent entitlement from a failed read', async () => {
  const absent = await readWithFixture({ response: { data: null, error: null } });
  assert.deepStrictEqual(absent.result, { state: 'inactive', userId: 'owner-a', expiresAt: null });

  const failed = await readWithFixture({ response: { data: null, error: { message: 'offline' } } });
  assert.deepStrictEqual(failed.result, { state: 'error', reason: 'read' });

  const rejected = await readWithFixture({ response: () => { throw new Error('offline'); } });
  assert.deepStrictEqual(rejected.result, { state: 'error', reason: 'read' });
});

test('reader rejects mismatched owners and malformed entitlement rows', async () => {
  const wrongOwner = await readWithFixture({ response: { data: {
    user_id: 'owner-b', entitlement_id: 'tempo_premium', is_active: true,
    expires_at: '2099-01-01T00:00:00.000Z',
  }, error: null } });
  assert.deepStrictEqual(wrongOwner.result, { state: 'error', reason: 'owner-mismatch' });

  const wrongShape = await readWithFixture({ response: { data: {
    user_id: 'owner-a', entitlement_id: 'tempo_premium', is_active: true,
    expires_at: 'tomorrow',
  }, error: null } });
  assert.deepStrictEqual(wrongShape.result, { state: 'error', reason: 'invalid-row' });

  const missingData = await readWithFixture({ response: { data: undefined, error: null } });
  assert.deepStrictEqual(missingData.result, { state: 'error', reason: 'invalid-row' });
});

test('reader treats expired access as inactive and accepts an explicit permanent grant', async () => {
  const expired = await readWithFixture({ response: { data: {
    user_id: 'owner-a', entitlement_id: 'tempo_premium', is_active: true,
    expires_at: '2000-01-01T00:00:00.000Z',
  }, error: null } });
  assert.deepStrictEqual(expired.result, {
    state: 'inactive', userId: 'owner-a', expiresAt: '2000-01-01T00:00:00.000Z',
  });

  const permanent = await readWithFixture({ response: { data: {
    user_id: 'owner-a', entitlement_id: 'tempo_premium', is_active: true, expires_at: null,
  }, error: null } });
  assert.deepStrictEqual(permanent.result, { state: 'active', userId: 'owner-a', expiresAt: null });
});

test('reader discards a response when the authenticated account changes during the read', async () => {
  const changed = await readWithFixture({ sessionUserIds: ['owner-a', 'owner-b'] });
  assert.deepStrictEqual(changed.result, { state: 'unknown', reason: 'identity-changed' });
});

test('reader preserves an identity lookup failure as an error', async () => {
  const failed = await readWithFixture({ authError: new Error('auth unavailable') });
  assert.deepStrictEqual(failed.result, { state: 'error', reason: 'identity' });
  assert.deepStrictEqual(failed.queries, []);
});
