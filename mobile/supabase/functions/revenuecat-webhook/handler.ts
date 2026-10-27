import { constantTimeEquals } from '../_shared/liveActivityGuards.ts';
import { readProductionSubscriptionSnapshot } from './snapshot.ts';

export const REVENUECAT_ENTITLEMENT_ID = 'tempo_premium' as const;
const MAX_BODY_BYTES = 64 * 1024;
const MAX_EVENT_FUTURE_SKEW_MS = 5 * 60 * 1000;
const MAX_TRANSFER_IDS_PER_SIDE = 100;
const MAX_RECONCILIATION_USERS = 20;
const MAX_RECONCILIATION_CONCURRENCY = 10;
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
  snapshotOrder: number;
  eventId: string;
};

type WebhookDependencies = {
  env: (name: string) => string | undefined;
  reserveSnapshotOrder: () => Promise<unknown>;
  applyEntitlement: (update: RevenueCatEntitlementUpdate) => Promise<boolean>;
  fetcher?: typeof fetch;
  now?: () => number;
};

type BodyReadResult =
  | { ok: true; text: string }
  | { ok: false; status: number; error: string };

type ParseResult =
  | { ok: true; reconciliationUserIds: string[]; eventTimestampMs: number; eventId: string; reason?: string }
  | { ok: false; status: number; error: string };

type TransferResult =
  | { ok: true; reconciliationUserIds: string[]; reason?: string }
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

function parseTransfer(event: Record<string, unknown>): TransferResult {
  const sources = event.transferred_from;
  const destinations = event.transferred_to;
  if (!Array.isArray(sources) || !sources.every(id => typeof id === 'string')
    || !Array.isArray(destinations) || !destinations.every(id => typeof id === 'string')) {
    return { ok: false, status: 400, error: 'invalid transfer users' };
  }
  if (sources.length > MAX_TRANSFER_IDS_PER_SIDE || destinations.length > MAX_TRANSFER_IDS_PER_SIDE) {
    return { ok: false, status: 400, error: 'invalid transfer users' };
  }

  const userIds = new Set<string>();
  let skippedNonUuid = false;
  for (const id of [...sources, ...destinations] as string[]) {
    if (UUID_PATTERN.test(id)) userIds.add(id.toLowerCase());
    else skippedNonUuid = true;
  }
  if (userIds.size > MAX_RECONCILIATION_USERS) {
    return { ok: false, status: 400, error: 'too many transfer users' };
  }
  if (userIds.size === 0) {
    return { ok: true, reconciliationUserIds: [], reason: skippedNonUuid ? 'non_uuid_transfer_user' : 'no_transfer_users' };
  }
  return {
    ok: true,
    reconciliationUserIds: [...userIds],
    ...(skippedNonUuid ? { reason: 'non_uuid_transfer_user' } : {}),
  };
}

function parseWebhook(body: unknown, nowMs: number): ParseResult {
  if (!isRecord(body) || !isRecord(body.event)) return { ok: false, status: 400, error: 'invalid payload' };
  if (body.api_version !== '1.0') return { ok: false, status: 422, error: 'unsupported api version' };

  const event = body.event;
  if (typeof event.type !== 'string' || event.type.length === 0) {
    return { ok: false, status: 400, error: 'invalid event type' };
  }
  const eventType = event.type;
  const eventId = event.id;
  if (typeof eventId !== 'string' || eventId.trim().length === 0 || eventId.length > 128) {
    return { ok: false, status: 400, error: 'invalid event id' };
  }
  const eventTimestampMs = parseTimestamp(event.event_timestamp_ms);
  if (eventTimestampMs === null || eventTimestampMs > nowMs + MAX_EVENT_FUTURE_SKEW_MS) {
    return { ok: false, status: 400, error: 'invalid event timestamp' };
  }
  if (!SUPPORTED_EVENTS.has(eventType)) {
    return { ok: true, reconciliationUserIds: [], eventTimestampMs, eventId, reason: 'unsupported_event' };
  }
  if (eventType === 'TRANSFER') {
    const transfer = parseTransfer(event);
    if (!transfer.ok) return transfer;
    if (event.environment !== undefined && event.environment !== null && typeof event.environment !== 'string') {
      return { ok: false, status: 400, error: 'invalid environment' };
    }
    if (event.environment === 'SANDBOX') {
      return { ok: true, reconciliationUserIds: [], eventTimestampMs, eventId, reason: 'sandbox_event' };
    }
    return { ...transfer, eventTimestampMs, eventId };
  }
  // Sandbox events never reconcile against or write production entitlement state.
  if (event.environment === 'SANDBOX') {
    return { ok: true, reconciliationUserIds: [], eventTimestampMs, eventId, reason: 'sandbox_event' };
  }
  if (event.environment !== 'PRODUCTION') {
    return { ok: false, status: 400, error: 'invalid environment' };
  }

  if (typeof event.app_user_id !== 'string' || !UUID_PATTERN.test(event.app_user_id)) {
    return { ok: false, status: 422, error: 'invalid app user id' };
  }
  if (!validateReason(event, 'cancel_reason') || !validateReason(event, 'expiration_reason')) {
    return { ok: false, status: 400, error: 'invalid event reason' };
  }
  if (eventType === 'CANCELLATION' && event.cancel_reason === 'BILLING_ERROR') {
    return { ok: true, reconciliationUserIds: [], eventTimestampMs, eventId, reason: 'billing_error_cancellation' };
  }
  return {
    ok: true,
    reconciliationUserIds: [event.app_user_id.toLowerCase()],
    eventTimestampMs,
    eventId,
  };
}

