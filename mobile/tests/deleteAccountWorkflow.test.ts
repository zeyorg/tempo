import { createDeleteAccountHandler, type DeleteAccountUser } from '../supabase/functions/delete-account/handler';
import type { AppleRevocationResult } from '../supabase/functions/_shared/appleSignInRevocation';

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
  insertDuringFirstPosthogCall?: string[];
  insertOnEveryPosthogCall?: boolean;
  apiFailOnCall?: number;
  rowCap?: number;
  mappingErrorOnRangeCall?: number;
  endlessMappings?: boolean;
  appleIdentity?: boolean;
  appleFailure?: AppleFailure;
  apiHangs?: boolean;
  posthogTimeoutMs?: number;
  invalidSession?: boolean;
  createClientThrows?: boolean;
  authDeleteFailsAfterAttempt?: boolean;
};

type TestUser = DeleteAccountUser;
type AppleFailure = Extract<AppleRevocationResult, { ok: false }>;

function makeHarness(options: Options = {}) {
  const ids = [...(options.analyticsIds ?? [])];
  let rangeCalls = 0;
  let listingGuardTripped = false;
  const events: string[] = [];
  const fetchCalls: Array<{ url: string; init: RequestInit; body: Record<string, unknown> }> = [];
  const appleRevocationCalls: Array<{ userId: string; authorizationCode: unknown }> = [];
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
              rangeCalls += 1;
              if (options.endlessMappings) {
                // Above the handler's page bound, so a missing bound shows up as a guard trip, not a hang.
                if (rangeCalls > 2000) {
                  listingGuardTripped = true;
                  return { data: null, error: { message: 'listing guard' } };
                }
                return { data: Array.from({ length: to - from + 1 }, (_, index) => ({ analytics_id: `endless-${(from + index) % 1000}` })), error: null };
              }
              if (options.mappingError || rangeCalls === options.mappingErrorOnRangeCall) return { data: null, error: { message: 'db failure' } };
              const end = options.rowCap ? Math.min(to + 1, from + options.rowCap) : to + 1;
              return { data: ids.slice(from, end).map(analytics_id => ({ analytics_id })), error: null };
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
          if (options.authDeleteFailsAfterAttempt) throw new Error('synthetic lost response');
          return { error: null };
        },
      },
    },
  };
  const caller = {
    from: admin.from,
    auth: {
      getUser: async () => ({
        data: {
          user: {
            id: OWNER_ID,
            ...(options.appleIdentity ? { identities: [{ provider: 'apple', identity_data: { sub: 'unit-test-subject' } }] } : {}),
          },
        },
        error: null,
      }),
      admin: admin.auth.admin,
    },
  };
  // A session token that does not verify: the same caller, with getUser refusing.
  const invalidCaller = {
    ...caller,
    auth: { ...caller.auth, getUser: async () => ({ data: { user: null }, error: { message: 'invalid JWT' } }) },
  };
  const env: Record<string, string | undefined> = {
    SUPABASE_URL,
    SUPABASE_ANON_KEY: 'public-test-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-test-key',
    POSTHOG_PROJECT_ID: options.projectId ?? '12345',
    POSTHOG_PERSONAL_API_KEY: options.posthogKey === undefined ? TEST_PERSONAL_KEY : options.posthogKey,
  };
  const dependencies = {
    env: (name: string) => env[name],
    posthogTimeoutMs: options.posthogTimeoutMs,
    createClient: (_url: string, key: string) => {
      if (options.createClientThrows) throw new Error('synthetic client failure');
      return key === 'public-test-key' ? (options.invalidSession ? invalidCaller : caller) : admin;
    },
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      fetchCalls.push({ url, init: init ?? {}, body });
      events.push('posthog-delete');
      if (options.insertDuringFirstPosthogCall && fetchCalls.length === 1) ids.push(...options.insertDuringFirstPosthogCall);
      if (options.insertOnEveryPosthogCall) ids.push(`00000000-0000-4000-9000-${String(fetchCalls.length).padStart(12, '0')}`);
      if (options.apiHangs) {
        // Answers only if nothing aborts the request, so an unbounded call fails the test instead of hanging it.
        return new Promise<Response>((resolve, reject) => {
          const guard = setTimeout(() => resolve(new Response(JSON.stringify({
            persons_found: 1, persons_deleted: 0, persons_queued_for_deletion: 1,
            events_queued_for_deletion: true, recordings_queued_for_deletion: true, deletion_errors: [],
          }), { status: 202 })), 2000);
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(guard);
            reject(new Error('aborted'));
          });
        });
      }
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
      const status = options.apiFailOnCall === fetchCalls.length ? 500 : (options.apiStatus ?? 202);
      return new Response(JSON.stringify(response), { status });
    },
    revokeAppleSignIn: async (user: TestUser, authorizationCode: unknown): Promise<AppleRevocationResult> => {
      appleRevocationCalls.push({ userId: user.id, authorizationCode });
      events.push('apple-revoke');
      return options.appleFailure ?? { ok: true };
    },
  };
  const handler = createDeleteAccountHandler(dependencies);
  return {
    handler,
    events,
    fetchCalls,
    appleRevocationCalls,
    get authDeleteCount() { return authDeleteCount; },
    get listingGuardTripped() { return listingGuardTripped; },
    setEnv(name: string, value: string | undefined) { env[name] = value; },
  };
}

