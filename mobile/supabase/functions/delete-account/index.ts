// Lets a signed-in real account permanently delete itself (Settings -> Delete
// account). Deletes the auth.users row via the service role; profiles/
// sessions/live_activity_push_tokens all cascade via "on delete cascade" FKs
// (see 20260620051312_tempo_persistence_init.sql,
// 20260708060042_live_activity_push_tokens.sql) -- no manual table cleanup
// needed. Caller identity is taken ONLY from the verified JWT below, never
// trusted from the client. The one optional body field, authorizationCode, is
// used only to revoke Sign in with Apple tokens before the account is deleted.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { revokeAppleSignIn } from "../_shared/appleSignInRevocation.ts";
import { createDeleteAccountHandler, type DeleteAccountClientFactory } from "./handler.ts";

Deno.serve(createDeleteAccountHandler({
  env: name => Deno.env.get(name),
  createClient: createClient as unknown as DeleteAccountClientFactory,
  fetch,
  revokeAppleSignIn: (user, authorizationCode) => revokeAppleSignIn(
    {
      identities: user.identities,
      authorizationCode,
      getEnv: name => Deno.env.get(name),
    },
    { fetch, subtle: crypto.subtle },
  ),
}));
