export type ChartSliceKey = 'clean' | 'returned' | 'escaped' | string;

export type ChartSliceDatum = {
  key: ChartSliceKey;
  label: string;
  value: number;
  share: number;
  hint?: string;
};

export function buildRepStatusChartData({
  clean,
  returned,
  escaped,
}: {
  clean: number;
  returned: number;
  escaped: number;
}): { total: number; slices: ChartSliceDatum[] } {
  const total = clean + returned + escaped;
  const denom = Math.max(1, total);
  const slices: ChartSliceDatum[] = [
    { key: 'clean', label: 'Clean', value: clean, share: clean / denom, hint: 'Held the whole rep, no urge.' },
    { key: 'returned', label: 'Returned', value: returned, share: returned / denom, hint: 'Came back after an urge.' },
    { key: 'escaped', label: 'Escaped', value: escaped, share: escaped / denom, hint: 'The urge won this one.' },
  ];

  return { total, slices };
}

export function canShowShareDonut(total: number, sliceCount: number, threshold = 5) {
  return total >= threshold && sliceCount >= 3;
}

export function buildShareChartData<T extends { count: number }>(
  items: T[],
  getKey: (item: T) => string,
  getLabel: (item: T) => string,
): ChartSliceDatum[] {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  const denom = Math.max(1, total);

  return items.map(item => ({
    key: getKey(item),
    label: getLabel(item),
    value: item.count,
    share: item.count / denom,
  }));
}
