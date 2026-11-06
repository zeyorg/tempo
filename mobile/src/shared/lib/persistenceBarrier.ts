export type PersistenceOperation = () => void | Promise<void>;

export interface ExactWriteOptions {
  rejectOnBlocked?: boolean;
  discardOnFailure?: boolean;
}

export interface PersistenceBarrier {
  markLoadSucceeded(): void;
  /** Ordinary autosave. The newest queued state wins, and a failed write stays queued until retry(). */
  run(operation: PersistenceOperation): Promise<boolean>;
  /** Ordered write. It runs after every earlier entry and resolves only after its own operation succeeds. */
  runExact(operation: PersistenceOperation, options?: ExactWriteOptions): Promise<boolean>;
  /**
   * Account reset for sign-out or deletion. It runs next, ahead of every queued write, so a failing
   * earlier write cannot strand it. Queued writes for the replaced cache are dropped and resolve
   * false. A failed reset stays queued ahead of later writes until a retry succeeds.
   */
  runAccountReset(operation: PersistenceOperation): Promise<boolean>;
  /**
   * The cache now belongs to a different identity (sign-in adoption or rollback). Queued ordinary and
   * ordered writes for the old identity are dropped and resolve false. Pending resets stay queued.
   */
  supersedeQueued(): void;
  retry(): Promise<boolean>;
  hasPending(): boolean;
  hasLoadSucceeded(): boolean;
}

interface Waiter {
  resolve: (saved: boolean) => void;
  reject: (error: unknown) => void;
  rejectOnBlocked: boolean;
}

interface QueueEntry {
  operation: PersistenceOperation;
  exact: boolean;
  accountReset: boolean;
  discardOnFailure: boolean;
  /** The cache identity this write targeted was replaced. A failure is reported but never retried. */
  superseded: boolean;
  waiters: Waiter[];
}

export function createPersistenceBarrier(): PersistenceBarrier {
  let loadSucceeded = false;
  // True while queue[0] is executing. Entries behind it wait.
  let running = false;
  const queue: QueueEntry[] = [];

  const drain = async (): Promise<boolean> => {
    if (running) return true;
    running = true;
    try {
      while (queue.length > 0) {
        const entry = queue[0];
        try {
          await entry.operation();
        } catch (error) {
          entry.waiters.splice(0).forEach(waiter => waiter.reject(error));
          // Superseded and discard-on-failure entries are never retried. A retained failure keeps its place
          // at the head, so later writes stay behind it until retry() succeeds.
          const dropped = entry.discardOnFailure || entry.superseded;
          if (dropped) queue.shift();
          // Rejected transactional writes must not execute after their caller has reported failure.
          // Other queued writes keep their retry behavior.
          const blockedStart = dropped ? 0 : 1;
          for (let index = queue.length - 1; index >= blockedStart; index -= 1) {
            const queued = queue[index];
            queued.waiters = queued.waiters.filter(waiter => {
              if (!waiter.rejectOnBlocked) return true;
              waiter.reject(error);
              return false;
            });
            if (queued.discardOnFailure && queued.waiters.length === 0) queue.splice(index, 1);
          }
          if (entry.superseded) continue;
          throw error;
        }
        queue.shift();
        entry.waiters.splice(0).forEach(waiter => waiter.resolve(true));
      }
      return true;
    } finally {
      running = false;
    }
  };

  const enqueue = (
    operation: PersistenceOperation,
    exact: boolean,
    rejectOnBlocked = false,
    discardOnFailure = false,
  ): Promise<boolean> => {
    if (!loadSucceeded) return Promise.resolve(false);

    const result = new Promise<boolean>((resolve, reject) => {
      const tail = queue.at(-1);
      if (!exact && tail && !tail.exact && !(running && queue.length === 1)) {
        // Coalesce only writes that have not started. Every coalesced caller is
        // acknowledged when the newest state in that slot is actually stored.
        tail.operation = operation;
        tail.waiters.push({ resolve, reject, rejectOnBlocked });
      } else {
        queue.push({
          operation,
          exact,
          accountReset: false,
          discardOnFailure,
          superseded: false,
          waiters: [{ resolve, reject, rejectOnBlocked }],
        });
      }
    });
    void drain().catch(() => {
      // Individual callers receive the write error through their waiter.
    });
    return result;
  };

  // Removes queued entries that match `shouldDrop` and are not executing. The executing entry cannot be
  // removed. When it matches, it is marked superseded, so its failure is reported but not retried.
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

    const result = new Promise<boolean>((resolve, reject) => {
      // A reset replaces the whole cache, so every queued write, including an older reset, is superseded.
      dropQueued(() => true);
      queue.splice(running ? 1 : 0, 0, {
        operation,
        exact: true,
        accountReset: true,
        discardOnFailure: false,
        superseded: false,
        waiters: [{ resolve, reject, rejectOnBlocked: false }],
      });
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
    runExact(operation, options) {
      return enqueue(operation, true, options?.rejectOnBlocked, options?.discardOnFailure);
    },
    runAccountReset(operation) {
      return enqueueAccountReset(operation);
    },
    supersedeQueued() {
      dropQueued(entry => !entry.accountReset);
    },
    retry() {
      if (!loadSucceeded || queue.length === 0) return Promise.resolve(false);
      return drain();
    },
    hasLoadSucceeded() {
      return loadSucceeded;
    },
    hasPending() {
      return queue.length > 0;
    },
  };
}