export function createRevenueCatWebhookHandler({ env, reserveSnapshotOrder, applyEntitlement, fetcher = fetch, now = Date.now }: WebhookDependencies) {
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
    const reconciliationUserIds = parsed.reconciliationUserIds;
    if (reconciliationUserIds.length === 0) {
      return jsonResponse(200, { status: 'ignored', reason: parsed.reason ?? 'unsupported_event' });
    }

    let applied = false;
    let failed = false;
    let nextUserIndex = 0;
    const reconcileNextUser = async () => {
      while (nextUserIndex < reconciliationUserIds.length) {
        const userId = reconciliationUserIds[nextUserIndex++];
        try {
          const snapshotOrder = await reserveSnapshotOrder();
          if (typeof snapshotOrder !== 'number' || !Number.isSafeInteger(snapshotOrder) || snapshotOrder <= 0) {
            throw new Error('Invalid reconciliation order');
          }
          const requestStartedAtMs = now();
          if (!Number.isSafeInteger(requestStartedAtMs) || !Number.isFinite(new Date(requestStartedAtMs).getTime())) {
            throw new Error('Invalid reconciliation time');
          }
          const snapshot = await readProductionSubscriptionSnapshot({
            apiKey: env('REVENUECAT_SECRET_API_KEY') ?? '',
            projectId: env('REVENUECAT_PROJECT_ID') ?? '',
            customerId: userId,
            entitlementLookupKey: REVENUECAT_ENTITLEMENT_ID,
            requestStartedAtMs,
            fetcher,
          });
          if (snapshot.isActive && (snapshot.expiresAtMs === null
            || !Number.isSafeInteger(snapshot.expiresAtMs)
            || !Number.isFinite(new Date(snapshot.expiresAtMs).getTime())
            || snapshot.expiresAtMs <= requestStartedAtMs)) {
            throw new Error('Missing subscription expiry');
          }
          // Inactive snapshots have no provider expiry; use event time rather than inventing an observation time.
          const expiresAtMs = snapshot.expiresAtMs ?? parsed.eventTimestampMs;
          applied = (await applyEntitlement({
            userId,
            entitlementId: REVENUECAT_ENTITLEMENT_ID,
            isActive: snapshot.isActive,
            expiresAt: new Date(expiresAtMs).toISOString(),
            eventTimestampMs: parsed.eventTimestampMs,
            snapshotOrder,
            eventId: parsed.eventId,
          })) || applied;
        } catch {
          failed = true;
        }
      }
    };
    await Promise.all(Array.from(
      { length: Math.min(MAX_RECONCILIATION_CONCURRENCY, reconciliationUserIds.length) },
      reconcileNextUser,
    ));

    // shortcut: RevenueCat stops retrying after 5 retries (at 5, 10, 20, 40 and 80 minutes, 155 minutes in all), so a longer outage drops the event unless someone clicks Retry; upgrade to a durable queue if outages can outlast that window
    if (failed) {
      console.error('[tempo] revenuecat-webhook: entitlement reconciliation failed');
      return jsonResponse(503, { error: 'webhook unavailable' });
    }
    return jsonResponse(200, { status: applied ? 'applied' : 'stale', ...(parsed.reason ? { reason: parsed.reason } : {}) });
  };
}
