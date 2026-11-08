export type PersistenceOperation = () => void | Promise<void>;

export interface ExactWriteOptions {
  rejectOnBlocked?: boolean;
  discardOnFailure?: boolean;
}

export interface PersistenceBarrier {
  markLoadSucceeded(): void;
  // Operations must not await this barrier's run, runExact, or retry: they wait on the active operation.
  run(operation: PersistenceOperation): Promise<boolean>;
  runExact(operation: PersistenceOperation, options?: ExactWriteOptions | ((error: unknown) => void)): Promise<boolean>;
  runAccountReset(operation: PersistenceOperation): Promise<boolean>;
  supersedeQueued(): void;
  discard(operation: PersistenceOperation): void;
  retry(): Promise<boolean>;
  hasPending(): boolean;
  hasRetainedFailure(): boolean;
  hasLoadSucceeded(): boolean;
  hasTerminalError(): boolean;
}

interface QueueEntry {
  operation: PersistenceOperation;
  exact: boolean;
  accountReset: boolean;
  discardOnFailure: boolean;
  superseded: boolean;
  waiters: Array<{
    resolve: (saved: boolean) => void;
    reject: (error: unknown) => void;
    onTransientFailure?: (error: unknown) => void;
    retainUntilSettled?: boolean;
    rejectOnBlocked: boolean;
  }>;
}

export function createPersistenceBarrier(isTerminalError: (error: unknown) => boolean = () => false): PersistenceBarrier {
  let loadSucceeded = false;
  let running: Promise<boolean> | null = null;
  let terminal: { error: unknown } | null = null;
  const queue: QueueEntry[] = [];

  // This promise is assigned before the first operation starts so concurrent and
  // reentrant retries join the actual drain instead of returning prematurely.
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
          if (isTerminalError(error)) {
            terminal = { error };
            queue.forEach(queued => queued.waiters.splice(0).forEach(waiter => waiter.reject(error)));
            running = null;
            reject(error);
            return;
          }
          entry.waiters = entry.waiters.filter(waiter => {
            if (!waiter.retainUntilSettled) {
              waiter.reject(error);
              return false;
            }
            try { waiter.onTransientFailure?.(error); } catch (notificationError) { console.error(notificationError); }
            return true;
          });
          const dropped = entry.discardOnFailure || entry.superseded;
          if (dropped) queue.shift();
          // Transactional writes cancelled by an earlier failed write cannot be
          // committed later without the caller still owning the transaction.
          for (let index = queue.length - 1; index >= (dropped ? 0 : 1); index -= 1) {
            const waiting = queue[index];
            waiting.waiters = waiting.waiters.filter(waiter => {
              if (!waiter.rejectOnBlocked) return true;
              waiter.reject(error);
              return false;
            });
            if (waiting.discardOnFailure && waiting.waiters.length === 0) queue.splice(index, 1);
          }
          if (entry.superseded) continue;
          running = null;
          reject(error);
          return;
        }
        queue.shift();
        entry.waiters.splice(0).forEach(waiter => waiter.resolve(true));
      }
      running = null;
      resolve(true);
    };
    void Promise.resolve().then(process).catch(error => { running = null; reject(error); });
    return current;
  };

  const enqueue = (
    operation: PersistenceOperation,
    exact: boolean,
    options?: ExactWriteOptions | ((error: unknown) => void),
  ): Promise<boolean> => {
    if (!loadSucceeded) return Promise.resolve(false);
    if (terminal) return Promise.reject(terminal.error);
    const onTransientFailure = typeof options === 'function' ? options : undefined;
    const rejectOnBlocked = typeof options === 'object' && !!options.rejectOnBlocked;
    const discardOnFailure = typeof options === 'object' && !!options.discardOnFailure;

    const result = new Promise<boolean>((resolve, reject) => {
      const tail = queue.at(-1);
      if (!exact && tail && !tail.exact && !tail.accountReset && !(running && queue.length === 1)) {
        // Coalesce only writes that have not started. Every coalesced caller is
        // acknowledged when the newest state in that slot is actually stored.
        tail.operation = operation;
        tail.waiters.push({ resolve, reject, rejectOnBlocked: false });
      } else {
        queue.push({
          operation, exact, accountReset: false, discardOnFailure, superseded: false,
          waiters: [{ resolve, reject, onTransientFailure, retainUntilSettled: !!onTransientFailure, rejectOnBlocked }],
        });
      }
    });
    void drain().catch(() => {
      // Individual callers receive the write error through their waiter.
    });
    return result;
  };

  const dropQueued = (shouldDrop: (entry: QueueEntry) => boolean): void => {
    const executing = running ? queue[0] : undefined;
    if (executing && shouldDrop(executing)) executing.superseded = true;
    for (let index = queue.length - 1; index >= 0; index -= 1) {
      const entry = queue[index];
      if (entry === executing || !shouldDrop(entry)) continue;
      queue.splice(index, 1);
      entry.waiters.splice(0).forEach(waiter => waiter.resolve(false));
    }
  };

  const enqueueAccountReset = (operation: PersistenceOperation): Promise<boolean> => {
    if (!loadSucceeded) return Promise.resolve(false);
    if (terminal) return Promise.reject(terminal.error);
    const result = new Promise<boolean>((resolve, reject) => {
      dropQueued(() => true);
      queue.splice(running ? 1 : 0, 0, {
        operation, exact: true, accountReset: true, discardOnFailure: false, superseded: false,
        waiters: [{ resolve, reject, rejectOnBlocked: false }],
      });
    });
    void drain().catch(() => {});
    return result;
  };

  return {
    markLoadSucceeded() {
      loadSucceeded = true;
    },
    run(operation) {
      return enqueue(operation, false);
    },
    runExact(operation, options) {
      return enqueue(operation, true, options);
    },
    runAccountReset(operation) {
      return enqueueAccountReset(operation);
    },
    supersedeQueued() {
      dropQueued(entry => !entry.accountReset);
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
