// Pure, dependency-free guards shared by the two Live Activity Edge Functions.
//
// Deliberately free of Deno/npm/jsr imports and of any top-level environment
// reads so the Node test runner (tests/run-tests.cjs, which transpiles TS to
// CommonJS) can import this file directly. All IO lives in the function
// handlers; everything decision-shaped lives here so it is testable.
//
// tsconfig excludes supabase/functions/**, so this file is not part of the app
// typecheck -- it is checked only through the tests that import it.

export const REGISTRATION_LIMITS = {
  /** Longest rep we will ever arm a target-crossing push for. */
  MAX_TARGET_MINUTES: 480,
  MIN_TARGET_MINUTES: 1,
  /** A virtualStartDate older than this is a replay or a clock-skewed client. */
  MAX_START_AGE_MS: 24 * 60 * 60 * 1000,
  /** Small forward window absorbs benign device clock skew only. */
  MAX_START_FUTURE_MS: 60 * 60 * 1000,
  /** Registrations accepted per account per rolling window before 429. */
  MAX_REGISTRATIONS_PER_WINDOW: 20,
  RATE_LIMIT_WINDOW_MS: 60 * 60 * 1000,
} as const;

/** Header the pg_cron job sends and send-live-activity-push verifies. */
export const SCHEDULER_SECRET_HEADER = 'x-tempo-scheduler-secret';

const ID_PATTERN = /^[A-Za-z0-9_-]{8,256}$/;
// APNs Live Activity push tokens are hex. Length varies by iOS version, so the
// bound is generous but still rejects free-form junk.
const PUSH_TOKEN_PATTERN = /^[0-9a-fA-F]{64,512}$/;

export type RegistrationInput = {
  activityId: string;
  deviceId: string;
  token: string;
  apnsEnvironment: 'sandbox' | 'production';
  virtualStartDate: string;
  targetMinutes: number;
};

export type ValidatedRegistration = RegistrationInput & {
  startDate: Date;
  targetAt: Date;
};

export type ActivityDeactivationInput = Pick<RegistrationInput, 'activityId' | 'deviceId'>;
export type ActivityRestoreInput = ActivityDeactivationInput & { deactivatedAt: string; rollbackToken: string };
export const ACCOUNT_CHANGE_ROLLBACK_TTL_MS = 10 * 60 * 1000;

export type GuardFailure = { ok: false; status: number; error: string };
export type GuardSuccess<T> = { ok: true; value: T };
export type GuardResult<T> = GuardSuccess<T> | GuardFailure;

function fail(status: number, error: string): GuardFailure {
  return { ok: false, status, error };
}

/** Rejects malformed ids, non-hex push tokens, out-of-range target durations,
 *  and virtualStartDates outside a tight window around now. Every field is
 *  client-supplied, so nothing here is trusted without a check. */
export function validateRegistrationPayload(
  body: unknown,
  nowMs: number,
): GuardResult<ValidatedRegistration> {
  if (typeof body !== 'object' || body === null) {
    return fail(400, 'invalid payload');
  }
  const { activityId, deviceId, token, apnsEnvironment, virtualStartDate, targetMinutes } =
    body as Record<string, unknown>;

  if (typeof activityId !== 'string' || !ID_PATTERN.test(activityId)) {
    return fail(400, 'invalid activityId');
  }
  if (typeof deviceId !== 'string' || !ID_PATTERN.test(deviceId)) {
    return fail(400, 'invalid deviceId');
  }
  if (typeof token !== 'string' || !PUSH_TOKEN_PATTERN.test(token)) {
    return fail(400, 'invalid push token');
  }
  if (apnsEnvironment !== 'sandbox' && apnsEnvironment !== 'production') {
    return fail(400, 'invalid apnsEnvironment');
  }
  if (
    typeof targetMinutes !== 'number' ||
    !Number.isFinite(targetMinutes) ||
    !Number.isInteger(targetMinutes) ||
    targetMinutes < REGISTRATION_LIMITS.MIN_TARGET_MINUTES ||
    targetMinutes > REGISTRATION_LIMITS.MAX_TARGET_MINUTES
  ) {
    return fail(400, 'invalid targetMinutes');
  }
  if (typeof virtualStartDate !== 'string') {
    return fail(400, 'invalid virtualStartDate');
  }
  const startDate = new Date(virtualStartDate);
  const startMs = startDate.getTime();
  if (Number.isNaN(startMs)) {
    return fail(400, 'invalid virtualStartDate');
  }
  if (startMs < nowMs - REGISTRATION_LIMITS.MAX_START_AGE_MS) {
    return fail(400, 'virtualStartDate too far in the past');
  }
  if (startMs > nowMs + REGISTRATION_LIMITS.MAX_START_FUTURE_MS) {
    return fail(400, 'virtualStartDate too far in the future');
  }

  return {
    ok: true,
    value: {
      activityId,
      deviceId,
      token,
      apnsEnvironment,
      virtualStartDate,
      targetMinutes,
      startDate,
      targetAt: new Date(startMs + targetMinutes * 60_000),
    },
  };
}

