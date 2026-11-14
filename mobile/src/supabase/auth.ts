// Supabase auth helpers for Tempo account wiring. Uses the shared client; only
// the publishable key is ever referenced (never a service key). Every call is a
// no-op-with-error when Supabase isn't configured, so the app never crashes.
import { FunctionsHttpError, type Session, type User } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase, isSupabaseConfigured, authStorage, authStorageKey } from './client';
import { authSessionFenceSnapshot, runFencedSignOut, runSessionEstablishingAuth } from './authSessionFence';

// Lets the in-app browser hand the OAuth redirect back to the app (web/native).
WebBrowser.maybeCompleteAuthSession();

type AutoRefreshCapableAuth = {
  stopAutoRefresh?: () => void;
  startAutoRefresh?: () => void;
  getSession?: () => Promise<unknown>;
};

/**
 * Fences a session-establishing mutation and drains any token refresh already
 * holding auth-js's lock. `verifyOtp` writes outside that lock, so a refresh
 * that resumes afterwards could otherwise overwrite the session this operation
 * just established. Auto-refresh is paused only for the duration of the
 * mutation and resumed even when it fails.
 */
async function runFencedSessionAuth<T>(
  operation: () => Promise<T>,
  didEstablish: (result: T) => boolean,
): Promise<T> {
  return runSessionEstablishingAuth(async () => {
    const auth = supabase.auth as typeof supabase.auth & AutoRefreshCapableAuth;
    auth.stopAutoRefresh?.();
    try {
      try {
        await auth.getSession?.();
      } catch {
        // A failed drain cannot prove ordering; the post-verify identity check
        // still refuses a mismatched session.
      }
      return await operation();
    } finally {
      auth.startAutoRefresh?.();
    }
  }, didEstablish);
}

export type OAuthProvider = 'apple';

export const PASSWORD_REDIRECT_URL = 'tempo://reset-password';
export const AUTH_CALLBACK_URL = 'tempo://auth/callback';

// cancelled: the user dismissed the sign-in sheet or browser, so the UI shows no error.
type AuthFailure = { ok: false; message: string; emailTaken?: boolean; cancelled?: true };

export type AuthOutcome =
  // needsEmailConfirmation is set when Supabase's "Confirm email" setting is on:
  // the account exists but has no active session until the user taps the link.
  | { ok: true; needsEmailConfirmation?: boolean }
  // emailTaken lets the UI offer a "Sign in instead" path without parsing strings.
  | AuthFailure;

// Apple and OAuth sign-ins report the signed-in user id, which AuthOutcome does not carry.
type SignInOutcome = { ok: true; userId: string } | AuthFailure;

export type AuthCallbackKind = 'recovery' | 'confirmation';
export type AuthSessionOutcome =
  | { ok: true; kind: AuthCallbackKind; userId: string; email: string | null }
  | (AuthFailure & { sessionUserId?: string });

// serverRevoked is false when the server call failed and only this device was signed out.
// superseded means a newer sign-in began or completed before this sign-out reached
// the SDK; no sign-out was attempted and the newer session is authoritative.
export type SignOutOutcome =
  | { ok: true; serverRevoked: boolean }
  | (AuthFailure & { superseded?: true });

const NOT_CONFIGURED: AuthFailure = {
  ok: false,
  message: 'Cloud accounts are unavailable right now. Please try again later.',
};

// Provider error messages may contain sensitive data; return only a generic UI message.
function authError(_error: { message: string }, fallback: string): AuthFailure {
  console.warn('[tempo] auth error');
  return { ok: false, message: fallback };
}

/** Supabase signals a duplicate email via code (`email_exists` /
 *  `user_already_exists`) or, on older endpoints, the message text. */
function isEmailTaken(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  if (err.code === 'email_exists' || err.code === 'user_already_exists') return true;
  const m = (err.message ?? '').toLowerCase();
  return m.includes('already registered') || m.includes('already been registered') || m.includes('already exists');
}

function isAnonymousUser(user: User | null | undefined): boolean {
  return user?.is_anonymous === true;
}

/** True only when an SDK auth result actually established a session. */
function establishedSession(result: { data: { session: unknown } | null; error: unknown }): boolean {
  return !result.error && Boolean(result.data?.session);
}

