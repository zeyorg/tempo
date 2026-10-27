import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createRevenueCatWebhookHandler } from './handler.ts';

const env = (name: string) => Deno.env.get(name);

Deno.serve(createRevenueCatWebhookHandler({
  env,
  applyEntitlement: async update => {
    const url = env('SUPABASE_URL');
    const serviceRoleKey = env('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !serviceRoleKey) throw new Error('Supabase is not configured');

    const admin = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await admin.rpc('record_revenuecat_entitlement', {
      p_user_id: update.userId,
      p_is_active: update.isActive,
      p_expires_at: update.expiresAt,
      p_event_timestamp_ms: update.eventTimestampMs,
      p_event_id: update.eventId,
    });
    if (error || typeof data !== 'boolean') throw new Error('Entitlement RPC failed');
    return data;
  },
}));
