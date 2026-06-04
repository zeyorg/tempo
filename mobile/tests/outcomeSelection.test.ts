import { hasMeaningfulReturn } from '../src/shared/lib/trainingMetrics';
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

test('rep with urge too late — selecting Returned falls back to Escaped (guard)', () => {
  // Urge at 14:00 in a 15-min rep, only 30s focus after return — needs ≥180s
  const now = Date.now();
  const s = makeSession({
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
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
  assert.strictEqual(hasMeaningfulReturn(s), false);
  assert.strictEqual(applyOutcomeGuard('returned', s), 'failed');
});

test('escaped outcome — selecting Clean overrides to completed', () => {
  const s = makeSession({ outcome: 'failed', pauses: [] });
  assert.strictEqual(applyOutcomeGuard('completed', s), 'completed');
});