export function isPermanentAuthUser<T extends { id?: string | null; is_anonymous?: boolean }>(user: T | null | undefined): user is T & { id: string } {
  return user != null && Boolean(user.id) && user.is_anonymous !== true;
}

/**
 * Create a permanent account. If the current user is anonymous, upgrade them
 * in place (updateUser) so their id — and every session/profile row keyed to
 * it — is preserved. Otherwise fall back to a fresh signUp. Whether either path
 * requires the user to click a verification link depends on the project's
 * "Confirm email" auth setting: when off (dev default), both are instant; when
 * on, `needsEmailConfirmation` tells the UI to show a "check your inbox" state.
 */
export async function signUpOrLinkEmail(email: string, password: string): Promise<AuthOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;

  const { data } = await supabase.auth.getUser();
  if (isAnonymousUser(data.user)) {
    const { data: updateData, error } = await runFencedSessionAuth(() => supabase.auth.updateUser(
      { email, password },
      { emailRedirectTo: AUTH_CALLBACK_URL },
    ), result => !result.error);
    if (error) {
      if (isEmailTaken(error)) {
        return { ok: false, emailTaken: true, message: 'That email already has an account. Sign in instead.' };
      }
      return authError(error, 'Sign-up failed. Please try again.');
    }
    // "Confirm email" on: the change is pending until the link is tapped, so
    // the user's email stays unset on their record in the meantime.
    return { ok: true, needsEmailConfirmation: updateData.user?.email !== email };
  }

  const { data: signUpData, error } = await runFencedSessionAuth(() => supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: AUTH_CALLBACK_URL },
  }), establishedSession);
  if (error) {
    if (isEmailTaken(error)) {
      return { ok: false, emailTaken: true, message: 'That email already has an account. Sign in instead.' };
    }
    return authError(error, 'Sign-up failed. Please try again.');
  }
  // "Confirm email" on: signUp returns a user with no session until verified.
  return { ok: true, needsEmailConfirmation: !signUpData.session };
}

export async function signInWithEmail(email: string, password: string): Promise<AuthOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const { error } = await runFencedSessionAuth(
    () => supabase.auth.signInWithPassword({ email, password }),
    result => !result.error,
  );
  if (error) {
    // Only reachable once "Confirm email" is on; otherwise no account is ever unconfirmed.
    if (error.code === 'email_not_confirmed') {
      return { ok: false, message: 'Check your email to verify your account before signing in.' };
    }
    if (error.code === 'invalid_credentials') {
      return authError(error, 'Incorrect email or password.');
    }
    if (
      error.status === 429
      || error.code === 'over_request_rate_limit'
      || error.code === 'over_email_send_rate_limit'
    ) {
      return authError(error, 'Too many sign-in attempts. Wait a few minutes and try again.');
    }
    if (
      error.name === 'AuthRetryableFetchError'
      || error.status === 0
      || /failed to fetch|network request failed/i.test(error.message)
    ) {
      return authError(error, 'Could not reach Tempo. Check your connection and try again.');
    }
    return authError(error, 'Sign-in failed. Please try again.');
  }
  return { ok: true };
}

export async function sendPasswordReset(email: string): Promise<AuthOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: PASSWORD_REDIRECT_URL });
  if (error) return authError(error, 'Could not send reset email. Please try again.');
  return { ok: true };
}

export async function updatePassword(password: string, recoveryUserId: string): Promise<AuthOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user || data.user.is_anonymous || data.user.id !== recoveryUserId) {
    return { ok: false, message: 'This reset link is no longer verified. Request a new password reset link.' };
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return authError(error, 'Could not update password. Please try again.');
  return { ok: true };
}

// Removes this device's persisted session. Needed offline, where auth-js keeps it.
async function clearPersistedSession(): Promise<void> {
  await authStorage.removeItem(authStorageKey);
  await authStorage.removeItem(`${authStorageKey}-code-verifier`);
}

