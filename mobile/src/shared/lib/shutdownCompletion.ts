import { ShutdownNote, TomorrowsTask, UserState } from '../types';

export interface ShutdownCompletionUpdate {
  lastShutdownDate: string;
  tomorrowsTask?: TomorrowsTask;
  /** Whatever `tomorrowsTask` held immediately before this shutdown ran --
   *  the Undo restore target. See UserState.tomorrowsTaskBeforeShutdown. */
  tomorrowsTaskBeforeShutdown?: TomorrowsTask;
  /** The note ID identifies the exact shutdown this phone can undo locally. */
  shutdownUndoOnThisPhone: string;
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
  const shutdownEventId = createId();
  return {
    lastShutdownDate: date,
    tomorrowsTask: trimmedFirstTask ? { text: trimmedFirstTask, shutdownDate: date, createdAt: now } : undefined,
    tomorrowsTaskBeforeShutdown: prev.tomorrowsTask,
    shutdownUndoOnThisPhone: shutdownEventId,
    shutdownNotes:
      trimmedFirstTask || trimmedLoops
        ? [
            ...(prev.shutdownNotes || []).filter(note => note.date !== date),
            { id: shutdownEventId, date, firstTask: trimmedFirstTask, openLoops: trimmedLoops, createdAt: now },
          ]
        : prev.shutdownNotes || [],
  };
}

export interface ShutdownUndoUpdate {
  lastShutdownDate: string | undefined;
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
  prev: Pick<UserState, 'lastShutdownDate' | 'tomorrowsTaskBeforeShutdown' | 'shutdownNotes' | 'shutdownUndoOnThisPhone'>,
): Partial<ShutdownUndoUpdate> {
  if (!currentShutdownUndoNote(prev)) return {};
  const shutdownNotes = (prev.shutdownNotes || []).filter(note => note.id !== prev.shutdownUndoOnThisPhone);
  return {
    lastShutdownDate: shutdownNotes.reduce<string | undefined>(
      (latest, note) => latest === undefined || note.date > latest ? note.date : latest,
      undefined,
    ),
    tomorrowsTask: prev.tomorrowsTaskBeforeShutdown,
    tomorrowsTaskBeforeShutdown: undefined,
    shutdownUndoOnThisPhone: undefined,
    shutdownNotes,
  };
}

function currentShutdownUndoNote(
  state: Pick<UserState, 'lastShutdownDate' | 'shutdownNotes' | 'shutdownUndoOnThisPhone'>,
) {
  if (!state.lastShutdownDate || typeof state.shutdownUndoOnThisPhone !== 'string') return null;
  const notes = (state.shutdownNotes || []).filter(note => note.date === state.lastShutdownDate);
  return notes.length === 1 && notes[0].id === state.shutdownUndoOnThisPhone ? notes[0] : null;
}

/**
 * True only on the phone that ran the shutdown, on the same day, and while its
 * exact note is the only same-day note. A merged conflict has no trustworthy
 * cross-device event order, so Undo fails closed rather than undoing a stale
 * shutdown or deleting another device's note.
 */
export function canUndoShutdownHere(
  state: Pick<UserState, 'lastShutdownDate' | 'shutdownUndoOnThisPhone' | 'shutdownNotes'>,
  today: string,
): boolean {
  return state.lastShutdownDate === today && currentShutdownUndoNote(state) !== null;
}
