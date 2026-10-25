import {
  getLongestComebackSeconds,
  getRateComebackLine,
  getRepStatus,
  getUrgeComebackSeconds,
  hasMeaningfulReturn,
} from '../src/shared/lib/trainingMetrics';
import { deriveLiveRepOutcome } from '../src/shared/lib/activeRepLifecycle';
import type { PauseBlock, SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

// A 25-minute plan needs 5 minutes back on task (20% of the plan, capped at 5).
const PLAN_MINUTES = 25;
const START = 1_700_000_000_000;

// An urge pressed at `atSeconds`; `returnedAtSeconds` is set only when Return to task was pressed.
function urge(atSeconds: number, returnedAtSeconds?: number): PauseBlock {
  return {
    type: 'urge',
    startTime: START + atSeconds * 1000,
    durationSeconds: 30,
    pausedAtElapsedSeconds: atSeconds,
    ...(returnedAtSeconds === undefined ? {} : { returnedToFocusAtElapsedSeconds: returnedAtSeconds }),
  };
}

function rep(pauses: PauseBlock[], durationSeconds: number, targetDurationMinutes = PLAN_MINUTES): SessionData {
  return {
    id: `comeback-${durationSeconds}-${pauses.length}`,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: START,
    endTime: START + durationSeconds * 1000,
    durationSeconds,
    targetDurationMinutes,
    goal: 'Comeback line',
    pauses,
    rating: { focus: 'Strong', energyAfter: 'Stable', distraction: 'Low' },
  };
}

test('getUrgeComebackSeconds counts from the return to the end of the rep', () => {
  // Urge at 2:00, back at 2:30, rep ends at 6:00: 3.5 minutes back on task.
  assert.strictEqual(getUrgeComebackSeconds(urge(120, 150), { durationSeconds: 360 }), 210);
});

test('getUrgeComebackSeconds falls back to the span from the urge when no return was recorded', () => {
  const session = rep([urge(120)], 360);
  assert.strictEqual(getUrgeComebackSeconds(session.pauses![0], session), 240);
});

test('recovered reps preserve the legacy wall-clock scoring fallback when no return was recorded', () => {
  const session = { ...rep([urge(120)], 600), recoveredFromStaleRep: true };
  assert.strictEqual(getUrgeComebackSeconds(session.pauses![0], session), 480);
  assert.strictEqual(hasMeaningfulReturn(session), true);
  assert.strictEqual(deriveLiveRepOutcome(session), 'returned');
  assert.strictEqual(deriveLiveRepOutcome(session), deriveLiveRepOutcome({ ...session, recoveredFromStaleRep: false }));
});

test('getUrgeComebackSeconds never goes negative when the return is after the end', () => {
  assert.strictEqual(getUrgeComebackSeconds(urge(400, 400), { durationSeconds: 360 }), 0);
});

test('getLongestComebackSeconds is null when no urge has a recorded return', () => {
  assert.strictEqual(getLongestComebackSeconds(rep([], 360)), null);
  assert.strictEqual(getLongestComebackSeconds(rep([urge(120)], 360)), null);
});

test('getLongestComebackSeconds takes the longest of several returns', () => {
  // Returns at 1:30 (8:30 back) and 5:30 (4:30 back) in a 10-minute rep.
  assert.strictEqual(getLongestComebackSeconds(rep([urge(60, 90), urge(300, 330)], 600)), 510);
});

test('Rate line: no return recorded', () => {
  assert.strictEqual(getRateComebackLine(rep([], 360)), 'No return recorded');
});

test('Rate line: an urge with no return recorded says so', () => {
  assert.strictEqual(getRateComebackLine(rep([urge(120)], 360)), 'No return recorded');
});

test('Rate line: a short return shows its real length against the minimum', () => {
  const session = rep([urge(120, 150)], 360);
  assert.strictEqual(getRateComebackLine(session), 'Back on task 3.5 min · needs 5 min');
  assert.strictEqual(hasMeaningfulReturn(session), false);
});

test('Rate line: a recovered rep marks the inferred comeback length as estimated', () => {
  const session = { ...rep([urge(120, 150)], 360), recoveredFromStaleRep: true };
  assert.strictEqual(getRateComebackLine(session), 'Back on task 3.5 min (estimated) · needs 5 min');
  assert.strictEqual(
    getRateComebackLine({ ...session, outcome: 'returned' }),
    'Finished · back on task 3.5 min (estimated)',
  );
  assert.strictEqual(deriveLiveRepOutcome(session), deriveLiveRepOutcome({ ...session, recoveredFromStaleRep: false }));
});

test('Rate line: a banked return shows its length', () => {
  const session = rep([urge(120, 150)], 750);
  assert.strictEqual(getRateComebackLine(session), 'Back on task 10.0 min · needs 5 min');
  assert.strictEqual(hasMeaningfulReturn(session), true);
});

test('Rate line: several returns show the longest', () => {
  assert.strictEqual(getRateComebackLine(rep([urge(60, 90), urge(300, 330)], 600)), 'Back on task 8.5 min · needs 5 min');
});

test('Rate line: X floors to a tenth so it never reads as meeting the minimum early', () => {
  // 299 seconds back is 4.98 minutes: it must read 4.9, not 5.0, next to a 5-minute minimum.
  assert.strictEqual(getRateComebackLine(rep([urge(0, 1)], 300)), 'Back on task 4.9 min · needs 5 min');
});

test('Rate line: a 5-minute plan needs 1.5 minutes', () => {
  assert.strictEqual(getRateComebackLine(rep([urge(60, 90)], 240, 5)), 'Back on task 2.5 min · needs 1.5 min');
});

test('Rate line: a rep with no planned target uses the 1.5 minute floor', () => {
  assert.strictEqual(getRateComebackLine(rep([urge(60, 90)], 240, 0)), 'Back on task 2.5 min · needs 1.5 min');
});

test('Rate line: a return at the very end reads 0.0', () => {
  assert.strictEqual(getRateComebackLine(rep([urge(120, 360)], 360)), 'Back on task 0.0 min · needs 5 min');
});

test('Rate line: a Returned rep with no recorded return says it finished without one', () => {
  // A deliberate finish after an urge saves Returned even with no return recorded (here the target was reached).
  assert.strictEqual(getRateComebackLine({ ...rep([urge(120)], PLAN_MINUTES * 60), outcome: 'returned' }), 'Finished without a recorded return');
});

test('Rate line: a Returned rep under the minimum says it finished, with no needs comparison', () => {
  // A deliberate finish after a short return saves Returned, so "needs 5 min" would read as a contradiction.
  assert.strictEqual(getRateComebackLine({ ...rep([urge(120, 150)], 360), outcome: 'returned' }), 'Finished · back on task 3.5 min');
});

test('Rate line: a Returned rep that meets the minimum keeps the needs comparison', () => {
  assert.strictEqual(getRateComebackLine({ ...rep([urge(120, 150)], 750), outcome: 'returned' }), 'Back on task 10.0 min · needs 5 min');
});

test('Rate line: an Escaped rep with a short return still shows the minimum', () => {
  assert.strictEqual(getRateComebackLine({ ...rep([urge(120, 150)], 360), outcome: 'failed' }), 'Back on task 3.5 min · needs 5 min');
});

test('Rate line: an Escaped rep with no recorded return still says so', () => {
  assert.strictEqual(getRateComebackLine({ ...rep([urge(120)], 360), outcome: 'failed' }), 'No return recorded');
});

test('saved outcome: a short return still derives Escaped', () => {
  const session = rep([urge(120, 150)], 360);
  assert.strictEqual(deriveLiveRepOutcome(session), 'failed');
  assert.strictEqual(getRepStatus(session), 'failed');
});

test('saved outcome: a banked return still derives Returned', () => {
  const session = rep([urge(120, 150)], 750);
  assert.strictEqual(deriveLiveRepOutcome(session), 'returned');
  assert.strictEqual(getRepStatus(session), 'returned');
});

test('hasMeaningfulReturn flips exactly when the Rate line reaches the minimum', () => {
  // The return at 2:30 needs 300 seconds back: 299 is short, 300 banks.
  assert.strictEqual(hasMeaningfulReturn(rep([urge(120, 150)], 449)), false);
  assert.strictEqual(getRateComebackLine(rep([urge(120, 150)], 449)), 'Back on task 4.9 min · needs 5 min');
  assert.strictEqual(hasMeaningfulReturn(rep([urge(120, 150)], 450)), true);
  assert.strictEqual(getRateComebackLine(rep([urge(120, 150)], 450)), 'Back on task 5.0 min · needs 5 min');
});
