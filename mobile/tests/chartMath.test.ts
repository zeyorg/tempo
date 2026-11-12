import { computeLineChartGeometry, computeSegmentCounts, getActiveChartPoint } from '../src/shared/lib/chartMath';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const WIDTH = 300;
const HEIGHT = 150;
const PAD_X = 46;
const PAD_Y = 16;

test('selected chart point disappears safely when refreshed data has fewer points', () => {
  const before = computeLineChartGeometry([0.2, 0.4, 0.6], WIDTH, HEIGHT, PAD_X, PAD_Y);
  const after = computeLineChartGeometry([0.2], WIDTH, HEIGHT, PAD_X, PAD_Y);
  assert.strictEqual(getActiveChartPoint(before.validPoints, 2)?.value, 0.6);
  assert.strictEqual(getActiveChartPoint(after.validPoints, 2), null);
  assert.strictEqual(getActiveChartPoint(after.validPoints, null), null);
});

// --- F-114: LineChart must gap non-finite values instead of corrupting -----

test('computeLineChartGeometry: a clean series produces one continuous "M...L...L" path with no gaps', () => {
  const geo = computeLineChartGeometry([0.4, 0.5, 0.6], WIDTH, HEIGHT, PAD_X, PAD_Y);
  assert.strictEqual(geo.validPoints.length, 3);
  assert.ok(geo.linePath.startsWith('M'));
  assert.strictEqual((geo.linePath.match(/M/g) || []).length, 1, 'a clean series must be a single subpath');
  assert.ok(!geo.linePath.includes('NaN'));
  assert.ok(!geo.areaPath.includes('NaN'));
});

test('computeLineChartGeometry: a null value in the middle becomes a gap, not a false-zero dip', () => {
  const geo = computeLineChartGeometry([0.4, null as unknown as number, 0.6], WIDTH, HEIGHT, PAD_X, PAD_Y);
  // The null point must be excluded from validPoints entirely -- it must
  // never render as a real (indistinguishable-from-zero) data point.
  assert.strictEqual(geo.validPoints.length, 2);
  assert.deepStrictEqual(geo.validPoints.map(p => p.index), [0, 2]);
  // The gap must split the line into two subpaths, not draw a line through
  // (or to) a false-zero coordinate for the missing point.
  assert.strictEqual((geo.linePath.match(/M/g) || []).length, 2, 'a gap must start a new subpath');
  assert.ok(!geo.linePath.includes('NaN'));
});

test('computeLineChartGeometry: a continuous series produces exactly one closed area subpath (F-114 fix must not change normal output)', () => {
  const geo = computeLineChartGeometry([0.2, 0.4, 0.6, 0.8], WIDTH, HEIGHT, PAD_X, PAD_Y);
  assert.strictEqual((geo.areaPath.match(/M/g) || []).length, 1);
  assert.strictEqual((geo.areaPath.match(/Z/g) || []).length, 1);
});

test('computeLineChartGeometry: a middle gap produces two independently-closed area subpaths, not one spanning polygon', () => {
  const geo = computeLineChartGeometry([0.4, null as unknown as number, 0.6], WIDTH, HEIGHT, PAD_X, PAD_Y);
  // One "M...Z" fill region per contiguous run either side of the gap -- a
  // single region spanning both runs (the pre-fix bug) would produce exactly
  // one M and one Z here instead of two, and would shade across the gap.
  assert.strictEqual((geo.areaPath.match(/M/g) || []).length, 2, 'must not merge the two runs into one fill region');
  assert.strictEqual((geo.areaPath.match(/Z/g) || []).length, 2);
  // Each subpath must be independently closed before the next one starts --
  // "Z" must always immediately precede the next "M" (or end of string).
  assert.ok(/Z\s*M/.test(geo.areaPath) || geo.areaPath.trim().endsWith('Z'));
});