export async function signOut(): Promise<SignOutOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const requestedAt = authSessionFenceSnapshot();
  const fenced = await runFencedSignOut(async () => {
    // Current session only: a normal sign-out must not revoke the account's other devices.
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (!error) return { ok: true, serverRevoked: true } as SignOutOutcome;
    // Offline, auth-js keeps the persisted session. Remove it, then sign out again: with no
    // session left auth-js sends nothing and emits SIGNED_OUT, so the app state follows.
    try {
      await clearPersistedSession();
      const { error: localError } = await supabase.auth.signOut({ scope: 'local' });
      if (localError) throw localError;
    } catch {
      console.warn('[tempo] local sign-out failed');
      return authError(error, 'Sign-out failed. Please try again.');
    }
    console.warn('[tempo] server sign-out failed; signed out on this device only');
    return { ok: true, serverRevoked: false } as SignOutOutcome;
  }, requestedAt);
  if (!fenced.ran) {
    return {
      ok: false,
      superseded: true,
      message: 'Another sign-in attempt is still finishing. Try signing out again.',
    };
  }
  return fenced.value;
}

/**
 * The three possible truths about a remote deletion. `deleted` is authoritative
 * proof the account is gone. `not-deleted` is authoritative proof it still
 * exists. `unknown` means a destructive step may have happened; callers must
 * preserve local data and route to support.
 */
export type DeleteAccountOutcome =
  | { status: 'deleted'; operationId: string }
  | { status: 'not-deleted'; operationId: string; code: string; message: string }
  | { status: 'unknown'; operationId: string; message: string };

export const UNKNOWN_DELETION_MESSAGE = 'Tempo could not confirm whether your account was deleted. Your local data has been kept. Contact support@focustempo.app before trying again.';

// Server codes from delete-account, sent in the JSON body of a non-2xx reply.
const DELETE_ERROR_MESSAGES = new Map([
  ['apple_reauth_required', 'Confirm with Apple to delete your account. Nothing was deleted.'],
  ['apple_account_mismatch', 'That Apple ID does not match this account. Nothing was deleted.'],
  ['apple_revocation_failed', 'Tempo could not disconnect your Apple ID right now. Your account was not deleted, but some analytics data may already have been removed. Please try again.'],
  ['not_configured', 'Account deletion is unavailable right now. Nothing was deleted.'],
  ['mapping_list_failed', 'Could not delete your account data. Nothing was deleted. Please try again.'],
  ['mapping_churn', 'Could not delete your account data. Nothing was deleted. Please try again.'],
  ['analytics_not_configured', 'Account deletion is unavailable right now. Nothing was deleted.'],
  ['analytics_delete_failed', 'Could not delete your account. Some analytics data may already have been removed. Please try again.'],
  ['unexpected', 'Could not delete your account. Nothing was deleted. Please try again.'],
]);
const DEFAULT_NOT_DELETED_MESSAGE = 'Could not delete your account. Nothing was deleted. Please try again.';

type ParsedDeleteResponse = { status: number; body: unknown } | null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// supabase-js returns the parsed 2xx body in `data`. For a non-2xx reply it
// keeps the fetch Response in FunctionsHttpError.context. Anything else
// (network error, timeout, aborted request) has no response to attribute.
async function readDeleteResponse(
  data: unknown,
  error: unknown,
): Promise<ParsedDeleteResponse> {
  if (!error) return { status: 200, body: data };
  if (!(error instanceof FunctionsHttpError)) return null;
  try {
    return { status: error.context.status, body: await error.context.json() };
  } catch {
    return { status: error.context.status, body: null };
  }
}

/** Permanently deletes the caller's account server-side (auth.users row +
 *  cascading profiles/sessions/live_activity_push_tokens). Irreversible.
 *  Caller identity comes from the session JWT supabase-js attaches
 *  automatically to functions.invoke -- never send a user id in the body.
 *  Apple accounts on iOS pass a fresh authorizationCode from
 *  reauthenticateWithAppleForDeletion; off iOS no code is sent and Apple
 *  revocation is skipped server-side.
 *
 *  `operationId` binds the response to one attempt. A response that does not
 *  echo it exactly is never treated as an authoritative outcome. */
