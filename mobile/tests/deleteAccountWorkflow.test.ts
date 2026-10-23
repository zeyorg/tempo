import { createDeleteAccountHandler } from '../supabase/functions/delete-account/handler';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const SUPABASE_URL = 'https://supabase.test';
const OWNER_ID = '00000000-0000-4000-8000-000000000001';
const TEST_PERSONAL_KEY = 'posthog-test-key-not-a-credential';

type Options = {
  analyticsIds?: string[];
  posthogKey?: string;
  projectId?: string;
  apiStatus?: number;
  apiThrows?: boolean;
  apiDeletionErrors?: unknown;
  apiResponseMissingDeletionErrors?: boolean;
  apiResponseMissingAcknowledgement?: boolean;
  apiResponseMismatchedCounts?: boolean;
  apiResponseMissingEventQueue?: boolean;
  apiResponseMissingRecordingQueue?: boolean;
  apiResponseNoPersons?: boolean;
  mappingError?: boolean;
};

function makeHarness(options: Options = {}) {
  const ids = options.analyticsIds ?? [];
  const events: string[] = [];
  const fetchCalls: Array<{ url: string; init: RequestInit; body: Record<string, unknown> }> = [];
  let authDeleteCount = 0;
  const admin = {
    from: (table: string) => ({
      select: (column: string) => ({
        eq: (ownerColumn: string, ownerId: string) => ({
          order: (orderColumn: string) => ({
            range: async (from: number, to: number) => {
              assert.strictEqual(table, 'posthog_identity_mappings');
              assert.strictEqual(column, 'analytics_id');
              assert.strictEqual(ownerColumn, 'user_id');
              assert.strictEqual(ownerId, OWNER_ID);
              assert.strictEqual(orderColumn, 'analytics_id');
              events.push(`mapping:${from}`);
              if (options.mappingError) return { data: null, error: { message: 'db failure' } };
              return { data: ids.slice(from, to + 1).map(analytics_id => ({ analytics_id })), error: null };
            },
          }),
        }),
      }),
    }),
    auth: {
      getUser: async () => ({ data: { user: { id: OWNER_ID } }, error: null }),
      admin: {
        deleteUser: async (userId: string) => {
          assert.strictEqual(userId, OWNER_ID);
          authDeleteCount += 1;
          events.push('auth-delete');
          return { error: null };
        },
      },
    },
  };
  const caller = {
    from: admin.from,
    auth: {
      getUser: async () => ({ data: { user: { id: OWNER_ID } }, error: null }),
      admin: admin.auth.admin,
    },
  };
  const env: Record<string, string | undefined> = {
    SUPABASE_URL,
    SUPABASE_ANON_KEY: 'public-test-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-test-key',
    POSTHOG_PROJECT_ID: options.projectId ?? '12345',
    POSTHOG_PERSONAL_API_KEY: options.posthogKey === undefined ? TEST_PERSONAL_KEY : options.posthogKey,
  };
  const handler = createDeleteAccountHandler({
    env: (name: string) => env[name],
    createClient: (_url: string, key: string) => key === 'public-test-key' ? caller : admin,
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      fetchCalls.push({ url, init: init ?? {}, body });
      events.push('posthog-delete');
      if (options.apiThrows) throw new Error('network failure');
      const distinctIds = body.distinct_ids as string[];
      const response = options.apiResponseMissingDeletionErrors
        ? {}
        : options.apiResponseMissingAcknowledgement
          ? { deletion_errors: [] }
          : {
              persons_found: options.apiResponseNoPersons ? 0 : distinctIds.length,
              persons_deleted: 0,
              persons_queued_for_deletion: options.apiResponseNoPersons || options.apiResponseMismatchedCounts ? 0 : distinctIds.length,
              events_queued_for_deletion: !options.apiResponseMissingEventQueue,
              recordings_queued_for_deletion: !options.apiResponseMissingRecordingQueue,
              deletion_errors: options.apiDeletionErrors ?? [],
            };
      return new Response(JSON.stringify(response), { status: options.apiStatus ?? 202 });
    },
  });
  return {
    handler,
    events,
    fetchCalls,
    get authDeleteCount() { return authDeleteCount; },
    setEnv(name: string, value: string | undefined) { env[name] = value; },
  };
}

function request() {
  return new Request(`${SUPABASE_URL}/functions/v1/delete-account`, {
    method: 'POST',
    headers: { Authorization: 'Bearer test-session' },
  });
}

