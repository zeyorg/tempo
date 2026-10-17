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