export async function deleteAccount(operationId: string, authorizationCode?: string): Promise<DeleteAccountOutcome> {
  if (!isSupabaseConfigured) {
    return {
      status: 'not-deleted',
      operationId,
      code: 'not_configured',
      message: DELETE_ERROR_MESSAGES.get('not_configured')!,
    };
  }
  let response: ParsedDeleteResponse;
  try {
    const { data, error } = await supabase.functions.invoke('delete-account', {
      body: {
        operationId,
        ...(authorizationCode ? { authorizationCode } : {}),
      },
    });
    response = await readDeleteResponse(data, error);
  } catch {
    response = null;
  }

  const body = response?.body;
  const echoedOperationId = isRecord(body) && typeof body.operationId === 'string' ? body.operationId : null;
  const outcome = isRecord(body) && typeof body.outcome === 'string' ? body.outcome : null;
  const isBound = echoedOperationId === operationId;

  if (response !== null && response.status >= 200 && response.status < 300
    && isBound && outcome === 'deleted' && isRecord(body) && body.ok === true) {
    return { status: 'deleted', operationId };
  }

  if (response !== null && response.status >= 400 && isBound && outcome === 'not_deleted'
    && isRecord(body) && body.ok === false && typeof body.code === 'string' && body.code.length > 0) {
    const code = body.code;
    return {
      status: 'not-deleted',
      operationId,
      code,
      message: DELETE_ERROR_MESSAGES.get(code) ?? DEFAULT_NOT_DELETED_MESSAGE,
    };
  }

  // Contradictory, malformed, unattributable or transport-level results are all
  // unknown. Log the category only; never a body, code or provider message.
  console.warn('[tempo] account deletion outcome: unknown');
  return { status: 'unknown', operationId, message: UNKNOWN_DELETION_MESSAGE };
}

// The browser result and the deep-link listener both exchange the same PKCE code, and the second exchange fails.
// shortcut: caches only the user id per OAuth code, for the process lifetime and not cleared on sign-out; upgrade if the cache must be bounded or cleared at sign-out
type CodeExchange = { userId: string | undefined; error: { message: string } | null };
const codeExchanges = new Map<string, Promise<CodeExchange>>();

// Keeps only the fields callers read, so no session or token is retained.
async function exchangeCode(code: string): Promise<CodeExchange> {
  const { data, error } = await runFencedSessionAuth(
    () => supabase.auth.exchangeCodeForSession(code),
    establishedSession,
  );
  return { userId: data.session?.user.id, error };
}

// Shared by the OAuth callers only. A failed exchange is dropped so the next delivery of that code can retry it.
function exchangeCodeOnce(code: string): Promise<CodeExchange> {
  let exchange = codeExchanges.get(code);
  if (!exchange) {
    exchange = exchangeCode(code);
    codeExchanges.set(code, exchange);
    exchange.then(({ error }) => { if (error) codeExchanges.delete(code); }, () => codeExchanges.delete(code));
  }
  return exchange;
}

function hasRawSessionTokenParams(query: URLSearchParams, hash: URLSearchParams): boolean {
  return ['access_token', 'refresh_token', 'token_type'].some(name => query.has(name) || hash.has(name));
}

export async function signInWithOAuth(provider: OAuthProvider): Promise<SignInOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const redirectTo = Linking.createURL('auth-callback');

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) return authError(error, 'Sign-in failed. Please try again.');
  if (!data?.url) return { ok: false, message: 'Could not start sign-in.' };

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success' || !result.url) {
    return { ok: false, cancelled: true, message: 'Sign-in was cancelled.' };
  }

  let callbackUrl: URL;
  try {
    callbackUrl = new URL(result.url);
  } catch {
    return { ok: false, message: 'Sign-in failed. Please try again.' };
  }
  const callbackKind = getAuthCallbackKind(result.url, redirectTo);
  const callbackHash = new URLSearchParams(callbackUrl.hash.slice(1));
  if (callbackKind !== 'confirmation' || callbackUrl.searchParams.has('type') || callbackHash.has('type')) {
    console.warn('[tempo] OAuth redirect did not match the expected callback route');
    return { ok: false, message: 'Sign-in failed. Please try again.' };
  }
  if (hasRawSessionTokenParams(callbackUrl.searchParams, callbackHash)) {
    console.warn('[tempo] OAuth redirect contained raw session token parameters');
    return { ok: false, message: 'Sign-in failed. Please try again.' };
  }
  const returnedParams = Linking.parse(result.url).queryParams ?? {};
  const code = returnedParams.code;
  if (typeof code !== 'string') {
    // The provider/Supabase redirected without a code — surface *why* instead of
    // a generic message. OAuth error redirects carry error/error_description.
    const oauthError = returnedParams.error_description ?? returnedParams.error;
    if (typeof oauthError === 'string') {
      console.warn('[tempo] OAuth redirect returned an error');
      return { ok: false, message: 'Sign-in failed. Please try again.' };
    }
    console.warn('[tempo] OAuth redirect had no code and no error');
    return { ok: false, message: 'No authorization code returned.' };
  }
  const { userId, error: exErr } = await exchangeCodeOnce(code);
  if (exErr || !userId) {
    console.warn('[tempo] OAuth code exchange failed');
    return { ok: false, message: 'Sign-in failed. Please try again.' };
  }
  return { ok: true, userId };
}

