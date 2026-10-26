// Revokes a user's Sign in with Apple grant before their account is deleted.
//
// Pure logic only: no Deno globals or imports, so the Node test runner can load
// this file. fetch and SubtleCrypto are injected; delete-account/index.ts passes
// the real ones.
//
// Apple REST API, verified against developer.apple.com: client_secret is an
// ES256 JWT (header alg + kid; claims iss = Team ID, iat, exp at most six months
// out, aud = https://appleid.apple.com, sub = client_id). Token exchange and
// revoke are form-urlencoded POSTs. Native sign-in has no redirect_uri, so none
// is sent.

const APPLE_ISSUER = 'https://appleid.apple.com';
const TOKEN_URL = `${APPLE_ISSUER}/auth/token`;
const REVOKE_URL = `${APPLE_ISSUER}/auth/revoke`;
// Minted per request and used within seconds, so a short lifetime costs nothing.
const CLIENT_SECRET_TTL_SECONDS = 300;
const APPLE_HTTP_TIMEOUT_MS = 10_000;

export type AppleRevocationFailure = {
  ok: false;
  status: 400 | 403 | 502 | 503;
  body: { code: string; message?: string };
  /** Short server-log category. Never a token, code or key. */
  stage: 'reauth' | 'config' | 'exchange' | 'id_token' | 'subject' | 'revoke';
};
export type AppleRevocationResult = { ok: true } | AppleRevocationFailure;

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;
type SigningConfig = { privateKeyPem: string; keyId: string; teamId: string; clientId: string };

/**
 * Revokes the Apple grant behind the account's Apple identity. An account with
 * no Apple identity returns ok without any network call. Any failure leaves the
 * grant in place; the caller decides whether deletion continues.
 */
export async function revokeAppleSignIn(
  input: {
    identities?: ReadonlyArray<{ provider: string; identity_data?: Record<string, unknown> | null }> | null;
    authorizationCode?: unknown;
    getEnv: (name: string) => string | undefined;
  },
  deps: { fetch: FetchLike; subtle: SubtleCrypto },
): Promise<AppleRevocationResult> {
  const apple = input.identities?.find((identity) => identity.provider === 'apple');
  if (!apple) return { ok: true };

  const { authorizationCode } = input;
  if (typeof authorizationCode !== 'string' || authorizationCode === '') {
    return fail(400, 'apple_reauth_required', 'reauth', 'Sign in with Apple again to confirm account deletion.');
  }

  const config = signingConfig(input.getEnv);
  if (!config) return fail(503, 'not_configured', 'config');
  let clientSecret: string;
  try {
    clientSecret = await createClientSecret(config, deps.subtle);
  } catch {
    // An unparseable or non-P-256 key is caught here, before any request leaves.
    return fail(503, 'not_configured', 'config');
  }
  const client = { client_id: config.clientId, client_secret: clientSecret };

  const exchanged = await postForm(deps.fetch, TOKEN_URL, { ...client, code: authorizationCode, grant_type: 'authorization_code' });
  const tokens = (exchanged ? await exchanged.json().catch(() => null) : null) as { id_token?: unknown; refresh_token?: unknown } | null;
  const idToken = tokens?.id_token;
  const refreshToken = tokens?.refresh_token;
  if (typeof idToken !== 'string' || typeof refreshToken !== 'string') {
    return fail(502, 'apple_revocation_failed', 'exchange');
  }

  const claims = decodeJwtPayload(idToken);
  if (!claims) return fail(502, 'apple_revocation_failed', 'id_token');
  // Checked before revoking: this refresh token may belong to a different Apple account.
  if (!isCallersAppleToken(claims, config.clientId, apple.identity_data?.sub)) {
    return fail(403, 'apple_account_mismatch', 'subject');
  }

  const revoked = await postForm(deps.fetch, REVOKE_URL, { ...client, token: refreshToken, token_type_hint: 'refresh_token' });
  return revoked ? { ok: true } : fail(502, 'apple_revocation_failed', 'revoke');
}

function fail(status: AppleRevocationFailure['status'], code: string, stage: AppleRevocationFailure['stage'], message?: string): AppleRevocationFailure {
  return { ok: false, status, stage, body: message ? { code, message } : { code } };
}

function signingConfig(getEnv: (name: string) => string | undefined): SigningConfig | null {
  const privateKeyPem = getEnv('APPLE_SIGNIN_PRIVATE_KEY');
  const keyId = getEnv('APPLE_SIGNIN_KEY_ID');
  const teamId = getEnv('APPLE_TEAM_ID');
  const clientId = getEnv('APPLE_CLIENT_ID');
  return privateKeyPem && keyId && teamId && clientId ? { privateKeyPem, keyId, teamId, clientId } : null;
}

/** Resolves to the response only for a 2xx; any network error or non-2xx is null. */
async function postForm(fetchFn: FetchLike, url: string, params: Record<string, string>): Promise<Response | null> {
  try {
    const response = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(),
      signal: AbortSignal.timeout(APPLE_HTTP_TIMEOUT_MS),
    });
    return response.ok ? response : null;
  } catch {
    return null;
  }
}

/** WebCrypto returns the raw r||s signature, which is the JWS ES256 form (not DER). */
async function createClientSecret(config: SigningConfig, subtle: SubtleCrypto): Promise<string> {
  const key = await subtle.importKey('pkcs8', pemToDer(config.privateKeyPem), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const signingInput = [
    encodeSegment({ alg: 'ES256', kid: config.keyId }),
    encodeSegment({ iss: config.teamId, iat: now, exp: now + CLIENT_SECRET_TTL_SECONDS, aud: APPLE_ISSUER, sub: config.clientId }),
  ].join('.');
  const signature = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

function pemToDer(pem: string) {
  // Env vars often hold a PEM with literal \n sequences instead of newlines.
  const base64 = pem.replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

/** Reads the claims without checking the signature. Safe only because the token came straight from Apple's token endpoint over TLS (OIDC Core 3.1.3.7). */
function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  try {
    const claims: unknown = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1])));
    return typeof claims === 'object' && claims !== null ? (claims as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function isCallersAppleToken(claims: Record<string, unknown>, clientId: string, subject: unknown): boolean {
  return claims.iss === APPLE_ISSUER &&
    claims.aud === clientId &&
    typeof claims.exp === 'number' && claims.exp > Math.floor(Date.now() / 1000) &&
    typeof subject === 'string' && subject !== '' && claims.sub === subject;
}

function encodeSegment(value: unknown): string {
  return base64UrlEncode(new TextEncoder().encode(JSON.stringify(value)));
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}
