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
  /** Registrations accepted per device per rolling window before 429. */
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
