import { supabase, isSupabaseConfigured } from './client';
import { getSyncUserId } from './sync';
import { getDeviceId } from '../storage/deviceId';
import { endLiveActivity } from '../modules/liveActivity';
import { getLiveActivityReleaseKeyHash } from './liveActivityRelease';

/** The sign-out preflight never reached the server (PostgREST reports status 0 for a failed fetch). */
export class LiveActivityPushOfflineError extends Error {
  constructor() {
    super('Live Activity deactivation could not reach the server.');
    this.name = 'LiveActivityPushOfflineError';
  }
}

/** Sandbox vs production APNs host depends on which provisioning profile the
 *  binary was signed with -- Development profiles get aps-environment:
 *  development (sandbox); Ad Hoc, Enterprise, and App Store profiles all get
 *  aps-environment: production. Every profile in this project's eas.json
 *  uses "internal" (Ad Hoc) or App Store distribution -- confirmed directly
 *  from an actual EAS build log ("Ad Hoc Configuration" on both targets for
 *  the "development" profile) -- so there is no build this project's EAS
 *  pipeline produces that is ever sandbox. A true Development-profile build
 *  only happens via a local Xcode-signed run (`expo run:ios`), not EAS.
 *  ponytail: hardcoded production; add real sandbox detection only if a
 *  local Xcode-run build path is added for push testing. */
function apnsEnvironment(): 'sandbox' | 'production' {
  return 'production';
}

// Per-activity order: an upsert and a cancel for one activity must land in call order, or a stale target_at can outlive a pause.
const liveActivityPushQueues = new Map<string, Promise<void>>();
const LIVE_ACTIVITY_PUSH_MUTATION_TIMEOUT_MS = 10_000;

async function runLiveActivityPushMutationWithDeadline(mutation: (signal: AbortSignal, markRequestStarted: () => void) => Promise<void>): Promise<void> {
  const controller = new AbortController();
  let requestStarted = false;
  const timeout = setTimeout(() => {
    console.warn('[tempo] live activity push mutation timed out.');
    if (!requestStarted) controller.abort();
  }, LIVE_ACTIVITY_PUSH_MUTATION_TIMEOUT_MS);
  try {
    await mutation(controller.signal, () => { requestStarted = true; });
  } finally {
    clearTimeout(timeout);
  }
}

function serializeLiveActivityPushMutation(activityId: string, mutation: (signal: AbortSignal, markRequestStarted: () => void) => Promise<void>): Promise<void> {
  const operation = (liveActivityPushQueues.get(activityId) ?? Promise.resolve())
    .then(() => runLiveActivityPushMutationWithDeadline(mutation));
  const tail = operation.then(() => undefined, () => undefined);
  liveActivityPushQueues.set(activityId, tail);
  void tail.then(() => {
    if (liveActivityPushQueues.get(activityId) === tail) liveActivityPushQueues.delete(activityId);
  });
  return operation;
}

const PUSH_PREFLIGHT_ABORTED = Symbol('push-preflight-aborted');

