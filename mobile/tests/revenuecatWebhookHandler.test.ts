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
  snapshotOrder: number;
  eventId: string;
};

type HandlerDependencies = {
  env: (name: string) => string | undefined;
  reserveSnapshotOrder: () => Promise<unknown>;
  applyEntitlement: (update: EntitlementUpdate) => Promise<boolean>;
  fetcher?: typeof fetch;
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

function entitlementRecord(lookupKey = 'tempo_premium', state = 'active') {
  return {
    state,
    object: 'entitlement',
    project_id: 'test-project',
    id: `entitlement-${lookupKey}`,
    lookup_key: lookupKey,
    display_name: 'Tempo Premium',
    created_at: BASE_NOW - 1_000,
    products: { object: 'list', items: [], next_page: null, url: '/v2/projects/test-project/entitlements/test-entitlement/products' },
  };
}

function subscriptionRecord(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const id = typeof overrides.id === 'string' ? overrides.id : 'subscription-1';
  const customerId = typeof overrides.customer_id === 'string' ? overrides.customer_id : SOURCE_ID;
  const entitlements = overrides.entitlements ?? {
    object: 'list',
    items: [entitlementRecord()],
    next_page: null,
    url: `/v2/projects/test-project/subscriptions/${id}/entitlements`,
  };
  return {
    object: 'subscription',
    customer_id: customerId,
    original_customer_id: customerId,
    product_id: 'product-monthly',
    starts_at: BASE_NOW - 60_000,
    current_period_starts_at: BASE_NOW - 60_000,
    current_period_ends_at: BASE_NOW + 60_000,
    ends_at: BASE_NOW + 60_000,
    gives_access: true,
    pending_payment: false,
    auto_renewal_status: 'will_renew',
    status: 'active',
    total_revenue_in_usd: { currency: 'USD', gross: 9.99, commission: 0, tax: 0, proceeds: 9.99 },
    presented_offering_id: null,
    entitlements,
    environment: 'production',
    store: 'app_store',
    store_subscription_identifier: 'store-subscription-1',
    ownership: 'purchased',
    management_url: null,
    ...overrides,
    id,
  };
}

function subscriptionsResponse(url: URL, items: unknown[], nextPage?: unknown): Response {
  const hasNextPageArgument = arguments.length > 2;
  return new Response(JSON.stringify({
    object: 'list',
    items,
    ...(hasNextPageArgument && nextPage === undefined ? {} : { next_page: hasNextPageArgument ? nextPage : null }),
    url: url.pathname,
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function harness(options: {
  authorization?: string;
  apiKey?: string;
  projectId?: string;
  fetcher?: typeof fetch;
  apply?: (update: EntitlementUpdate) => Promise<boolean>;
  reserveSnapshotOrder?: () => Promise<unknown>;
  now?: () => number;
} = {}) {
  const writes: EntitlementUpdate[] = [];
  let allocations = 0;
  const env: Record<string, string | undefined> = {
    REVENUECAT_WEBHOOK_AUTHORIZATION: options.authorization ?? EXPECTED_AUTHORIZATION,
    REVENUECAT_SECRET_API_KEY: options.apiKey ?? 'test-revenuecat-key',
    REVENUECAT_PROJECT_ID: options.projectId ?? 'test-project',
  };
  const handler = createHandler({
    env: name => env[name],
    reserveSnapshotOrder: async () => {
      allocations += 1;
      return options.reserveSnapshotOrder ? await options.reserveSnapshotOrder() : allocations;
    },
    applyEntitlement: async update => {
      writes.push(update);
      return options.apply ? options.apply(update) : true;
    },
    fetcher: options.fetcher ?? (async input => {
      const url = new URL(String(input));
      return new Response(JSON.stringify({ object: 'list', items: [], next_page: null, url: url.pathname }), { status: 200 });
    }),
    now: options.now ?? (() => BASE_NOW),
  });
  return { handler, writes, env, get allocations() { return allocations; } };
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
    const { handler, writes, allocations } = harness();
    const response = await post(handler, eventPayload('INITIAL_PURCHASE'), authorization);
    assert.strictEqual(response.status, 401);
    assert.deepStrictEqual(writes, []);
    assert.strictEqual(allocations, 0);
  }

  const unconfigured = harness({ authorization: '' });
  const response = await post(unconfigured.handler, eventPayload('INITIAL_PURCHASE'), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 401);
  assert.deepStrictEqual(unconfigured.writes, []);
  assert.strictEqual(unconfigured.allocations, 0);
});

test('documented paid lifecycle events reconcile the current snapshot for the app user UUID', async () => {
  for (const type of ['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'SUBSCRIPTION_EXTENDED', 'REFUND_REVERSED']) {
    const { handler, writes } = harness({
      fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({ customer_id: OWNER_ID })]),
    });
    const response = await post(handler, eventPayload(type, { app_user_id: OWNER_ID.toUpperCase(), id: `event-${type}` }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 200, type);
    assert.strictEqual((await responseBody(response)).status, 'applied', type);
    assert.deepStrictEqual(writes, [{
      userId: OWNER_ID,
      entitlementId: 'tempo_premium',
      isActive: true,
      expiresAt: new Date(BASE_NOW + 60_000).toISOString(),
      eventTimestampMs: BASE_NOW - 10_000,
      snapshotOrder: 1,
      eventId: `event-${type}`,
    }], type);
  }
});

test('sandbox RevenueCat events are acknowledged without an entitlement write', async () => {
  let lookups = 0;
  const { handler, writes, allocations } = harness({ fetcher: async input => {
    lookups += 1;
    return subscriptionsResponse(new URL(String(input)), []);
  } });
  const response = await post(handler, eventPayload('INITIAL_PURCHASE', { environment: 'SANDBOX' }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(writes, []);
  assert.strictEqual(allocations, 0);
  assert.strictEqual(lookups, 0);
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
    const { handler, writes, allocations } = harness();
    const response = await post(handler, eventPayload('INITIAL_PURCHASE', overrides), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 400);
    assert.deepStrictEqual(await responseBody(response), { error: 'invalid environment' });
    assert.deepStrictEqual(writes, []);
    assert.strictEqual(allocations, 0);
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

test('ordinary EXPIRATION reconciles current production state and keeps another active product', async () => {
  const productBExpiry = BASE_NOW + 5 * 60_000;
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({
      id: 'product-b-subscription',
      product_id: 'product-b',
      customer_id: OWNER_ID,
      current_period_ends_at: productBExpiry,
      ends_at: productBExpiry,
    })]),
  });
  const response = await post(handler, eventPayload('EXPIRATION', {
    product_id: 'product-a',
    expiration_at_ms: BASE_NOW - 1,
  }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, true);
  assert.strictEqual(writes[0].expiresAt, new Date(productBExpiry).toISOString());
  assert.strictEqual(writes[0].eventTimestampMs, BASE_NOW - 10_000);
  assert.strictEqual(writes[0].snapshotOrder, 1);
});

test('ordinary EXPIRATION reconciles an empty production snapshot as inactive', async () => {
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), []),
  });
  const response = await post(handler, eventPayload('EXPIRATION', { expiration_at_ms: null }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, false);
  assert.strictEqual(writes[0].eventTimestampMs, BASE_NOW - 10_000);
  assert.strictEqual(writes[0].snapshotOrder, 1);
});

test('BILLING_ISSUE reconciles provider state without requiring obsolete grace or expiry metadata', async () => {
  const productBExpiry = BASE_NOW + 5 * 60_000;
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({
      id: 'product-b-subscription',
      customer_id: OWNER_ID,
      current_period_ends_at: productBExpiry,
      ends_at: productBExpiry,
    })]),
  });
  const response = await post(handler, eventPayload('BILLING_ISSUE', {
    entitlement_ids: undefined,
    expiration_at_ms: undefined,
    grace_period_expiration_at_ms: undefined,
  }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, true);
  assert.strictEqual(writes[0].expiresAt, new Date(productBExpiry).toISOString());
  assert.strictEqual(writes[0].eventTimestampMs, BASE_NOW - 10_000);
});

