import { getMinimumReturnSeconds, getRepStatus, hasMeaningfulReturn } from '../src/shared/lib/trainingMetrics';
import { deriveLiveRepOutcome, elapsedSinceClamped } from '../src/shared/lib/activeRepLifecycle';
import { escapeRouteToUnloggedEscape } from '../src/shared/lib/sessionHelpers';
import { EscapeRoute, RepOutcome, SessionData } from '../src/shared/types';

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
  // F-003: getRepStatus must agree with deriveLiveRepOutcome on the exact same
  // saved session, or the rep reads "Returned" at save time and "Escaped" later.
  assert.strictEqual(getRepStatus(s), 'returned');
});

// F-147: the live TimerScreen returnBank indicator and hasMeaningfulReturn must
// agree that ANY one urge's return banking is enough, not just the first/last.
test('a rep with an earlier banked return and a later still-banking one already has a meaningful return', () => {
  const now = Date.now();
  const s = makeSession({
    durationSeconds: 20 * 60,
    targetDurationMinutes: 30,
    pauses: [
      // First urge at 5:00, returned 5:10 — 20:00 - 5:10 = 890s since return, well past the 300s ceiling.
      { type: 'urge', startTime: now - 15 * 60 * 1000, durationSeconds: 10, pausedAtElapsedSeconds: 5 * 60, returnedToFocusAtElapsedSeconds: 5 * 60 + 10 },
      // Second urge at 19:50, returned 19:55 — only 5s since return, not yet banked on its own.
      { type: 'urge', startTime: now - 10 * 1000, durationSeconds: 5, pausedAtElapsedSeconds: 19 * 60 + 50, returnedToFocusAtElapsedSeconds: 19 * 60 + 55 },
    ],
  });
  assert.strictEqual(hasMeaningfulReturn(s), true);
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

// ── Finding #2: naming an escape route must not flip a successful rep ────────
// Old behavior: RateSessionScreen always wrote `unloggedEscape` from the picked
// route, and getRepStatus checked `unloggedEscape` BEFORE the explicit outcome.
// So rating a rep Clean and tagging "Phone" saved it as Escaped everywhere.
// These tests drive the real submission payload shape, then assert getRepStatus.

// Mirrors RateSessionScreen.submit(): the exact fields it hands to onSave.
function submitRating(
  session: SessionData,
  selectedOutcome: RepOutcome,
  routes: EscapeRoute[],
): SessionData {
  const primary = routes[0] ?? 'None';
  return {
    ...session,
    outcome: selectedOutcome,
    actualEscapeRoute: primary,
    actualEscapeRoutes: routes.length > 0 ? routes : undefined,
    unloggedEscape: selectedOutcome === 'failed' ? escapeRouteToUnloggedEscape(primary) : 'No',
  };
}

function sessionWithReturn(): SessionData {
  const now = Date.now();
  return makeSession({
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
}

test('#2 Clean without a route stays Clean', () => {
  assert.strictEqual(getRepStatus(submitRating(makeSession(), 'completed', [])), 'completed');
});

test('#2 Clean WITH a named route stays Clean (was: silently became Escaped)', () => {
  const saved = submitRating(makeSession(), 'completed', ['Phone']);
  assert.strictEqual(getRepStatus(saved), 'completed');
  // The route is still recorded for escape-route analytics.
  assert.deepStrictEqual(saved.actualEscapeRoutes, ['Phone']);
  assert.strictEqual(saved.unloggedEscape, 'No');
});

test('#2 Returned without a route stays Returned', () => {
  assert.strictEqual(getRepStatus(submitRating(sessionWithReturn(), 'returned', [])), 'returned');
});

test('#2 Returned WITH a named route stays Returned (was: silently became Escaped)', () => {
  const saved = submitRating(sessionWithReturn(), 'returned', ['Phone', 'Email']);
  assert.strictEqual(getRepStatus(saved), 'returned');
  assert.deepStrictEqual(saved.actualEscapeRoutes, ['Phone', 'Email']);
});

test('#2 Escaped without a route stays Escaped', () => {
  assert.strictEqual(getRepStatus(submitRating(makeSession(), 'failed', [])), 'failed');
});

test('#2 Escaped WITH a named route stays Escaped and records the unlogged escape', () => {
  const saved = submitRating(makeSession(), 'failed', ['Phone']);
  assert.strictEqual(getRepStatus(saved), 'failed');
  assert.notStrictEqual(saved.unloggedEscape, 'No');
});

test('#2 legacy session: unloggedEscape with no explicit outcome still reads as Escaped', () => {
  const legacy = makeSession({ unloggedEscape: 'Phone' });
  delete (legacy as { outcome?: RepOutcome }).outcome;
  assert.strictEqual(getRepStatus(legacy), 'failed');
});

test('elapsedSinceClamped: normal forward clock returns the real delta', () => {
  const now = 1_000_000;
  assert.strictEqual(elapsedSinceClamped(now - 5000, now), 5000);
});

test('elapsedSinceClamped: a backward clock jump never goes negative', () => {
  const now = 1_000_000;
  assert.strictEqual(elapsedSinceClamped(now + 10_000, now), 0);
});

// F-139: 'Zoned out' was removed from the UnloggedEscape type as unreachable
// dead contract -- this pins escapeRouteToUnloggedEscape's actual, unchanged
// mapping so a future edit can't silently reintroduce or further collapse it.
test('escapeRouteToUnloggedEscape maps every route to its expected label', () => {
  const cases: [EscapeRoute, string][] = [
    ['None', 'No'],
    ['Phone', 'Checked phone'],
    ['Task switching', 'Changed task'],
    ['Short-form content', 'Switched tab/app'],
    ['Email', 'Switched tab/app'],
    ['Fatigue', 'Switched tab/app'],
    ['Anxiety', 'Switched tab/app'],
    ['Other', 'Switched tab/app'],
  ];
  for (const [route, expected] of cases) {
    assert.strictEqual(escapeRouteToUnloggedEscape(route), expected, `${route} -> ${expected}`);
  }
});
