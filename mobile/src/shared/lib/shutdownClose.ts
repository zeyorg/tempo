/**
 * Pure lifecycle helper for the end-of-day shutdown ritual.
 *
 * The screen shows a "Day closed" confirmation for a beat before handing back
 * to the caller. That delay used to be an uncancelled `setTimeout`, so pressing
 * Back during the delay still fired the save + navigation afterwards. Keeping
 * the state machine here (rather than inline in the component) makes the close
 * / cancel / unmount interleavings directly testable without fake React timers.
 */

export const SHUTDOWN_CLOSE_DELAY_MS = 650;

export type ShutdownTimerHandle = unknown;

export interface ShutdownCloseOptions {
  /** Milliseconds to hold the confirmation before completing. */
  delayMs?: number;
  /** Schedules the deferred completion. Injected so tests can drive it. */
  schedule: (fn: () => void, delayMs: number) => ShutdownTimerHandle;
  /** Cancels a previously scheduled completion. */
  cancel: (handle: ShutdownTimerHandle) => void;
  /** Called when the closing state flips, so the UI can render confirmation. */
  onClosedChange: (closed: boolean) => void;
  /** Fired once, after the delay, unless the controller was disposed first. */
  onComplete: (firstTask: string, openLoops: string) => void;
}

export interface ShutdownCloseController {
  isClosed: () => boolean;
  /** Begins closing. Returns false if closing already started (repeat taps). */
  close: (firstTask: string, openLoops: string) => boolean;
  /** Runs `onCancel` only while cancelling is still legal. */
  requestCancel: (onCancel: () => void) => boolean;
  /** Clears any pending completion. Safe to call more than once. */
  dispose: () => void;
}

export function createShutdownCloseController({
  delayMs = SHUTDOWN_CLOSE_DELAY_MS,
  schedule,
  cancel,
  onClosedChange,
  onComplete,
}: ShutdownCloseOptions): ShutdownCloseController {
  let closed = false;
  let disposed = false;
  let handle: ShutdownTimerHandle | null = null;

  const dispose = () => {
    disposed = true;
    if (handle !== null) {
      cancel(handle);
      handle = null;
    }
  };

  return {
    isClosed: () => closed,
    close: (firstTask, openLoops) => {
      if (closed || disposed) return false;
      closed = true;
      onClosedChange(true);
      handle = schedule(() => {
        handle = null;
        if (disposed) return;
        onComplete(firstTask, openLoops);
      }, delayMs);
      return true;
    },
    requestCancel: onCancel => {
      // Once closing has begun the save is committed; Back must not produce a
      // contradictory cancel flow.
      if (closed || disposed) return false;
      onCancel();
      return true;
    },
    dispose,
  };
}
