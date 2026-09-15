/**
 * Pure coordinate/segment-count math extracted from Charts.tsx so it is
 * directly unit-testable without rendering an SVG/Reanimated component (this
 * repo's test harness runs under plain Node -- see textInputSheetInput.ts /
 * repCardStats.ts for the same extraction pattern).
 */

export interface LineChartPoint {
  x: number;
  /** null marks a gap -- a non-finite input value that must never be plotted. */
  y: number | null;
  /** Clamped [0,1] value, or null for a gap. */
  value: number | null;
  /** Original index into the input `values` array. */
  index: number;
}

export interface LineChartGeometry {
  /** One entry per input value, in order, including gaps (`y: null`). */
  points: LineChartPoint[];
  /** Only the finite points -- safe to render as dots/tooltip targets. */
  validPoints: (LineChartPoint & { y: number; value: number })[];
  linePath: string;
  areaPath: string;
}

/**
 * Computes LineChart's point coordinates and SVG path strings. A non-finite
 * value (null/undefined/NaN) becomes a gap rather than a false-zero dip
 * (naive `Math.max(0, Math.min(1, value))` would coerce null/undefined to 0)
 * or a corrupted path (any arithmetic with NaN propagates NaN into the path
 * string) (F-114). The line path breaks into a new subpath ("M") after each
 * gap instead of drawing a line through it.
 */
export function computeLineChartGeometry(
  values: number[],
  width: number,
  height: number,
  padX: number,
  padY: number,
): LineChartGeometry {
  const innerWidth = width - padX - 10;
  const innerHeight = height - padY * 2;

  const points: LineChartPoint[] = values.map((value, index) => {
    const finite = Number.isFinite(value);
    const clamped = finite ? Math.max(0, Math.min(1, value)) : null;
    const x = padX + (values.length === 1 ? innerWidth : (index / (values.length - 1)) * innerWidth);
    const y = clamped === null ? null : padY + (1 - clamped) * innerHeight;
    return { x, y, value: clamped, index };
  });

  const validPoints = points.filter(
    (point): point is LineChartPoint & { y: number; value: number } => point.y !== null,
  );

  let linePath = '';
  let drawing = false;
  for (const point of points) {
    if (point.y === null) {
      drawing = false;
      continue;
    }
    linePath += `${drawing ? 'L' : 'M'}${point.x},${point.y} `;
    drawing = true;
  }
  linePath = linePath.trim();

  const areaPath = validPoints.length
    ? `${linePath} L${validPoints[validPoints.length - 1].x},${height - padY} L${validPoints[0].x},${height - padY} Z`
    : '';

  return { points, validPoints, linePath, areaPath };
}

/**
 * Computes SegmentedProgressArc's segment/filled counts. `Math.max(1,
 * Math.round(total))` is not actually a safe floor against NaN -- Math.max
 * propagates NaN regardless of its other arguments -- so a non-finite
 * `total` produced `segmentCount = NaN`, which `Array.from({length: NaN})`
 * then silently clamps to a 0-length array, vanishing the entire ring
 * (including its unfilled track) instead of degrading gracefully like the
 * sibling ProgressArc (F-115).
 */
export function computeSegmentCounts(total: number, filled: number): { segmentCount: number; filledCount: number } {
  const segmentCount = Number.isFinite(total) ? Math.max(1, Math.round(total)) : 1;
  const filledCount = Number.isFinite(filled) ? Math.max(0, Math.min(segmentCount, Math.round(filled))) : 0;
  return { segmentCount, filledCount };
}
