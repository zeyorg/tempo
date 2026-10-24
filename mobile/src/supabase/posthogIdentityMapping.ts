import { supabase } from './client';

// Insert-only: a repeated user and analytics ID pair is ignored, never rewritten.
export async function persistPosthogIdentityMapping(userId: string, analyticsId: string): Promise<boolean> {
  const { error } = await supabase.from('posthog_identity_mappings').upsert(
    { user_id: userId, analytics_id: analyticsId },
    { onConflict: 'user_id,analytics_id', ignoreDuplicates: true },
  );
  return !error;
}
