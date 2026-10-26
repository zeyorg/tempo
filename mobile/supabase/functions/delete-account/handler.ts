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

type MappingRow = { analytics_id: string };
type QueryResult<T> = PromiseLike<{ data: T | null; error: unknown }>;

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

function jsonResponse(status: number, body: Record<string, string | boolean>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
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

    const url = env('SUPABASE_URL');
    const anonKey = env('SUPABASE_ANON_KEY');
    const serviceRoleKey = env('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !anonKey || !serviceRoleKey) {
      return jsonResponse(500, { error: 'Could not complete account deletion. Please try again.' });
    }

    try {
      const caller = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
      const { data: userData, error: userError } = await caller.auth.getUser();
      if (userError || !userData.user) return jsonResponse(401, { error: 'invalid session' });

      const body = await request.json().catch(() => null);
      const authorizationCode = body && typeof body === 'object'
        ? (body as { authorizationCode?: unknown }).authorizationCode
        : undefined;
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
        if (revocation.stage === 'config') return jsonResponse(revocation.status, revocation.body);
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
          if (!listed) {
            return jsonResponse(500, { error: 'Could not complete account deletion. Please try again.' });
          }
          pending = listed.filter(row => !submitted.has(row.analytics_id));
          if (pending.length === 0) break;
          listingPasses += 1;
          if (listingPasses > MAX_LISTING_PASSES) {
            console.error('[tempo] delete-account: mappings kept changing; keeping the Auth user');
            return jsonResponse(503, { error: 'Could not delete analytics data. Please try again.' });
          }
        }
        const batch = pending.slice(0, DELETE_BATCH_SIZE);
        pending = pending.slice(DELETE_BATCH_SIZE);

        const apiKey = env('POSTHOG_PERSONAL_API_KEY');
        const projectId = env('POSTHOG_PROJECT_ID');
        if (!apiKey || !projectId || !/^\d+$/.test(projectId)) {
          return jsonResponse(503, { error: 'Could not delete analytics data. Please try again.' });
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
            return jsonResponse(502, { error: 'Could not delete analytics data. Please try again.' });
          }
        } catch {
          return jsonResponse(502, { error: 'Could not delete analytics data. Please try again.' });
        }

        batch.forEach(row => submitted.add(row.analytics_id));
      }

      // Accounts with no mappings never reach the loop's revocation, so the Apple grant is revoked here.
      const finalRevokeFailure = await revokeAppleOnce();
      if (finalRevokeFailure) return finalRevokeFailure;
      const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
      if (deleteError) return jsonResponse(500, { error: 'Could not complete account deletion. Please try again.' });
      return jsonResponse(200, { ok: true });
    } catch {
      return jsonResponse(500, { error: 'Could not complete account deletion. Please try again.' });
    }
  };
}