const OPERATION_ID = 'del-test-operation-1';

function request(body: Record<string, unknown> = {}, operationId = OPERATION_ID) {
  return new Request(`${SUPABASE_URL}/functions/v1/delete-account`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer test-session',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ operationId, ...body }),
  });
}

async function responseBody(response: Response): Promise<Record<string, unknown>> {
  return await response.json() as Record<string, unknown>;
}

async function assertResponseContract(
  response: Response,
  expected: { status: number; outcome: string; operationId?: string; code?: string },
): Promise<void> {
  const body = await responseBody(response);
  assert.strictEqual(response.status, expected.status);
  assert.strictEqual(body.outcome, expected.outcome);
  if (expected.operationId === undefined) {
    assert.strictEqual('operationId' in body, false);
  } else {
    assert.strictEqual(body.operationId, expected.operationId);
  }
  assert.strictEqual(body.ok, expected.outcome === 'deleted');
  if (expected.code === undefined) {
    assert.strictEqual('code' in body, false);
  } else {
    assert.strictEqual(body.code, expected.code);
  }
}

function sentIds(fetchCalls: Array<{ body: Record<string, unknown> }>): string[] {
  return fetchCalls.flatMap(call => call.body.distinct_ids as string[]);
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
  assert.deepStrictEqual(sentIds(harness.fetchCalls), ids);
  assert.ok(harness.fetchCalls.every(call => call.body.delete_events === true && call.body.delete_recordings === true));
  assert.ok(harness.fetchCalls.every(call => call.url === 'https://eu.posthog.com/api/projects/12345/persons/bulk_delete'));
  assert.ok(harness.fetchCalls.every(call => new Headers(call.init.headers).get('authorization') === `Bearer ${TEST_PERSONAL_KEY}`));
  assert.deepStrictEqual(harness.events.slice(-5), ['posthog-delete', 'mapping:0', 'mapping:1000', 'mapping:1001', 'auth-delete']);
  assert.strictEqual(harness.authDeleteCount, 1);
});

test('a server error after the account deletion attempt does not prove no side effects occurred', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), appleIdentity: true, authDeleteFailsAfterAttempt: true });
  const response = await harness.handler(request());
  assert.strictEqual(response.status, 500);
  assert.strictEqual(harness.authDeleteCount, 1);
  for (const event of ['apple-revoke', 'posthog-delete', 'auth-delete']) assert.ok(harness.events.includes(event));
  assert.ok(harness.events.indexOf('apple-revoke') < harness.events.indexOf('posthog-delete'));
  assert.ok(harness.events.indexOf('posthog-delete') < harness.events.indexOf('auth-delete'));
});

test('deletes mappings added during PostHog cleanup before deleting the Auth user', async () => {
  const [first, second] = makeIds(2);
  const harness = makeHarness({ analyticsIds: [first], insertDuringFirstPosthogCall: [second] });
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(sentIds(harness.fetchCalls), [first, second]);
  assert.strictEqual(harness.events[harness.events.length - 1], 'auth-delete');
});

