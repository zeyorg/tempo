// Sign in with Apple revocation before account deletion (delete-account).
//
// Drives the pure helper the function ships, with fetch and SubtleCrypto
// injected. index.ts needs Deno, so it is covered by `deno check` and by the
// config assertion at the bottom.
import fs from 'fs';
import path from 'path';
import { revokeAppleSignIn } from '../supabase/functions/_shared/appleSignInRevocation';
import type { AppleRevocationFailure, AppleRevocationResult } from '../supabase/functions/_shared/appleSignInRevocation';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const TEAM_ID = 'TEAM123456';
const KEY_ID = 'KEY1234567';
const CLIENT_ID = 'com.tempo.app';
const APPLE_SUB = '001234.0123456789abcdef.0123';
const AUTH_CODE = 'authcode-from-native-sign-in';
const REFRESH_TOKEN = 'refresh-token-from-apple';
const TOKEN_URL = 'https://appleid.apple.com/auth/token';
const REVOKE_URL = 'https://appleid.apple.com/auth/revoke';

type Call = { url: string; method: string; contentType: string; params: URLSearchParams };
type Reply = { status: number; body?: unknown };
type Input = Parameters<typeof revokeAppleSignIn>[0];

/** A P-256 key in the same PKCS8 PEM form as Apple's .p8 file. */
async function generateKey() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const body = der.toString('base64').replace(/(.{64})/g, '$1\n');
  return { pem: `-----BEGIN PRIVATE KEY-----\n${body}\n-----END PRIVATE KEY-----\n`, publicKey: pair.publicKey };
}
const keyPromise = generateKey();

/** Apple's token response. Claim overrides replace the id_token claims. */
function tokenReply(claims: Record<string, unknown> = {}): Reply {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  // The helper reads id_token claims without a signature check, so the test token is unsigned.
  const idToken = [
    encode({ alg: 'RS256', kid: 'test' }),
    encode({ iss: 'https://appleid.apple.com', aud: CLIENT_ID, sub: APPLE_SUB, iat: now, exp: now + 600, ...claims }),
    'c2ln',
  ].join('.');
  return {
    status: 200,
    body: { access_token: 'access-token', token_type: 'Bearer', expires_in: 3600, refresh_token: REFRESH_TOKEN, id_token: idToken },
  };
}

/** Answers each request in order and records what the helper sent. */
function fakeApple(replies: Reply[]) {
  const calls: Call[] = [];
  const fetch = async (url: string, init: RequestInit): Promise<Response> => {
    const headers = init.headers as Record<string, string>;
    calls.push({ url, method: String(init.method), contentType: headers['Content-Type'], params: new URLSearchParams(String(init.body)) });
    const reply = replies.shift();
    if (!reply) throw new Error(`unexpected request to ${url}`);
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), { status: reply.status });
  };
  return { fetch, calls };
}

/** Runs the helper with a fully configured environment unless `options` overrides it. */
async function run(replies: Reply[], options: { input?: Partial<Input>; env?: Record<string, string | undefined> } = {}) {
  const key = await keyPromise;
  const environment: Record<string, string | undefined> = {
    APPLE_SIGNIN_PRIVATE_KEY: key.pem,
    APPLE_SIGNIN_KEY_ID: KEY_ID,
    APPLE_TEAM_ID: TEAM_ID,
    APPLE_CLIENT_ID: CLIENT_ID,
    ...options.env,
  };
  const apple = fakeApple(replies);
  const result = await revokeAppleSignIn(
    {
      identities: [{ provider: 'apple', identity_data: { sub: APPLE_SUB } }],
      authorizationCode: AUTH_CODE,
      getEnv: (name) => environment[name],
      ...options.input,
    },
    { fetch: apple.fetch, subtle: crypto.subtle },
  );
  return { result, calls: apple.calls, publicKey: key.publicKey };
}

/** Narrows to the failure; fails the test with the actual result otherwise. */
function expectFailure(result: AppleRevocationResult): AppleRevocationFailure {
  if (result.ok) throw new Error(`expected a failure, got ${JSON.stringify(result)}`);
  return result;
}

