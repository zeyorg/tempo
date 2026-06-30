// Supabase auth helpers for Tempo account wiring. Uses the shared client; only
// the publishable key is ever referenced (never a service key). Every call is a
// no-op-with-error when Supabase isn't configured, so the app never crashes.
import type { Session, User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase, isSupabaseConfigured } from './client';

// Lets the in-app browser hand the OAuth redirect back to the app (web/native).
WebBrowser.maybeCompleteAuthSession();

export type OAuthProvider = 'apple' | 'google';

export const PASSWORD_REDIRECT_URL = 'tempo://reset-password';

export type AuthOutcome =
  | { ok: true }
  // emailTaken lets the UI offer a "Sign in instead" path without parsing strings.
  | { ok: false; message: string; emailTaken?: boolean };

const NOT_CONFIGURED: AuthOutcome = {
  ok: false,
  message: 'Cloud accounts are unavailable right now. Please try again later.',
};

/** Supabase signals a duplicate email via code (`email_exists` /
 *  `user_already_exists`) or, on older endpoints, the message text. */
function isEmailTaken(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  if (err.code === 'email_exists' || err.code === 'user_already_exists') return true;
  const m = (err.message ?? '').toLowerCase();
  return m.includes('already registered') || m.includes('already been registered') || m.includes('already exists');
}

export async function getCurrentSession(): Promise<Session | null> {
  if (!isSupabaseConfigured) return null;
  const { data } = await supabase.auth.getSession();
  return data.session ?? null;
}

export async function getCurrentUser(): Promise<User | null> {
  if (!isSupabaseConfigured) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

export function isAnonymousUser(user: User | null | undefined): boolean {
  return user?.is_anonymous === true;
}

/**
 * Create a permanent account. If the current user is anonymous, upgrade them
 * in place (updateUser) so their id — and every session/profile row keyed to
 * it — is preserved. Otherwise fall back to a fresh signUp. `mailer_autoconfirm`
 * is on for this project, so either path is instant (no email confirmation).
 */
export async function signUpOrLinkEmail(email: string, password: string): Promise<AuthOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;

  const { data } = await supabase.auth.getUser();
  if (isAnonymousUser(data.user)) {
    const { error } = await supabase.auth.updateUser({ email, password });
    if (error) {
      if (isEmailTaken(error)) {
        return { ok: false, emailTaken: true, message: 'That email already has an account. Sign in instead.' };
      }
      return { ok: false, message: error.message };
    }
    return { ok: true };
  }

  const { error } = await supabase.auth.signUp({ email, password });
  if (error) {
    if (isEmailTaken(error)) {
      return { ok: false, emailTaken: true, message: 'That email already has an account. Sign in instead.' };
    }
    return { ok: false, message: error.message };
  }
  return { ok: true };
}

export async function signInWithEmail(email: string, password: string): Promise<AuthOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, message: 'Incorrect email or password.' };
  return { ok: true };
}

export async function sendPasswordReset(email: string): Promise<AuthOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: PASSWORD_REDIRECT_URL });
  if (error) return { ok: false, message: error.message };
  return { ok: true };
}

export async function updatePassword(password: string): Promise<AuthOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false, message: error.message };
  return { ok: true };
}

export async function signOut(): Promise<AuthOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const { error } = await supabase.auth.signOut();
  if (error) return { ok: false, message: error.message };
  return { ok: true };
}

/**
 * OAuth sign-in (Apple / Google). SCAFFOLD — gated behind OAUTH_ENABLED in the
 * UI and inert until the providers are configured in the Supabase dashboard.
 *
 * To enable (no app-code changes needed beyond flipping OAUTH_ENABLED):
 *  1. Supabase dashboard → Authentication → Providers → enable Apple & Google
 *     with their client IDs / secrets (Apple: Services ID + key; Google: OAuth
 *     client). https://supabase.com/docs/guides/auth/social-login
 *  2. Add this callback to each provider's allowed redirect URLs and to the
 *     project's URL allow-list: `tempo://auth-callback` (and `exp+tempo://...`
 *     for Expo Go dev — use the value logged by Linking.createURL below).
 *  3. Set OAUTH_ENABLED = true in authShared.tsx.
 *
 * Flow: ask Supabase for the provider URL, open it in an auth session, then
 * exchange the returned PKCE `code` for a session. After this resolves ok, the
 * caller runs the same pull→merge→push as email sign-in.
 */
export async function signInWithOAuth(provider: OAuthProvider): Promise<AuthOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const redirectTo = Linking.createURL('auth-callback');

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) return { ok: false, message: error.message };
  if (!data?.url) return { ok: false, message: 'Could not start sign-in.' };

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success' || !result.url) {
    return { ok: false, message: 'Sign-in was cancelled.' };
  }

  const code = Linking.parse(result.url).queryParams?.code;
  if (typeof code !== 'string') return { ok: false, message: 'No authorization code returned.' };
  const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
  if (exErr) return { ok: false, message: exErr.message };
  return { ok: true };
}

/** Pure check used by the deep-link handler. A Supabase password-reset redirect
 *  either lands on the `reset-password` path or carries a recovery token. */
export function isResetPasswordLink(url: string | null | undefined): boolean {
  if (!url) return false;
  const u = url.toLowerCase();
  return u.includes('reset-password') || u.includes('type=recovery');
}

/** Best-effort: turn a Supabase recovery deep link into an active session so
 *  updateUser({ password }) works on the Reset Password screen. detectSessionInUrl
 *  is off in our client, so we exchange the token manually. Handles PKCE
 *  (token_hash / code) and implicit (#access_token) flows. */
export async function establishSessionFromUrl(url: string): Promise<AuthOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const qp = (Linking.parse(url).queryParams ?? {}) as Record<string, string | undefined>;

  if (qp.token_hash) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: qp.token_hash,
      type: (qp.type as 'recovery') ?? 'recovery',
    });
    return error ? { ok: false, message: error.message } : { ok: true };
  }
  if (qp.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(qp.code);
    return error ? { ok: false, message: error.message } : { ok: true };
  }

  // Implicit flow: tokens arrive in the URL hash, which Linking.parse ignores.
  const hash = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const params = new URLSearchParams(hash);
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  if (access_token && refresh_token) {
    const { error } = await supabase.auth.setSession({ access_token, refresh_token });
    return error ? { ok: false, message: error.message } : { ok: true };
  }

  // No token present (plain deep link) — let the screen render anyway.
  return { ok: true };
}
