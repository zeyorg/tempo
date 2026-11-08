/**
 * Plan saves can enqueue a durability repair only after the write they follow
 * settles. Account adoption must wait for those repairs before switching the
 * cache owner, or a queued repair can land against the incoming account.
 */
export async function awaitPendingPlanSaves(pending: ReadonlySet<Promise<void>>): Promise<void> {
  if (pending.size === 0) return;
  await Promise.all(Array.from(pending));
}
