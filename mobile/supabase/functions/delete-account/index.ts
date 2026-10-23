// Lets a signed-in real account permanently delete itself (Settings -> Delete
// account). Deletes the auth.users row via the service role; profiles/
// sessions/live_activity_push_tokens all cascade via "on delete cascade" FKs
// (see 20260620051312_tempo_persistence_init.sql,
// 20260708060042_live_activity_push_tokens.sql) -- no manual table cleanup
// needed. Caller identity is taken ONLY from the verified JWT below, never
// trusted from the client (there is no request body).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { createDeleteAccountHandler, type DeleteAccountClientFactory } from "./handler.ts";

Deno.serve(createDeleteAccountHandler({
  env: name => Deno.env.get(name),
  createClient: createClient as unknown as DeleteAccountClientFactory,
  fetch,
}));
