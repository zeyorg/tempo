export type Backend = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<unknown>;
  removeItem: (key: string) => Promise<unknown>;
  getAllKeys: () => Promise<readonly string[]>;
};

const RECURRING_PREFIX = 'tempo_pending_recurring_cancel:';

export async function recordPendingRecurringCancel(backend: Backend, id: string): Promise<void> {
  const key = RECURRING_PREFIX + id;
  await backend.setItem(key, id);
  if (await backend.getItem(key) !== id) throw new Error('Pending recurring cancel was not persisted');
}

export async function sweepPendingRecurringCancels(backend: Backend, cancel: (id: string) => Promise<boolean>): Promise<boolean> {
  let cleared = true;
  for (const key of await backend.getAllKeys()) {
    if (!key.startsWith(RECURRING_PREFIX)) continue;
    const id = key.slice(RECURRING_PREFIX.length);
    if (!id || await backend.getItem(key) !== id) continue;
    try {
      if (await cancel(id)) await backend.removeItem(key);
      else cleared = false;
    } catch {
      cleared = false;
    }
  }
  return cleared;
}

/**
 * Drops retry records for identifiers a caller has just confirmed absent.
 * Without this, a record written for an earlier failure can outlive the
 * cancellation it was protecting across a restart and later cancel a freshly
 * scheduled reminder that reused the same stable daily identifier.
 */
export async function clearPendingRecurringCancels(
  backend: Backend,
  cleared: (id: string) => boolean,
): Promise<void> {
  for (const key of await backend.getAllKeys()) {
    if (!key.startsWith(RECURRING_PREFIX)) continue;
    const id = key.slice(RECURRING_PREFIX.length);
    if (id && cleared(id)) await backend.removeItem(key);
  }
}

const PREFIX = 'tempo_pending_nudge_cancel:';
// Keep retrying while a delayed notification may still arrive.
// TEM-328 open owner decision: 24 hours is a lead proposal, not an approved
// policy. Indefinite retention (retry until removal is confirmed) is the
// conservative alternative. Do not change this value without the owner.
export const NUDGE_CANCEL_EXPIRY_MS = 24 * 60 * 60 * 1000;

export async function recordPendingNudgeCancel(backend: Backend, id: string, dueAtMs: number): Promise<void> {
  const key = PREFIX + id;
  const value = JSON.stringify({ id, dueAtMs });
  await backend.setItem(key, value);
  if (await backend.getItem(key) !== value) throw new Error('Pending nudge cancel was not persisted');
}

export async function confirmNudgeCancelled(_backend: Backend, _id: string): Promise<void> {
  // A successful request does not prove that a delayed notification cannot arrive.
}

export async function sweepPendingNudgeCancels(
  backend: Backend,
  cancel: (id: string) => Promise<boolean>,
  nowMs: number,
  keepIds: readonly string[] = [],
): Promise<void> {
  for (const key of await backend.getAllKeys()) {
    if (!key.startsWith(PREFIX)) continue;
    const value = await backend.getItem(key);
    if (value === null) continue;
    let entry: { id: string; dueAtMs: number };
    try {
      entry = JSON.parse(value);
    } catch {
      continue;
    }
    if (!entry || entry.id !== key.slice(PREFIX.length) || !Number.isFinite(entry.dueAtMs)) continue;
    // A current or in-flight rep owns its own request. Sweeping it here would
    // cancel the reminder for the rep the user is still running.
    if (keepIds.includes(entry.id)) continue;
    if (nowMs > entry.dueAtMs + NUDGE_CANCEL_EXPIRY_MS) {
      await backend.removeItem(key);
      continue;
    }
    try {
      await cancel(entry.id);
    } catch {
      // Leave the record for a later sweep.
    }
  }
}
