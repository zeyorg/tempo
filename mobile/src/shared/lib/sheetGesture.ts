/**
 * Pure gesture math for DraggableSheet. Kept free of React Native imports so it is
 * unit-testable under plain Node and shareable into Reanimated worklets (the
 * `'worklet'` directive lets these run on the UI thread when called from a gesture).
 */

/** Distance (px) a sheet must be dragged down before release dismisses it. */
export const DEFAULT_DISMISS_DISTANCE = 110;
/** Downward flick velocity (px/s) that dismisses regardless of distance. */
export const DEFAULT_DISMISS_VELOCITY = 900;
/** Resistance factor applied when dragging the sheet up past its open position. */
export const UPWARD_RUBBER_BAND = 0.18;

/**
 * Map a raw vertical drag delta to the sheet's translateY. Dragging down follows
 * the finger 1:1; dragging up past the open position rubber-bands with resistance.
 */
export function resolveSheetDragOffset(translationY: number): number {
  'worklet';
  return translationY < 0 ? translationY * UPWARD_RUBBER_BAND : translationY;
}

/** Whether a release should dismiss the sheet: dragged far enough, or flicked down fast. */
export function shouldDismissSheet(
  translationY: number,
  velocityY: number,
  dismissDistance: number = DEFAULT_DISMISS_DISTANCE,
  dismissVelocity: number = DEFAULT_DISMISS_VELOCITY,
): boolean {
  'worklet';
  return translationY > dismissDistance || velocityY > dismissVelocity;
}
