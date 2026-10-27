import { constantTimeEquals } from '../_shared/liveActivityGuards.ts';

export const REVENUECAT_ENTITLEMENT_ID = 'tempo_premium' as const;
const MAX_BODY_BYTES = 64 * 1024;
const MAX_EVENT_FUTURE_SKEW_MS = 5 * 60 * 1000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUPPORTED_EVENTS = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'UNCANCELLATION',
  'SUBSCRIPTION_EXTENDED',
  'REFUND_REVERSED',
  'CANCELLATION',
  'EXPIRATION',
  'BILLING_ISSUE',
  'TRANSFER',
]);
const CANCELLATION_REASONS = new Set([
  'UNSUBSCRIBE',
  'BILLING_ERROR',
  'DEVELOPER_INITIATED',
  'PRICE_INCREASE',
  'CUSTOMER_SUPPORT',
  'UNKNOWN',
]);
const EXPIRATION_REASONS = new Set([
  ...CANCELLATION_REASONS,
  'SUBSCRIPTION_PAUSED',
]);

export type RevenueCatEntitlementUpdate = {
  userId: string;
  entitlementId: typeof REVENUECAT_ENTITLEMENT_ID;
  isActive: boolean;
  expiresAt: string;
  eventTimestampMs: number;
  eventId: string;
};

type WebhookDependencies = {
  env: (name: string) => string | undefined;
  applyEntitlement: (update: RevenueCatEntitlementUpdate) => Promise<boolean>;
  now?: () => number;
};

type BodyReadResult =
  | { ok: true; text: string }
  | { ok: false; status: number; error: string };

type ParseResult =
  | { ok: true; updates: RevenueCatEntitlementUpdate[]; reason?: string }
  | { ok: false; status: number; error: string };

function jsonResponse(status: number, body: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(status === 405 ? { Allow: 'POST' } : {}),
    },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseTimestamp(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return null;
  return Number.isFinite(new Date(value).getTime()) ? value : null;
}

async function readBoundedBody(request: Request): Promise<BodyReadResult> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) return { ok: false, status: 400, error: 'invalid content length' };
    const declaredLength = Number(contentLength);
    if (!Number.isSafeInteger(declaredLength) || declaredLength > MAX_BODY_BYTES) {
      return { ok: false, status: 413, error: 'payload too large' };
    }
  }

  if (!request.body) return { ok: false, status: 400, error: 'invalid payload' };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, status: 413, error: 'payload too large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: 'invalid payload' };
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, status: 400, error: 'invalid payload' };
  }
}

function validateReason(event: Record<string, unknown>, key: 'cancel_reason' | 'expiration_reason'): boolean {
  if (event[key] === undefined) return true;
  if (typeof event[key] !== 'string') return false;
  return (key === 'cancel_reason' ? CANCELLATION_REASONS : EXPIRATION_REASONS).has(event[key] as string);
}

// Docs give TRANSFER no entitlement or expiry fields, so only the source side is written.
function parseTransfer(event: Record<string, unknown>, eventId: string, eventTimestampMs: number): ParseResult {
  const sources = event.transferred_from;
  if (!Array.isArray(sources) || !sources.every(id => typeof id === 'string')) {
    return { ok: false, status: 400, error: 'invalid transfer sources' };
  }
  const ids = sources as string[];
  // shortcut: TRANSFER grants no destination because its documented payload has no entitlement or expiry, upgrade when RevenueCat documents destination fields
  // shortcut: each source loses its whole tempo_premium, assuming a TRANSFER moves every product, upgrade when the payload lists the transferred products
  const updates: RevenueCatEntitlementUpdate[] = ids
    .filter(id => UUID_PATTERN.test(id))
    .map(id => ({
      userId: id.toLowerCase(),
      entitlementId: REVENUECAT_ENTITLEMENT_ID,
      isActive: false,
      expiresAt: new Date(eventTimestampMs).toISOString(),
      eventTimestampMs,
      eventId,
    }));
  const reason = updates.length < ids.length ? 'non_uuid_transfer_source' : ids.length === 0 ? 'no_transfer_sources' : undefined;
  return { ok: true, updates, reason };
}

