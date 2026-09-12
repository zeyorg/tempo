import { supabase, isSupabaseConfigured } from './client';
import { getSyncUserId } from './sync';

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

/** Registers a Live Activity's push token + target-crossing time with the
 *  server so send-live-activity-push (a scheduled Edge Function) can push the
 *  countdown -> overtime flip even while the phone is locked (TEM-252) --
 *  ActivityKit's own staleDate re-render is only a best-effort hint the OS
 *  can silently skip while backgrounded.
 *
 *  Works whether or not the user has an account. Signed-in: upserts directly
 *  (RLS scopes it to their own row, same as every other cloud-sync path --
 *  see getSyncUserId in sync.ts). No account: anon has zero grants on this
 *  table by design, so a stable per-install device id (see deviceId.ts) goes
 *  through register-live-activity-push instead, which does the write with
 *  the service role. Silently no-ops on failure rather than erroring so a
 *  rep never fails to start over a registration hiccup. */
export async function registerLiveActivityPushToken(params: {
  activityId: string;
  token: string;
  virtualStartDate: Date;
  targetMinutes: number;
}): Promise<void> {
  if (!isSupabaseConfigured) return;
  const userId = await getSyncUserId();

  if (userId) {
    const targetAt = new Date(params.virtualStartDate.getTime() + params.targetMinutes * 60_000);
    const { error } = await supabase.from('live_activity_push_tokens').upsert({
      activity_id: params.activityId,
      user_id: userId,
      push_token: params.token,
      apns_environment: apnsEnvironment(),
      virtual_start_date: params.virtualStartDate.toISOString(),
      target_minutes: params.targetMinutes,
      target_at: targetAt.toISOString(),
      sent_at: null,
      apns_status: null,
    });
    if (error) console.warn('[tempo] failed to register live activity push token:', error.message);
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
export async function cancelLiveActivityPush(activityId: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  const userId = await getSyncUserId();
  if (!userId) return;

  const { error } = await supabase
    .from('live_activity_push_tokens')
    .update({ sent_at: new Date().toISOString() })
    .eq('activity_id', activityId);
  if (error) console.warn('[tempo] failed to cancel live activity push token:', error.message);
}