async function awaitPushPreflight<T>(operation: Promise<T>, signal: AbortSignal): Promise<T | typeof PUSH_PREFLIGHT_ABORTED> {
  if (signal.aborted) return PUSH_PREFLIGHT_ABORTED;
  let onAbort!: () => void;
  const aborted = new Promise<typeof PUSH_PREFLIGHT_ABORTED>(resolve => {
    onAbort = () => resolve(PUSH_PREFLIGHT_ABORTED);
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    return await Promise.race([operation, aborted]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

type LiveActivityPushRegistration = {
  activityId: string;
  token: string;
  virtualStartDate: Date;
  targetMinutes: number;
  // Owner when the rep started. A token that arrives after an account switch must not register under the new account.
  expectedUserId: string | null | Promise<string | null>;
  // Re-checked after the last await, so a rep that paused or ended during registration cannot re-arm its push.
  isStillCurrent?: () => boolean;
};

/** Registers a Live Activity's push token + target-crossing time with the
 *  server so send-live-activity-push (a scheduled Edge Function) can push the
 *  countdown -> overtime flip even while the phone is locked (TEM-252) --
 *  ActivityKit's own staleDate re-render is only a best-effort hint the OS
 *  can silently skip while backgrounded.
 *
 *  Signed-in users upsert their own row under RLS; the stable per-install id
 *  also lets a verified account change deactivate only this device's old row.
 *  Anonymous users have no row by design. Registration failure never blocks
 *  starting a rep. */
export function registerLiveActivityPushToken(params: LiveActivityPushRegistration): Promise<void> {
  return serializeLiveActivityPushMutation(params.activityId, (signal, markRequestStarted) => registerLiveActivityPushTokenNow(params, signal, markRequestStarted));
}

async function registerLiveActivityPushTokenNow(params: LiveActivityPushRegistration, signal: AbortSignal, markRequestStarted: () => void): Promise<void> {
  if (!isSupabaseConfigured || signal.aborted) return;
  const expectedUserId = await awaitPushPreflight(Promise.resolve(params.expectedUserId), signal);
  if (signal.aborted || expectedUserId === PUSH_PREFLIGHT_ABORTED) return;
  let userId: string | null;
  try {
    const verifiedUserId = await awaitPushPreflight(getSyncUserId(), signal);
    if (signal.aborted || verifiedUserId === PUSH_PREFLIGHT_ABORTED) return;
    userId = verifiedUserId;
  } catch {
    if (!signal.aborted) console.warn('[tempo] failed to verify the live activity push owner.');
    return;
  }
  if (signal.aborted) return;
  if (userId !== expectedUserId) return;

  if (userId) {
    let deviceId: string;
    try {
      const resolvedDeviceId = await awaitPushPreflight(getDeviceId(), signal);
      if (signal.aborted || resolvedDeviceId === PUSH_PREFLIGHT_ABORTED) return;
      deviceId = resolvedDeviceId;
    } catch {
      if (!signal.aborted) console.warn('[tempo] failed to load live activity device id.');
      return;
    }
    if (signal.aborted) return;
    if (params.isStillCurrent && !params.isStillCurrent()) return;
    const releaseKeyHash = await awaitPushPreflight(getLiveActivityReleaseKeyHash(params.activityId), signal);
    if (signal.aborted || releaseKeyHash === PUSH_PREFLIGHT_ABORTED) return;
    if (params.isStillCurrent && !params.isStillCurrent()) return;
    const targetAt = new Date(params.virtualStartDate.getTime() + params.targetMinutes * 60_000);
    markRequestStarted();
    const { error } = await supabase.from('live_activity_push_tokens').upsert({
      activity_id: params.activityId,
      user_id: userId,
      device_id: deviceId,
      push_token: params.token,
      apns_environment: apnsEnvironment(),
      virtual_start_date: params.virtualStartDate.toISOString(),
      target_minutes: params.targetMinutes,
      target_at: targetAt.toISOString(),
      sent_at: null,
      apns_status: null,
      // A storage failure yields no hash; keep any hash the row already has.
      ...(releaseKeyHash ? { release_key_hash: releaseKeyHash } : {}),
    }).abortSignal(signal);
    if (signal.aborted) return;
    if (error) {
      console.warn('[tempo] failed to register live activity push token.');
    } else if (params.isStillCurrent && !params.isStillCurrent()) {
      // A rep that ended mid-upsert was deactivated before this row existed.
      // The upsert may have consumed its deadline, so give the sequential cleanup its own preflight window.
      await runLiveActivityPushMutationWithDeadline((cleanupSignal, markCleanupRequestStarted) =>
        cancelLiveActivityPushNow(params.activityId, cleanupSignal, markCleanupRequestStarted));
    }
    return;
  }

  // No account: nothing to register. register-live-activity-push now requires a
  // verified JWT (supabase/config.toml) because the old signed-out path was an
  // unauthenticated, service-role-backed write that accepted client-supplied
  // activity ids, push tokens and target dates from anyone holding the public
  // publishable key.
  //
  // The rep itself is unaffected -- only the lock-screen countdown -> overtime
  // push is skipped, and ActivityKit's own staleDate re-render still applies.
  // Restoring this safely needs a server path that mints a short-lived proof
  // bound to one device + activity; a secret shipped in the app bundle would
  // only look like a control. Not calling the endpoint at all beats calling it
  // and swallowing a guaranteed 401.
}

/** Deactivates a registered Live Activity push row without deleting it, so a
 *  genuine pause/urge can never have the server fire its (now stale)
 *  target_at mid-pause and flip the lock-screen widget to running/overtime
 *  while the app is still paused (F-144) -- send-live-activity-push only
 *  ever selects rows where sent_at is null, so marking it "sent" here is
 *  enough to pull it out of consideration until resume re-registers it via
 *  registerLiveActivityPushToken's upsert (which resets sent_at to null with
 *  a freshly rebased target_at). No-ops for anon users, matching
 *  registerLiveActivityPushToken -- there is no row to deactivate. */
async function cancelLiveActivityPushNow(activityId: string, signal: AbortSignal, markRequestStarted: () => void): Promise<void> {
  if (!isSupabaseConfigured || signal.aborted) return;
  let userId: string | null;
  try {
    const verifiedUserId = await awaitPushPreflight(getSyncUserId(), signal);
    if (signal.aborted || verifiedUserId === PUSH_PREFLIGHT_ABORTED) return;
    userId = verifiedUserId;
  } catch {
    if (!signal.aborted) console.warn('[tempo] failed to verify the live activity push owner.');
    return;
  }
  if (signal.aborted) return;
  if (!userId) return;

  markRequestStarted();
  const { error } = await supabase
    .from('live_activity_push_tokens')
    .update({ sent_at: new Date().toISOString() })
    .eq('activity_id', activityId)
    .is('sent_at', null)
    .abortSignal(signal);
  if (signal.aborted) return;
  if (error) console.warn('[tempo] failed to cancel live activity push token.');
}

/** Queued deactivation: waits for any pending mutation on this activity, then cancels its push row. */
export function cancelLiveActivityPush(activityId: string): Promise<void> {
  return serializeLiveActivityPushMutation(activityId, (signal, markRequestStarted) => cancelLiveActivityPushNow(activityId, signal, markRequestStarted));
}

/** Ends the native Live Activity and deactivates its server push row. Never
 *  rejects: a failed deactivation is logged, and the native end has already happened. */
export function endRepLiveActivity(activityId: string): Promise<void> {
  endLiveActivity(activityId);
  return cancelLiveActivityPush(activityId).catch(() => {
    console.warn('[tempo] failed to deactivate live activity push row.');
  });
}

/** Deactivate an account's pending row while its JWT is still installed. */
export async function deactivateLiveActivityPushBeforeSignOut(activityId: string, expectedUserId: string): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  const userId = await getSyncUserId();
  if (!userId) return null;
  if (userId !== expectedUserId) throw new Error('Account changed before Live Activity deactivation.');

  const deactivatedAt = new Date().toISOString();
  const { data, error, status } = await supabase
    .from('live_activity_push_tokens')
    .update({ sent_at: deactivatedAt })
    .eq('activity_id', activityId)
    .eq('user_id', userId)
    .is('sent_at', null)
    .select('activity_id');
  if (error && status === 0) throw new LiveActivityPushOfflineError();
  if (error) throw new Error(error.message);
  return data?.length ? deactivatedAt : null;
}

/** Restore only the row version this sign-out attempt deactivated. */
export async function restoreLiveActivityPushAfterFailedSignOut(
  activityId: string,
  deactivatedAt: string | null,
  expectedUserId: string,
): Promise<void> {
  if (!deactivatedAt || !isSupabaseConfigured) return;
  const userId = await getSyncUserId();
  if (!userId || userId !== expectedUserId) return;

  const { error } = await supabase
    .from('live_activity_push_tokens')
    .update({ sent_at: null })
    .eq('activity_id', activityId)
    .eq('user_id', userId)
    .eq('sent_at', deactivatedAt)
    .select('activity_id');
  if (error) throw new Error(error.message);
}

/** A new session cannot update the prior owner's row through RLS. The server
 *  instead checks the opaque activity id AND this install's stable device id. */
export type AccountChangeRollback = { deactivatedAt: string; rollbackToken: string };

export async function deactivateLiveActivityPushForAccountChange(activityId: string): Promise<AccountChangeRollback | null> {
  if (!isSupabaseConfigured || !(await getSyncUserId())) return null;
  const deviceId = await getDeviceId();
  const { data, error } = await supabase.functions.invoke<{
    deactivatedAt?: string | null;
    rollbackToken?: string | null;
  }>('deactivate-live-activity-push', {
    body: { activityId, deviceId },
  });
  if (error) throw new Error(error.message);
  if (typeof data?.deactivatedAt !== 'string' || typeof data.rollbackToken !== 'string') return null;
  return { deactivatedAt: data.deactivatedAt, rollbackToken: data.rollbackToken };
}

/** Undo only this account-boundary attempt if its local snapshot clear fails. */
export async function restoreLiveActivityPushAfterFailedAccountChange(
  activityId: string,
  rollback: AccountChangeRollback | null,
): Promise<void> {
  if (!rollback || !isSupabaseConfigured || !(await getSyncUserId())) return;
  const deviceId = await getDeviceId();
  const { error } = await supabase.functions.invoke('deactivate-live-activity-push', {
    body: {
      operation: 'restore',
      activityId,
      deviceId,
      deactivatedAt: rollback.deactivatedAt,
      rollbackToken: rollback.rollbackToken,
    },
  });
  if (error) throw new Error(error.message);
}
