// Supabase auth helpers for Tempo account wiring. Uses the shared client; only
// the publishable key is ever referenced (never a service key). Account auth is
// OAuth-only for this project.
import type { Session, User } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase, isSupabaseConfigured } from './client';

WebBrowser.maybeCompleteAuthSession();

export type OAuthProvider = 'apple' | 'google';

export type AuthOutcome =
  | { ok: true }
  | { ok: false; message: string; emailTaken?: boolean };

const NOT_CONFIGURED: AuthOutcome = {
  ok: false,
  message: 'Cloud accounts are unavailable right now. Please try again later.',
};

// Provider error messages (Supabase/Google SDKs) aren't meant for end users and
// shouldn't be rendered verbatim. Log the raw message for debugging, return a
// generic one for the UI.
function authError(error: { message: string }, fallback: string): AuthOutcome {
  console.warn('[tempo] auth error:', error.message);
  return { ok: false, message: fallback };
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

export async function signOut(): Promise<AuthOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const { error } = await supabase.auth.signOut();
  if (error) return authError(error, 'Sign-out failed. Please try again.');
  return { ok: true };
}

export async function signInWithOAuth(provider: OAuthProvider): Promise<AuthOutcome> {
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
    return { ok: false, message: 'Sign-in was cancelled.' };
  }

  const code = Linking.parse(result.url).queryParams?.code;
  if (typeof code !== 'string') return { ok: false, message: 'No authorization code returned.' };
  const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
  if (exErr) return authError(exErr, 'Sign-in failed. Please try again.');
  return { ok: true };
}

let _googleSignInMod: any = undefined; // eslint-disable-line @typescript-eslint/no-explicit-any
let _googleConfigured = false;

function getGoogleSignInModule(): any {
  if (_googleSignInMod !== undefined) return _googleSignInMod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    _googleSignInMod = require('@react-native-google-signin/google-signin');
  } catch {
    _googleSignInMod = null;
  }
  return _googleSignInMod;
}

export async function signInWithGoogleNative(): Promise<AuthOutcome> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;

  const mod = Platform.OS === 'web' ? null : getGoogleSignInModule();
  if (!mod) return signInWithOAuth('google');

  const { GoogleSignin, isSuccessResponse, isErrorWithCode, statusCodes } = mod;
  if (!_googleConfigured) {
    _googleConfigured = true;
    GoogleSignin.configure({
      webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
      iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    });
  }

  try {
    if (Platform.OS === 'android') {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return { ok: false, message: 'Sign-in was cancelled.' };

    const { idToken } = response.data;
    if (!idToken) return { ok: false, message: 'Google did not return an ID token.' };
    const { accessToken } = await GoogleSignin.getTokens();

    const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken, access_token: accessToken });
    if (error) return authError(error, 'Sign-in failed. Please try again.');
    return { ok: true };
  } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (isErrorWithCode(err) && err.code === statusCodes.SIGN_IN_CANCELLED) {
      return { ok: false, message: 'Sign-in was cancelled.' };
    }
    return { ok: false, message: 'Google sign-in failed.' };
  }
}
