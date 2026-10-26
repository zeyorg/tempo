import {
  createPurgeHandler,
  isPurgeCandidate,
  type PurgeClient,
  type PurgeUser,
} from '../supabase/functions/purge-unverified-accounts/handler';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-10-26T00:00:00.000Z');

function unverifiedEmailUser(overrides: Partial<PurgeUser> = {}): PurgeUser {
  const createdAt = overrides.created_at ?? '2026-09-20T10:00:00.123456Z';
  const identities = [{ provider: 'email', created_at: createdAt }];
  return {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'unverified@example.test',
    // Auth timestamps carry microseconds, which the parser must accept.
    created_at: createdAt,
    email_confirmed_at: null,
    is_anonymous: false,
    identities,
    ...overrides,
  };
}

function withEmailIdentityCreatedAt(user: PurgeUser, createdAt: string): PurgeUser {
  const identities = [{ provider: 'email', created_at: createdAt }];
  return { ...user, identities };
}

test('selects an unverified email account created more than 30 days ago', () => {
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser(), NOW), true);
});

test('keeps an unverified account exactly 30 days old and selects it one millisecond later', () => {
  const exactly30 = new Date(NOW - 30 * DAY_MS).toISOString();
  const justOver30 = new Date(NOW - 30 * DAY_MS - 1).toISOString();
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser({ created_at: exactly30 }), NOW), false);
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser({ created_at: justOver30 }), NOW), true);
});

test('uses the email identity creation time and fails closed for a missing or invalid timestamp', () => {
  const accountCreatedAt = new Date(NOW - 36 * DAY_MS).toISOString();
  const identityCreatedToday = withEmailIdentityCreatedAt(unverifiedEmailUser({ created_at: accountCreatedAt }), new Date(NOW).toISOString());
  const identityCreatedOver30DaysAgo = withEmailIdentityCreatedAt(
    unverifiedEmailUser({ created_at: accountCreatedAt }),
    new Date(NOW - 31 * DAY_MS).toISOString(),
  );
  assert.strictEqual(isPurgeCandidate(identityCreatedToday, NOW), false);
  assert.strictEqual(isPurgeCandidate(identityCreatedOver30DaysAgo, NOW), true);
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser({ created_at: accountCreatedAt, identities: [{ provider: 'email' }] }), NOW), false);
  assert.strictEqual(isPurgeCandidate(withEmailIdentityCreatedAt(unverifiedEmailUser({ created_at: accountCreatedAt }), 'invalid'), NOW), false);
});

test('never selects a verified account, however old', () => {
  assert.strictEqual(
    isPurgeCandidate(unverifiedEmailUser({ email_confirmed_at: '2026-09-21T08:00:00.000Z' }), NOW),
    false,
  );
});

test('never selects an account that also has a permanent sign-in method', () => {
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser({ identities: [{ provider: 'apple' }] }), NOW), false);
  assert.strictEqual(
    isPurgeCandidate(unverifiedEmailUser({ identities: [{ provider: 'email' }, { provider: 'google' }] }), NOW),
    false,
  );
});

test('never selects an anonymous account or one with no email identity', () => {
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser({ is_anonymous: true }), NOW), false);
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser({ identities: [] }), NOW), false);
});

test('treats an omitted email_confirmed_at as unverified, and keeps an account with no creation time', () => {
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser({ email_confirmed_at: undefined }), NOW), true);
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser({ created_at: '' }), NOW), false);
});

test('requires an email address on the full user record', () => {
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser({ email: null }), NOW), false);
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser({ email: undefined }), NOW), false);
});

test('never selects an account with missing identities or a confirmed_at', () => {
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser({ identities: undefined }), NOW), false);
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser({ identities: null }), NOW), false);
  assert.strictEqual(isPurgeCandidate(unverifiedEmailUser({ confirmed_at: '2026-09-21T08:00:00.000Z' }), NOW), false);
});

