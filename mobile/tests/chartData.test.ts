import { buildRepStatusChartData, buildShareChartData, canShowShareDonut } from '../src/shared/lib/chartData';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const repStatus = buildRepStatusChartData({ clean: 3, returned: 2, escaped: 1 });
assert(repStatus.total === 6, 'rep status total should sum clean, returned, and escaped');
assert(repStatus.slices[0].label === 'Clean', 'clean slice should stay first');
assert(repStatus.slices[1].label === 'Returned', 'returned slice should stay second');
assert(repStatus.slices[2].label === 'Escaped', 'escaped slice should stay third');
assert(Math.round(repStatus.slices[0].share * 100) === 50, 'clean share should be 50%');
assert(Math.round(repStatus.slices[1].share * 100) === 33, 'returned share should be 33%');
assert(Math.round(repStatus.slices[2].share * 100) === 17, 'escaped share should be 17%');

const emptyRepStatus = buildRepStatusChartData({ clean: 0, returned: 0, escaped: 0 });
assert(emptyRepStatus.total === 0, 'empty rep status total should stay zero');
assert(emptyRepStatus.slices.every(slice => slice.share === 0), 'empty rep shares should stay zero');

assert(canShowShareDonut(5, 3, 5), 'share donut should show at threshold with three slices');
assert(!canShowShareDonut(4, 3, 5), 'share donut should stay hidden below threshold');
assert(!canShowShareDonut(5, 2, 5), 'share donut should stay hidden with fewer than three slices');

const shares = buildShareChartData(
  [
    { route: 'Phone', count: 3 },
    { route: 'Snack', count: 2 },
    { route: 'Chat', count: 1 },
  ],
  item => item.route,
  item => item.route,
);
assert(shares.length === 3, 'share mapping should preserve slice count');
assert(shares[0].key === 'Phone', 'share mapping should preserve keys');
assert(Math.round(shares[0].share * 100) === 50, 'share mapping should compute first share');
assert(Math.round(shares[1].share * 100) === 33, 'share mapping should compute second share');
assert(Math.round(shares[2].share * 100) === 17, 'share mapping should compute third share');
