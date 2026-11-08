import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { hashReleaseKey, validateActivityReleasePayload } from "../_shared/liveActivityGuards.ts";

// TEM-316: a device that signed out offline has no session left, so this
// endpoint takes no JWT. Its only authority is the random release key the
// device minted for one activity; the row stores just the key's hash. It can
// only turn one pending row off, never on, and returns no row data.
const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const MAX_BODY_CHARS = 2048;
// ponytail: per-isolate memory throttle, so a burst cannot drive service-role UPDATEs unbounded.
// Isolates are short-lived and several can run; move to a DB counter if real abuse shows up.
const THROTTLE_WINDOW_MS = 60_000;
const THROTTLE_MAX = 30;
const recent = new Map<string, number[]>();
function isThrottled(key: string, now: number): boolean {
  const hits = (recent.get(key) ?? []).filter(at => now - at < THROTTLE_WINDOW_MS);
  hits.push(now);
  recent.set(key, hits);
  if (recent.size > 10_000) recent.clear();
  return hits.length > THROTTLE_MAX;
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

Deno.serve(async req => {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  const caller = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (isThrottled(caller, Date.now())) return json({ error: "too many requests" }, 429);
  let body: unknown;
  try {
    // The payload is three short strings; refuse anything large before parsing it.
    const text = await req.text();
    if (text.length > MAX_BODY_CHARS) return json({ error: "body too large" }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: "invalid JSON body" }, 400);
  }
  const validated = validateActivityReleasePayload(body);
  if (!validated.ok) return json({ error: validated.error }, validated.status);

  const { activityId, deviceId, releaseKey } = validated.value;
  const { error } = await admin
    .from("live_activity_push_tokens")
    .update({ sent_at: new Date().toISOString() })
    .eq("activity_id", activityId)
    .eq("device_id", deviceId)
    .eq("release_key_hash", await hashReleaseKey(releaseKey))
    .is("sent_at", null);
  if (error) {
    console.error("[tempo] Live Activity release failed:", error.message);
    return json({ error: "Could not release the activity." }, 500);
  }
  // Same answer whether or not a row matched: a stale or replaced row is done too.
  return json({ ok: true }, 200);
});
