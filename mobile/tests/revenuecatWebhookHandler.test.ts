import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

type EntitlementUpdate = {
  userId: string;
  entitlementId: 'tempo_premium';
  isActive: boolean;
  expiresAt: string;
  eventTimestampMs: number;
  eventId: string;
};

type HandlerDependencies = {
  env: (name: string) => string | undefined;
  applyEntitlement: (update: EntitlementUpdate) => Promise<boolean>;
  now?: () => number;
};

type WebhookHandler = (request: Request) => Promise<Response>;
const supabaseDir = path.join(__dirname, '..', 'supabase');
const OWNER_ID = '12345678-1234-1234-1234-123456789abc';
const BASE_NOW = Date.parse('2026-10-27T00:00:00.000Z');
const EXPECTED_AUTHORIZATION = 'test-webhook-authorization';
const SOURCE_ID = '33333333-3333-4333-8333-333333333333';

function createHandler(dependencies: HandlerDependencies): WebhookHandler {
  const source = path.join(supabaseDir, 'functions', 'revenuecat-webhook', 'handler.ts');
  assert.ok(fs.existsSync(source), 'RevenueCat webhook handler must exist before behavior can be exercised');
  const module = require(source) as { createRevenueCatWebhookHandler?: (dependencies: HandlerDependencies) => WebhookHandler };
  assert.strictEqual(typeof module.createRevenueCatWebhookHandler, 'function', 'handler factory must be exported');
  return module.createRevenueCatWebhookHandler!(dependencies);
}

function eventPayload(type: string, overrides: Record<string, unknown> = {}, apiVersion = '1.0') {
  return {
    api_version: apiVersion,
    event: {
      id: 'event-12345678',
      type,
      app_user_id: OWNER_ID,
      event_timestamp_ms: BASE_NOW - 10_000,
      entitlement_ids: ['tempo_premium'],
      expiration_at_ms: BASE_NOW + 60_000,
      environment: 'PRODUCTION',
      ...overrides,
    },
  };
}

// Only the fields the docs list for TRANSFER (common + transferred_from/transferred_to + environment).
function transferPayload(overrides: Record<string, unknown> = {}) {
  return {
    api_version: '1.0',
    event: {
      id: 'transfer-event',
      type: 'TRANSFER',
      event_timestamp_ms: BASE_NOW - 10_000,
      environment: 'PRODUCTION',
      transferred_from: [SOURCE_ID],
      transferred_to: [OWNER_ID],
      ...overrides,
    },
  };
}

function harness(options: {
  authorization?: string;
  apply?: (update: EntitlementUpdate) => Promise<boolean>;
} = {}) {
  const writes: EntitlementUpdate[] = [];
  const env: Record<string, string | undefined> = {
    REVENUECAT_WEBHOOK_AUTHORIZATION: options.authorization ?? EXPECTED_AUTHORIZATION,
  };
  const handler = createHandler({
    env: name => env[name],
    applyEntitlement: async update => {
      writes.push(update);
      return options.apply ? options.apply(update) : true;
    },
    now: () => BASE_NOW,
  });
  return { handler, writes, env };
}

function post(handler: WebhookHandler, body: string | Record<string, unknown>, authorization?: string): Promise<Response> {
  const headers = new Headers();
  if (authorization !== undefined) headers.set('Authorization', authorization);
  if (typeof body !== 'string') headers.set('Content-Type', 'application/json');
  return handler(new Request('https://local.test/revenuecat-webhook', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }));
}

async function responseBody(response: Response): Promise<Record<string, unknown>> {
  return await response.json() as Record<string, unknown>;
}

test('RevenueCat webhook rejects absent and incorrect authorization without writes', async () => {
  for (const authorization of [undefined, 'wrong-secret']) {
    const { handler, writes } = harness();
    const response = await post(handler, eventPayload('INITIAL_PURCHASE'), authorization);
    assert.strictEqual(response.status, 401);
    assert.deepStrictEqual(writes, []);
  }

  const unconfigured = harness({ authorization: '' });
  const response = await post(unconfigured.handler, eventPayload('INITIAL_PURCHASE'), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 401);
  assert.deepStrictEqual(unconfigured.writes, []);
});

