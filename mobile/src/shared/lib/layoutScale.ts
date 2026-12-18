// Tempo's hero layouts are designed at the iPhone Max width (430pt). On
// narrower phones the same point sizes fill proportionally more of the
// screen (buttons crowd, display type dominates), so hero layout metrics
// scale with viewport width to keep proportions consistent across devices.
// This is a device-size adaptation only: body text keeps the OS Dynamic
// Type size untouched, and the scale never exceeds 1 (larger phones keep
// the original design sizes).

export const DESIGN_WIDTH = 430;
export const MIN_LAYOUT_SCALE = 0.85;
export const MAX_LAYOUT_SCALE = 1;

export function getLayoutScale(width: number): number {
  if (!width || width <= 0) return MAX_LAYOUT_SCALE;
  return Math.min(MAX_LAYOUT_SCALE, Math.max(MIN_LAYOUT_SCALE, width / DESIGN_WIDTH));
}

export function scaled(value: number, scale: number): number {
  return Math.round(value * scale);
}