test('keeps the Auth user when new mappings keep appearing past the pass limit', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), insertOnEveryPosthogCall: true });
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 503);
  assert.strictEqual(harness.fetchCalls.length, 5);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('a deletion that fails partway can be retried to completion without losing mappings', async () => {
  const [first, second] = makeIds(2);
  const options: Options = { analyticsIds: [first], insertDuringFirstPosthogCall: [second], apiFailOnCall: 2 };
  const harness = makeHarness(options);

  const failed = await harness.handler(request());
  assert.strictEqual(failed.status, 502);
  assert.strictEqual(harness.authDeleteCount, 0);

  options.apiFailOnCall = undefined;
  const retried = await harness.handler(request());
  assert.strictEqual(retried.status, 200);
  assert.strictEqual(harness.authDeleteCount, 1);
  assert.deepStrictEqual(sentIds(harness.fetchCalls.slice(2)), [first, second]);
});

test('lists every mapping when the server returns fewer rows per page', async () => {
  const ids = makeIds(250);
  const harness = makeHarness({ analyticsIds: ids, rowCap: 100 });
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(sentIds(harness.fetchCalls), ids);
  assert.strictEqual(harness.authDeleteCount, 1);
});

test('keeps the Auth user when a re-check listing fails after PostHog deletion', async () => {
  // Listing 1 makes two range calls (the row, then the empty page); call 3 starts listing 2.
  const harness = makeHarness({ analyticsIds: makeIds(1), mappingErrorOnRangeCall: 3 });
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 500);
  assert.strictEqual(harness.fetchCalls.length, 1);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('sends each mapped analytics ID once when a shifted page repeats a row', async () => {
  const ids = makeIds(1000);
  const harness = makeHarness({ analyticsIds: [...ids, ids[999]] });
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(sentIds(harness.fetchCalls), ids);
});

test('stops listing mappings after a bounded number of pages when the table keeps filling', async () => {
  const harness = makeHarness({ endlessMappings: true });
  const response = await harness.handler(request());

  assert.strictEqual(harness.listingGuardTripped, false, 'listing never stopped');
  assert.strictEqual(response.status, 500);
  assert.strictEqual(harness.fetchCalls.length, 0);
  assert.strictEqual(harness.authDeleteCount, 0);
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

test('accepts a PostHog reply with no person profile, whatever its event flags', async () => {
  for (const options of [
    { apiResponseNoPersons: true },
    { apiResponseNoPersons: true, apiResponseMissingEventQueue: true },
    { apiResponseNoPersons: true, apiResponseMissingRecordingQueue: true },
  ]) {
    const harness = makeHarness({ analyticsIds: makeIds(1), ...options });
    assert.strictEqual((await harness.handler(request())).status, 200);
    assert.strictEqual(harness.authDeleteCount, 1);
  }
});

test('keeps the Auth user when PostHog reports deletion errors, even with no person profile', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), apiResponseNoPersons: true, apiDeletionErrors: [{ error: 'partial failure' }] });
  assert.strictEqual((await harness.handler(request())).status, 502);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('keeps the Auth user when the mapping lookup fails', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), mappingError: true });
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 500);
  assert.strictEqual(harness.fetchCalls.length, 0);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('revokes the verified caller Apple grant before analytics cleanup and Auth deletion', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), appleIdentity: true });
  const response = await harness.handler(request({ authorizationCode: 'unit-test-code' }));

  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(harness.appleRevocationCalls, [{ userId: OWNER_ID, authorizationCode: 'unit-test-code' }]);
  const revocationAt = harness.events.indexOf('apple-revoke');
  // Listing mappings is a read, so it may come first; the Apple code is spent before any PostHog call or Auth deletion.
  assert.ok(revocationAt >= 0 && revocationAt < harness.events.indexOf('posthog-delete'));
  assert.ok(revocationAt < harness.events.indexOf('auth-delete'));
});

