import { supabase, isSupabaseConfigured } from './client';
import { getSyncUserId } from './sync';
import { getOrCreateDeviceId } from '../shared/lib/deviceId';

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

  const deviceId = await getOrCreateDeviceId();
  const { error } = await supabase.functions.invoke('register-live-activity-push', {
    body: {
      activityId: params.activityId,
      deviceId,
      token: params.token,
      apnsEnvironment: apnsEnvironment(),
      virtualStartDate: params.virtualStartDate.toISOString(),
      targetMinutes: params.targetMinutes,
    },
  });
  if (error) console.warn('[tempo] failed to register anon live activity push token:', error.message);
}
