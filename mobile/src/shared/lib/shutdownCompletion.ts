import { ShutdownNote, TomorrowsTask, UserState } from '../types';

export interface ShutdownCompletionUpdate {
  lastShutdownDate: string;
  tomorrowsTask?: TomorrowsTask;
  /** Whatever `tomorrowsTask` held immediately before this shutdown ran --
   *  the Undo restore target. See UserState.tomorrowsTaskBeforeShutdown. */
  tomorrowsTaskBeforeShutdown?: TomorrowsTask;
  /** Set on the phone that ran this shutdown. See UserState.shutdownUndoOnThisPhone. */
  shutdownUndoOnThisPhone: boolean;
  shutdownNotes: ShutdownNote[];
}

/**
 * Computes the state update for completing the end-of-day shutdown ritual.
 * Extracted from AppRoot.tsx's handleCompleteShutdown so this is directly
 * unit-testable (no React render needed) -- see textInputSheetInput.ts /
 * repCardStats.ts for the same extraction pattern in this codebase.
 *
 * A newer shutdown with a blank first task clears the stored `tomorrowsTask`
 * rather than carrying forward an older one unchanged (F-026): the displayed
 * "tomorrow's task" must always originate from the MOST RECENT shutdown,
 * even when that shutdown intentionally supplied none. Without this, a user
 * who leaves the first-task field blank on a newer shutdown (filling in only
 * Open loops) can be re-shown a stale task from a much older shutdown, since
 * `lastShutdownDate` advances independently of `tomorrowsTask.shutdownDate`.
 *
 * That clear is correct going forward, but it also discards the only copy of
 * whatever task was there before -- so `tomorrowsTaskBeforeShutdown` snapshots
 * `prev.tomorrowsTask` here, before it's overwritten, giving Undo Shutdown
 * (F-031) something real to restore. Because this snapshot is retaken on
 * every single shutdown, it always reflects exactly the immediately-prior
 * state, never an older generation a later shutdown already superseded.
 */
export function applyShutdownCompletion(
  prev: Pick<UserState, 'shutdownNotes' | 'tomorrowsTask'>,
  firstTask: string,
  openLoops: string,
  date: string,
  createId: () => string,
  now: number = Date.now(),
): ShutdownCompletionUpdate {
  const trimmedFirstTask = firstTask.trim();
  const trimmedLoops = openLoops.trim();
  return {
    lastShutdownDate: date,
    tomorrowsTask: trimmedFirstTask ? { text: trimmedFirstTask, shutdownDate: date, createdAt: now } : undefined,
    tomorrowsTaskBeforeShutdown: prev.tomorrowsTask,
    shutdownUndoOnThisPhone: true,
    shutdownNotes:
      trimmedFirstTask || trimmedLoops
        ? [
            ...(prev.shutdownNotes || []).filter(note => note.date !== date),
            { id: createId(), date, firstTask: trimmedFirstTask, openLoops: trimmedLoops, createdAt: now },
          ]
        : prev.shutdownNotes || [],
  };
}

export interface ShutdownUndoUpdate {
  lastShutdownDate: undefined;
  tomorrowsTask?: TomorrowsTask;
  tomorrowsTaskBeforeShutdown: undefined;
  shutdownUndoOnThisPhone: undefined;
  shutdownNotes: ShutdownNote[];
}

/**
 * Computes the state update for "Undo Shutdown" (F-031). Restores
 * `tomorrowsTask` to the pre-shutdown snapshot `applyShutdownCompletion` took
 * (rather than re-deriving it), and removes the shutdown note this same
 * shutdown wrote. Extracted from AppRoot.tsx's onUndoShutdownClick for the
 * same reason as applyShutdownCompletion above -- direct unit testability.
 */
export function applyShutdownUndo(
  prev: Pick<UserState, 'lastShutdownDate' | 'tomorrowsTaskBeforeShutdown' | 'shutdownNotes'>,
): ShutdownUndoUpdate {
  return {
    lastShutdownDate: undefined,
    tomorrowsTask: prev.tomorrowsTaskBeforeShutdown,
    tomorrowsTaskBeforeShutdown: undefined,
    shutdownUndoOnThisPhone: undefined,
    shutdownNotes: (prev.shutdownNotes || []).filter(note => note.date !== prev.lastShutdownDate),
  };
}

/**
 * True only on the phone that ran the shutdown, and only on the same day.
 * Undo restores the snapshot above, which is local-only, so other phones
 * have nothing to restore. Without this check, Undo on another phone clears
 * the tomorrow task that synced to it.
 */
export function canUndoShutdownHere(
  state: Pick<UserState, 'lastShutdownDate' | 'shutdownUndoOnThisPhone'>,
  today: string,
): boolean {
  return state.lastShutdownDate === today && state.shutdownUndoOnThisPhone === true;
}