async function withErrorLog<T>(run: () => Promise<T>): Promise<{ result: T; logged: string }> {
  const lines: string[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => { lines.push(args.map(String).join(' ')); };
  try {
    return { result: await run(), logged: lines.join('\n') };
  } finally {
    console.error = original;
  }
}

test('deletes the account when Apple revocation cannot run, and logs only the stage', async () => {
  const cases: AppleFailure[] = [
    { ok: false, status: 400, stage: 'reauth', body: { code: 'apple_reauth_required' } },
    { ok: false, status: 502, stage: 'exchange', body: { code: 'apple_revocation_failed' } },
    { ok: false, status: 502, stage: 'revoke', body: { code: 'apple_revocation_failed' } },
  ];
  for (const appleFailure of cases) {
    const harness = makeHarness({ analyticsIds: makeIds(1), appleIdentity: true, appleFailure });
    const { result: response, logged } = await withErrorLog(() => harness.handler(request({ authorizationCode: 'unit-test-code' })));

    assert.strictEqual(response.status, 200);
    assert.strictEqual(harness.fetchCalls.length, 1);
    assert.strictEqual(harness.authDeleteCount, 1);
    assert.match(logged, new RegExp(`Apple revocation skipped at ${appleFailure.stage}`));
    assert.doesNotMatch(logged, /unit-test-code/);
  }
});

test('keeps the Auth user when the Apple setup is missing, so the fault is noticed', async () => {
  const appleFailure: AppleFailure = { ok: false, status: 503, stage: 'config', body: { code: 'not_configured' } };
  const harness = makeHarness({ analyticsIds: makeIds(1), appleIdentity: true, appleFailure });
  const response = await harness.handler(request({ authorizationCode: 'unit-test-code' }));

  assert.strictEqual(response.status, 503);
  assert.strictEqual(harness.fetchCalls.length, 0);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('rejects non-POST requests before any session, Apple, or PostHog work', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), appleIdentity: true });
  const response = await harness.handler(new Request(`${SUPABASE_URL}/functions/v1/delete-account`, {
    method: 'GET',
    headers: { Authorization: 'Bearer test-session' },
  }));

  assert.strictEqual(response.status, 405);
  assert.deepStrictEqual(harness.events, []);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('checks PostHog settings before spending the one-shot Apple code', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), appleIdentity: true });
  harness.setEnv('POSTHOG_PERSONAL_API_KEY', undefined);
  const response = await harness.handler(request({ authorizationCode: 'unit-test-code' }));

  assert.strictEqual(response.status, 503);
  assert.deepStrictEqual(harness.appleRevocationCalls, []);
  assert.strictEqual(harness.fetchCalls.length, 0);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('revokes the Apple grant once across PostHog batches', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1001), appleIdentity: true });
  const response = await harness.handler(request({ authorizationCode: 'unit-test-code' }));

  assert.strictEqual(response.status, 200);
  assert.strictEqual(harness.appleRevocationCalls.length, 1);
  assert.strictEqual(harness.fetchCalls.length, 2);
});

test('still revokes the Apple grant when the account has no analytics mappings', async () => {
  const harness = makeHarness({ analyticsIds: [], appleIdentity: true });
  const response = await harness.handler(request({ authorizationCode: 'unit-test-code' }));

  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(harness.appleRevocationCalls, [{ userId: OWNER_ID, authorizationCode: 'unit-test-code' }]);
  assert.strictEqual(harness.fetchCalls.length, 0);
  assert.strictEqual(harness.authDeleteCount, 1);
});

test('a PostHog request that never answers is aborted and keeps the Auth user', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), apiHangs: true, posthogTimeoutMs: 5 });
  const response = await harness.handler(request());

  assert.strictEqual(response.status, 502);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('rejects a request with no Authorization header with 401 before any session, Apple, PostHog, or Auth work', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), appleIdentity: true });
  const response = await harness.handler(new Request(`${SUPABASE_URL}/functions/v1/delete-account`, { method: 'POST' }));

  assert.strictEqual(response.status, 401);
  const body = await responseBody(response);
  assert.strictEqual(body.outcome, undefined, 'an unattributable refusal is unknown to the client');
  assert.strictEqual(body.operationId, undefined);
  assert.deepStrictEqual(harness.events, []);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('an unexpected pre-dispatch failure is a confirmed negative that echoes the operation id', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), createClientThrows: true });
  const response = await harness.handler(request());
  await assertResponseContract(response, { status: 500, outcome: 'not_deleted', operationId: OPERATION_ID, code: 'unexpected' });
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('rejects a session token that does not verify with 401 before any deletion work', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), appleIdentity: true, invalidSession: true });
  const response = await harness.handler(request({ authorizationCode: 'unit-test-code' }));

  assert.strictEqual(response.status, 401);
  assert.deepStrictEqual(harness.events, []);
  assert.deepStrictEqual(harness.appleRevocationCalls, []);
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

