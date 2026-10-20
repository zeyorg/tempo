// Polled by pg_cron every 15s (see the cron migration) to flip a Live
// Activity's countdown to "+overtime" via a real APNs push, for reps whose
// target-crossing moment has arrived while the phone was locked/backgrounded
// and ActivityKit's own staleDate re-render didn't fire (TEM-252).
//
// ponytail: 15s poll granularity, not a precise per-second scheduler -- a
// missed flip just falls back to the pre-existing behavior (corrects itself
// the moment the user opens the app). Tighten further only if that proves
// visible; going much below this trades poll frequency/cost for a gap
// nobody perceives on a countdown widget.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  isAuthorizedSchedulerRequest,
  isPushDue,
  orderDueRows,
  SCHEDULER_SECRET_HEADER,
} from "../_shared/liveActivityGuards.ts";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

// verify_jwt is false for this function (see supabase/config.toml) -- pg_cron
// has no user session to present a JWT from, so the platform gate can't be the
// control here. This server-only shared secret is the control instead: it is
// set via `supabase secrets set`, mirrored into the vault for the SQL cron job
// to read, and never ships in the app bundle. Checked before ANY work below.
const SCHEDULER_SECRET = Deno.env.get("LIVE_ACTIVITY_SCHEDULER_SECRET");

const APNS_KEY_P8 = Deno.env.get("APNS_KEY_P8")!;
const APNS_KEY_ID = Deno.env.get("APNS_KEY_ID")!;
const APNS_TEAM_ID = Deno.env.get("APNS_TEAM_ID")!;
const APNS_TOPIC = "com.tempo.focustrainer.push-type.liveactivity";

// Mirrors mobile/src/shared/lib/activeRepLifecycle.ts's IDLE_WRAP_UP_BUFFER_SECONDS
// -- this Deno function can't import from the app bundle, so keep both literals
// in sync by hand. Used below to re-arm the pushed content's own staleDate.
const WRAP_UP_BUFFER_SECONDS = 15 * 60;

// Seconds between the Unix epoch (1970-01-01) and Apple's Cocoa reference
// date (2001-01-01) -- Swift's default (deferredToDate) Date encoding is a
// Double of seconds since the REFERENCE date, not Unix epoch. Getting this
// wrong silently corrupts every content-state the device receives, since
// ActivityKit's docs require default encoding strategies on both ends.
const COCOA_REFERENCE_OFFSET = 978307200;

function toCocoaTimestamp(isoDate: string): number {
  return Math.floor(new Date(isoDate).getTime() / 1000) - COCOA_REFERENCE_OFFSET;
}