const FUNCTION_URL = 'https://supabase.test/functions/v1/purge-unverified-accounts';
const SERVICE_KEY = 'service-test-key';
const SCHEDULER_SECRET = 'scheduler-test-secret';
const ENV: Record<string, string | undefined> = {
  SUPABASE_URL: 'https://supabase.test',
  SUPABASE_ANON_KEY: 'public-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
  PURGE_UNVERIFIED_SCHEDULER_SECRET: SCHEDULER_SECRET,
};
const SERVICE_AUTH = { Authorization: `Bearer ${SERVICE_KEY}` };
const SCHEDULER_AUTH = { 'x-tempo-scheduler-secret': SCHEDULER_SECRET };
const OLD = '2026-09-20T10:00:00.123456Z';

function unverified(id: string): PurgeUser {
  const identities = [{ provider: 'email', created_at: OLD }];
  return { id, email: `${id}@example.test`, created_at: OLD, email_confirmed_at: null, is_anonymous: false, identities };
}

function verified(id: string): PurgeUser {
  return { ...unverified(id), email_confirmed_at: OLD };
}

type FakeOptions = {
  listError?: boolean;
  failDelete?: Set<string>;
  throwDelete?: Set<string>;
  afterDelete?: (store: Map<string, PurgeUser>, id: string) => void;
};

// Real list rows carry identities as null, and email_confirmed_at only once it is set (GoTrue omits empty fields).
function listRow(user: PurgeUser): PurgeUser {
  const row: PurgeUser = { ...user, identities: null };
  if (!row.email_confirmed_at) delete row.email_confirmed_at;
  return row;
}

// In-memory Auth admin API. Listing is by page over the live store, like the real endpoint.
function fakeAuth(users: PurgeUser[], options: FakeOptions = {}) {
  const store = new Map(users.map(user => [user.id, user] as const));
  const deleted: string[] = [];
  const calls = { list: 0 };
  const client: PurgeClient = {
    auth: {
      admin: {
        listUsers: async ({ page, perPage }) => {
          calls.list += 1;
          if (options.listError) return { data: { users: [] }, error: { message: 'list unavailable' } };
          const start = (page - 1) * perPage;
          return { data: { users: [...store.values()].slice(start, start + perPage).map(listRow) }, error: null };
        },
        getUserById: async id => {
          const user = store.get(id) ?? null;
          return { data: { user }, error: user ? null : { message: 'not found' } };
        },
        deleteUser: async id => {
          if (options.throwDelete?.has(id)) throw new Error('network down');
          if (options.failDelete?.has(id)) return { error: { message: 'delete failed' } };
          store.delete(id);
          deleted.push(id);
          options.afterDelete?.(store, id);
          return { error: null };
        },
      },
    },
  };
  return { client, store, deleted, calls };
}

function makeHandler(auth: ReturnType<typeof fakeAuth>, env: Record<string, string | undefined> = ENV) {
  return createPurgeHandler({ env: name => env[name], createClient: () => auth.client, now: () => NOW });
}

function purge(
  handler: (request: Request) => Promise<Response>,
  options: { headers?: Record<string, string>; body?: unknown; method?: string } = {},
) {
  const headers: Record<string, string> = { ...options.headers };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  return handler(new Request(FUNCTION_URL, {
    method: options.method ?? 'POST',
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  }));
}

test('rejects a request with neither the service-role token nor the scheduler secret with 401 before listing users', async () => {
  const auth = fakeAuth([unverified('a')]);
  const response = await purge(makeHandler(auth));
  assert.strictEqual(response.status, 401);
  assert.strictEqual(auth.calls.list, 0);
  assert.deepStrictEqual(auth.deleted, []);
});

