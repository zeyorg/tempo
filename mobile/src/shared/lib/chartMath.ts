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

export function getActiveChartPoint<T>(points: readonly T[], index: number | null): T | null {
  return index === null ? null : points[index] ?? null;
}

/**
 * Computes LineChart's point coordinates and SVG path strings. A non-finite
 * value (null/undefined/NaN) becomes a gap rather than a false-zero dip
 * (naive `Math.max(0, Math.min(1, value))` would coerce null/undefined to 0)
 * or a corrupted path (any arithmetic with NaN propagates NaN into the path
 * string) (F-114). The line path breaks into a new subpath ("M") after each
 * gap instead of drawing a line through it.
 *
 * `areaPath` mirrors that same break: it is one independently-closed fill
 * subpath PER contiguous run of finite points, not one polygon spanning the
 * whole series. Closing the shape once across a gap (stitching the overall
 * first/last valid points together) would draw a connecting line AND a
 * shaded fill region straight through missing data, implying a value that
 * was never there. SVG's `d` attribute natively supports multiple disjoint
 * "M...Z" subpaths in one string, each filled independently, so this needs
 * no change to the single `<Path d={areaPath} />` that renders it.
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
  const baselineY = height - padY;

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
  let areaPath = '';
  let run: { x: number; y: number }[] = [];

  const flushRun = () => {
    if (run.length === 0) return;
    let runLine = `M${run[0].x},${run[0].y} `;
    for (let i = 1; i < run.length; i++) runLine += `L${run[i].x},${run[i].y} `;
    linePath += runLine;
    const first = run[0];
    const last = run[run.length - 1];
    areaPath += `${runLine}L${last.x},${baselineY} L${first.x},${baselineY} Z `;
    run = [];
  };

  for (const point of points) {
    if (point.y === null) {
      flushRun();
      continue;
    }
    run.push({ x: point.x, y: point.y });
  }
  flushRun();

  linePath = linePath.trim();
  areaPath = areaPath.trim();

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
