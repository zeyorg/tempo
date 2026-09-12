import { applyRepEdits, splitRepMinutes } from '../src/shared/lib/repEditor';
import type { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const rep: SessionData = {
  id: 'rep',
  type: 'Focus',
  mode: 'Light',
  depth: 'Deep',
  startTime: 1_000,
  endTime: 601_000,
  durationSeconds: 10 * 60,
  targetDurationMinutes: 15,
  goal: 'Read',
  outcome: 'failed',
};

test('rep editor shows long durations as hours and minutes', () => {
  assert.deepStrictEqual(splitRepMinutes(629), { hours: '10', minutes: '29' });
});

test('rep editor saves duration, target, and outcome as one coherent rep update', () => {
  const updated = applyRepEdits(rep, {
    goal: 'Write outline',
    actualHours: '10',
    actualMinutes: '29',
    targetHours: '1',
    targetMinutes: '30',
    outcome: 'completed',
  });

  assert.strictEqual(updated.goal, 'Write outline');
  assert.strictEqual(updated.durationSeconds, 10 * 60 * 60 + 29 * 60);
  assert.strictEqual(updated.endTime, rep.startTime + updated.durationSeconds * 1_000);
  assert.strictEqual(updated.targetDurationMinutes, 90);
  assert.strictEqual(updated.outcome, 'completed');
});

test('rep editor stamps the semantic edit time', () => {
  const edited = applyRepEdits(rep, {
    goal: 'Edited',
    actualHours: '0',
    actualMinutes: '25',
    targetHours: '0',
    targetMinutes: '30',
    outcome: 'completed',
  }, 9_999);
  assert.strictEqual(edited.updatedAt, 9_999);
});

test('rep editor clears an optional target with zero hours and minutes', () => {
  const updated = applyRepEdits(rep, {
    goal: rep.goal,
    actualHours: '0',
    actualMinutes: '30',
    targetHours: '0',
    targetMinutes: '0',
    outcome: 'failed',
  });

  assert.strictEqual(updated.targetDurationMinutes, undefined);
});

// F-066: shortening actual time must not leave an urge "firing" after the
// rep's own newly recomputed end -- pauses/urge timing has to shrink with it.
test('rep editor clamps urge timing to a shortened actual duration', () => {
  const repWithUrge: SessionData = {
    ...rep,
    durationSeconds: 30 * 60,
    endTime: rep.startTime + 30 * 60 * 1_000,
    pauses: [
      { type: 'urge', startTime: rep.startTime + 25 * 60 * 1_000, durationSeconds: 50, pausedAtElapsedSeconds: 1500, returnedToFocusAtElapsedSeconds: 1550 },
    ],
  };

  const updated = applyRepEdits(repWithUrge, {
    goal: repWithUrge.goal,
    actualHours: '0',
    actualMinutes: '5',
    targetHours: '0',
    targetMinutes: '30',
    outcome: 'completed',
  });

  assert.strictEqual(updated.durationSeconds, 300);
  const urge = updated.pauses?.[0];
  assert.strictEqual(urge?.pausedAtElapsedSeconds, 300);
  assert.strictEqual(urge?.returnedToFocusAtElapsedSeconds, 300);
});

test('rep editor leaves in-bounds urge timing untouched when duration is extended', () => {
  const repWithUrge: SessionData = {
    ...rep,
    durationSeconds: 5 * 60,
    endTime: rep.startTime + 5 * 60 * 1_000,
    pauses: [
      { type: 'urge', startTime: rep.startTime + 60 * 1_000, durationSeconds: 30, pausedAtElapsedSeconds: 60, returnedToFocusAtElapsedSeconds: 90 },
    ],
  };

  const updated = applyRepEdits(repWithUrge, {
    goal: repWithUrge.goal,
    actualHours: '0',
    actualMinutes: '30',
    targetHours: '0',
    targetMinutes: '30',
    outcome: 'completed',
  });

  const urge = updated.pauses?.[0];
  assert.strictEqual(urge?.pausedAtElapsedSeconds, 60);
  assert.strictEqual(urge?.returnedToFocusAtElapsedSeconds, 90);
});