test('rejects a wrong bearer token, the anon key, an empty bearer, and a wrong scheduler secret with 401', async () => {
  const rejected: Record<string, string>[] = [
    { Authorization: 'Bearer not-the-key' },
    { Authorization: 'Bearer public-anon-key' },
    { Authorization: 'Bearer ' },
    { Authorization: SERVICE_KEY },
    { 'x-tempo-scheduler-secret': 'not-the-secret' },
    { 'x-tempo-scheduler-secret': '' },
  ];
  for (const headers of rejected) {
    const auth = fakeAuth([unverified('a')]);
    const response = await purge(makeHandler(auth), { headers });
    assert.strictEqual(response.status, 401, JSON.stringify(headers));
    assert.strictEqual(auth.calls.list, 0, JSON.stringify(headers));
  }
});

test('fails closed when the scheduler secret is unset', async () => {
  const auth = fakeAuth([unverified('a')]);
  const response = await purge(makeHandler(auth, { ...ENV, PURGE_UNVERIFIED_SCHEDULER_SECRET: undefined }), {
    headers: SCHEDULER_AUTH,
  });
  assert.strictEqual(response.status, 401);
  assert.strictEqual(auth.calls.list, 0);
});

test('returns 405 for an authorized GET without listing users', async () => {
  const auth = fakeAuth([unverified('a')]);
  const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, method: 'GET' });
  assert.strictEqual(response.status, 405);
  assert.strictEqual(auth.calls.list, 0);
});

test('accepts the service-role token and the scheduler secret, and reports a dry-run summary', async () => {
  for (const headers of [SERVICE_AUTH, SCHEDULER_AUTH]) {
    const response = await purge(makeHandler(fakeAuth([unverified('a')])), { headers });
    assert.strictEqual(response.status, 200);
    assert.strictEqual((await response.json()).dryRun, true);
  }
});

test('runs as a dry run by default: counts candidates and deletes nothing', async () => {
  const auth = fakeAuth([unverified('a'), unverified('b'), verified('c')]);
  const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH });
  assert.deepStrictEqual(await response.json(), { dryRun: true, scanned: 3, candidates: 2, deleted: 0, failed: 0, skipped: 0 });
  assert.deepStrictEqual(auth.deleted, []);
  assert.strictEqual(auth.store.size, 3);
});

test('treats a request as live only when its body sets live to exactly true', async () => {
  for (const body of [undefined, {}, { live: 'true' }, { live: 1 }, { live: false }]) {
    const auth = fakeAuth([unverified('a')]);
    const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, body });
    assert.strictEqual((await response.json()).dryRun, true, JSON.stringify(body));
    assert.deepStrictEqual(auth.deleted, [], JSON.stringify(body));
  }
  const malformed = fakeAuth([unverified('a')]);
  const malformedResponse = await makeHandler(malformed)(new Request(FUNCTION_URL, {
    method: 'POST',
    headers: { ...SERVICE_AUTH, 'Content-Type': 'application/json' },
    body: '{not json',
  }));
  assert.strictEqual((await malformedResponse.json()).dryRun, true);
  assert.deepStrictEqual(malformed.deleted, []);

  const live = fakeAuth([unverified('a')]);
  const liveResponse = await purge(makeHandler(live), { headers: SERVICE_AUTH, body: { live: true } });
  assert.strictEqual((await liveResponse.json()).dryRun, false);
  assert.deepStrictEqual(live.deleted, ['a']);
});

test('a live run deletes every candidate and keeps verified accounts', async () => {
  const auth = fakeAuth([unverified('a'), verified('b'), unverified('c')]);
  const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, body: { live: true } });
  assert.deepStrictEqual(await response.json(), { dryRun: false, scanned: 3, candidates: 2, deleted: 2, failed: 0, skipped: 0 });
  assert.deepStrictEqual(auth.deleted, ['a', 'c']);
  assert.deepStrictEqual([...auth.store.keys()], ['b']);
});

