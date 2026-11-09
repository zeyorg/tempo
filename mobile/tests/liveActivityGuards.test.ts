// Finding #1: Live Activity backend authentication.
//
// These exercise the real guard module the two Edge Functions import
// (supabase/functions/_shared/liveActivityGuards.ts). The functions themselves
// are Deno + APNs and cannot run under this Node runner, so every decision the
// handlers make was deliberately pushed into this pure module — what is tested
// here is the same code that ships, not a re-implementation of it.
//
// NOT covered here (deferred, per the doc): the live deployed functions, the
// pg_cron request actually carrying the secret, and a physical iPhone Live
// Activity flipping to overtime.
import fs from 'fs';
import path from 'path';
import {
  isAuthorizedSchedulerRequest,
  isPushDue,
  isRateLimited,
  orderDueRows,
  REGISTRATION_LIMITS,
  SCHEDULER_SECRET_HEADER,
  ACCOUNT_CHANGE_ROLLBACK_TTL_MS,
  validateRegistrationPayload,
  validateActivityDeactivationPayload,
  validateActivityRestorePayload,
  activityOwnerTag,
  createActivityRestoreToken,
  verifyActivityRestoreToken,
} from '../supabase/functions/_shared/liveActivityGuards';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('the sender skips rows a terminal rep path deactivated, even after their target passed', () => {
  const now = Date.parse('2026-10-18T11:00:00.000Z');
  assert.strictEqual(isPushDue({ sent_at: '2026-10-18T10:30:00.000Z', target_at: '2026-10-18T10:00:00.000Z' }, now), false);
});

test('a row deleted after the sender selected it is not pushed', () => {
  assert.strictEqual(isPushDue(null, Date.parse('2026-10-18T10:00:00.000Z')), false);
});

test('an active rep still gets its overtime push once the target passes (TEM-252)', () => {
  const now = Date.parse('2026-10-18T11:00:00.000Z');
  assert.strictEqual(isPushDue({ sent_at: null, target_at: '2026-10-18T10:00:00.000Z' }, now), true);
});

test('an active rep is not pushed before its target is reached', () => {
  const now = Date.parse('2026-10-18T11:00:00.000Z');
  assert.strictEqual(isPushDue({ sent_at: null, target_at: '2026-10-18T11:05:00.000Z' }, now), false);
});

const NOW = Date.UTC(2026, 6, 21, 12, 0, 0);
const VALID_TOKEN = 'a'.repeat(64);

function payload(overrides: Record<string, unknown> = {}) {
  return {
    activityId: 'activity-abcdefgh',
    deviceId: 'device-abcdefgh',
    token: VALID_TOKEN,
    apnsEnvironment: 'sandbox',
    virtualStartDate: new Date(NOW).toISOString(),
    targetMinutes: 25,
    ...overrides,
  };
}

// ── Scheduler authorization ──────────────────────────────────────────────────

test('#1 scheduler: the correct server secret is authorized', () => {
  assert.strictEqual(isAuthorizedSchedulerRequest('s3cret-value', 's3cret-value'), true);
});

test('#1 scheduler: a request with no credential is rejected', () => {
  // The old cron job sent only a publishable apikey and no authorization at all.
  assert.strictEqual(isAuthorizedSchedulerRequest(null, 's3cret-value'), false);
  assert.strictEqual(isAuthorizedSchedulerRequest('', 's3cret-value'), false);
});

test('#1 scheduler: a wrong secret is rejected', () => {
  assert.strictEqual(isAuthorizedSchedulerRequest('wrong', 's3cret-value'), false);
  assert.strictEqual(isAuthorizedSchedulerRequest('s3cret-value-longer', 's3cret-value'), false);
});

test('#1 scheduler: fails closed when the server secret is unset', () => {
  // A misdeployed function must reject everything rather than run open.
  assert.strictEqual(isAuthorizedSchedulerRequest('anything', undefined), false);
  assert.strictEqual(isAuthorizedSchedulerRequest('anything', ''), false);
  assert.strictEqual(isAuthorizedSchedulerRequest(null, null), false);
});

test('#1 scheduler: the header name matches what the cron migration sends', () => {
  assert.strictEqual(SCHEDULER_SECRET_HEADER, 'x-tempo-scheduler-secret');
});

// ── Registration payload validation ──────────────────────────────────────────

test('#1 registration: a well-formed payload is accepted and derives target_at', () => {
  const result = validateRegistrationPayload(payload(), NOW);
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.strictEqual(result.value.targetMinutes, 25);
  assert.strictEqual(result.value.targetAt.getTime(), NOW + 25 * 60_000);
});

test('#1 registration: non-object and malformed bodies are rejected', () => {
  for (const body of [null, undefined, 'string', 42]) {
    const result = validateRegistrationPayload(body, NOW);
    assert.strictEqual(result.ok, false);
    if (!result.ok) assert.strictEqual(result.status, 400);
  }
});