test('snapshot order is reserved before lookup and does not replace the original event timestamp', async () => {
  const steps: string[] = [];
  const { handler, writes } = harness({
    reserveSnapshotOrder: async () => { steps.push('reserve'); return 42; },
    fetcher: async input => {
      steps.push('lookup');
      return subscriptionsResponse(new URL(String(input)), []);
    },
  });
  const response = await post(handler, eventPayload('RENEWAL'), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(steps, ['reserve', 'lookup']);
  assert.strictEqual(writes[0].snapshotOrder, 42);
  assert.strictEqual(writes[0].eventTimestampMs, BASE_NOW - 10_000);
});

test('separate handler instances use distinct database snapshot orders at a fixed clock', async () => {
  let nextOrder = 0;
  let releaseOlder: ((response: Response) => void) | undefined;
  let announceOlderStarted: (() => void) | undefined;
  const olderStarted = new Promise<void>(resolve => { announceOlderStarted = resolve; });
  const persisted = new Map<string, EntitlementUpdate>();
  const apply = async (update: EntitlementUpdate) => {
    const previous = persisted.get(update.userId);
    if (previous && update.snapshotOrder <= previous.snapshotOrder) return false;
    persisted.set(update.userId, update);
    return true;
  };
  const reserveSnapshotOrder = async () => ++nextOrder;
  const olderHandler = harness({
    reserveSnapshotOrder,
    now: () => BASE_NOW,
    fetcher: async () => {
      announceOlderStarted?.();
      return await new Promise<Response>(resolve => { releaseOlder = resolve; });
    },
    apply,
  });
  const newerHandler = harness({
    reserveSnapshotOrder,
    now: () => BASE_NOW,
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({ customer_id: OWNER_ID })]),
    apply,
  });
  const older = post(olderHandler.handler, eventPayload('EXPIRATION', { event_timestamp_ms: BASE_NOW - 20_000 }), EXPECTED_AUTHORIZATION);
  await Promise.race([olderStarted, older.then(() => undefined)]);
  const newerResponse = await post(newerHandler.handler, eventPayload('RENEWAL', { event_timestamp_ms: BASE_NOW - 10_000 }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(newerResponse.status, 200);
  const url = new URL(`https://api.revenuecat.com/v2/projects/test-project/customers/${OWNER_ID}/subscriptions`);
  releaseOlder?.(subscriptionsResponse(url, []));
  const olderResponse = await older;
  assert.strictEqual(olderResponse.status, 200);
  assert.strictEqual((await responseBody(olderResponse)).status, 'stale');
  assert.strictEqual(nextOrder, 2);
  assert.strictEqual(persisted.get(OWNER_ID)?.snapshotOrder, 2);
  assert.strictEqual(persisted.get(OWNER_ID)?.eventTimestampMs, BASE_NOW - 10_000);
  assert.strictEqual(persisted.get(OWNER_ID)?.isActive, true);
});

test('snapshot order allocation failure returns 503 before provider lookup or entitlement write', async () => {
  let lookups = 0;
  const { handler, writes } = harness({
    reserveSnapshotOrder: async () => { throw new Error('allocator unavailable'); },
    fetcher: async input => {
      lookups += 1;
      return subscriptionsResponse(new URL(String(input)), []);
    },
  });
  const response = await post(handler, eventPayload('RENEWAL'), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 503);
  assert.deepStrictEqual(await responseBody(response), { error: 'webhook unavailable' });
  assert.strictEqual(lookups, 0);
  assert.deepStrictEqual(writes, []);
});

test('snapshot order rejects non-positive and unsafe provider values before lookup or write', async () => {
  for (const value of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, '7', null]) {
    let lookups = 0;
    const { handler, writes } = harness({
      reserveSnapshotOrder: async () => value,
      fetcher: async input => {
        lookups += 1;
        return subscriptionsResponse(new URL(String(input)), []);
      },
    });
    const response = await post(handler, eventPayload('RENEWAL'), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 503, String(value));
    assert.strictEqual(lookups, 0, String(value));
    assert.deepStrictEqual(writes, [], String(value));
  }
});

