export interface PersistenceBarrier {
  markLoadSucceeded(): void;
  run(operation: () => void | Promise<void>): Promise<boolean>;
}

export function createPersistenceBarrier(): PersistenceBarrier {
  let loadSucceeded = false;

  return {
    markLoadSucceeded() {
      loadSucceeded = true;
    },
    async run(operation) {
      if (!loadSucceeded) return false;
      await operation();
      return true;
    },
  };
}
