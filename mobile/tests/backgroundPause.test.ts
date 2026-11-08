import { SessionData } from '../src/shared/types';
import { calculateSessionEfficiency } from '../src/shared/lib/analytics';
import { getUrgeCount, getValidPauseCount, getRepStatus, getLongestComebackSeconds } from '../src/shared/lib/trainingMetrics';
import { sessionToRow, rowToSession } from '../src/supabase/mapper';
import { applyRepEdits } from '../src/shared/lib/repEditor';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('background pauses remain distinct in metrics and survive the cloud mapper', () => {
  const pause = { type: 'background' as const, startTime: 200, durationSeconds: 30, reason: 'distraction' as const, extra: { preserved: true } };
  const base: SessionData = { id: 'x', type: 'Focus', mode: 'Moderate', depth: 'Deep', startTime: 100, endTime: 900100, durationSeconds: 900, goal: 'test', outcome: 'completed' };
  const session = { ...base, pauses: [pause] };
  assert.strictEqual(getUrgeCount(session), 0);
  assert.strictEqual(getValidPauseCount(session), 0);
  assert.strictEqual(getLongestComebackSeconds(session), null);
  assert.strictEqual(getRepStatus(session), getRepStatus(base));
  assert.strictEqual(calculateSessionEfficiency(session), calculateSessionEfficiency(base));
  const row = sessionToRow(session);
  const restored = rowToSession({ ...row, user_id: 'test' } as Parameters<typeof rowToSession>[0]);
  assert.deepStrictEqual(restored.pauses, [pause]);
  assert.strictEqual(restored.outcome, session.outcome);
});

test('editing a rep preserves every historical background pause field', () => {
  const pause = { type: 'background' as const, startTime: 200, durationSeconds: 30, reason: null, pausedAtElapsedSeconds: 600, returnedToFocusAtElapsedSeconds: 700 };
  const session: SessionData = { id: 'x', type: 'Focus', mode: 'Moderate', depth: 'Deep', startTime: 100, endTime: 900100, durationSeconds: 900, goal: 'test', outcome: 'completed', pauses: [pause] };
  const edited = applyRepEdits(session, { goal: 'test', actualHours: '0', actualMinutes: '2', targetHours: '0', targetMinutes: '2', outcome: 'completed' });
  assert.deepStrictEqual(edited.pauses, [pause]);
});
