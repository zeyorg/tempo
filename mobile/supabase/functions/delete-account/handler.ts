import type { AppleRevocationResult } from '../_shared/appleSignInRevocation.ts';

const POSTHOG_API_HOST = 'https://eu.posthog.com';
const MAPPING_TABLE = 'posthog_identity_mappings';
const DELETE_BATCH_SIZE = 1000;
// Caps pages per listing (about 1,000,000 mapping rows at the batch size).
const MAX_LISTING_PAGES = 1000;
// Caps listing passes that find unsent IDs (the first listing included); past it, fail closed.
const MAX_LISTING_PASSES = 5;
// Bounds each PostHog request so a stalled call fails closed instead of hanging the deletion.
const DEFAULT_POSTHOG_TIMEOUT_MS = 15_000;
// The client-generated operation id is echoed so a delayed response cannot be
// applied to another attempt. It is an identifier, not a secret.
const OPERATION_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

type MappingRow = { analytics_id: string };
type QueryResult<T> = PromiseLike<{ data: T | null; error: unknown }>;

// `deleted` is authoritative proof the account is gone. `not_deleted` is
// authoritative proof it still exists. `unknown` means a destructive step may
// have happened and the caller must preserve local data for support.
export type DeleteAccountServerOutcome = 'deleted' | 'not_deleted' | 'unknown';

export type DeleteAccountUser = {
  id: string;
  identities?: ReadonlyArray<{ provider: string; identity_data?: Record<string, unknown> | null }> | null;
};

export type DeleteAccountClient = {
  auth: {
    getUser: () => PromiseLike<{ data: { user: DeleteAccountUser | null }; error: unknown }>;
    admin: { deleteUser: (userId: string) => PromiseLike<{ error: unknown }> };
  };
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        order: (column: string) => {
          range: (from: number, to: number) => QueryResult<MappingRow[]>;
        };
      };
    };
  };
};

export type DeleteAccountClientFactory = (
  url: string,
  key: string,
  options?: { global: { headers: Record<string, string> } },
) => DeleteAccountClient;

type HandlerDependencies = {
  env: (name: string) => string | undefined;
  createClient: DeleteAccountClientFactory;
  fetch: typeof fetch;
  revokeAppleSignIn: (user: DeleteAccountUser, authorizationCode: unknown) => Promise<AppleRevocationResult>;
  posthogTimeoutMs?: number;
};

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

// Every attributable reply carries the same outcome and operation id shape.
function outcomeResponse(
  status: number,
  operationId: string | null,
  outcome: DeleteAccountServerOutcome,
  code?: string,
): Response {
  return jsonResponse(status, {
    ...(outcome === 'deleted' ? { ok: true } : { ok: false }),
    outcome,
    ...(code ? { code } : {}),
    ...(operationId ? { operationId } : {}),
  });
}

function deletionResponseFailed(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return true;
  const result = payload as {
    persons_found?: unknown;
    persons_deleted?: unknown;
    persons_queued_for_deletion?: unknown;
    events_queued_for_deletion?: unknown;
    recordings_queued_for_deletion?: unknown;
    deletion_errors?: unknown;
  };
  const isCount = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0;
  if (!isCount(result.persons_found) || !isCount(result.persons_deleted) || !isCount(result.persons_queued_for_deletion)) return true;
  if (!Array.isArray(result.deletion_errors) || result.deletion_errors.length > 0) return true;
  if (result.persons_found !== result.persons_deleted + result.persons_queued_for_deletion) return true;
  // shortcut: with no person profile, unidentified events can remain in PostHog; upgrade if the owner rejects that residual (R2-Q61 item 4).
  if (result.persons_found === 0) return false;
  return result.events_queued_for_deletion !== true || result.recordings_queued_for_deletion !== true;
}

// Re-listed each pass. Inserts shift offset pages, so this pages until empty and keeps each ID once.
// Capped at MAX_LISTING_PAGES so a table that keeps filling cannot run forever; the caller fails closed.
async function listMappingRows(admin: DeleteAccountClient, userId: string): Promise<MappingRow[] | null> {
  const rows = new Map<string, MappingRow>();
  let offset = 0;
  for (let page = 1; page <= MAX_LISTING_PAGES; page += 1) {
    const { data, error } = await admin.from(MAPPING_TABLE)
      .select('analytics_id')
      .eq('user_id', userId)
      .order('analytics_id')
      .range(offset, offset + DELETE_BATCH_SIZE - 1);
    if (error || !data) {
      console.error('[tempo] delete-account: could not list analytics mappings');
      return null;
    }
    if (data.length === 0) return [...rows.values()];
    for (const row of data) rows.set(row.analytics_id, row);
    offset += data.length;
  }
  console.error('[tempo] delete-account: mapping listing did not finish');
  return null;
}

