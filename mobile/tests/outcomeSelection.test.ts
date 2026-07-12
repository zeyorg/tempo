import { getMinimumReturnSeconds, getRepStatus, hasMeaningfulReturn } from '../src/shared/lib/trainingMetrics';
import { deriveLiveRepOutcome, elapsedSinceClamped } from '../src/shared/lib/activeRepLifecycle';
import { RepOutcome, SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function makeSession(overrides: Partial<SessionData> = {}): SessionData {
  const now = Date.now();
  return {
    id: `session-${now}`,
    type: 'Problem Solving',
    mode: 'Light',
    depth: 'Deep',
    startTime: now - 15 * 60 * 1000,
    endTime: now,
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    goal: 'Test rep',
    pauses: [],
    rating: { focus: 'Strong', energyAfter: 'Stable', distraction: 'Low' },
    ...overrides,
  };
}

// Mirrors the guard logic in RateSessionScreen.handleOutcomeSelect
function applyOutcomeGuard(requested: RepOutcome, session: SessionData): RepOutcome {
  if (requested === 'returned' && !hasMeaningfulReturn(session)) return 'failed';
  return requested;
}

test('clean rep (no urges) — selecting Clean saves as completed', () => {
  const s = makeSession({ pauses: [] });
  assert.strictEqual(applyOutcomeGuard('completed', s), 'completed');
});

test('clean rep — selecting Escaped saves as failed', () => {
  const s = makeSession({ pauses: [] });
  assert.strictEqual(applyOutcomeGuard('failed', s), 'failed');
});

test('clean rep — selecting Returned falls back to Escaped (no urge = no meaningful return)', () => {
  const s = makeSession({ pauses: [] });
  assert.strictEqual(applyOutcomeGuard('returned', s), 'failed');
});

test('rep with meaningful return — selecting Returned saves as returned', () => {
  const now = Date.now();
  const s = makeSession({
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    pauses: [
      {
        type: 'urge',
        startTime: now - 10 * 60 * 1000,
        durationSeconds: 30,
        pausedAtElapsedSeconds: 5 * 60,
        returnedToFocusAtElapsedSeconds: 5 * 60 + 30,
      },
    ],
  });
  assert.strictEqual(hasMeaningfulReturn(s), true);
  assert.strictEqual(applyOutcomeGuard('returned', s), 'returned');
});

test('rep with late urge but ended early (target not reached) — falls back to Escaped', () => {
  // Urge at 5:00, returned 5:30, bailed at 6:00 of a 15-min rep: 30s after return
  // and target never reached — not a meaningful return.
  const now = Date.now();
  const s = makeSession({
    durationSeconds: 6 * 60,
    targetDurationMinutes: 15,
    pauses: [
      {
        type: 'urge',
        startTime: now - 60 * 1000,
        durationSeconds: 30,
        pausedAtElapsedSeconds: 5 * 60,
        returnedToFocusAtElapsedSeconds: 5 * 60 + 30,
      },
    ],
  });
  assert.strictEqual(hasMeaningfulReturn(s), false);
  assert.strictEqual(applyOutcomeGuard('returned', s), 'failed');
});

test('rep that reached target with a late urge — counts as Returned (finishing the block is the comeback)', () => {
  // Urge at 14:00 in a 15-min rep, only 30s focus after return, BUT the full
  // target was completed — completing the block proves the return.
  const now = Date.now();
  const s = makeSession({
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    outcome: 'returned',
    pauses: [
      {
        type: 'urge',
        startTime: now - 60 * 1000,
        durationSeconds: 30,
        pausedAtElapsedSeconds: 14 * 60,
        returnedToFocusAtElapsedSeconds: 14 * 60 + 30,
      },
    ],
  });
  assert.strictEqual(hasMeaningfulReturn(s), true);
  assert.strictEqual(applyOutcomeGuard('returned', s), 'returned');
  assert.strictEqual(getRepStatus(s), 'returned');
});

test('escaped outcome — selecting Clean overrides to completed', () => {
  const s = makeSession({ outcome: 'failed', pauses: [] });
  assert.strictEqual(applyOutcomeGuard('completed', s), 'completed');
});

// Backgrounding is no longer an escape signal: it never downgrades a rep,
// whether the target was reached or not. Only the intentional urge signal
// (and an explicit 'failed' outcome) can produce a non-completed result.
test('backgrounding never downgrades a completed target rep', () => {
  const now = Date.now();
  const s = makeSession({
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    pauses: [
      { type: 'background', startTime: now - 2 * 60 * 1000, durationSeconds: 2 * 60, reason: null },
    ],
  });
  assert.strictEqual(deriveLiveRepOutcome(s), 'completed');
});

test('backgrounding before the target no longer downgrades to Escaped', () => {
  const now = Date.now();
  const s = makeSession({
    durationSeconds: 2 * 60,
    targetDurationMinutes: 15,
    pauses: [
      { type: 'background', startTime: now - 2 * 60 * 1000, durationSeconds: 2 * 60, reason: null },
    ],
  });
  assert.strictEqual(deriveLiveRepOutcome(s), 'completed');
});

test('an explicit failed outcome is still respected', () => {
  const s = makeSession({ outcome: 'failed', pauses: [] });
  assert.strictEqual(deriveLiveRepOutcome(s), 'failed');
});

test('an urge without a meaningful return derives as failed', () => {
  const now = Date.now();
  const s = makeSession({
    durationSeconds: 6 * 60,
    targetDurationMinutes: 15,
    pauses: [
      {
        type: 'urge',
        startTime: now - 60 * 1000,
        durationSeconds: 30,
        pausedAtElapsedSeconds: 5 * 60,
        returnedToFocusAtElapsedSeconds: 5 * 60 + 30,
      },
    ],
  });
  assert.strictEqual(deriveLiveRepOutcome(s), 'failed');
});

// A deliberate Finish rep / I'm done early always pre-sets outcome: 'returned'
// when the rep had an urge (see AppRoot's onFinish handler) -- finishing the
// task voluntarily is itself proof of the comeback, so it must not get
// re-judged as Escaped just because the meaningful-return bank window hadn't
// elapsed yet. Same pauses as the 'failed' case above, only the preset differs.
test('a pre-set returned outcome is trusted even without a meaningful-return bank window', () => {
  const now = Date.now();
  const s = makeSession({
    durationSeconds: 6 * 60,
    targetDurationMinutes: 15,
    outcome: 'returned',
    pauses: [
      {
        type: 'urge',
        startTime: now - 60 * 1000,
        durationSeconds: 30,
        pausedAtElapsedSeconds: 5 * 60,
        returnedToFocusAtElapsedSeconds: 5 * 60 + 30,
      },
    ],
  });
  assert.strictEqual(hasMeaningfulReturn(s), false);
  assert.strictEqual(deriveLiveRepOutcome(s), 'returned');
});

test('getMinimumReturnSeconds: short target clamps to the 90s floor', () => {
  assert.strictEqual(getMinimumReturnSeconds(5 * 60), 90);
});

test('getMinimumReturnSeconds: 15-minute target lands at 180s (0.2 * 900)', () => {
  assert.strictEqual(getMinimumReturnSeconds(15 * 60), 180);
});

test('getMinimumReturnSeconds: long target clamps to the 300s ceiling', () => {
  assert.strictEqual(getMinimumReturnSeconds(60 * 60), 300);
});

test('getMinimumReturnSeconds: matches hasMeaningfulReturn\'s own threshold for a 30-minute target', () => {
  // Regression for the TimerScreen returnBank / hasMeaningfulReturn mismatch:
  // both must agree, not just at 15 minutes.
  const now = Date.now();
  const s = makeSession({
    targetDurationMinutes: 30,
    durationSeconds: 20 * 60,
    pauses: [{ type: 'urge', startTime: now, durationSeconds: 30, pausedAtElapsedSeconds: 600, returnedToFocusAtElapsedSeconds: 610 }],
  });
  // 20*60 - 610 = 590s since return; real threshold for a 30-min target is 300s (clamped ceiling).
  assert.strictEqual(getMinimumReturnSeconds(30 * 60), 300);
  assert.strictEqual(hasMeaningfulReturn(s), true);
});

test('elapsedSinceClamped: normal forward clock returns the real delta', () => {
  const now = 1_000_000;
  assert.strictEqual(elapsedSinceClamped(now - 5000, now), 5000);
});

test('elapsedSinceClamped: a backward clock jump never goes negative', () => {
  const now = 1_000_000;
  assert.strictEqual(elapsedSinceClamped(now + 10_000, now), 0);
});