test('a successful deletion is an operation-bound authoritative positive', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1) });
  const response = await harness.handler(request());
  await assertResponseContract(response, { status: 200, outcome: 'deleted', operationId: OPERATION_ID });
  assert.strictEqual(harness.authDeleteCount, 1);
});

test('a missing or malformed operation id is refused before any session, Apple, or PostHog work', async () => {
  for (const body of [{}, { operationId: '' }, { operationId: 'short' }, { operationId: 'bad id with spaces' }, { operationId: 42 }]) {
    const harness = makeHarness({ analyticsIds: makeIds(1), appleIdentity: true });
    const response = await harness.handler(new Request(`${SUPABASE_URL}/functions/v1/delete-account`, {
      method: 'POST',
      headers: { Authorization: 'Bearer test-session', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }));
    await assertResponseContract(response, { status: 400, outcome: 'not_deleted', code: 'invalid_operation' });
    assert.deepStrictEqual(harness.events, []);
    assert.strictEqual(harness.authDeleteCount, 0);
  }
});

test('an invalid session cannot prove the account exists, so it is unknown', async () => {
  const harness = makeHarness({ invalidSession: true });
  const response = await harness.handler(request());
  await assertResponseContract(response, { status: 401, outcome: 'unknown', operationId: OPERATION_ID });
  assert.deepStrictEqual(harness.events, []);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('a PostHog failure is a confirmed negative that echoes the operation id', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), apiStatus: 500 });
  const response = await harness.handler(request());
  await assertResponseContract(response, { status: 502, outcome: 'not_deleted', operationId: OPERATION_ID, code: 'analytics_delete_failed' });
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('a mapping listing failure is a confirmed negative that keeps the Auth user', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), mappingError: true });
  const response = await harness.handler(request());
  await assertResponseContract(response, { status: 500, outcome: 'not_deleted', operationId: OPERATION_ID, code: 'mapping_list_failed' });
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('mapping churn past the pass limit is a confirmed negative', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), insertOnEveryPosthogCall: true });
  const response = await harness.handler(request());
  await assertResponseContract(response, { status: 503, outcome: 'not_deleted', operationId: OPERATION_ID, code: 'mapping_churn' });
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('an Apple configuration fault is a confirmed negative that keeps the Auth user', async () => {
  const appleFailure: AppleFailure = { ok: false, status: 503, stage: 'config', body: { code: 'not_configured' } };
  const harness = makeHarness({ analyticsIds: makeIds(1), appleIdentity: true, appleFailure });
  const response = await harness.handler(request({ authorizationCode: 'unit-test-code' }));
  await assertResponseContract(response, { status: 503, outcome: 'not_deleted', operationId: OPERATION_ID, code: 'not_configured' });
  assert.deepStrictEqual(harness.appleRevocationCalls.length, 1);
  assert.strictEqual(harness.authDeleteCount, 0);
});

test('a deleteUser error after the attempt is ambiguous, never deleted or not_deleted', async () => {
  const harness = makeHarness({ analyticsIds: makeIds(1), authDeleteFailsAfterAttempt: true });
  const response = await harness.handler(request());
  await assertResponseContract(response, { status: 500, outcome: 'unknown', operationId: OPERATION_ID });
  assert.strictEqual(harness.authDeleteCount, 1);
  // Apple and analytics cleanup may already have run; the client must not retry.
  assert.ok(harness.events.includes('posthog-delete'));
  assert.ok(harness.events.includes('auth-delete'));
});

test('every attributable response carries the same operation id and a consistent ok flag', async () => {
  const cases: Array<{ harness: ReturnType<typeof makeHarness>; request: Request; outcome: string }> = [
    { harness: makeHarness({ analyticsIds: makeIds(1) }), request: request(), outcome: 'deleted' },
    { harness: makeHarness({ analyticsIds: makeIds(1), apiStatus: 500 }), request: request(), outcome: 'not_deleted' },
    { harness: makeHarness({ analyticsIds: makeIds(1), authDeleteFailsAfterAttempt: true }), request: request(), outcome: 'unknown' },
    { harness: makeHarness({ invalidSession: true }), request: request(), outcome: 'unknown' },
  ];
  for (const { harness, request: next, outcome } of cases) {
    const body = await responseBody(await harness.handler(next));
    assert.strictEqual(body.operationId, OPERATION_ID);
    assert.strictEqual(body.outcome, outcome);
    assert.strictEqual(body.ok, outcome === 'deleted');
  }
});
