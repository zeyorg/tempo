import { applyShutdownCompletion, applyShutdownUndo } from '../src/shared/lib/shutdownCompletion';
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

// Undo Shutdown (F-031) must genuinely restore exactly the state immediately
// before the most recent shutdown, even though F-026 correctly clears
// tomorrowsTask -- not the current field value -- from the state before Undo
// runs. applyShutdownCompletion's tomorrowsTaskBeforeShutdown snapshot is
// what makes that possible.

test('a normal first-ever shutdown that sets a task can be fully undone', () => {
  const empty: Pick<UserState, 'shutdownNotes' | 'tomorrowsTask'> = { shutdownNotes: [] };
  const completion = applyShutdownCompletion(empty, 'Draft outline', 'Reply to Sam', '2026-09-14', createId, 1000);

  const stateAfterShutdown: Pick<UserState, 'lastShutdownDate' | 'tomorrowsTaskBeforeShutdown' | 'shutdownNotes' | 'shutdownUndoOnThisPhone'> = {
    lastShutdownDate: completion.lastShutdownDate,
    tomorrowsTaskBeforeShutdown: completion.tomorrowsTaskBeforeShutdown,
    shutdownNotes: completion.shutdownNotes,
    shutdownUndoOnThisPhone: completion.shutdownUndoOnThisPhone,
  };
  const undo = applyShutdownUndo(stateAfterShutdown);

  assert.strictEqual(undo.lastShutdownDate, undefined);
  assert.strictEqual(undo.tomorrowsTask, undefined, 'nothing existed before this first shutdown to restore');
  assert.strictEqual(undo.tomorrowsTaskBeforeShutdown, undefined);
  assert.deepStrictEqual(undo.shutdownNotes, [], 'the note this shutdown wrote is removed');
});

test('Undo after a blank-first-task shutdown restores the older task F-026 correctly cleared', () => {
  // Monday sets a real task.
  const mondayPrev: Pick<UserState, 'shutdownNotes' | 'tomorrowsTask'> = { shutdownNotes: [] };
  const monday = applyShutdownCompletion(mondayPrev, 'Draft outline', '', '2026-09-14', createId, 1000);
  assert.ok(monday.tomorrowsTask);

  // Tuesday's shutdown supplies only Open loops -- F-026 clears tomorrowsTask.
  const tuesdayPrev: Pick<UserState, 'shutdownNotes' | 'tomorrowsTask'> = {
    shutdownNotes: monday.shutdownNotes,
    tomorrowsTask: monday.tomorrowsTask,
  };
  const tuesday = applyShutdownCompletion(tuesdayPrev, '', 'Clear inbox', '2026-09-15', createId, 2000);
  assert.strictEqual(tuesday.tomorrowsTask, undefined, 'F-026: cleared going forward');

  // Undoing Tuesday's shutdown must restore Monday's task, not leave it blank.
  const stateAfterTuesday: Pick<UserState, 'lastShutdownDate' | 'tomorrowsTaskBeforeShutdown' | 'shutdownNotes' | 'shutdownUndoOnThisPhone'> = {
    lastShutdownDate: tuesday.lastShutdownDate,
    tomorrowsTaskBeforeShutdown: tuesday.tomorrowsTaskBeforeShutdown,
    shutdownNotes: tuesday.shutdownNotes,
    shutdownUndoOnThisPhone: tuesday.shutdownUndoOnThisPhone,
  };
  const undo = applyShutdownUndo(stateAfterTuesday);

  assert.deepStrictEqual(undo.tomorrowsTask, monday.tomorrowsTask, "Undo must restore Monday's task");
  assert.strictEqual(undo.lastShutdownDate, '2026-09-14');
});

test('a stale Undo on a later shutdown cannot resurrect an older, already-superseded task', () => {
  // Monday sets Task A.
  const monday = applyShutdownCompletion({ shutdownNotes: [] }, 'Task A', '', '2026-09-14', createId, 1000);

  // Tuesday clears it (F-026) -- user does NOT undo Tuesday.
  const tuesday = applyShutdownCompletion(
    { shutdownNotes: monday.shutdownNotes, tomorrowsTask: monday.tomorrowsTask },
    '',
    'Clear inbox',
    '2026-09-15',
    createId,
    2000,
  );
  assert.strictEqual(tuesday.tomorrowsTask, undefined);

  // Wednesday's shutdown sets a real task from the (already-blank) Tuesday state.
  const wednesday = applyShutdownCompletion(
    { shutdownNotes: tuesday.shutdownNotes, tomorrowsTask: tuesday.tomorrowsTask },
    'Task C',
    '',
    '2026-09-16',
    createId,
    3000,
  );
  assert.ok(wednesday.tomorrowsTask);

  // Undoing Wednesday's shutdown must restore what was there right before
  // Wednesday (nothing) -- NOT reach back past Tuesday into Monday's Task A.
  const stateAfterWednesday: Pick<UserState, 'lastShutdownDate' | 'tomorrowsTaskBeforeShutdown' | 'shutdownNotes' | 'shutdownUndoOnThisPhone'> = {
    lastShutdownDate: wednesday.lastShutdownDate,
    tomorrowsTaskBeforeShutdown: wednesday.tomorrowsTaskBeforeShutdown,
    shutdownNotes: wednesday.shutdownNotes,
    shutdownUndoOnThisPhone: wednesday.shutdownUndoOnThisPhone,
  };
  const undo = applyShutdownUndo(stateAfterWednesday);

  assert.strictEqual(undo.tomorrowsTask, undefined, "must not resurrect Monday's Task A");
  assert.notDeepStrictEqual(undo.tomorrowsTask, monday.tomorrowsTask);

  // A second, repeated Undo call against the now-undone state is a safe no-op
  // -- it cannot pull anything back either, since the snapshot is consumed.
  const stateAfterFirstUndo: Pick<UserState, 'lastShutdownDate' | 'tomorrowsTaskBeforeShutdown' | 'shutdownNotes' | 'shutdownUndoOnThisPhone'> = {
    lastShutdownDate: undo.lastShutdownDate,
    tomorrowsTaskBeforeShutdown: undo.tomorrowsTaskBeforeShutdown,
    shutdownNotes: undo.shutdownNotes,
    shutdownUndoOnThisPhone: undo.shutdownUndoOnThisPhone,
  };
  const repeatedUndo = applyShutdownUndo(stateAfterFirstUndo);
  assert.deepStrictEqual(repeatedUndo, {});
  assert.deepStrictEqual({ ...stateAfterFirstUndo, ...repeatedUndo }, stateAfterFirstUndo);
});