/** The caller may deactivate only the row bound to this ActivityKit id and
 *  per-install id; neither identifier is accepted without the registration
 *  format's allowlist validation. */
export function validateActivityDeactivationPayload(
  body: unknown,
): GuardResult<ActivityDeactivationInput> {
  if (typeof body !== 'object' || body === null) return fail(400, 'invalid payload');
  const { activityId, deviceId } = body as Record<string, unknown>;
  if (typeof activityId !== 'string' || !ID_PATTERN.test(activityId)) {
    return fail(400, 'invalid activityId');
  }
  if (typeof deviceId !== 'string' || !ID_PATTERN.test(deviceId)) {
    return fail(400, 'invalid deviceId');
  }
  return { ok: true, value: { activityId, deviceId } };
}

export type ActivityReleaseInput = ActivityDeactivationInput & { releaseKey: string };
// 32 random bytes as lowercase hex, minted on the device when the rep starts.
const RELEASE_KEY_PATTERN = /^[0-9a-f]{64}$/;

/** Offline sign-out (TEM-316): the device keeps a per-activity release key, so it
 *  can turn off its old row after reconnect with no account session left. */
export function validateActivityReleasePayload(body: unknown): GuardResult<ActivityReleaseInput> {
  const base = validateActivityDeactivationPayload(body);
  if (!base.ok) return base;
  const { releaseKey } = body as Record<string, unknown>;
  if (typeof releaseKey !== 'string' || !RELEASE_KEY_PATTERN.test(releaseKey)) {
    return fail(400, 'invalid releaseKey');
  }
  return { ok: true, value: { ...base.value, releaseKey } };
}

/** SHA-256 hex, matching expo-crypto's digestStringAsync on the device. */
export async function hashReleaseKey(releaseKey: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(releaseKey));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

/** A rollback may reactivate only the exact row version this device just deactivated. */
export function validateActivityRestorePayload(body: unknown): GuardResult<ActivityRestoreInput> {
  if (typeof body !== 'object' || body === null) return fail(400, 'invalid payload');
  const { activityId, deviceId, deactivatedAt, rollbackToken } = body as Record<string, unknown>;
  if (typeof activityId !== 'string' || !ID_PATTERN.test(activityId)) {
    return fail(400, 'invalid activityId');
  }
  if (typeof deviceId !== 'string' || !ID_PATTERN.test(deviceId)) {
    return fail(400, 'invalid deviceId');
  }
  if (typeof deactivatedAt !== 'string' || Number.isNaN(Date.parse(deactivatedAt))) {
    return fail(400, 'invalid deactivatedAt');
  }
  if (typeof rollbackToken !== 'string' || !/^[A-Za-z0-9_-]{1,1024}\.[0-9a-f]{64}$/.test(rollbackToken)) {
    return fail(400, 'invalid rollbackToken');
  }
  return { ok: true, value: { activityId, deviceId, deactivatedAt, rollbackToken } };
}

/** Length-independent equality. Avoids leaking secret length or a match prefix
 *  through timing on the scheduler/proof comparisons. */