test('#1 registration: malformed ids are rejected', () => {
  assert.strictEqual(validateRegistrationPayload(payload({ activityId: 'short' }), NOW).ok, false);
  assert.strictEqual(validateRegistrationPayload(payload({ deviceId: 'bad id!' }), NOW).ok, false);
  assert.strictEqual(validateRegistrationPayload(payload({ activityId: 123 }), NOW).ok, false);
});

test('#1 registration: a non-hex or wrong-length push token is rejected', () => {
  assert.strictEqual(validateRegistrationPayload(payload({ token: 'not-hex' }), NOW).ok, false);
  assert.strictEqual(validateRegistrationPayload(payload({ token: 'ab' }), NOW).ok, false);
  assert.strictEqual(validateRegistrationPayload(payload({ token: 'z'.repeat(64) }), NOW).ok, false);
});

test('#1 registration: target durations outside the allowed range are rejected', () => {
  const { MIN_TARGET_MINUTES, MAX_TARGET_MINUTES } = REGISTRATION_LIMITS;
  assert.strictEqual(validateRegistrationPayload(payload({ targetMinutes: 0 }), NOW).ok, false);
  assert.strictEqual(validateRegistrationPayload(payload({ targetMinutes: -5 }), NOW).ok, false);
  assert.strictEqual(validateRegistrationPayload(payload({ targetMinutes: 10.5 }), NOW).ok, false);
  assert.strictEqual(
    validateRegistrationPayload(payload({ targetMinutes: MAX_TARGET_MINUTES + 1 }), NOW).ok,
    false,
  );
  // Boundaries themselves stay valid.
  assert.strictEqual(validateRegistrationPayload(payload({ targetMinutes: MIN_TARGET_MINUTES }), NOW).ok, true);
  assert.strictEqual(validateRegistrationPayload(payload({ targetMinutes: MAX_TARGET_MINUTES }), NOW).ok, true);
});

test('#1 registration: dates outside the allowed window are rejected', () => {
  const tooOld = new Date(NOW - REGISTRATION_LIMITS.MAX_START_AGE_MS - 60_000).toISOString();
  const tooFuture = new Date(NOW + REGISTRATION_LIMITS.MAX_START_FUTURE_MS + 60_000).toISOString();
  assert.strictEqual(validateRegistrationPayload(payload({ virtualStartDate: tooOld }), NOW).ok, false);
  assert.strictEqual(validateRegistrationPayload(payload({ virtualStartDate: tooFuture }), NOW).ok, false);
  assert.strictEqual(validateRegistrationPayload(payload({ virtualStartDate: 'not a date' }), NOW).ok, false);
});

test('#1 registration: an unknown APNs environment is rejected', () => {
  assert.strictEqual(validateRegistrationPayload(payload({ apnsEnvironment: 'staging' }), NOW).ok, false);
  assert.strictEqual(validateRegistrationPayload(payload({ apnsEnvironment: 'production' }), NOW).ok, true);
});

// ── Rate limiting ────────────────────────────────────────────────────────────

test('#1 rate limit: throttles a device once it passes the window cap', () => {
  const cap = REGISTRATION_LIMITS.MAX_REGISTRATIONS_PER_WINDOW;
  assert.strictEqual(isRateLimited(0), false);
  assert.strictEqual(isRateLimited(cap - 1), false);
  assert.strictEqual(isRateLimited(cap), true);
  assert.strictEqual(isRateLimited(cap + 100), true);
});

// ── Batch fairness ───────────────────────────────────────────────────────────

test('#1 due rows: signed-in rows are served before anonymous ones', () => {
  // The sender processes 50 rows per poll. Without this ordering a flood of
  // anonymous rows sharing a due instant could fill every batch and starve
  // real accounts indefinitely.
  const rows = [
    { activity_id: 'anon-1', user_id: null, target_at: '2026-07-21T11:00:00.000Z' },
    { activity_id: 'user-late', user_id: 'u1', target_at: '2026-07-21T11:59:00.000Z' },
    { activity_id: 'anon-2', user_id: null, target_at: '2026-07-21T11:00:00.000Z' },
    { activity_id: 'user-early', user_id: 'u2', target_at: '2026-07-21T11:30:00.000Z' },
  ];
  assert.deepStrictEqual(
    orderDueRows(rows).map(r => r.activity_id),
    ['user-early', 'user-late', 'anon-1', 'anon-2'],
  );
});

test('#1 due rows: oldest-due first inside each group, input not mutated', () => {
  const rows = [
    { activity_id: 'b', user_id: 'u1', target_at: '2026-07-21T12:00:00.000Z' },
    { activity_id: 'a', user_id: 'u1', target_at: '2026-07-21T10:00:00.000Z' },
  ];
  const original = [...rows];
  assert.deepStrictEqual(orderDueRows(rows).map(r => r.activity_id), ['a', 'b']);
  assert.deepStrictEqual(rows, original);
});

