type JsonRecord = Record<string, unknown>;

export type ProductionSubscriptionSnapshot = {
  isActive: boolean;
  expiresAtMs: number | null;
};

type SnapshotOptions = {
  apiKey: string;
  projectId: string;
  customerId: string;
  entitlementLookupKey: string;
  requestStartedAtMs: number;
  fetcher?: typeof fetch;
};

const API_ORIGIN = 'https://api.revenuecat.com';
const RESPONSE_LIMIT_BYTES = 256 * 1024;
const REQUEST_TIMEOUT_MS = 5_000;
const PAGE_LIMIT = 100;
const MAX_SUBSCRIPTION_PAGES = 3;
const MAX_PROVIDER_REQUESTS = 6;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEpochMs(value: unknown): value is number {
  return typeof value === 'number'
    && Number.isSafeInteger(value)
    && value >= 0
    && Number.isFinite(new Date(value).getTime());
}

function fail(): never {
  throw new Error('RevenueCat subscription lookup failed');
}

async function readBoundedJson(response: Response): Promise<unknown> {
  const contentLength = response.headers.get('content-length');
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength) || Number(contentLength) > RESPONSE_LIMIT_BYTES) {
      await response.body?.cancel().catch(() => undefined);
      return fail();
    }
  }

  if (!response.body) return fail();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > RESPONSE_LIMIT_BYTES) {
        await reader.cancel().catch(() => undefined);
        return fail();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  } catch {
    return fail();
  }
}

