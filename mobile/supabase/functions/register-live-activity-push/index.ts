// Registers a Live Activity push token so send-live-activity-push can update
// the lock-screen timer when a rep crosses its target.
//
// AUTH MODEL (see supabase/config.toml): verify_jwt = true. The caller must
// present a real Supabase session, and the row's user_id comes from that
// verified token -- never from the request body. The previous version ran with
// the service role on behalf of an unauthenticated caller, which meant anyone
// holding the public publishable key could write arbitrary rows (fake activity
// ids, fake push tokens, arbitrary target dates) into a table the sender then
// turns into APNs traffic.
//
// TRADEOFF, deliberate: signed-out devices can no longer register. Restoring
// that safely needs a controlled server path that mints a short-lived proof --
// a shared secret embedded in the app bundle is not a secret and would only
// look like a control. Until such a path exists, a signed-out rep still runs
// normally; it just does not get the lock-screen overtime push.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  isRateLimited,
  REGISTRATION_LIMITS,
  validateRegistrationPayload,
} from "../_shared/liveActivityGuards.ts";

// Service role is still used for the write itself (anon has zero grants on
// live_activity_push_tokens by design), but only AFTER the caller's identity
// has been established from their JWT.
const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  // 1. Identity, before anything else touches the database.
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return json({ error: "missing authorization" }, 401);
  }
  const { data: userData, error: userError } = await admin.auth.getUser(
    authHeader.replace("Bearer ", ""),
  );
  const user = userData?.user;
  if (userError || !user || user.is_anonymous) {
    return json({ error: "unauthorized" }, 401);
  }

  // 2. Payload validation: ids, hex push token, bounded target duration, and a
  //    virtualStartDate inside a tight window around now.
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid JSON body" }, 400);
  }

  const validated = validateRegistrationPayload(body, Date.now());
  if (!validated.ok) {
    return json({ error: validated.error }, validated.status);
  }
  const reg = validated.value;

  // 3. Throttle: cap how many registrations one account can create per window,
  //    so a compromised or looping client cannot grow the table without bound.
  //    Counted by the verified user id: device_id comes from the request body,
  //    so a caller could rotate it to dodge a per-device cap.
  const windowStart = new Date(Date.now() - REGISTRATION_LIMITS.RATE_LIMIT_WINDOW_MS).toISOString();
  const { count, error: countError } = await admin
    .from("live_activity_push_tokens")
    .select("activity_id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", windowStart);

  if (countError) {
    return json({ error: countError.message }, 500);
  }
  if (isRateLimited(count ?? 0)) {
    return json({ error: "too many registrations" }, 429);
  }

  // 4. Ownership: activity_id is the primary key and the write runs as the
  //    service role, so a blind upsert would let one account overwrite another
  //    account's row (push token, target, owner) just by reusing its id.
  //    Only the same owner may replace an existing row.
  const { data: existing, error: lookupError } = await admin
    .from("live_activity_push_tokens")
    .select("user_id")
    .eq("activity_id", reg.activityId)
    .maybeSingle();
  if (lookupError) {
    return json({ error: lookupError.message }, 500);
  }
  if (existing && existing.user_id !== user.id) {
    return json({ error: "activity belongs to another account" }, 409);
  }

  const row = {
    // From the verified JWT, never the body. This is also what lets the sender
    // order signed-in rows ahead of any anonymous leftovers.
    user_id: user.id,
    device_id: reg.deviceId,
    push_token: reg.token,
    apns_environment: reg.apnsEnvironment,
    virtual_start_date: reg.startDate.toISOString(),
    target_minutes: reg.targetMinutes,
    target_at: reg.targetAt.toISOString(),
    sent_at: null,
    apns_status: null,
  };
  // The owner filter on the update repeats the check in the database, so a row
  // that changed hands between the lookup and the write is still not touched.
  // A plain insert on a fresh id fails on the primary key if another account
  // claimed it meanwhile, instead of overwriting it.
  const { error } = existing
    ? await admin
      .from("live_activity_push_tokens")
      .update(row)
      .eq("activity_id", reg.activityId)
      .eq("user_id", user.id)
    : await admin
      .from("live_activity_push_tokens")
      .insert({ activity_id: reg.activityId, ...row });

  if (error?.code === "23505") {
    return json({ error: "activity belongs to another account" }, 409);
  }
  if (error) {
    return json({ error: error.message }, 500);
  }
  return json({ ok: true }, 200);
});
