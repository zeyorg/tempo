import { computeLineChartGeometry, computeSegmentCounts } from '../src/shared/lib/chartMath';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const WIDTH = 300;
const HEIGHT = 150;
const PAD_X = 46;
const PAD_Y = 16;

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
