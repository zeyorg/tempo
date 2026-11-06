export interface PersistenceBarrier {
  markLoadSucceeded(): void;
  // Operations must not await this barrier's run, runExact, or retry: they wait on the active operation.
  run(operation: () => void | Promise<void>): Promise<boolean>;
  runExact(operation: () => void | Promise<void>, onTransientFailure?: (error: unknown) => void): Promise<boolean>;
  discard(operation: () => void | Promise<void>): void;
  retry(): Promise<boolean>;
  hasPending(): boolean;
  hasRetainedFailure(): boolean;
  hasLoadSucceeded(): boolean;
  hasTerminalError(): boolean;
}

interface QueueEntry {
  operation: () => void | Promise<void>;
  exact: boolean;
  waiters: Array<{
    resolve: (saved: boolean) => void;
    reject: (error: unknown) => void;
    onTransientFailure?: (error: unknown) => void;
    retainUntilSettled?: boolean;
  }>;
}

export function createPersistenceBarrier(isTerminalError: (error: unknown) => boolean = () => false): PersistenceBarrier {
  let loadSucceeded = false;
  let running: Promise<boolean> | null = null;
  let terminal: { error: unknown } | null = null;
  const queue: QueueEntry[] = [];

  const drain = (): Promise<boolean> => {
    if (running) return running;
    let resolve!: (value: boolean) => void;
    let reject!: (error: unknown) => void;
    const current = new Promise<boolean>((res, rej) => { resolve = res; reject = rej; });
    running = current;
    const process = async (): Promise<void> => {
      while (queue.length > 0) {
        const entry = queue[0];
        try {
          await entry.operation();
        } catch (error) {
          running = null;
          reject(error);
          if (isTerminalError(error)) {
            terminal = { error };
            queue.forEach(queued => queued.waiters.splice(0).forEach(waiter => waiter.reject(error)));
          } else {
            entry.waiters = entry.waiters.filter(waiter => {
              if (!waiter.retainUntilSettled) {
                waiter.reject(error);
                return false;
              }
              const notify = waiter.onTransientFailure;
              try { notify?.(error); } catch (notificationError) { console.error(notificationError); }
              return true;
            });
          }
          return;
        }
        queue.shift();
        entry.waiters.splice(0).forEach(waiter => waiter.resolve(true));
      }
      running = null;
      resolve(true);
    };
    void Promise.resolve().then(process).catch(reject);
    return current;
  };

  const enqueue = (
    operation: () => void | Promise<void>,
    exact: boolean,
    onTransientFailure?: (error: unknown) => void,
  ): Promise<boolean> => {
    if (!loadSucceeded) return Promise.resolve(false);
    if (terminal) return Promise.reject(terminal.error);

    const result = new Promise<boolean>((resolve, reject) => {
      const tail = queue.at(-1);
      if (!exact && tail && !tail.exact && !(running && queue.length === 1)) {
        // Coalesce only writes that have not started. Every coalesced caller is
        // acknowledged when the newest state in that slot is actually stored.
        tail.operation = operation;
        tail.waiters.push({ resolve, reject });
      } else {
        queue.push({ operation, exact, waiters: [{ resolve, reject, onTransientFailure, retainUntilSettled: !!onTransientFailure }] });
      }
    });
    void drain().catch(() => {
      // Individual callers receive the write error through their waiter.
    });
    return result;
  };

  return {
    markLoadSucceeded() {
      loadSucceeded = true;
    },
    run(operation) {
      return enqueue(operation, false);
    },
    runExact(operation, onTransientFailure) {
      return enqueue(operation, true, onTransientFailure);
    },
    discard(operation) {
      const index = queue.findIndex(entry => entry.exact && entry.operation === operation);
      if (index < 0 || (running && index === 0)) return;
      const [entry] = queue.splice(index, 1);
      entry.waiters.splice(0).forEach(waiter => waiter.resolve(false));
    },
    retry() {
      if (terminal) return Promise.reject(terminal.error);
      if (!loadSucceeded || queue.length === 0) return Promise.resolve(false);
      return drain();
    },
    hasLoadSucceeded() {
      return loadSucceeded;
    },
    hasPending() {
      return queue.length > 0;
    },
    hasRetainedFailure() {
      return queue.length > 0 && running === null;
    },
    hasTerminalError() {
      return terminal !== null;
    },
  };
}