test('computeLineChartGeometry: multiple gaps produce one closed area subpath per contiguous run', () => {
  // Three separate single-point runs, each isolated by a gap on both sides.
  const geo = computeLineChartGeometry(
    [0.3, NaN, 0.5, undefined as unknown as number, 0.7],
    WIDTH,
    HEIGHT,
    PAD_X,
    PAD_Y,
  );
  assert.strictEqual(geo.validPoints.length, 3);
  assert.strictEqual((geo.linePath.match(/M/g) || []).length, 3, 'three isolated runs must start three subpaths');
  assert.strictEqual((geo.areaPath.match(/M/g) || []).length, 3, 'each isolated run gets its own fill region');
  assert.strictEqual((geo.areaPath.match(/Z/g) || []).length, 3);
  assert.ok(!geo.areaPath.includes('NaN'));
});

test('computeLineChartGeometry: an all-gap series still produces an empty area path, not a corrupted or spanning one', () => {
  const geo = computeLineChartGeometry([NaN, NaN, NaN], WIDTH, HEIGHT, PAD_X, PAD_Y);
  assert.strictEqual(geo.areaPath, '');
  assert.strictEqual(geo.linePath, '');
});

test('computeLineChartGeometry: undefined/NaN values never leak a NaN coordinate into the path', () => {
  const geo = computeLineChartGeometry([0.4, undefined as unknown as number, NaN, 0.6], WIDTH, HEIGHT, PAD_X, PAD_Y);
  assert.strictEqual(geo.validPoints.length, 2);
  assert.ok(!geo.linePath.includes('NaN'), `line path corrupted: ${geo.linePath}`);
  assert.ok(!geo.areaPath.includes('NaN'), `area path corrupted: ${geo.areaPath}`);
  // Every rendered point's `value` must itself be finite (this is what the
  // component uses for the tooltip/accessibility "% return rate" label --
  // guaranteeing it here guarantees "NaN%" can never be displayed).
  for (const point of geo.validPoints) {
    assert.ok(Number.isFinite(point.value), `point ${point.index} has non-finite value`);
  }
});

test('computeLineChartGeometry: an out-of-range value is clamped, not treated as a gap', () => {
  const geo = computeLineChartGeometry([1.5, -0.5], WIDTH, HEIGHT, PAD_X, PAD_Y);
  assert.strictEqual(geo.validPoints.length, 2);
  assert.strictEqual(geo.validPoints[0].value, 1);
  assert.strictEqual(geo.validPoints[1].value, 0);
});

test('computeLineChartGeometry: an all-gap series produces empty paths, not a corrupted one', () => {
  const geo = computeLineChartGeometry([NaN, undefined as unknown as number], WIDTH, HEIGHT, PAD_X, PAD_Y);
  assert.strictEqual(geo.validPoints.length, 0);
  assert.strictEqual(geo.linePath, '');
  assert.strictEqual(geo.areaPath, '');
});

// --- F-115: SegmentedProgressArc must degrade gracefully on non-finite total

test('computeSegmentCounts: a normal total/filled pair is unaffected', () => {
  assert.deepStrictEqual(computeSegmentCounts(5, 2), { segmentCount: 5, filledCount: 2 });
});

test('computeSegmentCounts: NaN total falls back to 1 segment instead of vanishing the ring', () => {
  const { segmentCount } = computeSegmentCounts(0 / 0, 2);
  assert.strictEqual(segmentCount, 1, 'segmentCount must never be NaN (Array.from({length: NaN}) silently empties)');
  assert.ok(Number.isFinite(segmentCount));
});

test('computeSegmentCounts: NaN filled falls back to 0 filled segments, not NaN', () => {
  const { filledCount } = computeSegmentCounts(5, NaN);
  assert.strictEqual(filledCount, 0);
});

test('computeSegmentCounts: still clamps a non-NaN total <= 0 to a minimum of 1 segment', () => {
  assert.strictEqual(computeSegmentCounts(0, 0).segmentCount, 1);
  assert.strictEqual(computeSegmentCounts(-3, 0).segmentCount, 1);
});

test('computeSegmentCounts: filledCount never exceeds segmentCount', () => {
  assert.strictEqual(computeSegmentCounts(3, 10).filledCount, 3);
});