test('account-change cleanup validates both activity and device identifiers', () => {
  assert.deepStrictEqual(validateActivityDeactivationPayload({
    activityId: 'activity-abcdefgh',
    deviceId: 'device-abcdefgh',
    oldUserId: 'untrusted-owner-claim',
  }), {
    ok: true,
    value: { activityId: 'activity-abcdefgh', deviceId: 'device-abcdefgh' },
  });
});

test('account-change cleanup rejects missing or malformed activity/device identifiers', () => {
  assert.strictEqual(validateActivityDeactivationPayload({ activityId: 'short', deviceId: 'device-abcdefgh' }).ok, false);
  assert.strictEqual(validateActivityDeactivationPayload({ activityId: 'activity-abcdefgh', deviceId: 42 }).ok, false);
  assert.strictEqual(validateActivityDeactivationPayload(null).ok, false);
});

test('account-change rollback validates the exact activity, device, and deactivation timestamp', () => {
  const rollbackToken = `eyJ2IjoxfQ.${'a'.repeat(64)}`;
  assert.deepStrictEqual(validateActivityRestorePayload({
    activityId: 'activity-abcdefgh',
    deviceId: 'device-abcdefgh',
    deactivatedAt: '2026-10-18T10:00:00.000Z',
    rollbackToken,
  }), {
    ok: true,
    value: {
      activityId: 'activity-abcdefgh',
      deviceId: 'device-abcdefgh',
      deactivatedAt: '2026-10-18T10:00:00.000Z',
      rollbackToken,
    },
  });
  assert.strictEqual(validateActivityRestorePayload({
    activityId: 'activity-abcdefgh',
    deviceId: 'device-abcdefgh',
    deactivatedAt: 'not a timestamp',
    rollbackToken,
  }).ok, false);
  assert.strictEqual(validateActivityRestorePayload({
    activityId: 'activity-abcdefgh',
    deviceId: 'device-abcdefgh',
    deactivatedAt: '2026-10-18T10:00:00.000Z',
    rollbackToken: 'forged',
  }).ok, false);
});

