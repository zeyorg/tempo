// Purges unverified email sign-ups 30 days after sign-up (TEM-286). Plain TypeScript with no
// Deno or npm imports, so the Node test runner loads it; index.ts wires the real Supabase client.

import { constantTimeEquals, isAuthorizedSchedulerRequest, SCHEDULER_SECRET_HEADER } from '../_shared/liveActivityGuards.ts';

export const PURGE_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
// Accounts deleted per run. Each run lists again from page 1, so later runs pick up the rest.
const PURGE_BATCH_SIZE = 100;
const PAGE_SIZE = 100;
// shortcut: scans at most 100 pages (10,000 users) per run, so older candidates could go unreached once the user base passes that; upgrade to a filtered query then.
const MAX_LIST_PAGES = 100;

export type PurgeUser = {
  id: string;
  created_at: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  is_anonymous?: boolean | null;
  identities?: ReadonlyArray<{ provider: string; created_at?: string }> | null;
};

/** An unverified email sign-up with no other sign-in method, created more than 30 days before nowMs. */
export function isPurgeCandidate(user: PurgeUser, nowMs: number): boolean {
  if (user.is_anonymous === true || !user.email) return false;
  // GoTrue omits unset fields, so only a truthy value counts as verified.
  if (user.email_confirmed_at || user.confirmed_at) return false;
  // Missing identities keep the account: only a full row can prove the email is the sole sign-in method.
  const identities = user.identities;
  if (!identities || identities.length !== 1 || identities[0].provider !== 'email' || !identities[0].created_at) return false;
  return Date.parse(identities[0].created_at) < nowMs - PURGE_AFTER_MS;
}

// Necessary conditions from the list row alone. Its identities can be null, so the full check runs by ID.
function isListCandidate(user: PurgeUser, nowMs: number): boolean {
  if (user.is_anonymous === true || !user.email) return false;
  if (user.email_confirmed_at || user.confirmed_at) return false;
  return Date.parse(user.created_at) < nowMs - PURGE_AFTER_MS;
}

export type PurgeClient = {
  auth: {
    admin: {
      listUsers: (params: { page: number; perPage: number }) => PromiseLike<{ data: { users: PurgeUser[] }; error: unknown }>;
      getUserById: (id: string) => PromiseLike<{ data: { user: PurgeUser | null }; error: unknown }>;
      deleteUser: (id: string) => PromiseLike<{ error: unknown }>;
    };
  };
};

export type PurgeClientFactory = (url: string, key: string) => PurgeClient;

type PurgeDependencies = {
  env: (name: string) => string | undefined;
  createClient: PurgeClientFactory;
  now?: () => number;
};

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

// The service-role key as a bearer token, or the scheduler secret. Both compare in constant time and fail closed when unset.
function isAuthorized(request: Request, env: (name: string) => string | undefined): boolean {
  const authorization = request.headers.get('Authorization') ?? '';
  const bearer = authorization.startsWith('Bearer ') ? authorization.slice('Bearer '.length) : '';
  const serviceRoleKey = env('SUPABASE_SERVICE_ROLE_KEY');
  if (bearer !== '' && serviceRoleKey && constantTimeEquals(bearer, serviceRoleKey)) return true;
  return isAuthorizedSchedulerRequest(request.headers.get(SCHEDULER_SECRET_HEADER), env('PURGE_UNVERIFIED_SCHEDULER_SECRET'));
}

type Outcome = 'deleted' | 'failed' | 'skipped';

// The list can omit identities and email_confirmed_at, so each prefiltered row is checked by ID here.
// A row deleted or unreadable since the listing is not a candidate.
async function isCandidateById(admin: PurgeClient, userId: string, nowMs: number): Promise<boolean> {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  return !error && !!data.user && isPurgeCandidate(data.user, nowMs);
}

// Pages the read-only listing until it holds a full batch or runs out. Nothing is deleted while paging, so offsets stay stable.
async function findBatch(admin: PurgeClient, nowMs: number): Promise<{ scanned: number; batch: PurgeUser[] }> {
  const found = new Map<string, PurgeUser>();
  let scanned = 0;
  for (let page = 1; page <= MAX_LIST_PAGES && found.size < PURGE_BATCH_SIZE; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PAGE_SIZE });
    if (error) throw new Error('listing failed');
    scanned += data.users.length;
    for (const user of data.users) {
      if (found.size < PURGE_BATCH_SIZE && isListCandidate(user, nowMs) && (await isCandidateById(admin, user.id, nowMs))) {
        found.set(user.id, user);
      }
    }
    if (data.users.length < PAGE_SIZE) break;
  }
  return { scanned, batch: [...found.values()] };
}

// Re-reads each user right before deleting, so one who verified after the listing is kept.
// shortcut: a user whose delete keeps failing takes a batch slot on every run; upgrade to a failure cursor if failed stays high.
async function purgeOne(admin: PurgeClient, userId: string, nowMs: number): Promise<Outcome> {
  try {
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error || !data.user) return 'failed';
    if (!isPurgeCandidate(data.user, nowMs)) return 'skipped';
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    return deleteError ? 'failed' : 'deleted';
  } catch {
    return 'failed';
  }
}

export function createPurgeHandler({ env, createClient, now = Date.now }: PurgeDependencies) {
  return async (request: Request): Promise<Response> => {
    // Checked first, so an unauthenticated caller learns nothing about the method either.
    if (!isAuthorized(request, env)) return jsonResponse(401, { error: 'unauthorized' });
    if (request.method !== 'POST') return jsonResponse(405, { error: 'method not allowed' });
    const url = env('SUPABASE_URL');
    const serviceRoleKey = env('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !serviceRoleKey) return jsonResponse(500, { error: 'purge is not configured' });
    // Dry run unless the body sets live to exactly true. A body that does not parse is a dry run.
    const body = (await request.json().catch(() => null)) as { live?: unknown } | null;
    const dryRun = body?.live !== true;
    try {
      const admin = createClient(url, serviceRoleKey);
      const nowMs = now();
      const { scanned, batch } = await findBatch(admin, nowMs);
      const summary = { dryRun, scanned, candidates: batch.length, deleted: 0, failed: 0, skipped: 0 };
      if (!dryRun) {
        for (const user of batch) summary[await purgeOne(admin, user.id, nowMs)] += 1;
      }
      // Counts only: never emails, user IDs, or tokens.
      console.log('[tempo] purge-unverified-accounts', JSON.stringify(summary));
      return jsonResponse(200, summary);
    } catch {
      console.error('[tempo] purge-unverified-accounts: run failed');
      return jsonResponse(500, { error: 'purge failed' });
    }
  };
}