test('a past webhook expiry does not override the current inactive provider snapshot', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('RENEWAL', { expiration_at_ms: BASE_NOW - 1 }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes[0].isActive, false);
  assert.strictEqual(writes[0].expiresAt, new Date(BASE_NOW - 10_000).toISOString());
  assert.strictEqual(writes[0].eventTimestampMs, BASE_NOW - 10_000);
});

test('cancellation retains access when the current production snapshot is active', async () => {
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({ customer_id: OWNER_ID })]),
  });
  const response = await post(handler, eventPayload('CANCELLATION', { cancel_reason: 'UNSUBSCRIBE' }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes[0].isActive, true);
  assert.strictEqual(writes[0].expiresAt, new Date(BASE_NOW + 60_000).toISOString());
});

test('an expired customer-support webhook remains inactive when the production snapshot is empty', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('CANCELLATION', {
    cancel_reason: 'CUSTOMER_SUPPORT',
    expiration_at_ms: BASE_NOW - 1,
  }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes[0].isActive, false);
});

test('a future customer-support webhook expiry does not preserve access when the production snapshot is empty', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('CANCELLATION', { cancel_reason: 'CUSTOMER_SUPPORT' }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, false);
});

test('a customer-support cancellation keeps access when the production snapshot is active despite its refund expiry', async () => {
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({ customer_id: OWNER_ID })]),
  });
  const response = await post(handler, eventPayload('CANCELLATION', {
    cancel_reason: 'CUSTOMER_SUPPORT',
    expiration_at_ms: BASE_NOW - 1,
  }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, true);
  assert.strictEqual(writes[0].expiresAt, new Date(BASE_NOW + 60_000).toISOString());
});

test('a customer-support cancellation revokes only when the production snapshot has no active entitlement', async () => {
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), []),
  });
  const response = await post(handler, eventPayload('CANCELLATION', {
    cancel_reason: 'CUSTOMER_SUPPORT',
    expiration_at_ms: BASE_NOW + 60_000,
  }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, false);
  assert.strictEqual(writes[0].expiresAt, new Date(BASE_NOW - 10_000).toISOString());
});

test('replaying the same transfer after reconciliation reads current state instead of blindly revoking', async () => {
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord()]),
  });
  const event = transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await post(handler, event, EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 200);
    assert.strictEqual((await responseBody(response)).status, 'applied');
  }
  assert.deepStrictEqual(writes.map(write => write.isActive), [true, true]);
  assert.strictEqual(writes[1].eventTimestampMs, writes[0].eventTimestampMs);
  assert.strictEqual(writes[1].snapshotOrder, writes[0].snapshotOrder + 1);
});

test('ordinary cancellation reasons use current production state', async () => {
  for (const cancel_reason of ['UNSUBSCRIBE', 'DEVELOPER_INITIATED', 'PRICE_INCREASE', 'UNKNOWN']) {
    const { handler, writes } = harness({
      fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({ customer_id: OWNER_ID })]),
    });
    const response = await post(handler, eventPayload('CANCELLATION', { cancel_reason }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 200, cancel_reason);
    assert.strictEqual(writes.length, 1, cancel_reason);
    assert.strictEqual(writes[0].isActive, true, cancel_reason);
  }
});

test('billing issue uses current production state rather than event grace expiry', async () => {
  const providerExpiry = BASE_NOW + 5 * 60_000;
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({
      customer_id: OWNER_ID,
      current_period_ends_at: providerExpiry,
      ends_at: providerExpiry,
    })]),
  });
  const response = await post(handler, eventPayload('BILLING_ISSUE', {
    grace_period_expiration_at_ms: BASE_NOW + 60_000,
  }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes[0].isActive, true);
  assert.strictEqual(writes[0].expiresAt, new Date(providerExpiry).toISOString());
});

