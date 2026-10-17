import assert from 'assert';
import { mergeState } from '../src/supabase/merge';
import {
  applyShutdownCompletion,
  applyShutdownUndo,
  canUndoShutdownHere,
} from '../src/shared/lib/shutdownCompletion';
import type { UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;

const TODAY = '2026-10-17';
const NEXT_DAY = '2026-10-18';
const empty: UserState = { sessions: [], onboardingComplete: true, shutdownNotes: [] };

function afterShutdown(prev: UserState, firstTask: string): UserState {
  const update = applyShutdownCompletion(prev, firstTask, '', TODAY, () => 'note-1', 1000);
  return { ...prev, ...update };
}

test('the phone that ran the shutdown can undo it the same day', () => {
  assert.strictEqual(canUndoShutdownHere(afterShutdown(empty, 'Write chapter 3'), TODAY), true);
});

test('the phone that ran the shutdown can undo it when there was no earlier task', () => {
  const state = afterShutdown(empty, 'Write chapter 3');
  // No earlier task means no snapshot value, so the marker cannot depend on the snapshot.
  assert.strictEqual(state.tomorrowsTaskBeforeShutdown, undefined);
  assert.strictEqual(canUndoShutdownHere(state, TODAY), true);
});

test('a phone that only received the shutdown through sync cannot undo it', () => {
  const received: UserState = { ...empty, lastShutdownDate: TODAY };
  assert.strictEqual(canUndoShutdownHere(received, TODAY), false);
});

test('Undo is gone once it has been used, and on the next day', () => {
  const shutdown = afterShutdown(empty, 'Write chapter 3');
  const undone = { ...shutdown, ...applyShutdownUndo(shutdown) };
  assert.strictEqual(canUndoShutdownHere(undone, TODAY), false);
  assert.strictEqual(canUndoShutdownHere(shutdown, NEXT_DAY), false);
});

test('the phone-only marker survives a cloud merge, and another phone cannot grant it', () => {
  const shutdownPhone = afterShutdown(empty, 'Write chapter 3');
  const remoteWithShutdown: UserState = { ...empty, lastShutdownDate: TODAY };
  assert.strictEqual(canUndoShutdownHere(mergeState(shutdownPhone, remoteWithShutdown), TODAY), true);

  const otherPhone = mergeState(empty, shutdownPhone);
  assert.strictEqual(canUndoShutdownHere(otherPhone, TODAY), false);
});

test('a newer same-day shutdown from another phone invalidates stale Undo without removing its note', () => {
  const shutdownPhone = afterShutdown(empty, 'Write chapter 3');
  const remoteNewer: UserState = {
    ...empty,
    lastShutdownDate: TODAY,
    shutdownNotes: [{
      id: 'note-2',
      date: TODAY,
      firstTask: 'Review notes',
      openLoops: '',
      createdAt: 2000,
    }],
  };
  const merged = mergeState(shutdownPhone, remoteNewer);

  assert.strictEqual(canUndoShutdownHere(merged, TODAY), false);
  assert.deepStrictEqual({ ...merged, ...applyShutdownUndo(merged) }, merged);
  assert.deepStrictEqual(merged.shutdownNotes?.map(note => note.id).sort(), ['note-1', 'note-2']);
  assert.deepStrictEqual(merged.tomorrowsTask, shutdownPhone.tomorrowsTask);
});

test('a newer shutdown date received from another phone supersedes the local Undo date', () => {
  const shutdownPhone = afterShutdown(empty, 'Write chapter 3');
  const remoteNewer: UserState = {
    ...empty,
    lastShutdownDate: NEXT_DAY,
    shutdownNotes: [{
      id: 'note-2',
      date: NEXT_DAY,
      firstTask: 'Review notes',
      openLoops: '',
      createdAt: 2000,
    }],
  };

  const merged = mergeState(shutdownPhone, remoteNewer);
  assert.strictEqual(merged.lastShutdownDate, NEXT_DAY);
  assert.strictEqual(canUndoShutdownHere(merged, TODAY), false);
});

test('Undo is suppressed when an ambiguous same-day shutdown note remains after merge', () => {
  const shutdownPhone = afterShutdown(empty, 'Write chapter 3');
  const remoteOlder: UserState = {
    ...empty,
    lastShutdownDate: TODAY,
    shutdownNotes: [{
      id: 'older-note',
      date: TODAY,
      firstTask: 'Earlier plan',
      openLoops: '',
      createdAt: 500,
    }],
  };
  const merged = mergeState(shutdownPhone, remoteOlder);

  assert.strictEqual(canUndoShutdownHere(merged, TODAY), false);
  const attemptedUndo = { ...merged, ...applyShutdownUndo(merged) };
  assert.deepStrictEqual(attemptedUndo, merged);
  assert.deepStrictEqual(merged.shutdownNotes?.map(note => note.id).sort(), ['note-1', 'older-note']);
});
