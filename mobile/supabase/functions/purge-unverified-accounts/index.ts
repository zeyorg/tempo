// Purges unverified email sign-ups 30 days after sign-up (TEM-286). Dry run unless the body
// sets live: true. Auth is the service-role key as a bearer token or the scheduler secret;
// verify_jwt is off in config.toml because a scheduler cannot present a JWT, so the handler is the gate.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { createPurgeHandler, type PurgeClientFactory } from "./handler.ts";

Deno.serve(createPurgeHandler({
  env: name => Deno.env.get(name),
  createClient: createClient as unknown as PurgeClientFactory,
}));