test('a failing delete, returned or thrown, does not stop the batch and is counted per user', async () => {
  const auth = fakeAuth([unverified('a'), unverified('b'), unverified('c')], {
    failDelete: new Set(['a']),
    throwDelete: new Set(['b']),
  });
  const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, body: { live: true } });
  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(await response.json(), { dryRun: false, scanned: 3, candidates: 3, deleted: 1, failed: 2, skipped: 0 });
  assert.deepStrictEqual(auth.deleted, ['c']);
  assert.deepStrictEqual([...auth.store.keys()].sort(), ['a', 'b']);
});

test('a user whose delete failed is retried and deleted by the next run', async () => {
  const failing = new Set(['b']);
  const auth = fakeAuth([unverified('a'), unverified('b')], { failDelete: failing });
  const handler = makeHandler(auth);
  const first = await purge(handler, { headers: SERVICE_AUTH, body: { live: true } });
  assert.deepStrictEqual(await first.json(), { dryRun: false, scanned: 2, candidates: 2, deleted: 1, failed: 1, skipped: 0 });
  failing.clear();
  const second = await purge(handler, { headers: SERVICE_AUTH, body: { live: true } });
  assert.deepStrictEqual(await second.json(), { dryRun: false, scanned: 1, candidates: 1, deleted: 1, failed: 0, skipped: 0 });
  assert.deepStrictEqual(auth.deleted, ['a', 'b']);
});

test('keeps a user who verified after the listing, because each user is re-read before deletion', async () => {
  const auth = fakeAuth([unverified('a'), unverified('b'), unverified('c')], {
    // b verifies while the run is deleting a: after b was listed and checked, before b is deleted.
    afterDelete: (store, id) => {
      if (id === 'a') store.set('b', verified('b'));
    },
  });
  const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, body: { live: true } });
  assert.deepStrictEqual(await response.json(), { dryRun: false, scanned: 3, candidates: 3, deleted: 2, failed: 0, skipped: 1 });
  assert.deepStrictEqual(auth.deleted, ['a', 'c']);
  assert.strictEqual(auth.store.get('b')?.email_confirmed_at, OLD);
});

test('deletes at most 100 candidates per run and leaves the rest for later runs', async () => {
  const users = Array.from({ length: 150 }, (_, index) => unverified(`user-${String(index).padStart(3, '0')}`));
  const auth = fakeAuth(users);
  const handler = makeHandler(auth);
  const first = await (await purge(handler, { headers: SERVICE_AUTH, body: { live: true } })).json();
  assert.strictEqual(first.deleted, 100);
  assert.strictEqual(auth.store.size, 50);
  const second = await (await purge(handler, { headers: SERVICE_AUTH, body: { live: true } })).json();
  assert.strictEqual(second.deleted, 50);
  assert.strictEqual(auth.store.size, 0);
});

test('caps a batch at 100 when page one has 60 candidates and page two has 100', async () => {
  const users = [
    ...Array.from({ length: 60 }, (_, index) => unverified(`page-one-${index}`)),
    ...Array.from({ length: 40 }, (_, index) => verified(`page-one-verified-${index}`)),
    ...Array.from({ length: 100 }, (_, index) => unverified(`page-two-${index}`)),
  ];
  const auth = fakeAuth(users);
  const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, body: { live: true } });
  assert.deepStrictEqual(await response.json(), { dryRun: false, scanned: 200, candidates: 100, deleted: 100, failed: 0, skipped: 0 });
  assert.strictEqual(auth.deleted.length, 100);
});

test('pages through the listing until it finds a full batch', async () => {
  const users = [
    ...Array.from({ length: 120 }, (_, index) => verified(`verified-${index}`)),
    ...Array.from({ length: 30 }, (_, index) => unverified(`stale-${index}`)),
  ];
  const auth = fakeAuth(users);
  const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, body: { live: true } });
  assert.deepStrictEqual(await response.json(), { dryRun: false, scanned: 150, candidates: 30, deleted: 30, failed: 0, skipped: 0 });
  assert.strictEqual(auth.store.size, 120);
});

