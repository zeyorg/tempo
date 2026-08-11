/**
 * Client-authored logical edit clock for last-write-wins records.
 *
 * Wall time remains the human-meaningful base, but an edit always advances
 * beyond the record's previously observed clock. A device with an incorrect
 * future clock therefore cannot permanently lock that record against later
 * edits made after it is pulled onto another device.
 */
export function nextSemanticEditTime(previous = 0, now = Date.now()): number {
  const safePrevious = Number.isFinite(previous) ? previous : 0;
  const safeNow = Number.isFinite(now) ? now : Date.now();
  return Math.max(safeNow, safePrevious + 1);
}