async function getJson(url: URL, apiKey: string, fetcher: typeof fetch): Promise<unknown> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('RevenueCat request timed out'));
    }, REQUEST_TIMEOUT_MS);
  });
  const request = (async () => {
    const response = await fetcher(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      redirect: 'error',
      signal: controller.signal,
    });
    if (response.status !== 200) {
      await response.body?.cancel().catch(() => undefined);
      return fail();
    }
    return await readBoundedJson(response);
  })();

  try {
    return await Promise.race([request, timedOut]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

type ListPage = { items: unknown[]; nextPage: string | null };

function readListPage(value: unknown, expectedPath: string): ListPage {
  if (!isRecord(value)
    || value.object !== 'list'
    || !Array.isArray(value.items)
    || value.url !== expectedPath) {
    return fail();
  }
  const nextPage = Object.prototype.hasOwnProperty.call(value, 'next_page') ? value.next_page : null;
  if (nextPage !== null && typeof nextPage !== 'string') return fail();
  if (value.items.length > PAGE_LIMIT) return fail();
  if (nextPage !== null && value.items.length === 0) return fail();
  return { items: value.items, nextPage };
}

type RequestBudget = { used: number };

async function getListPage(
  url: URL,
  expectedPath: string,
  apiKey: string,
  fetcher: typeof fetch,
  budget: RequestBudget,
): Promise<ListPage> {
  if (budget.used >= MAX_PROVIDER_REQUESTS) return fail();
  budget.used += 1;
  return readListPage(await getJson(url, apiKey, fetcher), expectedPath);
}

type PageCursor = { startingAfter: string; limit?: string; status?: string };

function readCursor(nextPage: string, expectedPath: string, queryKeys: string[]): PageCursor {
  let url: URL;
  try {
    url = new URL(nextPage, API_ORIGIN);
  } catch {
    return fail();
  }
  if (url.origin !== API_ORIGIN || url.pathname !== expectedPath || url.hash || url.username || url.password) return fail();

  const allowed = new Set(queryKeys);
  const seen = new Set<string>();
  for (const [key, value] of url.searchParams) {
    if (!allowed.has(key) || seen.has(key)) return fail();
    seen.add(key);
    if ((key === 'environment' && value !== 'production')
      || (key === 'status' && value !== 'active')
      || (key === 'limit' && (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > PAGE_LIMIT))) {
      return fail();
    }
  }
  const cursor = url.searchParams.get('starting_after');
  if (!cursor || cursor.length > 255) return fail();
  return {
    startingAfter: cursor,
    ...(url.searchParams.has('limit') ? { limit: url.searchParams.get('limit')! } : {}),
    ...(url.searchParams.has('status') ? { status: url.searchParams.get('status')! } : {}),
  };
}

function subscriptionPageUrl(projectId: string, customerId: string, cursor?: string): URL {
  const path = `/v2/projects/${encodeURIComponent(projectId)}/customers/${encodeURIComponent(customerId)}/subscriptions`;
  const url = new URL(path, API_ORIGIN);
  url.searchParams.set('environment', 'production');
  url.searchParams.set('limit', String(PAGE_LIMIT));
  if (cursor) url.searchParams.set('starting_after', cursor);
  return url;
}

function entitlementPageUrl(projectId: string, subscriptionId: string, cursor?: PageCursor): URL {
  const path = `/v2/projects/${encodeURIComponent(projectId)}/subscriptions/${encodeURIComponent(subscriptionId)}/entitlements`;
  const url = new URL(path, API_ORIGIN);
  url.searchParams.set('limit', cursor?.limit ?? String(PAGE_LIMIT));
  if (cursor?.status) url.searchParams.set('status', cursor.status);
  if (cursor) url.searchParams.set('starting_after', cursor.startingAfter);
  return url;
}

function isNullableEpochMs(value: unknown): value is number | null {
  return value === null || isEpochMs(value);
}

async function hasCurrentEntitlement(
  subscription: unknown,
  projectId: string,
  customerId: string,
  entitlementLookupKey: string,
  apiKey: string,
  fetcher: typeof fetch,
  budget: RequestBudget,
): Promise<{ isActive: boolean; expiresAtMs: number | null }> {
  if (!isRecord(subscription)
    || subscription.object !== 'subscription'
    || typeof subscription.id !== 'string'
    || subscription.id.length === 0
    || subscription.id.length > 255
    || subscription.customer_id !== customerId
    || subscription.environment !== 'production'
    || typeof subscription.store !== 'string'
    || subscription.store.length === 0
    || typeof subscription.gives_access !== 'boolean'
    || !isNullableEpochMs(subscription.current_period_ends_at)
    || !isNullableEpochMs(subscription.ends_at)) {
    return fail();
  }

  const entitlementPath = `/v2/projects/${encodeURIComponent(projectId)}/subscriptions/${encodeURIComponent(subscription.id)}/entitlements`;
  let entitlements = readListPage(subscription.entitlements, entitlementPath);
  let entitlementCursor: PageCursor | undefined;
  let matchingActiveEntitlement = false;
  while (true) {
    for (const entitlement of entitlements.items) {
      if (!isRecord(entitlement)
        || entitlement.object !== 'entitlement'
        || typeof entitlement.id !== 'string'
        || entitlement.id.length === 0
        || typeof entitlement.lookup_key !== 'string'
        || entitlement.lookup_key.length === 0
        || (entitlement.state !== 'active' && entitlement.state !== 'inactive')) {
        return fail();
      }
      if (entitlement.lookup_key === entitlementLookupKey && entitlement.state === 'active') {
        matchingActiveEntitlement = true;
      }
    }
    if (entitlements.nextPage === null) break;
    entitlementCursor = readCursor(entitlements.nextPage, entitlementPath, ['starting_after', 'limit', 'status']);
    entitlements = await getListPage(
      entitlementPageUrl(projectId, subscription.id, entitlementCursor),
      entitlementPath,
      apiKey,
      fetcher,
      budget,
    );
  }

  if (!matchingActiveEntitlement || !subscription.gives_access || subscription.store === 'promotional') {
    return { isActive: false, expiresAtMs: null };
  }

  const expiries = [subscription.current_period_ends_at, subscription.ends_at]
    .filter(isEpochMs);
  const expiresAtMs = expiries.length > 0 ? Math.max(...expiries) : null;
  if (expiresAtMs === null || expiresAtMs <= 0) return fail();
  return { isActive: true, expiresAtMs };
}

export async function readProductionSubscriptionSnapshot({
  apiKey,
  projectId,
  customerId,
  entitlementLookupKey,
  requestStartedAtMs,
  fetcher = fetch,
}: SnapshotOptions): Promise<ProductionSubscriptionSnapshot> {
  if (!apiKey || !projectId || projectId.length > 255 || !customerId || !entitlementLookupKey
    || !isEpochMs(requestStartedAtMs)) {
    return fail();
  }

  const collectionPath = `/v2/projects/${encodeURIComponent(projectId)}/customers/${encodeURIComponent(customerId)}/subscriptions`;
  const budget: RequestBudget = { used: 0 };
  let cursor: string | undefined;
  let latestActiveExpiry: number | null = null;
  for (let pageNumber = 0; pageNumber < MAX_SUBSCRIPTION_PAGES; pageNumber += 1) {
    const page = await getListPage(subscriptionPageUrl(projectId, customerId, cursor), collectionPath, apiKey, fetcher, budget);
    const nextCursor = page.nextPage === null
      ? undefined
      : readCursor(page.nextPage, collectionPath, ['starting_after', 'limit', 'environment']);
    for (const item of page.items) {
      const current = await hasCurrentEntitlement(
        item,
        projectId,
        customerId,
        entitlementLookupKey,
        apiKey,
        fetcher,
        budget,
      );
      if (current.isActive) {
        if (current.expiresAtMs === null || current.expiresAtMs <= requestStartedAtMs) return fail();
        latestActiveExpiry = Math.max(latestActiveExpiry ?? 0, current.expiresAtMs);
      }
    }
    if (page.nextPage === null) {
      return { isActive: latestActiveExpiry !== null, expiresAtMs: latestActiveExpiry };
    }
    cursor = nextCursor?.startingAfter;
  }
  return fail();
}
