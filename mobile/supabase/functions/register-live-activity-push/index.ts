// Lets an account-free device register a Live Activity push token (TEM-252)
// without ever needing a Supabase user. anon has zero grants on
// live_activity_push_tokens by design (same defense-in-depth as every other
// table here), so this function does the write with the service role
// instead of the client writing directly. Signed-in users skip this
// entirely and upsert straight from the client (see
// mobile/src/supabase/pushTokens.ts) -- this path is anon-only.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const MAX_FIELD_LENGTH = 200;

function isValidString(value: unknown, maxLength = MAX_FIELD_LENGTH): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength;
}

// ponytail: no per-IP rate limiting -- worst case from abuse is a few wasted
// APNs calls to invalid tokens (auto-rejected, marked sent once). Add real
// limiting only if abuse is actually observed.
Deno.serve(async (req: Request) => {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "invalid JSON body" }), { status: 400 });
  }

  const { activityId, deviceId, token, apnsEnvironment, virtualStartDate, targetMinutes } = body;

  if (
    !isValidString(activityId) ||
    !isValidString(deviceId) ||
    !isValidString(token, 512) ||
    (apnsEnvironment !== "sandbox" && apnsEnvironment !== "production") ||
    !isValidString(virtualStartDate) ||
    typeof targetMinutes !== "number" ||
    !(targetMinutes > 0)
  ) {
    return new Response(JSON.stringify({ error: "invalid payload" }), { status: 400 });
  }

  const startDate = new Date(virtualStartDate as string);
  if (Number.isNaN(startDate.getTime())) {
    return new Response(JSON.stringify({ error: "invalid virtualStartDate" }), { status: 400 });
  }
  const targetAt = new Date(startDate.getTime() + (targetMinutes as number) * 60_000);

  const { error } = await supabase.from("live_activity_push_tokens").upsert({
    activity_id: activityId as string,
    user_id: null,
    device_id: deviceId as string,
    push_token: token as string,
    apns_environment: apnsEnvironment as string,
    virtual_start_date: startDate.toISOString(),
    target_minutes: targetMinutes as number,
    target_at: targetAt.toISOString(),
    sent_at: null,
    apns_status: null,
  });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
  return new Response(JSON.stringify({ ok: true }), { status: 200 });
});