export function constantTimeEquals(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  // Compare a fixed-size digest of each side so differing lengths do not
  // short-circuit; XOR-accumulate rather than early-return.
  const length = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < length; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

interface ActivityRestoreClaims {
  // Keyed tag of the row owner id. The id itself never leaves the server.
  ownerTag: string;
  activityId: string;
  deviceId: string;
  deactivatedAt: string;
  expiresAt: number;
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
    .padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(base64);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function signActivityRestorePayload(secret: string, encodedClaims: string): Promise<string> {
  if (!secret) throw new Error('Missing account-boundary rollback signing secret.');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const messageBytes = new TextEncoder().encode(encodedClaims);
  const message = new ArrayBuffer(messageBytes.byteLength);
  new Uint8Array(message).set(messageBytes);
  const signature = await crypto.subtle.sign('HMAC', key, message);
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('');
}

/** Keyed tag for a row owner id, so a token can prove its owner without naming them. */
export function activityOwnerTag(secret: string, userId: string): Promise<string> {
  return signActivityRestorePayload(secret, `owner:${userId}`);
}

/** Sign a short-lived, exact-row rollback capability with a server-only secret. */
export async function createActivityRestoreToken(
  secret: string,
  userId: string,
  activityId: string,
  deviceId: string,
  deactivatedAt: string,
  nowMs = Date.now(),
): Promise<string> {
  const claims: ActivityRestoreClaims = {
    ownerTag: await activityOwnerTag(secret, userId),
    activityId,
    deviceId,
    deactivatedAt,
    expiresAt: nowMs + ACCOUNT_CHANGE_ROLLBACK_TTL_MS,
  };
  const encodedClaims = encodeBase64Url(new TextEncoder().encode(JSON.stringify(claims)));
  return `${encodedClaims}.${await signActivityRestorePayload(secret, encodedClaims)}`;
}

/** A capability can restore only its signed owner and exact row version. */
export async function verifyActivityRestoreToken(
  secret: string,
  input: ActivityRestoreInput,
  nowMs = Date.now(),
): Promise<ActivityRestoreClaims | null> {
  const [encodedClaims, presentedSignature, extraPart] = input.rollbackToken.split('.');
  if (!encodedClaims || !presentedSignature || extraPart !== undefined ||
      !/^[A-Za-z0-9_-]{1,1024}$/.test(encodedClaims) || !/^[0-9a-f]{64}$/.test(presentedSignature)) {
    return null;
  }
  const expectedSignature = await signActivityRestorePayload(secret, encodedClaims);
  if (!constantTimeEquals(expectedSignature, presentedSignature)) return null;

  let claims: unknown;
  try {
    claims = JSON.parse(new TextDecoder().decode(decodeBase64Url(encodedClaims)));
  } catch {
    return null;
  }
  if (typeof claims !== 'object' || claims === null) return null;
  const value = claims as Record<string, unknown>;
  if (typeof value.ownerTag !== 'string' || !/^[0-9a-f]{64}$/.test(value.ownerTag) ||
      value.activityId !== input.activityId ||
      value.deviceId !== input.deviceId ||
      value.deactivatedAt !== input.deactivatedAt ||
      typeof value.expiresAt !== 'number' || !Number.isInteger(value.expiresAt) || value.expiresAt <= nowMs) {
    return null;
  }
  return {
    ownerTag: value.ownerTag,
    activityId: input.activityId,
    deviceId: input.deviceId,
    deactivatedAt: input.deactivatedAt,
    expiresAt: value.expiresAt,
  };
}

/** The scheduled sender does no work at all until this passes. Fails closed:
 *  an unset or empty server secret rejects every call rather than opening the
 *  endpoint up. */
export function isAuthorizedSchedulerRequest(
  presentedSecret: string | null | undefined,
  expectedSecret: string | null | undefined,
): boolean {
  if (typeof expectedSecret !== 'string' || expectedSecret.length === 0) return false;
  if (typeof presentedSecret !== 'string' || presentedSecret.length === 0) return false;
  return constantTimeEquals(presentedSecret, expectedSecret);
}

// A signed registration-proof path was drafted here for signed-out devices and
// deliberately removed: minting proofs needs a controlled server endpoint, and
// the only secret an account-free app could present is one shipped in its own
// bundle -- which is not a secret. register-live-activity-push requires a real
// JWT instead. If signed-out Live Activities are wanted later, add the minting
// endpoint first, then restore verification here.

/** Throttle decision for repeated registrations from one device. `recentCount`
 *  is the number of rows that device already created inside the window. */
export function isRateLimited(recentCount: number): boolean {
  return recentCount >= REGISTRATION_LIMITS.MAX_REGISTRATIONS_PER_WINDOW;
}

export type DueRow = {
  activity_id: string;
  user_id: string | null;
  target_at: string;
};

// Only active rows are pushable: a terminal rep path deactivates its row by
// setting sent_at, and the sender must never push a rep that already ended.
// null means the row was deleted after the sender selected it.
export function isPushDue(row: { sent_at: string | null; target_at: string } | null, nowMs: number): boolean {
  return row !== null && row.sent_at === null && Date.parse(row.target_at) <= nowMs;
}

/** Signed-in rows first, then oldest-due first inside each group. Without this
 *  a flood of anonymous rows sharing the same due instant could fill the
 *  batch limit every poll and starve real accounts indefinitely. */
export function orderDueRows<T extends DueRow>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    const aAnon = a.user_id == null ? 1 : 0;
    const bAnon = b.user_id == null ? 1 : 0;
    if (aAnon !== bAnon) return aAnon - bAnon;
    return new Date(a.target_at).getTime() - new Date(b.target_at).getTime();
  });
}
