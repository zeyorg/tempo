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
