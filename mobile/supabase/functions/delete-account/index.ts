// Lets a signed-in real account permanently delete itself (Settings -> Delete
// account). Deletes the account's PostHog analytics data first, then the
// auth.users row via the service role. Profiles, sessions, live_activity_push_tokens
// and posthog_identity_mappings cascade via "on delete cascade" FKs (see
// 20260620051312_tempo_persistence_init.sql, 20260708060042_live_activity_push_tokens.sql,
// 20261023205459_posthog_identity_mappings.sql) -- no manual table cleanup needed.
// Caller identity is taken ONLY from the verified JWT below, never trusted from
// the client. The optional body field authorizationCode revokes Sign in with
// Apple tokens; if that cannot run, deletion still completes (TEM-301).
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