test('billing-error cancellation remains ignored in either delivery order', async () => {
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
    const { handler, writes } = harness({
      fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({ customer_id: OWNER_ID })]),
    });
    for (const event of events) {
      const response = await post(handler, event, EXPECTED_AUTHORIZATION);
      assert.strictEqual(response.status, 200);
      if (event.event.type === 'CANCELLATION') {
        assert.deepStrictEqual(await responseBody(response), { status: 'ignored', reason: 'billing_error_cancellation' });
      }
    }
    assert.strictEqual(writes.length, 1);
    assert.strictEqual(writes[0].isActive, true);
    assert.strictEqual(writes[0].expiresAt, new Date(BASE_NOW + 60_000).toISOString());
  }
});

test('supported lifecycle events do not require webhook expiry or entitlement metadata', async () => {
  for (const type of ['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'SUBSCRIPTION_EXTENDED', 'REFUND_REVERSED', 'EXPIRATION', 'CANCELLATION', 'BILLING_ISSUE']) {
    const { handler, writes } = harness({
      fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({ customer_id: OWNER_ID })]),
    });
    const response = await post(handler, eventPayload(type, {
      entitlement_ids: undefined,
      expiration_at_ms: null,
      grace_period_expiration_at_ms: null,
    }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 200, type);
    assert.strictEqual(writes.length, 1, type);
    assert.strictEqual(writes[0].isActive, true, type);
  }

  const billingError = harness();
  const ignored = await post(billingError.handler, eventPayload('CANCELLATION', { cancel_reason: 'BILLING_ERROR', expiration_at_ms: null }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(ignored.status, 200);
  assert.deepStrictEqual(await responseBody(ignored), { status: 'ignored', reason: 'billing_error_cancellation' });
  assert.deepStrictEqual(billingError.writes, []);
});

test('billing issue without a grace period still reconciles current production state', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, eventPayload('BILLING_ISSUE', {
    grace_period_expiration_at_ms: null,
  }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual((await responseBody(response)).status, 'applied');
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, false);
});

test('events with another entitlement id still reconcile the current Tempo state', async () => {
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({ customer_id: OWNER_ID })]),
  });
  const response = await post(handler, eventPayload('INITIAL_PURCHASE', { entitlement_ids: ['other'] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual((await responseBody(response)).status, 'applied');
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, true);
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
    { body: eventPayload('INITIAL_PURCHASE', { event_timestamp_ms: Number.MAX_SAFE_INTEGER }), status: 400 },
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
    const { handler, writes, allocations } = harness();
    const response = await post(handler, eventPayload(type), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 200, type);
    assert.strictEqual((await responseBody(response)).reason, 'unsupported_event', type);
    assert.deepStrictEqual(writes, [], type);
    assert.strictEqual(allocations, 0, type);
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

test('transfer reconciles a source against the current production subscription snapshot', async () => {
  const requests: URL[] = [];
  const { handler, writes } = harness({
    fetcher: async (input, init) => {
      const url = new URL(String(input));
      requests.push(url);
      assert.strictEqual(init?.method, 'GET');
      assert.strictEqual(new Headers(init?.headers).get('Authorization'), 'Bearer test-revenuecat-key');
      return new Response(JSON.stringify({
        object: 'list',
        items: [],
        next_page: null,
        url: `/v2/projects/test-project/customers/${SOURCE_ID}/subscriptions`,
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    },
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(requests.length, 1);
  assert.strictEqual(requests[0].searchParams.get('environment'), 'production');
  assert.strictEqual(requests[0].searchParams.get('limit'), '100');
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].userId, SOURCE_ID);
  assert.strictEqual(writes[0].isActive, false);
});

test('webhook authentication, method, and body validation happen before provider lookup', async () => {
  let lookups = 0;
  const { handler, writes } = harness({ fetcher: async input => {
    lookups += 1;
    return subscriptionsResponse(new URL(String(input)), []);
  } });
  const unauthorized = await post(handler, transferPayload(), undefined);
  assert.strictEqual(unauthorized.status, 401);
  const wrongMethod = await handler(new Request('https://local.test/revenuecat-webhook', {
    method: 'GET',
    headers: { Authorization: EXPECTED_AUTHORIZATION },
  }));
  assert.strictEqual(wrongMethod.status, 405);
  const malformed = await post(handler, '{', EXPECTED_AUTHORIZATION);
  assert.strictEqual(malformed.status, 400);
  const invalidArrays = await post(handler, transferPayload({ transferred_from: [7] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(invalidArrays.status, 400);
  assert.strictEqual(lookups, 0);
  assert.deepStrictEqual(writes, []);
});

test('production filtering excludes a concurrent sandbox-only entitlement', async () => {
  const records = [
    subscriptionRecord({ id: 'sandbox-subscription', environment: 'sandbox' }),
    subscriptionRecord({ id: 'production-subscription', gives_access: false }),
  ];
  const { handler, writes } = harness({
    fetcher: async input => {
      const url = new URL(String(input));
      assert.strictEqual(url.searchParams.get('environment'), 'production');
      return subscriptionsResponse(url, records.filter(item => item.environment === 'production'));
    },
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes[0].isActive, false);
});

test('subscription pagination keeps the production filter and finds later active subscriptions', async () => {
  const requests: URL[] = [];
  const { handler, writes } = harness({
    fetcher: async input => {
      const url = new URL(String(input));
      requests.push(url);
      if (requests.length === 1) {
        const items = Array.from({ length: 100 }, (_, index) => {
          const id = `subscription-${index}`;
          if (index === 99) return subscriptionRecord({ id });
          return subscriptionRecord({
            id,
            entitlements: {
              object: 'list',
              items: [entitlementRecord('other_entitlement')],
              next_page: null,
              url: `/v2/projects/test-project/subscriptions/${id}/entitlements`,
            },
          });
        });
        return subscriptionsResponse(url, items, `${url.pathname}?starting_after=subscription-99`);
      }
      const expiry = BASE_NOW + 5 * 60_000;
      return subscriptionsResponse(url, [subscriptionRecord({
        id: 'last-page-subscription',
        current_period_ends_at: expiry,
        ends_at: expiry,
      })]);
    },
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(requests.length, 2);
  assert.strictEqual(requests[1].searchParams.get('environment'), 'production');
  assert.strictEqual(requests[1].searchParams.get('starting_after'), 'subscription-99');
  assert.strictEqual(writes[0].isActive, true);
  assert.strictEqual(writes[0].expiresAt, new Date(BASE_NOW + 5 * 60_000).toISOString());
});

test('a delayed older production snapshot cannot overwrite a newer snapshot', async () => {
  let releaseOlder: ((response: Response) => void) | undefined;
  let announceOlderStarted: (() => void) | undefined;
  const olderStarted = new Promise<void>(resolve => { announceOlderStarted = resolve; });
  let requestCount = 0;
  const persisted = new Map<string, EntitlementUpdate>();
  let nowValue = BASE_NOW;
  const { handler } = harness({
    now: () => nowValue++,
    fetcher: async input => {
      const url = new URL(String(input));
      requestCount += 1;
      if (requestCount === 1) {
        announceOlderStarted?.();
        return await new Promise<Response>(resolve => { releaseOlder = resolve; });
      }
      return subscriptionsResponse(url, [subscriptionRecord()]);
    },
    apply: async update => {
      const previous = persisted.get(update.userId);
      if (previous && update.eventTimestampMs <= previous.eventTimestampMs) return false;
      persisted.set(update.userId, update);
      return true;
    },
  });
  const event = transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] });
  const older = post(handler, event, EXPECTED_AUTHORIZATION);
  await olderStarted;
  const newerResponse = await post(handler, event, EXPECTED_AUTHORIZATION);
  assert.strictEqual(newerResponse.status, 200);
  assert.strictEqual(persisted.get(SOURCE_ID)?.isActive, true);
  const url = new URL(`https://api.revenuecat.com/v2/projects/test-project/customers/${SOURCE_ID}/subscriptions`);
  releaseOlder?.(subscriptionsResponse(url, []));
  const olderResponse = await older;
  assert.strictEqual(olderResponse.status, 200);
  assert.strictEqual((await responseBody(olderResponse)).status, 'stale');
  assert.strictEqual(persisted.get(SOURCE_ID)?.isActive, true);
  assert.strictEqual(requestCount, 2);
});

test('an empty production snapshot stores event time separately from snapshot order', async () => {
  const { handler, writes } = harness();
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(writes.filter(write => write.userId === SOURCE_ID), [{
    userId: SOURCE_ID,
    entitlementId: 'tempo_premium',
    isActive: false,
    expiresAt: new Date(BASE_NOW - 10_000).toISOString(),
    eventTimestampMs: BASE_NOW - 10_000,
    snapshotOrder: 1,
    eventId: 'transfer-event',
  }]);
});

test('a transfer destination receives access only when its production subscription grants tempo_premium', async () => {
  const { handler, writes } = harness({
    fetcher: async input => {
      const url = new URL(String(input));
      const destination = url.pathname.includes(`/${OWNER_ID}/`);
      return subscriptionsResponse(url, destination ? [subscriptionRecord({ customer_id: OWNER_ID })] : []);
    },
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual((await responseBody(response)).status, 'applied');
  assert.deepStrictEqual(writes.map(({ userId, isActive }) => ({ userId, isActive })), [
    { userId: SOURCE_ID, isActive: false },
    { userId: OWNER_ID, isActive: true },
  ]);
});

test('a transfer still attempts other owners after one production snapshot fails, then reports 503', async () => {
  const FAILING_ID = '44444444-4444-4444-8444-444444444444';
  const attempted: string[] = [];
  const applied: string[] = [];
  const { handler } = harness({
    fetcher: async input => {
      const url = new URL(String(input));
      const userId = url.pathname.split('/')[5];
      attempted.push(userId);
      return userId === FAILING_ID
        ? new Response('private provider detail', { status: 503 })
        : subscriptionsResponse(url, []);
    },
    apply: async update => {
      applied.push(update.userId);
      return true;
    },
  });
  const response = await post(handler, transferPayload({ transferred_from: [FAILING_ID, SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 503);
  assert.deepStrictEqual(await responseBody(response), { error: 'webhook unavailable' });
  assert.deepStrictEqual(new Set(attempted), new Set([FAILING_ID, SOURCE_ID]));
  assert.deepStrictEqual(applied, [SOURCE_ID]);
});

test('malformed transfer arrays fail with 400 before any user lookup or write', async () => {
  for (const overrides of [
    { transferred_from: undefined },
    { transferred_from: SOURCE_ID },
    { transferred_from: [SOURCE_ID, 7] },
    { transferred_to: undefined },
    { transferred_to: [OWNER_ID, null] },
  ]) {
    let lookups = 0;
    const { handler, writes } = harness({ fetcher: async input => {
      lookups += 1;
      return subscriptionsResponse(new URL(String(input)), []);
    } });
    const response = await post(handler, transferPayload(overrides), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 400);
    assert.deepStrictEqual(await responseBody(response), { error: 'invalid transfer users' });
    assert.strictEqual(lookups, 0);
    assert.deepStrictEqual(writes, []);
  }
});

test('transfers above the bounded UUID count fail before any lookup or write', async () => {
  let lookups = 0;
  const users = Array.from({ length: 21 }, (_, index) => `${index.toString(16).padStart(8, '0')}-1234-4234-8234-123456789abc`);
  const { handler, writes } = harness({ fetcher: async input => {
    lookups += 1;
    return subscriptionsResponse(new URL(String(input)), []);
  } });
  const response = await post(handler, transferPayload({ transferred_from: users, transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 400);
  assert.deepStrictEqual(await responseBody(response), { error: 'too many transfer users' });
  assert.strictEqual(lookups, 0);
  assert.deepStrictEqual(writes, []);
});

test('a sandbox TRANSFER is acknowledged without a lookup or write', async () => {
  let lookups = 0;
  const { handler, writes, allocations } = harness({ fetcher: async input => {
    lookups += 1;
    return subscriptionsResponse(new URL(String(input)), []);
  } });
  const response = await post(handler, transferPayload({ environment: 'SANDBOX' }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.deepStrictEqual(await responseBody(response), { status: 'ignored', reason: 'sandbox_event' });
  assert.strictEqual(lookups, 0);
  assert.strictEqual(allocations, 0);
  assert.deepStrictEqual(writes, []);
});

test('a TRANSFER with missing or unrecognized environment reconciles through production-only API state', async () => {
  for (const environment of [undefined, 'STAGING']) {
    const requests: URL[] = [];
    const { handler, writes } = harness({ fetcher: async input => {
      const url = new URL(String(input));
      requests.push(url);
      return subscriptionsResponse(url, [subscriptionRecord()]);
    } });
    const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [], environment }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 200);
    assert.strictEqual(requests.length, 1);
    assert.strictEqual(requests[0].searchParams.get('environment'), 'production');
    assert.strictEqual(writes[0].isActive, true);
  }
});

test('non-UUID transfer users are skipped and valid UUIDs are deduplicated across both lists', async () => {
  const nonUuidOnly = harness();
  const nonUuidResponse = await post(nonUuidOnly.handler, transferPayload({ transferred_from: ['$RCAnonymousID:abc'], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(nonUuidResponse.status, 200);
  assert.deepStrictEqual(await responseBody(nonUuidResponse), { status: 'ignored', reason: 'non_uuid_transfer_user' });
  assert.deepStrictEqual(nonUuidOnly.writes, []);

  const empty = harness();
  const emptyResponse = await post(empty.handler, transferPayload({ transferred_from: [], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.deepStrictEqual(await responseBody(emptyResponse), { status: 'ignored', reason: 'no_transfer_users' });

  const mixed = harness();
  const mixedResponse = await post(mixed.handler, transferPayload({ transferred_from: ['$RCAnonymousID:abc', SOURCE_ID], transferred_to: [SOURCE_ID.toUpperCase()] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(mixedResponse.status, 200);
  assert.deepStrictEqual(await responseBody(mixedResponse), { status: 'applied', reason: 'non_uuid_transfer_user' });
  assert.deepStrictEqual(mixed.writes.map(write => write.userId), [SOURCE_ID]);
});

test('missing RevenueCat credentials fail before any subscriber request or entitlement write', async () => {
  for (const options of [{ apiKey: '' }, { projectId: '' }]) {
    let lookups = 0;
    const { handler, writes } = harness({
      ...options,
      fetcher: async input => {
        lookups += 1;
        return subscriptionsResponse(new URL(String(input)), []);
      },
    });
    const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 503);
    assert.deepStrictEqual(await responseBody(response), { error: 'webhook unavailable' });
    assert.strictEqual(lookups, 0);
    assert.deepStrictEqual(writes, []);
  }
});

test('RevenueCat 401, 403, 429, and server failures cause retryable errors without writes or provider-body leakage', async () => {
  for (const status of [401, 403, 429, 500, 503]) {
    const { handler, writes } = harness({
      fetcher: async () => new Response('private provider body', { status }),
    });
    const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 503, String(status));
    const body = JSON.stringify(await responseBody(response));
    assert.strictEqual(body, JSON.stringify({ error: 'webhook unavailable' }), String(status));
    assert.doesNotMatch(body, /private provider body/);
    assert.deepStrictEqual(writes, [], String(status));
  }
});

test('a slow RevenueCat response body times out and aborts without writing', async () => {
  let signal: AbortSignal | undefined;
  const { handler, writes } = harness({
    fetcher: async (_input, init) => {
      signal = init?.signal as AbortSignal;
      return new Response(new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"object":"list","items":['));
          signal?.addEventListener('abort', () => controller.error(new Error('aborted')), { once: true });
        },
      }), { status: 200 });
    },
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 503);
  assert.strictEqual(signal?.aborted, true);
  assert.deepStrictEqual(writes, []);
});

test('RevenueCat response bodies are capped even when content-length is absent', async () => {
  const { handler, writes } = harness({
    fetcher: async () => new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(256 * 1024 + 1));
        controller.close();
      },
    }), { status: 200 }),
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 503);
  assert.deepStrictEqual(writes, []);
});

test('malformed RevenueCat JSON and response shapes fail closed instead of becoming empty snapshots', async () => {
  const url = `/v2/projects/test-project/customers/${SOURCE_ID}/subscriptions`;
  for (const body of [
    '{malformed',
    JSON.stringify({ object: 'list', items: null, next_page: null, url }),
    JSON.stringify({ object: 'list', items: [], next_page: null, url: '/wrong/path' }),
    JSON.stringify({ object: 'list', items: [subscriptionRecord({ environment: 'sandbox' })], next_page: null, url }),
    JSON.stringify({ object: 'list', items: [subscriptionRecord({ gives_access: false })], next_page: `https://untrusted.example${url}?starting_after=subscription-1`, url }),
  ]) {
    const { handler, writes } = harness({ fetcher: async () => new Response(body, { status: 200 }) });
    const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 503);
    assert.deepStrictEqual(writes, []);
  }
});

test('malformed active subscription dates do not revoke or grant entitlement state', async () => {
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({ current_period_ends_at: 'not-a-date' })]),
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 503);
  assert.deepStrictEqual(writes, []);
});

test('a customer-support cancellation with missing environment is rejected before reconciliation', async () => {
  let requests = 0;
  const { handler, writes, allocations } = harness({ fetcher: async input => {
    requests += 1;
    return subscriptionsResponse(new URL(String(input)), [subscriptionRecord({ customer_id: OWNER_ID })]);
  } });
  const response = await post(handler, eventPayload('CANCELLATION', {
    cancel_reason: 'CUSTOMER_SUPPORT',
    environment: undefined,
    expiration_at_ms: null,
  }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 400);
  assert.deepStrictEqual(await responseBody(response), { error: 'invalid environment' });
  assert.strictEqual(requests, 0);
  assert.strictEqual(allocations, 0);
  assert.deepStrictEqual(writes, []);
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

test('an empty production snapshot without next_page is accepted as inactive', async () => {
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [], undefined),
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, false);
});

test('an active production subscription with omitted embedded next_page stays active', async () => {
  const { handler, writes } = harness({
    fetcher: async input => {
      const url = new URL(String(input));
      return subscriptionsResponse(url, [subscriptionRecord({
        entitlements: {
          object: 'list',
          items: [entitlementRecord()],
          url: '/v2/projects/test-project/subscriptions/subscription-1/entitlements',
        },
      })]);
    },
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, true);
});

test('an omitted final next_page after a continued subscription page preserves active access', async () => {
  let requests = 0;
  const { handler, writes } = harness({
    fetcher: async input => {
      const url = new URL(String(input));
      requests += 1;
      return requests === 1
        ? subscriptionsResponse(url, [subscriptionRecord({ id: 'first-page-subscription', gives_access: false })], `${url.pathname}?starting_after=first-page-subscription`)
        : subscriptionsResponse(url, [subscriptionRecord({ id: 'final-page-subscription' })], undefined);
    },
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(requests, 2);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, true);
});

test('a numeric RevenueCat next_page fails closed without an entitlement write', async () => {
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [], 7),
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 503);
  assert.deepStrictEqual(writes, []);
});

test('mismatched or missing subscription customer IDs fail closed, even for inactive rows', async () => {
  for (const overrides of [
    { customer_id: OWNER_ID },
    { customer_id: OWNER_ID, original_customer_id: SOURCE_ID, gives_access: false },
    { customer_id: undefined, gives_access: false },
  ]) {
    const { handler, writes } = harness({
      fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord(overrides)]),
    });
    const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 503);
    assert.deepStrictEqual(writes, []);
  }
});

test('a target entitlement on a later embedded page is fetched from the fixed endpoint', async () => {
  const requests: Array<{ url: URL; authorization: string | null }> = [];
  const subscriptionId = 'subscription-with-paged-entitlements';
  const entitlementsPath = `/v2/projects/test-project/subscriptions/${subscriptionId}/entitlements`;
  const { handler, writes } = harness({
    fetcher: async (input, init) => {
      const url = new URL(String(input));
      requests.push({ url, authorization: new Headers(init?.headers).get('Authorization') });
      if (url.pathname.endsWith('/subscriptions')) {
        return subscriptionsResponse(url, [subscriptionRecord({
          id: subscriptionId,
          entitlements: {
            object: 'list',
            items: [entitlementRecord('other')],
            next_page: `${entitlementsPath}?status=active&starting_after=entitlement-other`,
            url: entitlementsPath,
          },
        })]);
      }
      return subscriptionsResponse(url, [entitlementRecord()], undefined);
    },
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(requests.length, 2);
  assert.deepStrictEqual(requests.map(({ authorization }) => authorization), [
    'Bearer test-revenuecat-key',
    'Bearer test-revenuecat-key',
  ]);
  assert.strictEqual(requests[1].url.origin, 'https://api.revenuecat.com');
  assert.strictEqual(requests[1].url.pathname, entitlementsPath);
  assert.strictEqual(requests[1].url.searchParams.get('status'), 'active');
  assert.strictEqual(requests[1].url.searchParams.get('starting_after'), 'entitlement-other');
  assert.strictEqual(requests[1].url.searchParams.has('api_key'), false);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, true);
});

test('malformed embedded entitlement cursors fail before another provider request or write', async () => {
  for (const nextPage of [
    'https://attacker.example/v2/projects/test-project/subscriptions/subscription-1/entitlements?starting_after=entitlement-1',
    '/v2/projects/test-project/subscriptions/another-subscription/entitlements?starting_after=entitlement-1',
  ]) {
    let requests = 0;
    const { handler, writes } = harness({
      fetcher: async input => {
        requests += 1;
        const url = new URL(String(input));
        return subscriptionsResponse(url, [subscriptionRecord({
          entitlements: {
            object: 'list',
            items: [entitlementRecord('other')],
            next_page: nextPage,
            url: '/v2/projects/test-project/subscriptions/subscription-1/entitlements',
          },
        })]);
      },
    });
    const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 503);
    assert.strictEqual(requests, 1);
    assert.deepStrictEqual(writes, []);
  }
});

test('the shared provider-request budget refuses truncated snapshots without writing inactive state', async () => {
  let requests = 0;
  const entitlementsPath = '/v2/projects/test-project/subscriptions/subscription-1/entitlements';
  const { handler, writes } = harness({
    fetcher: async input => {
      const url = new URL(String(input));
      requests += 1;
      if (requests === 1) {
        return subscriptionsResponse(url, [subscriptionRecord({
          entitlements: {
            object: 'list',
            items: [entitlementRecord('other')],
            next_page: `${entitlementsPath}?status=active&starting_after=other`,
            url: entitlementsPath,
          },
        })]);
      }
      const nextPage = requests === 7
        ? undefined
        : `${entitlementsPath}?status=active&starting_after=other-${requests}`;
      return subscriptionsResponse(url, [entitlementRecord(`other-${requests}`)], nextPage);
    },
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 503);
  assert.strictEqual(requests, 6);
  assert.deepStrictEqual(writes, []);
});

test('an inactive RevenueCat entitlement is non-granting rather than a malformed response', async () => {
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({
      entitlements: {
        object: 'list',
        items: [entitlementRecord('tempo_premium', 'inactive')],
        next_page: null,
        url: '/v2/projects/test-project/subscriptions/subscription-1/entitlements',
      },
    })]),
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, false);
});

test('an unknown RevenueCat entitlement state remains a provider failure', async () => {
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({
      entitlements: {
        object: 'list',
        items: [entitlementRecord('tempo_premium', 'deleted')],
        next_page: null,
        url: '/v2/projects/test-project/subscriptions/subscription-1/entitlements',
      },
    })]),
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 503);
  assert.deepStrictEqual(writes, []);
});

test('missing or non-string subscription stores fail closed without a write', async () => {
  for (const store of [undefined, null, 7]) {
    const { handler, writes } = harness({
      fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({ store })]),
    });
    const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 503);
    assert.deepStrictEqual(writes, []);
  }
});

test('promotional-only production subscriptions do not grant Tempo access', async () => {
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord({ store: 'promotional' })]),
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, false);
});