test('account-change rollback token is bound to the affected row owner and exact row version', async () => {
  const secret = 'server-only-test-secret';
  const activityId = 'activity-abcdefgh';
  const deviceId = 'device-abcdefgh';
  const deactivatedAt = '2026-10-18T10:00:00.000Z';
  const now = Date.parse('2026-10-18T10:00:00.000Z');
  const token = await createActivityRestoreToken(secret, 'account-b', activityId, deviceId, deactivatedAt, now);

  assert.match(token, /^[A-Za-z0-9_-]+\.[0-9a-f]{64}$/);
  const claims = await verifyActivityRestoreToken(secret, {
    activityId, deviceId, deactivatedAt, rollbackToken: token,
  }, now + 1);
  assert.deepStrictEqual(claims, {
    ownerTag: await activityOwnerTag(secret, 'account-b'),
    activityId,
    deviceId,
    deactivatedAt,
    expiresAt: now + ACCOUNT_CHANGE_ROLLBACK_TTL_MS,
  });
  // The owner id must not be readable from the token; only its keyed tag is carried.
  const payload = Buffer.from(token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  assert.ok(!payload.includes('account-b'));
  assert.notStrictEqual(await activityOwnerTag(secret, 'account-c'), claims?.ownerTag);
  assert.strictEqual(await verifyActivityRestoreToken('wrong-secret', {
    activityId, deviceId, deactivatedAt, rollbackToken: token,
  }, now + 1), null);
  assert.strictEqual(await verifyActivityRestoreToken(secret, {
    activityId, deviceId: 'device-zzzzzzzz', deactivatedAt, rollbackToken: token,
  }, now + 1), null);
  assert.strictEqual(await verifyActivityRestoreToken(secret, {
    activityId: 'activity-other', deviceId, deactivatedAt, rollbackToken: token,
  }, now + 1), null);
  assert.strictEqual(await verifyActivityRestoreToken(secret, {
    activityId, deviceId, deactivatedAt: '2026-10-18T10:01:00.000Z', rollbackToken: token,
  }, now + 1), null);
  assert.strictEqual(await verifyActivityRestoreToken(secret, {
    activityId, deviceId, deactivatedAt, rollbackToken: token,
  }, now + ACCOUNT_CHANGE_ROLLBACK_TTL_MS + 1), null);
});

test('TEM-285 account-boundary endpoint requires a permanent JWT and scopes current plus legacy rows', () => {
  const endpoint = fs.readFileSync(
    path.join(__dirname, '../supabase/functions/deactivate-live-activity-push/index.ts'),
    'utf8',
  );
  assert.match(endpoint, /admin\.auth\.getUser\(authorization\.slice\(7\)\)/);
  assert.match(endpoint, /!data\.user \|\| data\.user\.is_anonymous/);
  assert.match(endpoint, /createActivityRestoreToken\(\s*serviceRoleKey,\s*rowOwnerId/);
  assert.match(endpoint, /const rowOwnerId = updated\[0\]\?\.user_id/);
  assert.match(endpoint, /verifyActivityRestoreToken\(serviceRoleKey,\s*validated\.value\)/);
  assert.match(endpoint, /activityOwnerTag\(serviceRoleKey, row\.user_id\)/);
  assert.match(endpoint, /constantTimeEquals\(await activityOwnerTag\(serviceRoleKey, row\.user_id\), restoreClaims\.ownerTag\)/);
  assert.match(endpoint, /\.update\(\{ sent_at: null \}\)\s*\.eq\("activity_id", activityId\)\s*\.eq\("user_id", row\.user_id\)\s*\.eq\("sent_at", deactivatedAt\)/);

  const currentRowPath = endpoint.slice(
    endpoint.indexOf('// The random device/activity pair'),
    endpoint.indexOf('if (updateError)'),
  );
  assert.match(currentRowPath, /\.eq\("activity_id", validated\.value\.activityId\)/);
  assert.match(currentRowPath, /\.eq\("device_id", validated\.value\.deviceId\)/);
  assert.match(currentRowPath, /\.not\("user_id", "is", null\)/);
  assert.match(currentRowPath, /\.is\("sent_at", null\)/);

  const legacyRowPath = endpoint.slice(
    endpoint.indexOf('// Before device_id was added'),
    endpoint.indexOf('return json({ ok: true, deactivatedAt: legacyUpdated'),
  );
  assert.match(legacyRowPath, /\.eq\("activity_id", validated\.value\.activityId\)/);
  assert.match(legacyRowPath, /\.is\("device_id", null\)/);
  assert.match(legacyRowPath, /\.not\("user_id", "is", null\)/);
  assert.match(legacyRowPath, /\.is\("sent_at", null\)/);

  const restoreRowPath = endpoint.slice(
    endpoint.indexOf('// Locate the exact row version'),
    endpoint.indexOf('return json({ ok: true }, 200);'),
  );
  assert.match(restoreRowPath, /\.eq\("activity_id", activityId\)/);
  assert.match(restoreRowPath, /\.eq\("sent_at", deactivatedAt\)/);
  // Pre-device rows (device_id null) stay restorable by the exact activity and timestamp.
  assert.match(restoreRowPath, /row\.device_id !== deviceId/);
  assert.match(restoreRowPath, /row\.device_id !== null/);
});

test('registration rate-limits by the verified account and never overwrites another account\'s activity', () => {
  const endpoint = fs.readFileSync(
    path.join(__dirname, '../supabase/functions/register-live-activity-push/index.ts'),
    'utf8',
  );
  const throttle = endpoint.slice(endpoint.indexOf('// 3. Throttle'), endpoint.indexOf('// 4. Ownership'));
  assert.match(throttle, /\.eq\("user_id", user\.id\)/);
  assert.doesNotMatch(throttle, /\.eq\("device_id"/);

  const write = endpoint.slice(endpoint.indexOf('// 4. Ownership'));
  assert.doesNotMatch(write, /\.upsert\(/);
  assert.match(write, /\.select\("user_id"\)\s*\.eq\("activity_id", reg\.activityId\)\s*\.maybeSingle\(\)/);
  assert.match(write, /existing && existing\.user_id !== user\.id\) \{\s*return json\(\{ error: "activity belongs to another account" \}, 409\)/);
  assert.match(write, /\.update\(row\)\s*\.eq\("activity_id", reg\.activityId\)\s*\.eq\("user_id", user\.id\)/);
  assert.match(write, /error\?\.code === "23505"/);
});

test('legacy null-device deactivation only touches the caller\'s own row', () => {
  const endpoint = fs.readFileSync(
    path.join(__dirname, '../supabase/functions/deactivate-live-activity-push/index.ts'),
    'utf8',
  );
  const legacyRowPath = endpoint.slice(
    endpoint.indexOf('// Before device_id was added'),
    endpoint.indexOf('if (legacyUpdateError)'),
  );
  assert.match(legacyRowPath, /\.is\("device_id", null\)\s*\.eq\("user_id", data\.user\.id\)/);
});

test('registration rejects anonymous users like deactivation does', () => {
  const endpoint = fs.readFileSync(
    path.join(__dirname, '../supabase/functions/register-live-activity-push/index.ts'),
    'utf8',
  );
  assert.match(endpoint, /userError \|\| !user \|\| user\.is_anonymous/);
});
