import { getRepStatus, hasMeaningfulReturn } from '../src/shared/lib/trainingMetrics';
import {
  deriveLiveRepOutcome,
  getBackgroundReturnZone,
  shouldAutoEndBackgroundedRep,
  shouldScheduleBackgroundReturnNudge,
  shouldShowBackgroundCheck,
  shouldStartAwayTracking,
} from '../src/shared/lib/activeRepLifecycle';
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

test('inactive app state does not start away tracking', () => {
  assert.strictEqual(shouldStartAwayTracking('inactive'), false);
  assert.strictEqual(shouldStartAwayTracking('background'), true);
});

test('background return nudge only schedules when notifications are enabled', () => {
  assert.strictEqual(shouldScheduleBackgroundReturnNudge(undefined), false);
  assert.strictEqual(shouldScheduleBackgroundReturnNudge({ notificationsEnabled: false }), false);
  assert.strictEqual(shouldScheduleBackgroundReturnNudge({ notificationsEnabled: true }), true);
});

test('background check thresholds distinguish quick drift, check-in zones, and auto-end', () => {
  assert.strictEqual(shouldShowBackgroundCheck(29), false);
  assert.strictEqual(shouldShowBackgroundCheck(30), true);
  assert.strictEqual(getBackgroundReturnZone(30), 'soft');
  assert.strictEqual(getBackgroundReturnZone(2 * 60), 'strong');
  assert.strictEqual(getBackgroundReturnZone(10 * 60), 'likelyEscape');
  assert.strictEqual(getBackgroundReturnZone(1799), 'likelyEscape');
  assert.strictEqual(getBackgroundReturnZone(1800), 'autoEnded');
  assert.strictEqual(shouldAutoEndBackgroundedRep(1799), false);
  assert.strictEqual(shouldAutoEndBackgroundedRep(1800), true);
});

test('background check-in does not downgrade a completed target rep', () => {
  const now = Date.now();
  const s = makeSession({
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    pauses: [
      {
        type: 'background',
        startTime: now - 2 * 60 * 1000,
        durationSeconds: 2 * 60,
        reason: null,
      },
    ],
  });

  assert.strictEqual(deriveLiveRepOutcome(s), 'completed');
});

test('background check-in before the target defaults to Escaped', () => {
  const now = Date.now();
  const s = makeSession({
    durationSeconds: 2 * 60,
    targetDurationMinutes: 15,
    pauses: [
      {
        type: 'background',
        startTime: now - 2 * 60 * 1000,
        durationSeconds: 2 * 60,
        reason: null,
      },
    ],
  });

  assert.strictEqual(deriveLiveRepOutcome(s), 'failed');
});
