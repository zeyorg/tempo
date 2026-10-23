const POSTHOG_API_HOST = 'https://eu.posthog.com';
const MAPPING_TABLE = 'posthog_identity_mappings';
const DELETE_BATCH_SIZE = 1000;

type MappingRow = { analytics_id: string };
type QueryResult<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type DeleteAccountClient = {
  auth: {
    getUser: () => PromiseLike<{ data: { user: { id: string } | null }; error: unknown }>;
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
  // Unidentified events may exist without a person profile.
  return result.events_queued_for_deletion !== true || result.recordings_queued_for_deletion !== true;
}

export function createDeleteAccountHandler({ env, createClient, fetch: fetcher }: HandlerDependencies) {
  return async (request: Request): Promise<Response> => {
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

      const admin = createClient(url, serviceRoleKey);
      let offset = 0;
      while (true) {
        const { data, error } = await admin.from(MAPPING_TABLE)
          .select('analytics_id')
          .eq('user_id', userData.user.id)
          .order('analytics_id')
          .range(offset, offset + DELETE_BATCH_SIZE - 1);
        if (error || !data) {
          return jsonResponse(500, { error: 'Could not complete account deletion. Please try again.' });
        }
        if (data.length === 0) break;

        const apiKey = env('POSTHOG_PERSONAL_API_KEY');
        const projectId = env('POSTHOG_PROJECT_ID');
        if (!apiKey || !projectId || !/^\d+$/.test(projectId)) {
          return jsonResponse(503, { error: 'Could not delete analytics data. Please try again.' });
        }

        let response: Response;
        try {
          response = await fetcher(`${POSTHOG_API_HOST}/api/projects/${projectId}/persons/bulk_delete`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              distinct_ids: data.map(row => row.analytics_id),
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

        if (data.length < DELETE_BATCH_SIZE) break;
        offset += DELETE_BATCH_SIZE;
      }

      const { error: deleteError } = await admin.auth.admin.deleteUser(userData.user.id);
      if (deleteError) return jsonResponse(500, { error: 'Could not complete account deletion. Please try again.' });
      return jsonResponse(200, { ok: true });
    } catch {
      return jsonResponse(500, { error: 'Could not complete account deletion. Please try again.' });
    }
  };
}
