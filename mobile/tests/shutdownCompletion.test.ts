import { applyShutdownCompletion } from '../src/shared/lib/shutdownCompletion';
import { UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

let nextId = 1;
const createId = () => `note-${nextId++}`;

// F-026: a newer shutdown with a blank first task must clear the stored
// tomorrowsTask rather than carry forward an older one unchanged -- the
// displayed "tomorrow's task" must always originate from the most recent
// shutdown.

test('a shutdown with a real first task sets tomorrowsTask dated to that shutdown', () => {
  const prev: Pick<UserState, 'shutdownNotes'> = { shutdownNotes: [] };
  const update = applyShutdownCompletion(prev, 'Draft the outline', 'Reply to Sam', '2026-09-14', createId, 1000);

  assert.strictEqual(update.lastShutdownDate, '2026-09-14');
  assert.deepStrictEqual(update.tomorrowsTask, {
    text: 'Draft the outline',
    shutdownDate: '2026-09-14',
    createdAt: 1000,
  });
});

test('a newer shutdown with a blank first task (but filled Open loops) clears tomorrowsTask, not carries the older one forward', () => {
  // Monday's shutdown set a task; Tuesday's shutdown supplies only Open loops.
  const prevWithMondaysTask: Pick<UserState, 'shutdownNotes'> = { shutdownNotes: [] };
  const mondayUpdate = applyShutdownCompletion(prevWithMondaysTask, 'Draft outline', '', '2026-09-14', createId, 1000);
  assert.ok(mondayUpdate.tomorrowsTask);

  // Simulate the AppRoot state carrying Monday's task into Tuesday's shutdown.
  const stateEnteringTuesday = { shutdownNotes: [] as UserState['shutdownNotes'], tomorrowsTask: mondayUpdate.tomorrowsTask };
  const tuesdayUpdate = applyShutdownCompletion(stateEnteringTuesday, '', 'Clear inbox', '2026-09-15', createId, 2000);

  assert.strictEqual(tuesdayUpdate.lastShutdownDate, '2026-09-15');
  assert.strictEqual(
    tuesdayUpdate.tomorrowsTask,
    undefined,
    'Monday\'s stale task must not survive a blank-first-task Tuesday shutdown',
  );
});

test('a shutdown with both fields blank does not close (guarded by ShutdownScreen), but if reached, clears tomorrowsTask too', () => {
  const prev: Pick<UserState, 'shutdownNotes'> = { shutdownNotes: [] };
  const update = applyShutdownCompletion(prev, '   ', '   ', '2026-09-15', createId, 3000);
  assert.strictEqual(update.tomorrowsTask, undefined);
  assert.deepStrictEqual(update.shutdownNotes, [], 'an all-blank submission writes no shutdown note');
});

test('shutdown notes for the same date are replaced (re-shutdown), not duplicated', () => {
  const prev: Pick<UserState, 'shutdownNotes'> = {
    shutdownNotes: [{ id: 'old', date: '2026-09-15', firstTask: 'stale', openLoops: '', createdAt: 500 }],
  };
  const update = applyShutdownCompletion(prev, 'fresh task', '', '2026-09-15', createId, 4000);

  assert.strictEqual(update.shutdownNotes.length, 1);
  assert.strictEqual(update.shutdownNotes[0].firstTask, 'fresh task');
});

test('shutdown notes for other dates are preserved', () => {
  const prev: Pick<UserState, 'shutdownNotes'> = {
    shutdownNotes: [{ id: 'yesterday', date: '2026-09-14', firstTask: 'old', openLoops: '', createdAt: 100 }],
  };
  const update = applyShutdownCompletion(prev, 'today task', '', '2026-09-15', createId, 5000);

  assert.strictEqual(update.shutdownNotes.length, 2);
  assert.ok(update.shutdownNotes.some(n => n.date === '2026-09-14'));
  assert.ok(update.shutdownNotes.some(n => n.date === '2026-09-15'));
});
