import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  createActivityRestoreToken,
  validateActivityDeactivationPayload,
  validateActivityRestorePayload,
  verifyActivityRestoreToken,
} from "../_shared/liveActivityGuards.ts";

const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  serviceRoleKey,
);

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

Deno.serve(async req => {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "unauthorized" }, 401);
  const { data, error: authError } = await admin.auth.getUser(authorization.slice(7));
  if (authError || !data.user || data.user.is_anonymous) {
    return json({ error: "unauthorized" }, 401);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid JSON body" }, 400);
  }
  if (typeof body !== "object" || body === null) return json({ error: "invalid payload" }, 400);
  const operation = (body as Record<string, unknown>).operation;
  if (operation !== undefined && operation !== "deactivate" && operation !== "restore") {
    return json({ error: "invalid operation" }, 400);
  }

  if (operation === "restore") {
    const validated = validateActivityRestorePayload(body);
    if (!validated.ok) return json({ error: validated.error }, validated.status);
    const { activityId, deviceId, deactivatedAt } = validated.value;
    // The HMAC capability carries the affected row's owner, so rollback can
    // still succeed if account adoption switched the current JWT meanwhile.
    const restoreClaims = await verifyActivityRestoreToken(serviceRoleKey, validated.value);
    if (!restoreClaims) {
      return json({ error: "rollback not authorized" }, 403);
    }
    const { data: restored, error: restoreError } = await admin
      .from("live_activity_push_tokens")
      .update({ sent_at: null })
      .eq("activity_id", activityId)
      .eq("device_id", deviceId)
      .eq("user_id", restoreClaims.userId)
      .eq("sent_at", deactivatedAt)
      .select("activity_id, user_id");
    if (restoreError) {
      console.error("[tempo] Live Activity account-boundary rollback failed:", restoreError.message);
      return json({ error: "Could not restore the prior activity." }, 500);
    }
    if (!restored?.length) {
      // The migration that introduced device_id left existing rows nullable.
      // Match that legacy row only by its unique ActivityKit id and the exact
      // timestamp this request deactivated; never broaden to another device.
      const { error: legacyRestoreError } = await admin
        .from("live_activity_push_tokens")
        .update({ sent_at: null })
        .eq("activity_id", activityId)
        .is("device_id", null)
        .eq("user_id", restoreClaims.userId)
        .eq("sent_at", deactivatedAt);
      if (legacyRestoreError) {
        console.error("[tempo] legacy Live Activity rollback failed:", legacyRestoreError.message);
        return json({ error: "Could not restore the prior activity." }, 500);
      }
    }
    return json({ ok: true }, 200);
  }

  const validated = validateActivityDeactivationPayload(body);
  if (!validated.ok) return json({ error: validated.error }, validated.status);

  const deactivatedAt = new Date().toISOString();
  // The random device/activity pair is the caller's narrow capability after
  // an account switch. Keep the row match exact and do not return owner data.
  const { data: updated, error: updateError } = await admin
    .from("live_activity_push_tokens")
    .update({ sent_at: deactivatedAt })
    .eq("activity_id", validated.value.activityId)
    .eq("device_id", validated.value.deviceId)
    .not("user_id", "is", null)
    .is("sent_at", null)
    .select("activity_id, user_id");
  if (updateError) {
    console.error("[tempo] Live Activity account-boundary cleanup failed:", updateError.message);
    return json({ error: "Could not deactivate the prior activity." }, 500);
  }
  if (updated?.length) {
    const rowOwnerId = updated[0]?.user_id;
    if (typeof rowOwnerId !== "string") {
      console.error("[tempo] deactivated Live Activity row has no owner");
      return json({ error: "Could not authorize activity rollback." }, 500);
    }
    const rollbackToken = await createActivityRestoreToken(
      serviceRoleKey,
      rowOwnerId,
      validated.value.activityId,
      validated.value.deviceId,
      deactivatedAt,
    );
    return json({ ok: true, deactivatedAt, rollbackToken }, 200);
  }

  // Before device_id was added, rows were keyed only by activity_id. Clean up
  // only that legacy null-device row, still requiring the exact activity id
  // and a pending status. A row for any other device is never touched.
  const { data: legacyUpdated, error: legacyUpdateError } = await admin
    .from("live_activity_push_tokens")
    .update({ sent_at: deactivatedAt })
    .eq("activity_id", validated.value.activityId)
    .is("device_id", null)
    .not("user_id", "is", null)
    .is("sent_at", null)
    .select("activity_id, user_id");
  if (legacyUpdateError) {
    console.error("[tempo] legacy Live Activity account-boundary cleanup failed:", legacyUpdateError.message);
    return json({ error: "Could not deactivate the prior activity." }, 500);
  }
  if (legacyUpdated?.length) {
    const rowOwnerId = legacyUpdated[0]?.user_id;
    if (typeof rowOwnerId !== "string") {
      console.error("[tempo] deactivated legacy Live Activity row has no owner");
      return json({ error: "Could not authorize activity rollback." }, 500);
    }
    const rollbackToken = await createActivityRestoreToken(
      serviceRoleKey,
      rowOwnerId,
      validated.value.activityId,
      validated.value.deviceId,
      deactivatedAt,
    );
    return json({ ok: true, deactivatedAt, rollbackToken }, 200);
  }
  return json({ ok: true, deactivatedAt: null, rollbackToken: null }, 200);
});