function makeIds(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`);
}

test('deletes every mapped analytics ID in API-sized batches before deleting the Auth user', async () => {
  const ids = makeIds(1001);
  const harness = makeHarness({ analyticsIds: ids });
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(harness.fetchCalls.map(call => (call.body.distinct_ids as string[]).length), [1000, 1]);
  assert.deepStrictEqual(harness.fetchCalls.flatMap(call => call.body.distinct_ids as string[]), ids);
  assert.ok(harness.fetchCalls.every(call => call.body.delete_events === true && call.body.delete_recordings === true));
  assert.ok(harness.fetchCalls.every(call => call.url === 'https://eu.posthog.com/api/projects/12345/persons/bulk_delete'));
  assert.ok(harness.fetchCalls.every(call => new Headers(call.init.headers).get('authorization') === `Bearer ${TEST_PERSONAL_KEY}`));
  assert.deepStrictEqual(harness.events.slice(-3), ['mapping:1000', 'posthog-delete', 'auth-delete']);
  assert.strictEqual(harness.authDeleteCount, 1);
});

test('skips PostHog when there are no mappings', async () => {
  const harness = makeHarness({ posthogKey: undefined });
  harness.setEnv('POSTHOG_PERSONAL_API_KEY', undefined);
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 200);
  assert.strictEqual(harness.fetchCalls.length, 0);
  assert.strictEqual(harness.authDeleteCount, 1);
});

test('keeps the Auth user when mapped data exists but the PostHog key is missing', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1) });
  harness.setEnv('POSTHOG_PERSONAL_API_KEY', undefined);
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 503);
  assert.strictEqual(harness.fetchCalls.length, 0);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('keeps the Auth user when PostHog deletion fails', async () => {
  for (const options of [{ apiStatus: 500 }, { apiThrows: true }]) {
    const harness = makeHarness({ analyticsIds: makeIds(1), ...options });
    const response = await harness.handler(request());

    assert.strictEqual(response.status, 502);
    assert.strictEqual(harness.authDeleteCount, 0);
  }
});

test('keeps the Auth user when PostHog accepts the request but reports deletion errors', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), apiDeletionErrors: [{ error: 'partial failure' }] });
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 502);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('keeps the Auth user when PostHog omits its deletion result', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), apiResponseMissingDeletionErrors: true });
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 502);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('keeps the Auth user when PostHog omits its deletion-queue acknowledgement', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), apiResponseMissingAcknowledgement: true });
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 502);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('keeps the Auth user when PostHog acknowledgement counts or deletion queues are incomplete', async () => {
  for (const options of [{ apiResponseMismatchedCounts: true }, { apiResponseMissingEventQueue: true }]) {
    const harness = makeHarness({ analyticsIds: makeIds(1), ...options });
    const response = await harness.handler(request());

    assert.strictEqual(response.status, 502);
    assert.strictEqual(harness.authDeleteCount, 0);
  }
});

test('requires event and recording deletion acknowledgements even when PostHog finds no person', async () => {
  const acknowledged = makeHarness({ analyticsIds: makeIds(1), apiResponseNoPersons: true });
  assert.strictEqual((await acknowledged.handler(request())).status, 200);
  assert.strictEqual(acknowledged.authDeleteCount, 1);

  for (const options of [
    { apiResponseNoPersons: true, apiResponseMissingEventQueue: true },
    { apiResponseNoPersons: true, apiResponseMissingRecordingQueue: true },
  ]) {
    const harness = makeHarness({ analyticsIds: makeIds(1), ...options });
    const response = await harness.handler(request());
    assert.strictEqual(response.status, 502);
    assert.strictEqual(harness.authDeleteCount, 0);
  }
});

test('keeps the Auth user when the mapping lookup fails', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), mappingError: true });
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 500);
  assert.strictEqual(harness.fetchCalls.length, 0);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('mapping migration grants app roles insert only and rejects missing or true is_anonymous claims', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const migration = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261023205459_posthog_identity_mappings.sql'), 'utf8');

  assert.match(migration, /primary key \(user_id, analytics_id\)/i);
  assert.match(migration, /revoke all .* from public, anon, authenticated/i);
  assert.match(migration, /grant insert .* to authenticated/i);
  assert.match(migration, /grant select .* to service_role/i);
  assert.match(migration, /auth\.uid\(\)[\s\S]*auth\.jwt\(\)[\s\S]*is_anonymous[\s\S]*is false/i);
  assert.doesNotMatch(migration, /grant (?:select|update|delete|all) .* to authenticated/i);
  assert.doesNotMatch(migration, /coalesce\([\s\S]*is_anonymous/i);
});