function parseWebhook(body: unknown, nowMs: number): ParseResult {
  if (!isRecord(body) || !isRecord(body.event)) return { ok: false, status: 400, error: 'invalid payload' };
  if (body.api_version !== '1.0') return { ok: false, status: 422, error: 'unsupported api version' };

  const event = body.event;
  if (typeof event.type !== 'string' || event.type.length === 0) {
    return { ok: false, status: 400, error: 'invalid event type' };
  }
  if (typeof event.id !== 'string' || event.id.trim().length === 0 || event.id.length > 128) {
    return { ok: false, status: 400, error: 'invalid event id' };
  }
  const eventTimestampMs = parseTimestamp(event.event_timestamp_ms);
  if (eventTimestampMs === null || eventTimestampMs > nowMs + MAX_EVENT_FUTURE_SKEW_MS) {
    return { ok: false, status: 400, error: 'invalid event timestamp' };
  }
  // shortcut: non-renewing and lifetime purchases can have a null expiration_at_ms, so the table cannot model them; a CANCELLATION with a null expiry whose product maps to tempo_premium returns 400 and is retried by RevenueCat, which stops after 5 retries; upgrade if Tempo sells such a product
  // shortcut: SUBSCRIPTION_PAUSED and TEMPORARY_ENTITLEMENT_GRANT are ignored, so an EXPIRATION that follows a failed grant revokes the user's single tempo_premium row even when another product still grants access; SUBSCRIPTION_PAUSED is Google Play only and RevenueCat is configured for iOS only, so it is inert today; upgrade if those types must change access
  if (!SUPPORTED_EVENTS.has(event.type)) return { ok: true, updates: [], reason: 'unsupported_event' };
  // RevenueCat sends SANDBOX or PRODUCTION; a sandbox event must never reach the entitlement writer.
  // Unsupported events write nothing, so they are acknowledged before the environment check.
  if (event.environment === 'SANDBOX') return { ok: true, updates: [], reason: 'sandbox_event' };
  if (event.environment !== 'PRODUCTION') return { ok: false, status: 400, error: 'invalid environment' };
  if (event.type === 'TRANSFER') return parseTransfer(event, event.id, eventTimestampMs);

  if (!Object.prototype.hasOwnProperty.call(event, 'entitlement_ids')) {
    return { ok: false, status: 400, error: 'invalid entitlement ids' };
  }
  const entitlementIds = event.entitlement_ids;
  if (entitlementIds !== null && (!Array.isArray(entitlementIds) || !entitlementIds.every(id => typeof id === 'string'))) {
    return { ok: false, status: 400, error: 'invalid entitlement ids' };
  }
  // shortcut: null entitlement_ids (product mapping removed) are ignored, so access is not revoked, upgrade when product-mapping removals must revoke
  // shortcut: events for other entitlements are ignored, so an older tempo_premium row runs to its own expiry, upgrade when a product move must revoke it
  if (!Array.isArray(entitlementIds) || !entitlementIds.includes(REVENUECAT_ENTITLEMENT_ID)) {
    return { ok: true, updates: [], reason: 'not_tempo_entitlement' };
  }

  if (typeof event.app_user_id !== 'string' || !UUID_PATTERN.test(event.app_user_id)) {
    return { ok: false, status: 422, error: 'invalid app user id' };
  }
  if (!validateReason(event, 'cancel_reason') || !validateReason(event, 'expiration_reason')) {
    return { ok: false, status: 400, error: 'invalid event reason' };
  }
  // RevenueCat pairs this with BILLING_ISSUE; its grace expiry or EXPIRATION determines access.
  if (event.type === 'CANCELLATION' && event.cancel_reason === 'BILLING_ERROR') {
    return { ok: true, updates: [], reason: 'billing_error_cancellation' };
  }

  let expiresAtMs: number;
  if (event.type === 'BILLING_ISSUE') {
    if (!Object.prototype.hasOwnProperty.call(event, 'grace_period_expiration_at_ms')) {
      return { ok: false, status: 400, error: 'invalid grace period expiry' };
    }
    if (event.grace_period_expiration_at_ms === null) {
      return { ok: true, updates: [], reason: 'no_grace_period' };
    }
    const graceExpiry = parseTimestamp(event.grace_period_expiration_at_ms);
    if (graceExpiry === null) return { ok: false, status: 400, error: 'invalid grace period expiry' };
    expiresAtMs = graceExpiry;
  } else {
    const expiry = parseTimestamp(event.expiration_at_ms);
    if (expiry === null) return { ok: false, status: 400, error: 'invalid entitlement expiry' };
    expiresAtMs = expiry;
  }

  // A customer-support refund ends access at once, whatever its expiry.
  // shortcut: a refund can leave access valid and this still revokes it; upgrade to a GET /subscribers check before any code reads tempo_premium to grant access
  const endsNow = event.type === 'EXPIRATION' || (event.type === 'CANCELLATION' && event.cancel_reason === 'CUSTOMER_SUPPORT');
  return {
    ok: true,
    // shortcut: one row per user and entitlement, so overlapping sources cannot coexist, upgrade when a second concurrent source must be modeled
    updates: [{
      userId: event.app_user_id.toLowerCase(),
      entitlementId: REVENUECAT_ENTITLEMENT_ID,
      isActive: !endsNow && expiresAtMs > nowMs,
      expiresAt: new Date(expiresAtMs).toISOString(),
      eventTimestampMs,
      eventId: event.id,
    }],
  };
}