test('a listing failure stops the run with 500 before any deletion', async () => {
  const auth = fakeAuth([unverified('a')], { listError: true });
  const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, body: { live: true } });
  assert.strictEqual(response.status, 500);
  assert.deepStrictEqual(auth.deleted, []);
});

test('logs and returns counts only: no emails, user IDs, or tokens', async () => {
  const privateUser = { ...unverified('user-private-id'), email: 'private@example.test' };
  const otherUser = { ...unverified('user-other-id'), email: 'other@example.test' };
  const auth = fakeAuth([privateUser, otherUser], { failDelete: new Set(['user-private-id']) });
  const logged: string[] = [];
  const originalLog = console.log;
  const originalError = console.error;
  console.log = (...args: unknown[]) => { logged.push(args.map(String).join(' ')); };
  console.error = (...args: unknown[]) => { logged.push(args.map(String).join(' ')); };
  let responseText = '';
  try {
    const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, body: { live: true } });
    responseText = await response.text();
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
  const output = [...logged, responseText].join('\n');
  for (const secret of ['private@example.test', 'other@example.test', 'user-private-id', 'user-other-id', SERVICE_KEY]) {
    assert.ok(!output.includes(secret), `output leaked ${secret}`);
  }
  assert.match(logged.join('\n'), /"deleted":1/);
  assert.match(logged.join('\n'), /"failed":1/);
});

test('deletes an unverified sign-up whose list row omits email_confirmed_at and identities, after the by-ID check', async () => {
  const auth = fakeAuth([unverified('a')]);
  const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, body: { live: true } });
  assert.deepStrictEqual(await response.json(), { dryRun: false, scanned: 1, candidates: 1, deleted: 1, failed: 0, skipped: 0 });
  assert.deepStrictEqual(auth.deleted, ['a']);
});

test('keeps a verified account, whether verified by email_confirmed_at or by confirmed_at', async () => {
  const auth = fakeAuth([unverified('a'), verified('b'), { ...unverified('c'), confirmed_at: OLD }]);
  const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, body: { live: true } });
  assert.deepStrictEqual(await response.json(), { dryRun: false, scanned: 3, candidates: 1, deleted: 1, failed: 0, skipped: 0 });
  assert.deepStrictEqual(auth.deleted, ['a']);
});

test('keeps an account with an Apple identity, alone or linked to its email', async () => {
  const auth = fakeAuth([
    unverified('a'),
    { ...unverified('b'), identities: [{ provider: 'apple' }] },
    { ...unverified('c'), identities: [{ provider: 'email' }, { provider: 'apple' }] },
  ]);
  const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, body: { live: true } });
  assert.deepStrictEqual(await response.json(), { dryRun: false, scanned: 3, candidates: 1, deleted: 1, failed: 0, skipped: 0 });
  assert.deepStrictEqual(auth.deleted, ['a']);
});

test('keeps an anonymous account and a phone-only account, which have no email', async () => {
  const anonymous: PurgeUser = { id: 'anon', created_at: OLD, email: null, email_confirmed_at: null, is_anonymous: true, identities: [] };
  const phoneOnly: PurgeUser = { ...unverified('phone'), email: null, identities: [{ provider: 'phone' }] };
  const auth = fakeAuth([unverified('a'), anonymous, phoneOnly]);
  const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, body: { live: true } });
  assert.deepStrictEqual(await response.json(), { dryRun: false, scanned: 3, candidates: 1, deleted: 1, failed: 0, skipped: 0 });
  assert.deepStrictEqual(auth.deleted, ['a']);
});

test('keeps an account whose full row has no identities, even though its list row looks unverified', async () => {
  const auth = fakeAuth([unverified('a'), { ...unverified('b'), identities: undefined }]);
  const response = await purge(makeHandler(auth), { headers: SERVICE_AUTH, body: { live: true } });
  assert.deepStrictEqual(await response.json(), { dryRun: false, scanned: 2, candidates: 1, deleted: 1, failed: 0, skipped: 0 });
  assert.deepStrictEqual(auth.deleted, ['a']);
});