test('a promotional subscription does not extend a valid paid subscription expiry', async () => {
  const paidExpiry = BASE_NOW + 5 * 60_000;
  const { handler, writes } = harness({
    fetcher: async input => subscriptionsResponse(new URL(String(input)), [
      subscriptionRecord({ id: 'paid-subscription', current_period_ends_at: paidExpiry, ends_at: paidExpiry }),
      subscriptionRecord({ id: 'promotional-subscription', store: 'promotional', current_period_ends_at: BASE_NOW + 30 * 60_000, ends_at: BASE_NOW + 30 * 60_000 }),
    ]),
  });
  const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
  assert.strictEqual(response.status, 200);
  assert.strictEqual(writes.length, 1);
  assert.strictEqual(writes[0].isActive, true);
  assert.strictEqual(writes[0].expiresAt, new Date(paidExpiry).toISOString());
});

test('active provider access without a future finite expiry remains retryable and unwritten', async () => {
  for (const ends of [
    { current_period_ends_at: null, ends_at: null },
    { current_period_ends_at: BASE_NOW - 1, ends_at: BASE_NOW - 1 },
  ]) {
    const { handler, writes } = harness({
      fetcher: async input => subscriptionsResponse(new URL(String(input)), [subscriptionRecord(ends)]),
    });
    const response = await post(handler, transferPayload({ transferred_from: [SOURCE_ID], transferred_to: [] }), EXPECTED_AUTHORIZATION);
    assert.strictEqual(response.status, 503);
    assert.deepStrictEqual(writes, []);
  }
});