test('a caller with no Apple identity skips Apple even when Apple config is missing', async () => {
  const { result, calls } = await run([], {
    input: { identities: [{ provider: 'email', identity_data: {} }] },
    env: { APPLE_TEAM_ID: undefined },
  });
  assert.deepStrictEqual(result, { ok: true });
  assert.strictEqual(calls.length, 0);
});

test('an Apple caller without an authorizationCode is asked to sign in again, with no network call', async () => {
  const { result, calls } = await run([], { input: { authorizationCode: undefined } });
  const failure = expectFailure(result);
  assert.strictEqual(failure.status, 400);
  assert.strictEqual(failure.body.code, 'apple_reauth_required');
  assert.strictEqual(typeof failure.body.message, 'string');
  assert.strictEqual(calls.length, 0);
});

test('missing Apple config fails closed with not_configured before any network call', async () => {
  const { result, calls } = await run([], { env: { APPLE_TEAM_ID: undefined } });
  const failure = expectFailure(result);
  assert.strictEqual(failure.status, 503);
  assert.deepStrictEqual(failure.body, { code: 'not_configured' });
  assert.strictEqual(calls.length, 0);
});

test('a private key that cannot be imported fails closed with not_configured before any network call', async () => {
  const { result, calls } = await run([], {
    env: { APPLE_SIGNIN_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\nbm90IGEga2V5\n-----END PRIVATE KEY-----' },
  });
  const failure = expectFailure(result);
  assert.strictEqual(failure.status, 503);
  assert.deepStrictEqual(failure.body, { code: 'not_configured' });
  assert.strictEqual(calls.length, 0);
});

test('a PEM stored with literal \\n sequences instead of newlines still signs', async () => {
  const { pem } = await keyPromise;
  const { result } = await run([tokenReply(), { status: 200 }], {
    env: { APPLE_SIGNIN_PRIVATE_KEY: pem.replace(/\n/g, '\\n') },
  });
  assert.deepStrictEqual(result, { ok: true });
});

test('the client_secret is an ES256 JWT with kid, iss, sub, aud, iat and a short exp', async () => {
  const { result, calls, publicKey } = await run([tokenReply(), { status: 200 }]);
  assert.deepStrictEqual(result, { ok: true });
  const [headerPart, payloadPart, signaturePart] = (calls[0].params.get('client_secret') ?? '').split('.');
  const header = JSON.parse(Buffer.from(headerPart, 'base64url').toString('utf8'));
  const claims = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
  assert.deepStrictEqual(header, { alg: 'ES256', kid: KEY_ID });
  assert.strictEqual(claims.iss, TEAM_ID);
  assert.strictEqual(claims.aud, 'https://appleid.apple.com');
  assert.strictEqual(claims.sub, CLIENT_ID);
  const now = Math.floor(Date.now() / 1000);
  assert.ok(Math.abs(claims.iat - now) <= 5, 'iat should be the current time');
  assert.ok(claims.exp > now && claims.exp - now <= 15777000, 'exp must be in the future and at most six months out');
  const signature = new Uint8Array(Buffer.from(signaturePart, 'base64url'));
  const signed = new TextEncoder().encode(`${headerPart}.${payloadPart}`);
  assert.strictEqual(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, signature, signed), true);
});

test('the code exchange posts client_id, client_secret, code and grant_type as form data, with no redirect_uri', async () => {
  const { calls } = await run([tokenReply(), { status: 200 }]);
  const exchange = calls[0];
  assert.strictEqual(exchange.url, TOKEN_URL);
  assert.strictEqual(exchange.method, 'POST');
  assert.strictEqual(exchange.contentType, 'application/x-www-form-urlencoded');
  assert.deepStrictEqual([...exchange.params.keys()].sort(), ['client_id', 'client_secret', 'code', 'grant_type']);
  assert.strictEqual(exchange.params.get('client_id'), CLIENT_ID);
  assert.strictEqual(exchange.params.get('code'), AUTH_CODE);
  assert.strictEqual(exchange.params.get('grant_type'), 'authorization_code');
});

test('a non-2xx code exchange fails with apple_revocation_failed and never revokes', async () => {
  const { result, calls } = await run([{ status: 400, body: { error: 'invalid_grant' } }]);
  const failure = expectFailure(result);
  assert.strictEqual(failure.status, 502);
  assert.deepStrictEqual(failure.body, { code: 'apple_revocation_failed' });
  assert.strictEqual(calls.length, 1);
});