export function createDeleteAccountHandler({
  env,
  createClient,
  fetch: fetcher,
  revokeAppleSignIn,
  posthogTimeoutMs = DEFAULT_POSTHOG_TIMEOUT_MS,
}: HandlerDependencies) {
  return async (request: Request): Promise<Response> => {
    // POST-only. Checked first so other methods never reach the session, Apple, or PostHog code.
    if (request.method !== 'POST') return jsonResponse(405, { error: 'method not allowed' });
    const authHeader = request.headers.get('Authorization');
    if (!authHeader) return jsonResponse(401, { error: 'missing authorization' });

    // Parse only the operation id here. An unattributable response must never be
    // accepted as a confirmed outcome by the client.
    const body = await request.json().catch(() => null);
    const operationIdValue = body && typeof body === 'object'
      ? (body as { operationId?: unknown }).operationId
      : undefined;
    const operationId = typeof operationIdValue === 'string' && OPERATION_ID_PATTERN.test(operationIdValue)
      ? operationIdValue
      : null;
    if (!operationId) {
      return jsonResponse(400, { ok: false, outcome: 'not_deleted', code: 'invalid_operation' });
    }
    const authorizationCode = body && typeof body === 'object'
      ? (body as { authorizationCode?: unknown }).authorizationCode
      : undefined;

    const url = env('SUPABASE_URL');
    const anonKey = env('SUPABASE_ANON_KEY');
    const serviceRoleKey = env('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !anonKey || !serviceRoleKey) {
      return outcomeResponse(500, operationId, 'not_deleted', 'not_configured');
    }

    // True once the irreversible Auth deletion may have started. Only then can
    // an unexpected error be ambiguous about whether the account still exists.
    let deleteAttempted = false;
    try {
      const caller = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
      const { data: userData, error: userError } = await caller.auth.getUser();
      // A failed session check proves the token is not valid, not that the
      // account row still exists (it may have been deleted by an earlier
      // ambiguous attempt). Only the account's absence/presence can distinguish
      // deleted from not_deleted, so this is unknown.
      if (userError || !userData.user) return outcomeResponse(401, operationId, 'unknown');

      // The Apple code is one-shot. It is spent only after the first batch's PostHog settings check passes,
      // so a missing setting never uses it up. Accounts with no mappings revoke after the loop.
      const user = userData.user;
      let appleAttempted = false;
      const revokeAppleOnce = async (): Promise<Response | null> => {
        if (appleAttempted) return null;
        appleAttempted = true;
        const revocation = await revokeAppleSignIn(user, authorizationCode);
        if (revocation.ok) return null;
        // A broken Apple setup still blocks, so the fault is seen rather than skipped for every user.
        if (revocation.stage === 'config') {
          const code = typeof revocation.body.code === 'string' && revocation.body.code ? revocation.body.code : 'not_configured';
          return outcomeResponse(revocation.status, operationId, 'not_deleted', code);
        }
        // Cannot be revoked (no code, or Apple refused): delete anyway, as Apple's guidance allows (TEM-301).
        console.error('[tempo] delete-account: Apple revocation skipped at', revocation.stage);
        return null;
      };

      const admin = createClient(url, serviceRoleKey);
      const submitted = new Set<string>();
      let pending: MappingRow[] = [];
      let listingPasses = 0;
      while (true) {
        if (pending.length === 0) {
          const listed = await listMappingRows(admin, user.id);
          if (!listed) return outcomeResponse(500, operationId, 'not_deleted', 'mapping_list_failed');
          pending = listed.filter(row => !submitted.has(row.analytics_id));
          if (pending.length === 0) break;
          listingPasses += 1;
          if (listingPasses > MAX_LISTING_PASSES) {
            console.error('[tempo] delete-account: mappings kept changing; keeping the Auth user');
            return outcomeResponse(503, operationId, 'not_deleted', 'mapping_churn');
          }
        }
        const batch = pending.slice(0, DELETE_BATCH_SIZE);
        pending = pending.slice(DELETE_BATCH_SIZE);

        const apiKey = env('POSTHOG_PERSONAL_API_KEY');
        const projectId = env('POSTHOG_PROJECT_ID');
        if (!apiKey || !projectId || !/^\d+$/.test(projectId)) {
          return outcomeResponse(503, operationId, 'not_deleted', 'analytics_not_configured');
        }
        const loopRevokeFailure = await revokeAppleOnce();
        if (loopRevokeFailure) return loopRevokeFailure;

        let response: Response;
        try {
          response = await fetcher(`${POSTHOG_API_HOST}/api/projects/${projectId}/persons/bulk_delete`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(posthogTimeoutMs),
            body: JSON.stringify({
              distinct_ids: batch.map(row => row.analytics_id),
              delete_events: true,
              delete_recordings: true,
            }),
          });
          if (!response.ok || deletionResponseFailed(await response.json())) {
            return outcomeResponse(502, operationId, 'not_deleted', 'analytics_delete_failed');
          }
        } catch {
          return outcomeResponse(502, operationId, 'not_deleted', 'analytics_delete_failed');
        }

        batch.forEach(row => submitted.add(row.analytics_id));
      }

      // Accounts with no mappings never reach the loop's revocation, so the Apple grant is revoked here.
      const finalRevokeFailure = await revokeAppleOnce();
      if (finalRevokeFailure) return finalRevokeFailure;
      deleteAttempted = true;
      const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
      // A returned error does not prove no side effect happened (the request may
      // have been processed before the reply failed), so this is ambiguous.
      if (deleteError) return outcomeResponse(500, operationId, 'unknown');
      return outcomeResponse(200, operationId, 'deleted');
    } catch {
      // The catch can run before any destructive step (confirmed negative) or
      // after the Auth deletion started (ambiguous). Never guess.
      return deleteAttempted
        ? outcomeResponse(500, operationId, 'unknown')
        : outcomeResponse(500, operationId, 'not_deleted', 'unexpected');
    }
  };
}
