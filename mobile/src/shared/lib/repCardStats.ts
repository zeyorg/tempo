/**
 * Pure target/hit-rate derivation for RepCard, extracted so it is directly
 * unit-testable (no React render needed) -- see textInputSheetInput.ts for
 * the same extraction pattern in this codebase.
 *
 * A session with no real target has no target (F-116): this must NOT fall
 * back to the session's own actual duration, or every no-target session
 * fabricates a target equal to its own duration and a mathematically
 * guaranteed 100% "Hit" rate -- contradicting the same session's detail
 * modal, which correctly shows "No target" for the identical field
 * (LogScreen.tsx's `selected.targetDurationMinutes ? ... : 'No target'`).
 */
export interface RepCardTargetStats {
  /** Real target minutes, or null when the session has none. */
  target: number | null;
  /** Percent of target reached (capped at 100), or null when there's no real target. */
  efficiency: number | null;
}

export function getRepCardTargetStats(
  targetDurationMinutes: number | undefined,
  actualMinutes: number,
): RepCardTargetStats {
  const target = targetDurationMinutes || null;
  const efficiency = target ? Math.min(100, Math.round((actualMinutes / target) * 100)) : null;
  return { target, efficiency };
}