test('documented paid lifecycle events write only the exact Tempo entitlement for the app user UUID', async () => {
  for (const type of ['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'SUBSCRIPTION_EXTENDED', 'REFUND_REVERSED']) {
    const { handler, writes } = harness();
    const response = await post(handler, eventPayload(type, { app_user_id: OWNER_ID.toUpperCase(), id: `event-${type}` }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 200, type);
    assert.strictEqual((await responseBody(response)).status, 'applied', type);
    assert.deepStrictEqual(writes, [{
      userId: OWNER_ID,
      entitlementId: 'tempo_premium',
      isActive: true,
      expiresAt: new Date(BASE_NOW + 60_000).toISOString(),
      eventTimestampMs: BASE_NOW - 10_000,
      eventId: `event-${type}`,
    }], type);
  }
});

test('sandbox RevenueCat events are acknowledged without an entitlement write', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('INITIAL_PURCHASE', { environment: 'SANDBOX' }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(writes, []);
  assert.deepStrictEqual(await responseBody(response), { status: 'ignored', reason: 'sandbox_event' });
});

test('production RevenueCat events still apply the Tempo entitlement', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('INITIAL_PURCHASE', { environment: 'PRODUCTION' }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual((await responseBody(response)).status, 'applied');
  assert.strictEqual(writes.length, 1);
});

test('a missing or non-string RevenueCat environment fails closed without a write', async () => {
  for (const overrides of [{ environment: undefined }, { environment: null }, { environment: 1 }]) {
    const { handler, writes } = harness();
    const response = await post(handler, eventPayload('INITIAL_PURCHASE', overrides), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 400);
    assert.deepStrictEqual(await responseBody(response), { error: 'invalid environment' });
    assert.deepStrictEqual(writes, []);
  }
});

test('an unrecognized RevenueCat environment fails closed without a write', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('INITIAL_PURCHASE', { environment: 'STAGING' }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 400);
  assert.deepStrictEqual(await responseBody(response), { error: 'invalid environment' });
  assert.deepStrictEqual(writes, []);
});

test('expiration revokes access even if its supplied expiry is later than now', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('EXPIRATION'), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, false);
});

test('an active purchase whose expiration is already past is stored inactive', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('RENEWAL', { expiration_at_ms: BASE_NOW - 1 }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes[0].isActive, false);
  assert.strictEqual(writes[0].expiresAt, new Date(BASE_NOW - 1).toISOString());
});

test('cancellation retains paid access until its documented expiry', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('CANCELLATION', { cancel_reason: 'UNSUBSCRIBE' }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes[0].isActive, true);
  assert.strictEqual(writes[0].expiresAt, new Date(BASE_NOW + 60_000).toISOString());
});

test('a refunded cancellation does not infer access from renewal preference', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('CANCELLATION', {
    cancel_reason: 'CUSTOMER_SUPPORT',
    expiration_at_ms: BASE_NOW - 1,
  }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes[0].isActive, false);
});

test('a customer-support refund revokes access at once, even when its expiry is in the future', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('CANCELLATION', { cancel_reason: 'CUSTOMER_SUPPORT' }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, false);
});