export function createRevenueCatWebhookHandler({ env, applyEntitlement, now = Date.now }: WebhookDependencies) {
  return async (request: Request): Promise<Response> => {
    const authorization = request.headers.get('Authorization') ?? '';
    const expectedAuthorization = env('REVENUECAT_WEBHOOK_AUTHORIZATION') ?? '';
    if (!authorization || !expectedAuthorization || !constantTimeEquals(authorization, expectedAuthorization)) {
      return jsonResponse(401, { error: 'unauthorized' });
    }
    if (request.method !== 'POST') return jsonResponse(405, { error: 'method not allowed' });

    const bodyText = await readBoundedBody(request);
    if (!bodyText.ok) return jsonResponse(bodyText.status, { error: bodyText.error });

    let body: unknown;
    try {
      body = JSON.parse(bodyText.text);
    } catch {
      return jsonResponse(400, { error: 'invalid payload' });
    }

    const nowMs = now();
    if (!Number.isSafeInteger(nowMs) || !Number.isFinite(new Date(nowMs).getTime())) {
      return jsonResponse(503, { error: 'webhook unavailable' });
    }
    const parsed = parseWebhook(body, nowMs);
    if (!parsed.ok) return jsonResponse(parsed.status, { error: parsed.error });
    if (parsed.updates.length === 0) return jsonResponse(200, { status: 'ignored', reason: parsed.reason ?? 'unsupported_event' });

    // shortcut: same-millisecond events are not applied (the RPC needs a strictly newer event_timestamp_ms), upgrade if RevenueCat ties must resolve by event id
    let applied = false;
    let failed = false;
    for (const update of parsed.updates) {
      // Every source is attempted, so a failing one cannot skip the revocations after it.
      try {
        applied = (await applyEntitlement(update)) || applied;
      } catch {
        failed = true;
      }
    }
    // shortcut: RevenueCat stops retrying after 5 retries (at 5, 10, 20, 40 and 80 minutes, 155 minutes in all), so a longer outage drops the event unless someone clicks Retry; upgrade to a durable queue if outages can outlast that window
    if (failed) {
      console.error('[tempo] revenuecat-webhook: entitlement write failed');
      return jsonResponse(503, { error: 'webhook unavailable' });
    }
    return jsonResponse(200, { status: applied ? 'applied' : 'stale', ...(parsed.reason ? { reason: parsed.reason } : {}) });
  };
}