let _appleAuthMod: any = undefined; // eslint-disable-line @typescript-eslint/no-explicit-any

function getAppleAuthModule(): any {
  if (_appleAuthMod !== undefined) return _appleAuthMod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    _appleAuthMod = require('expo-apple-authentication');
  } catch {
    _appleAuthMod = null;
  }
  return _appleAuthMod;
}

/** Native Sign in with Apple on iOS: no browser tab, no visible auth URL.
 *  Falls back to the OAuth web flow on Android/web where Apple has no native SDK. */
export async function signInWithAppleNative(): Promise<SignInOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;

  const mod = Platform.OS === 'ios' ? getAppleAuthModule() : null;
  if (!mod) return signInWithOAuth('apple');

  const AppleAuthentication = mod;
  try {
    // Apple's native request expects a SHA-256 hash of the nonce; the raw value
    // goes to Supabase, which hashes it again to verify against the ID token.
    const rawNonce = Crypto.randomUUID();
    const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);

    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
    if (!credential.identityToken) return { ok: false, message: 'Apple did not return an identity token.' };

    const { data, error } = await runFencedSessionAuth(() => supabase.auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken,
      nonce: rawNonce,
    }), establishedSession);
    if (error) return authError(error, 'Sign-in failed. Please try again.');

    // Apple only sends the name on the very first sign-in; save it before it's gone.
    if (credential.fullName?.givenName || credential.fullName?.familyName) {
      const fullName = [credential.fullName.givenName, credential.fullName.familyName].filter(Boolean).join(' ');
      await supabase.auth.updateUser({
        data: { full_name: fullName, given_name: credential.fullName.givenName, family_name: credential.fullName.familyName },
      });
    }
    return { ok: true, userId: data.session.user.id };
  } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (err?.code === 'ERR_REQUEST_CANCELED') return { ok: false, cancelled: true, message: 'Sign in was cancelled.' };
    return authError(
      { message: `${err?.code ?? 'no code'} ${err?.message ?? ''}`.trim() },
      'Apple sign-in failed. Please try again.'
    );
  }
}

/** A fresh Apple authorization code for deleteAccount on iOS; never signs in or
 *  touches the session. Off iOS there is no native Apple confirmation sheet,
 *  and the server accepts deletion without a code, so deletion proceeds with no
 *  authorizationCode instead of being blocked. */
export async function reauthenticateWithAppleForDeletion(): Promise<{ ok: true; authorizationCode?: string } | AuthFailure> {
  const mod = Platform.OS === 'ios' ? getAppleAuthModule() : null;
  if (!mod) {
    if (Platform.OS !== 'ios') return { ok: true };
    return { ok: false, message: 'Confirm with Apple is unavailable on this device. Nothing was deleted.' };
  }

  const notConfirmed = 'Apple did not confirm your account. Nothing was deleted.';
  try {
    // No scopes: Apple only has to issue the authorization code.
    const credential = await mod.signInAsync({ requestedScopes: [] });
    if (!credential.authorizationCode) return { ok: false, message: notConfirmed };
    return { ok: true, authorizationCode: credential.authorizationCode };
  } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (err?.code === 'ERR_REQUEST_CANCELED') {
      return { ok: false, cancelled: true, message: 'Confirmation was cancelled. Nothing was deleted.' };
    }
    console.warn('[tempo] Apple deletion confirmation failed');
    return { ok: false, message: notConfirmed };
  }
}

/** True when the signed-in account has an Apple identity. Reads the local session, so it works offline. */
export async function isAppleAccount(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.identities?.some(identity => identity.provider === 'apple') ?? false;
  } catch {
    return false;
  }
}

/** Compare only route fields: OAuth payload query/hash values cannot change the return route. */
function isSameUrlRoute(url: URL, expected: URL): boolean {
  return !url.username && !url.password && !expected.username && !expected.password
    && url.protocol === expected.protocol
    && url.hostname === expected.hostname
    && url.port === expected.port
    && url.pathname === expected.pathname;
}

