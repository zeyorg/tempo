import { canSaveAsClean, canSelectClean, guardCleanOutcome, refusedCleanFallback, refusedCleanOutcome } from '../src/shared/lib/trainingMetrics';
import type { PauseBlock, SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

// TEM-318: Clean needs no urge and no named escape route. The rule is live, so
// removing the last blocker makes Clean available again.
test('an urge blocks saving a rep as Clean', () => {
  assert.strictEqual(canSaveAsClean(1, 0), false);
  assert.strictEqual(canSaveAsClean(3, 0), false);
});

test('a named escape route blocks saving a rep as Clean, with or without an urge', () => {
  assert.strictEqual(canSaveAsClean(0, 1), false);
  assert.strictEqual(canSaveAsClean(1, 2), false);
});

test('a rep with no urge and no escape route can still be saved as Clean', () => {
  assert.strictEqual(canSaveAsClean(0, 0), true);
});

test('removing the last urge or escape route re-allows Clean', () => {
  assert.strictEqual(canSaveAsClean(1, 0), false);
  assert.strictEqual(canSaveAsClean(0, 0), true);
  assert.strictEqual(canSaveAsClean(0, 1), false);
  assert.strictEqual(canSaveAsClean(0, 0), true);
});

// TEM-318 save-time guard: a save that asks for Clean on a rep with an urge or an
// escape route keeps the stored outcome, unless the stored outcome is already Clean.
const urge: PauseBlock = { type: 'urge', startTime: 2_000, durationSeconds: 30, pausedAtElapsedSeconds: 60, returnedToFocusAtElapsedSeconds: 90 };

function savedRep(overrides: Partial<SessionData> = {}): SessionData {
  return {
    id: 'rep',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: 1_000,
    endTime: 601_000,
    durationSeconds: 600,
    targetDurationMinutes: 10,
    goal: 'Read',
    ...overrides,
  };
}

test('save guard refuses Clean on a rep with an urge and keeps the stored outcome', () => {
  assert.strictEqual(guardCleanOutcome('completed', savedRep({ pauses: [urge] }), 'failed'), 'failed');
  assert.strictEqual(guardCleanOutcome('completed', savedRep({ pauses: [urge] }), 'returned'), 'returned');
});

test('save guard refuses Clean on a rep with a named escape route', () => {
  assert.strictEqual(guardCleanOutcome('completed', savedRep({ actualEscapeRoutes: ['Phone'] }), 'failed'), 'failed');
  assert.strictEqual(guardCleanOutcome('completed', savedRep({ actualEscapeRoute: 'Email' }), undefined), undefined);
  assert.strictEqual(guardCleanOutcome('completed', savedRep({ actualEscapeRoute: 'Email' }), 'failed'), 'failed');
});

test('save guard lets an already-Clean rep be re-saved as Clean, even with an urge', () => {
  assert.strictEqual(guardCleanOutcome('completed', savedRep({ pauses: [urge] }), 'completed'), 'completed');
  assert.strictEqual(guardCleanOutcome('completed', savedRep({ actualEscapeRoutes: ['Phone'] }), 'completed'), 'completed');
});

test('save guard allows Clean on a rep with no urge and no escape route', () => {
  assert.strictEqual(guardCleanOutcome('completed', savedRep(), 'failed'), 'completed');
});

test('save guard passes Returned and Escaped through unchanged', () => {
  assert.strictEqual(guardCleanOutcome('returned', savedRep({ pauses: [urge] }), 'completed'), 'returned');
  assert.strictEqual(guardCleanOutcome('failed', savedRep({ actualEscapeRoutes: ['Phone'] }), 'completed'), 'failed');
});

// Rate: after a recovered rep's urge is removed, Clean is allowed again but is not
// selected until the user taps it, so a saved outcome never changes silently.
test('removing the last urge from a recovered rep allows Clean without selecting it', () => {
  assert.strictEqual(canSaveAsClean(0, 0), true);
  assert.strictEqual(canSelectClean(0, 0, true), false);
});

test('Clean is selectable only when no urge or route blocks it and no urge or route edit has retired it', () => {
  assert.strictEqual(canSelectClean(0, 0, false), true);
  assert.strictEqual(canSelectClean(1, 0, false), false);
  assert.strictEqual(canSelectClean(0, 1, false), false);
});

test('a refused Clean falls back to Returned only with a real return, else Escaped', () => {
  assert.strictEqual(refusedCleanOutcome(savedRep({ pauses: [urge] })), 'returned');
  assert.strictEqual(refusedCleanOutcome(savedRep({ pauses: [urge], durationSeconds: 120 })), 'failed');
  assert.strictEqual(refusedCleanOutcome(savedRep({ actualEscapeRoute: 'Email' })), 'failed');
});

// TEM-318: a refused Clean keeps a stored outcome that is not Clean (the Finish grant's Returned,
// or Escaped). Otherwise it takes the real-return rule. Clean itself is never kept.
test('a refused Clean keeps a stored Returned, the Finish grant, even without a real return', () => {
  assert.strictEqual(refusedCleanFallback('returned', savedRep({ pauses: [urge], durationSeconds: 120 })), 'returned');
});

test('a refused Clean keeps a stored Escaped and never keeps a stored Clean', () => {
  assert.strictEqual(refusedCleanFallback('failed', savedRep({ pauses: [urge] })), 'failed');
  assert.strictEqual(refusedCleanFallback('completed', savedRep({ pauses: [urge] })), 'returned');
});

test('a refused Clean with no stored outcome takes the real-return rule', () => {
  assert.strictEqual(refusedCleanFallback(undefined, savedRep({ pauses: [urge] })), 'returned');
  assert.strictEqual(refusedCleanFallback(undefined, savedRep({ pauses: [urge], durationSeconds: 120 })), 'failed');
});
