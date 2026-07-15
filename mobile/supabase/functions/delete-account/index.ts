// Lets a signed-in real account permanently delete itself (Settings -> Delete
// account). Deletes the auth.users row via the service role; profiles/
// sessions/live_activity_push_tokens all cascade via "on delete cascade" FKs
// (see 20260620051312_tempo_persistence_init.sql,
// 20260708060042_live_activity_push_tokens.sql) -- no manual table cleanup
// needed. Caller identity is taken ONLY from the verified JWT below, never
// trusted from the client (there is no request body).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async (req: Request) => {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "missing authorization" }), { status: 401 });
  }

  // Verify the caller against the anon-key client using their own JWT --
  // platform-level JWT verification only proves the bearer is SOME valid
  // project JWT (the anon key itself qualifies), so this getUser() call is
  // the actual "is this a real signed-in user" check.
  const callerClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await callerClient.auth.getUser();
  if (userError || !userData.user) {
    return new Response(JSON.stringify({ error: "invalid session" }), { status: 401 });
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const { error: deleteError } = await admin.auth.admin.deleteUser(userData.user.id);
  if (deleteError) {
    return new Response(JSON.stringify({ error: deleteError.message }), { status: 500 });
  }
  return new Response(JSON.stringify({ ok: true }), { status: 200 });
});