test('an id_token for a different Apple subject fails closed with apple_account_mismatch and does not revoke', async () => {
  const { result, calls } = await run([tokenReply({ sub: '999999.someone.else' })]);
  const failure = expectFailure(result);
  assert.strictEqual(failure.status, 403);
  assert.deepStrictEqual(failure.body, { code: 'apple_account_mismatch' });
  assert.strictEqual(calls.length, 1);
});

test('an Apple identity with no stored subject fails closed with apple_account_mismatch', async () => {
  const { result, calls } = await run([tokenReply()], { input: { identities: [{ provider: 'apple', identity_data: {} }] } });
  const failure = expectFailure(result);
  assert.strictEqual(failure.status, 403);
  assert.deepStrictEqual(failure.body, { code: 'apple_account_mismatch' });
  assert.strictEqual(calls.length, 1);
});

test('an id_token with the wrong issuer or audience fails closed with apple_account_mismatch', async () => {
  for (const claims of [{ iss: 'https://evil.example' }, { aud: 'com.other.app' }]) {
    const { result, calls } = await run([tokenReply(claims)]);
    const failure = expectFailure(result);
    assert.strictEqual(failure.status, 403, JSON.stringify(claims));
    assert.strictEqual(calls.length, 1, JSON.stringify(claims));
  }
});

test('an expired id_token fails closed with apple_account_mismatch', async () => {
  const { result, calls } = await run([tokenReply({ exp: Math.floor(Date.now() / 1000) - 60 })]);
  const failure = expectFailure(result);
  assert.strictEqual(failure.status, 403);
  assert.strictEqual(calls.length, 1);
});

test('an id_token that is not a JWT fails closed with apple_revocation_failed and does not revoke', async () => {
  const { result, calls } = await run([{ status: 200, body: { id_token: 'not-a-jwt', refresh_token: REFRESH_TOKEN } }]);
  const failure = expectFailure(result);
  assert.strictEqual(failure.status, 502);
  assert.deepStrictEqual(failure.body, { code: 'apple_revocation_failed' });
  assert.strictEqual(calls.length, 1);
});

test('the revoke posts client_id, client_secret, token and token_type_hint=refresh_token as form data', async () => {
  const { calls } = await run([tokenReply(), { status: 200 }]);
  const revoke = calls[1];
  assert.strictEqual(revoke.url, REVOKE_URL);
  assert.strictEqual(revoke.method, 'POST');
  assert.strictEqual(revoke.contentType, 'application/x-www-form-urlencoded');
  assert.deepStrictEqual([...revoke.params.keys()].sort(), ['client_id', 'client_secret', 'token', 'token_type_hint']);
  assert.strictEqual(revoke.params.get('token'), REFRESH_TOKEN);
  assert.strictEqual(revoke.params.get('token_type_hint'), 'refresh_token');
});

test('a non-2xx revoke fails with apple_revocation_failed', async () => {
  const { result, calls } = await run([tokenReply(), { status: 400, body: { error: 'invalid_request' } }]);
  const failure = expectFailure(result);
  assert.strictEqual(failure.status, 502);
  assert.deepStrictEqual(failure.body, { code: 'apple_revocation_failed' });
  assert.strictEqual(calls.length, 2);
});

test('a full run exchanges the code, verifies the id_token, revokes the refresh token and reports ok', async () => {
  const { result, calls } = await run([tokenReply(), { status: 200 }]);
  assert.deepStrictEqual(result, { ok: true });
  assert.deepStrictEqual(calls.map((call) => call.url), [TOKEN_URL, REVOKE_URL]);
});

test('delete-account keeps verify_jwt = true in config.toml', () => {
  const config = fs.readFileSync(path.join(__dirname, '../supabase/config.toml'), 'utf8');
  const section = config.split(/^(?=\[)/m).find((block) => block.startsWith('[functions.delete-account]'));
  if (!section) throw new Error('no [functions.delete-account] section in config.toml');
  assert.match(section, /^verify_jwt = true\s*$/m);
});
