import { getSyncUserId } from './sync';
import { isSupabaseConfigured, supabase } from './client';

export type PremiumEntitlementRead =
  | { state: 'active'; userId: string; expiresAt: string | null }
  | { state: 'inactive'; userId: string; expiresAt: string | null }
  | { state: 'unknown'; reason: 'not-configured' | 'signed-out' | 'identity-changed' }
  | { state: 'error'; reason: 'identity' | 'read' | 'invalid-row' | 'owner-mismatch' };

function isEntitlementRow(value: unknown): value is {
  user_id: string;
  entitlement_id: 'tempo_premium';
  is_active: boolean;
  expires_at: string | null;
} {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  const expiry = row.expires_at;
  return typeof row.user_id === 'string'
    && row.entitlement_id === 'tempo_premium'
    && typeof row.is_active === 'boolean'
    && (expiry === null || (
      typeof expiry === 'string'
      && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(expiry)
      && Number.isFinite(Date.parse(expiry))
    ));
}

export async function readCurrentPremiumEntitlement(): Promise<PremiumEntitlementRead> {
  if (!isSupabaseConfigured) return { state: 'unknown', reason: 'not-configured' };

  let userId: string | null;
  try {
    userId = await getSyncUserId();
  } catch {
    return { state: 'error', reason: 'identity' };
  }
  if (!userId) return { state: 'unknown', reason: 'signed-out' };

  let result;
  try {
    result = await supabase
      .from('current_user_entitlements')
      .select('user_id,entitlement_id,is_active,expires_at')
      .eq('user_id', userId)
      .maybeSingle();
  } catch {
    return { state: 'error', reason: 'read' };
  }
  if (result.error) return { state: 'error', reason: 'read' };

  let currentUserId: string | null;
  try {
    currentUserId = await getSyncUserId();
  } catch {
    return { state: 'error', reason: 'identity' };
  }
  if (currentUserId !== userId) return { state: 'unknown', reason: 'identity-changed' };
  if (result.data === null) return { state: 'inactive', userId, expiresAt: null };
  if (!isEntitlementRow(result.data)) return { state: 'error', reason: 'invalid-row' };
  if (result.data.user_id !== userId) return { state: 'error', reason: 'owner-mismatch' };

  const expiresAt = result.data.expires_at;
  if (!result.data.is_active || (expiresAt !== null && Date.parse(expiresAt) <= Date.now())) {
    return { state: 'inactive', userId, expiresAt };
  }
  return { state: 'active', userId, expiresAt };
}