test('cancellations other than a refund keep paid access until their expiry', async () => {
  for (const cancel_reason of ['UNSUBSCRIBE', 'DEVELOPER_INITIATED', 'PRICE_INCREASE', 'UNKNOWN']) {
    const { handler, writes } = harness();
    const response = await post(handler, eventPayload('CANCELLATION', { cancel_reason }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 200, cancel_reason);
    assert.strictEqual(writes.length, 1, cancel_reason);
    assert.strictEqual(writes[0].isActive, true, cancel_reason);
  }
});

test('billing issue with a grace period preserves access through the grace expiry', async () => {
  const graceExpiry = BASE_NOW + 5 * 60_000;
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('BILLING_ISSUE', {
    grace_period_expiration_at_ms: graceExpiry,
  }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes[0].isActive, true);
  assert.strictEqual(writes[0].expiresAt, new Date(graceExpiry).toISOString());
});

test('billing-error cancellation cannot revoke access before the grace expiry in either delivery order', async () => {
  const graceExpiry = BASE_NOW + 5 * 60_000;
  const billingIssue = eventPayload('BILLING_ISSUE', {
    id: 'billing-issue',
    grace_period_expiration_at_ms: graceExpiry,
  });
  const cancellation = eventPayload('CANCELLATION', {
    id: 'billing-error-cancellation',
    cancel_reason: 'BILLING_ERROR',
    expiration_at_ms: BASE_NOW - 1,
  });

  for (const events of [[cancellation, billingIssue], [billingIssue, cancellation]]) {
    const { handler, writes } = harness();
    for (const event of events) {
      const response = await post(handler, event, EXPECTED_AUTHORIZATION);
      assert.strictEqual(response.status, 200);
      if (event.event.type === 'CANCELLATION') {
        assert.deepStrictEqual(await responseBody(response), { status: 'ignored', reason: 'billing_error_cancellation' });
      }
    }
    assert.strictEqual(writes.length, 1);
    assert.strictEqual(writes[0].isActive, true);
    assert.strictEqual(writes[0].expiresAt, new Date(graceExpiry).toISOString());
  }
});

test('a null expiration on a tempo_premium event fails closed with 400, but a billing-error cancellation is ignored', async () => {
  for (const type of ['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'SUBSCRIPTION_EXTENDED', 'REFUND_REVERSED', 'EXPIRATION']) {
    const { handler, writes } = harness();
    const response = await post(handler, eventPayload(type, { expiration_at_ms: null }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 400, type);
    assert.deepStrictEqual(await responseBody(response), { error: 'invalid entitlement expiry' }, type);
    assert.deepStrictEqual(writes, [], type);
  }

  const unsubscribed = harness();
  const cancelled = await post(unsubscribed.handler, eventPayload('CANCELLATION', { cancel_reason: 'UNSUBSCRIBE', expiration_at_ms: null }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(cancelled.status, 400);
  assert.deepStrictEqual(await responseBody(cancelled), { error: 'invalid entitlement expiry' });
  assert.deepStrictEqual(unsubscribed.writes, []);

  const billingError = harness();
  const ignored = await post(billingError.handler, eventPayload('CANCELLATION', { cancel_reason: 'BILLING_ERROR', expiration_at_ms: null }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(ignored.status, 200);
  assert.deepStrictEqual(await responseBody(ignored), { status: 'ignored', reason: 'billing_error_cancellation' });
  assert.deepStrictEqual(billingError.writes, []);
});

test('billing issue without a grace period does not revoke or mutate entitlement state', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('BILLING_ISSUE', {
    grace_period_expiration_at_ms: null,
  }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual((await responseBody(response)).status, 'ignored');
  assert.deepStrictEqual(writes, []);
});

test('events for other entitlement ids are acknowledged without a write', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('INITIAL_PURCHASE', { entitlement_ids: ['other'] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual((await responseBody(response)).reason, 'not_tempo_entitlement');
  assert.deepStrictEqual(writes, []);
});

test('non-UUID app_user_id is rejected without falling back to aliases or original_app_user_id', async () => {
  for (const overrides of [
    { app_user_id: '$RCAnonymousID:abc', aliases: [OWNER_ID] },
    { app_user_id: 'not-a-uuid', original_app_user_id: OWNER_ID },
  ]) {
    const { handler, writes } = harness();
    const response = await post(handler, eventPayload('INITIAL_PURCHASE', overrides), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 422);
    assert.deepStrictEqual(writes, []);
  }
});

test('malformed payloads, unsupported API versions, and invalid timestamps fail closed', async () => {
  const cases: Array<{ body: string | Record<string, unknown>; status: number }> = [
    { body: '{', status: 400 },
    { body: { api_version: '1.0', event: null }, status: 400 },
    { body: eventPayload('INITIAL_PURCHASE', {}, '2.0'), status: 422 },
    { body: eventPayload('INITIAL_PURCHASE', { event_timestamp_ms: BASE_NOW + 5 * 60_000 + 1 }), status: 400 },
    { body: eventPayload('INITIAL_PURCHASE', { event_timestamp_ms: 1.5 }), status: 400 },
    { body: eventPayload('INITIAL_PURCHASE', { expiration_at_ms: Number.MAX_SAFE_INTEGER }), status: 400 },
  ];
  for (const { body, status } of cases) {
    const { handler, writes } = harness();
    const response = await post(handler, body, EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, status);
    assert.deepStrictEqual(writes, []);
  }
});

test('oversized webhook bodies are rejected before any entitlement write', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, 'x'.repeat(64 * 1024 + 1), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 413);
  assert.deepStrictEqual(writes, []);
});

test('unknown and unsupported event types are acknowledged but never grant or revoke access', async () => {
  for (const type of ['TEST', 'NON_RENEWING_PURCHASE', 'SUBSCRIPTION_PAUSED', 'PRODUCT_CHANGE', 'TEMPORARY_ENTITLEMENT_GRANT', 'INVOICE_ISSUANCE', 'FUTURE_EVENT']) {
    const { handler, writes } = harness();
    const response = await post(handler, eventPayload(type), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 200, type);
    assert.strictEqual((await responseBody(response)).reason, 'unsupported_event', type);
    assert.deepStrictEqual(writes, [], type);
  }
});

test('an unsupported RevenueCat event without an environment is acknowledged without a write', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('TEMPORARY_ENTITLEMENT_GRANT', { environment: undefined }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(await responseBody(response), { status: 'ignored', reason: 'unsupported_event' });
  assert.deepStrictEqual(writes, []);
});

test('an unsupported PRODUCTION RevenueCat event is still acknowledged as unsupported without a write', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('TEMPORARY_ENTITLEMENT_GRANT'), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(await responseBody(response), { status: 'ignored', reason: 'unsupported_event' });
  assert.deepStrictEqual(writes, []);
});

test('a transfer revokes tempo_premium for each UUID source at the transfer event timestamp', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(writes.filter(write => write.userId === SOURCE_ID), [{
    userId: SOURCE_ID,
    entitlementId: 'tempo_premium',
    isActive: false,
    expiresAt: new Date(BASE_NOW - 10_000).toISOString(),
    eventTimestampMs: BASE_NOW - 10_000,
    eventId: 'transfer-event',
  }]);
});

test('a transfer grants no destination, since its documented fields carry no entitlement or expiry', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual((await responseBody(response)).status, 'applied');
  assert.deepStrictEqual(writes.filter(write => write.userId === OWNER_ID), []);
});

test('a transfer keeps applying later sources after one source write fails, then reports 503', async () => {
  const FAILING_ID = '44444444-4444-4444-8444-444444444444';
  const applied: string[] = [];
  const { handler } = harness({
    apply: async update => {
      if (update.userId === FAILING_ID) throw new Error('private database detail');
      applied.push(update.userId);
      return true;
    },
  });
  const response = await post(handler, transferPayload({ transferred_from: [FAILING_ID, SOURCE_ID] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 503);
  assert.deepStrictEqual(await responseBody(response), { error: 'webhook unavailable' });
  assert.deepStrictEqual(applied, [SOURCE_ID]);
});

test('a malformed transfer source list fails closed with 400 and no write', async () => {
  for (const overrides of [{ transferred_from: undefined }, { transferred_from: SOURCE_ID }, { transferred_from: [SOURCE_ID, 7] }]) {
    const { handler, writes } = harness();
    const response = await post(handler, transferPayload(overrides), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 400);
    assert.deepStrictEqual(await responseBody(response), { error: 'invalid transfer sources' });
    assert.deepStrictEqual(writes, []);
  }
});

test('a sandbox TRANSFER is acknowledged as ignored without a write', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, transferPayload({ environment: 'SANDBOX' }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(await responseBody(response), { status: 'ignored', reason: 'sandbox_event' });
  assert.deepStrictEqual(writes, []);
});

test('a TRANSFER without an environment fails closed with 400 and no write', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, transferPayload({ environment: undefined }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 400);
  assert.deepStrictEqual(await responseBody(response), { error: 'invalid environment' });
  assert.deepStrictEqual(writes, []);
});

test('non-UUID transfer sources are ignored with a reason instead of failing the webhook', async () => {
  const nonUuidOnly = harness();
  const nonUuidResponse = await post(nonUuidOnly.handler, transferPayload({ transferred_from: ['$RCAnonymousID:abc'] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(nonUuidResponse.status, 200);
  assert.deepStrictEqual(await responseBody(nonUuidResponse), { status: 'ignored', reason: 'non_uuid_transfer_source' });
  assert.deepStrictEqual(nonUuidOnly.writes, []);

  const empty = harness();
  const emptyResponse = await post(empty.handler, transferPayload({ transferred_from: [] }), EXPECTED_AUTHORIZATION);
  assert.deepStrictEqual(await responseBody(emptyResponse), { status: 'ignored', reason: 'no_transfer_sources' });

  const mixed = harness();
  const mixedResponse = await post(mixed.handler, transferPayload({ transferred_from: ['$RCAnonymousID:abc', SOURCE_ID] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(mixedResponse.status, 200);
  assert.deepStrictEqual(await responseBody(mixedResponse), { status: 'applied', reason: 'non_uuid_transfer_source' });
  assert.deepStrictEqual(mixed.writes.map(write => write.userId), [SOURCE_ID]);
});

test('repository ordering conflicts are acknowledged as stale and server errors stay generic', async () => {
  const stale = harness({ apply: async () => false });
  const staleResponse = await post(stale.handler, eventPayload('RENEWAL'), EXPECTED_AUTHORIZATION);
  assert.strictEqual(staleResponse.status, 200);
  assert.strictEqual((await responseBody(staleResponse)).status, 'stale');
  assert.strictEqual(stale.writes.length, 1);

  const failed = harness({ apply: async () => { throw new Error('private database detail'); } });
  const failedResponse = await post(failed.handler, eventPayload('RENEWAL'), EXPECTED_AUTHORIZATION);
  assert.strictEqual(failedResponse.status, 503);
  assert.doesNotMatch(JSON.stringify(await responseBody(failedResponse)), /private database detail/);
});