function base64UrlEncode(data: Uint8Array | string): string {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// APNS_KEY_P8 is stored as a single-line base64 blob (the PEM's base64 body,
// no BEGIN/END markers, no embedded newlines) rather than the full multi-line
// PEM -- `supabase secrets set` mangled the multi-line value in practice
// (import failed with "expected valid PKCS#8 data"), and a single line
// sidesteps whatever quoting/newline handling caused that entirely.
function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64.replace(/\s+/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

// Signed with Deno's native Web Crypto (crypto.subtle) rather than the
// `jsonwebtoken` npm package -- that package's ES256 path doesn't reliably
// recognize the key as asymmetric under Deno's Node-compat crypto shim
// ("secretOrPrivateKey must be an asymmetric key when using ES256"), a known
// compat gap. Web Crypto is native here, not a shim.
let cachedKey: CryptoKey | null = null;
async function getSigningKey(): Promise<CryptoKey> {
  if (cachedKey) return cachedKey;
  cachedKey = await crypto.subtle.importKey(
    "pkcs8",
    base64ToArrayBuffer(APNS_KEY_P8),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  return cachedKey;
}

// APNs auth tokens shouldn't be regenerated more than once per ~20 min and
// are valid up to ~1h -- cache across invocations within the same warm
// isolate instead of signing one per push.
let cachedAuthToken: { token: string; signedAtMs: number } | null = null;
async function apnsAuthToken(): Promise<string> {
  const now = Date.now();
  if (cachedAuthToken && now - cachedAuthToken.signedAtMs < 50 * 60 * 1000) {
    return cachedAuthToken.token;
  }
  const key = await getSigningKey();
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: "ES256", kid: APNS_KEY_ID, typ: "JWT" }));
  const payloadB64 = base64UrlEncode(JSON.stringify({ iss: APNS_TEAM_ID, iat: Math.floor(now / 1000) }));
  const signingInput = `${headerB64}.${payloadB64}`;
  // Web Crypto's ECDSA signature for P-256 is already raw r||s (IEEE P1363),
  // exactly what JWS ES256 expects -- no DER-to-JOSE conversion needed.
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(signingInput),
  );
  const token = `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
  cachedAuthToken = { token, signedAtMs: now };
  return token;
}

Deno.serve(async (req: Request) => {
  // Authorization first, before the request body, the APNs key, or any DB
  // read is touched. An unset LIVE_ACTIVITY_SCHEDULER_SECRET fails closed.
  if (!isAuthorizedSchedulerRequest(req.headers.get(SCHEDULER_SECRET_HEADER), SCHEDULER_SECRET)) {
    return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
  }

  // Whole handler wrapped so a crash (e.g. signing the APNs JWT the very
  // first time there's an actual due row) returns a visible error instead of
  // an opaque gateway 500 -- the un-caught version of this shipped without
  // ever having a due row to exercise that path.
  try {
    return await handle();
  } catch (err) {
    console.error("[send-live-activity-push] unhandled error:", err);
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
});

async function handle(): Promise<Response> {
  // Signed-in rows first, then oldest-due first. The batch is capped at 50, so
  // without this ordering a burst of anonymous rows sharing a due instant
  // could consume the whole batch every 15s poll and starve real accounts
  // indefinitely. Sorted again in-process (orderDueRows) because the DB-side
  // ordering is what we assert on in tests and the two must not drift.
  const { data: due, error } = await supabase
    .from("live_activity_push_tokens")
    .select("*")
    .is("sent_at", null)
    .lte("target_at", new Date().toISOString())
    .order("user_id", { ascending: true, nullsFirst: false })
    .order("target_at", { ascending: true })
    .limit(50);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
  if (!due || due.length === 0) {
    return new Response(JSON.stringify({ sent: 0, checked: 0 }), { status: 200 });
  }

  const authToken = await apnsAuthToken();
  let sent = 0;

  for (const row of orderDueRows(due)) {
    // Re-read so a rep that ended mid-batch is not pushed; on a failed read, skip and let the next poll retry.
    // shortcut: a push already in flight when a rep ends still lands (the re-read only narrows the window to one round trip), upgrade to an atomic claim before the APNs call if a device run shows a late push.
    const { data: fresh, error: freshError } = await supabase
      .from("live_activity_push_tokens")
      .select("sent_at, target_at")
      .eq("activity_id", row.activity_id)
      .maybeSingle();
    if (freshError || !isPushDue(fresh, Date.now())) continue;

    const host = row.apns_environment === "production"
      ? "https://api.push.apple.com"
      : "https://api.sandbox.push.apple.com";

    // stale-date is a plain Unix timestamp (like `timestamp` above), NOT run
    // through toCocoaTimestamp -- that conversion only applies to Date fields
    // inside content-state, which the device decodes via ActivityKit's own
    // Codable strategy. stale-date/timestamp/dismissal-date are aps-level
    // metadata APNs itself reads, using ordinary Unix epoch seconds.
    const staleAt = Math.floor(new Date(row.target_at).getTime() / 1000) + WRAP_UP_BUFFER_SECONDS;

    const payload = {
      aps: {
        timestamp: Math.floor(Date.now() / 1000),
        event: "update",
        "stale-date": staleAt,
        "content-state": {
          virtualStartDate: toCocoaTimestamp(row.virtual_start_date),
          isPaused: false,
          pausedElapsedSeconds: 0,
          targetMinutes: row.target_minutes,
          // Required by ContentState's plain (no custom init) Codable
          // conformance -- omitting it made the device fail to decode this
          // push's content-state at all, so the widget's countdown->overtime
          // flip push was silently dropped whenever it landed while the app
          // was backgrounded. That left the previously-armed staleDate (set
          // to the exact target-crossing moment) expired with nothing to
          // clear it, which is what iOS renders as the frozen "may not be
          // current" placeholder over the timer -- underlying elapsed time
          // stayed correct throughout since that's computed locally from
          // virtualStartDate, independent of this push landing.
          wrapUpBufferSeconds: WRAP_UP_BUFFER_SECONDS,
        },
      },
    };

    let status = 0;
    try {
      const res = await fetch(`${host}/3/device/${row.push_token}`, {
        method: "POST",
        headers: {
          authorization: `bearer ${authToken}`,
          "apns-topic": APNS_TOPIC,
          "apns-push-type": "liveactivity",
          "apns-priority": "10",
        },
        body: JSON.stringify(payload),
      });
      status = res.status;
      if (res.ok) sent++;
    } catch (err) {
      console.error("[send-live-activity-push] fetch failed:", row.activity_id, err);
    }

    // Mark sent regardless of outcome (including network failure) -- this is
    // a single best-effort flip attempt, not a retry queue; the staleDate
    // re-render and eventual app-open resync remain the fallback either way.
    await supabase
      .from("live_activity_push_tokens")
      .update({ sent_at: new Date().toISOString(), apns_status: status })
      .eq("activity_id", row.activity_id);
  }

  return new Response(JSON.stringify({ sent, checked: due.length }), { status: 200 });
}