/** Classify the app's auth callback routes and Supabase auth types. Token/session
 * verification happens separately before navigation. OAuth may pass its exact
 * Linking.createURL return target to cover runtime-specific Expo Go/web URLs. */
export function getAuthCallbackKind(url: string | null | undefined, oauthRedirectTo?: string): AuthCallbackKind | null {
  if (!url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  let exactOAuthRoute = false;
  if (oauthRedirectTo !== undefined) {
    try {
      exactOAuthRoute = isSameUrlRoute(parsed, new URL(oauthRedirectTo));
    } catch {
      return null;
    }
    if (!exactOAuthRoute) return null;
  } else if (!['tempo:', 'exp+tempo:'].includes(parsed.protocol.toLowerCase()) || parsed.username || parsed.password || parsed.port) {
    return null;
  }
  const recoveryRoute = parsed.hostname === 'reset-password' && ['', '/'].includes(parsed.pathname);
  const confirmationRoute = (parsed.hostname === 'auth' && ['/callback', '/callback/'].includes(parsed.pathname))
    || (parsed.hostname === 'auth-callback' && ['', '/'].includes(parsed.pathname))
    || exactOAuthRoute;
  if (!recoveryRoute && !confirmationRoute) return null;

  const queryType = parsed.searchParams.get('type')?.toLowerCase();
  const hashType = new URLSearchParams(parsed.hash.slice(1)).get('type')?.toLowerCase();
  const callbackType = queryType ?? hashType;
  if (callbackType === 'recovery' || recoveryRoute) return 'recovery';
  if (callbackType === 'signup' || callbackType === 'email_change' || callbackType === 'email') return 'confirmation';
  return 'confirmation';
}

/** Turn a recognized Supabase callback into a verified permanent-user session.
 * detectSessionInUrl is off, so PKCE/OTP links are handled here. */
export async function establishSessionFromUrl(url: string): Promise<AuthSessionOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const kind = getAuthCallbackKind(url);
  if (!kind) return { ok: false, message: 'This account link is not recognized.' };
  const parsed = new URL(url);
  const hashParams = new URLSearchParams(parsed.hash.slice(1));
  if (hasRawSessionTokenParams(parsed.searchParams, hashParams)) {
    return { ok: false, message: 'This account link is incomplete or expired. Request a new link.' };
  }
  const qp = (Linking.parse(url).queryParams ?? {}) as Record<string, string | undefined>;
  const oauthRoute = parsed.hostname === 'auth-callback';
  const typed = parsed.searchParams.has('type') || hashParams.has('type');
  let sessionError: { message: string } | null = null;
  let sessionUserId: string | undefined;

  if (qp.token_hash && !oauthRoute) {
    const tokenHash = qp.token_hash;
    const otpType = qp.type === 'email_change' || qp.type === 'email' || qp.type === 'signup' || qp.type === 'recovery'
      ? qp.type
      : kind === 'recovery' ? 'recovery' : 'signup';
    const { data, error } = await runFencedSessionAuth(() => supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: otpType,
    }), establishedSession);
    sessionUserId = data.session?.user.id;
    sessionError = error;
  } else if (qp.code) {
    // Only an untyped OAuth callback shares the memo. signInWithOAuth shares its browser result whatever the type.
    // A typed callback, or a code on any other route, is exchanged directly, so a repeat is rejected rather than answered from the memo.
    const exchanged = oauthRoute && !typed ? await exchangeCodeOnce(qp.code) : await exchangeCode(qp.code);
    sessionUserId = exchanged.userId;
    sessionError = exchanged.error;
  } else {
    return { ok: false, message: 'This account link is incomplete or expired. Request a new link.' };
  }

  if (sessionError) {
    console.warn('[tempo] auth callback verification failed');
    return { ok: false, message: 'Could not verify this account link. Request a new link and try again.' };
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || data.user.is_anonymous || (sessionUserId && data.user.id !== sessionUserId)) {
    return {
      ok: false,
      message: 'This account link did not establish a verified account session.',
      ...(sessionUserId ? { sessionUserId } : {}),
    };
  }
  return { ok: true, kind, userId: data.user.id, email: data.user.email ?? null };
}
