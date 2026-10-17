export interface PersistenceBarrier {
  markLoadSucceeded(): void;
  run(operation: () => void | Promise<void>): Promise<boolean>;
  runExact(operation: () => void | Promise<void>): Promise<boolean>;
  retry(): Promise<boolean>;
  hasPending(): boolean;
  hasLoadSucceeded(): boolean;
}

interface QueueEntry {
  operation: () => void | Promise<void>;
  exact: boolean;
  waiters: Array<{
    resolve: (saved: boolean) => void;
    reject: (error: unknown) => void;
  }>;
}

export function createPersistenceBarrier(): PersistenceBarrier {
  let loadSucceeded = false;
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
    operation: () => void | Promise<void>,
    exact: boolean,
  ): Promise<boolean> => {
    if (!loadSucceeded) return Promise.resolve(false);

    const result = new Promise<boolean>((resolve, reject) => {
      const tail = queue.at(-1);
      if (!exact && tail && !tail.exact && !(running && queue.length === 1)) {
        // Coalesce only writes that have not started. Every coalesced caller is
        // acknowledged when the newest state in that slot is actually stored.
        tail.operation = operation;
        tail.waiters.push({ resolve, reject });
      } else {
        queue.push({ operation, exact, waiters: [{ resolve, reject }] });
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
    runExact(operation) {
      return enqueue(operation, true);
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
