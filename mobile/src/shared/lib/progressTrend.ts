import { SessionData } from '../types';
import { getFirstUrgeMinute, getRepStatus, getUrgeCount, isCountableFocusRep } from './trainingMetrics';

// "Are you getting stronger?" — week-over-week improvement, the core motivator.
// Uses rolling 7-day windows (not calendar weeks) so the current window is a
// complete 7-day span and the comparison to the prior window stays fair.

export type TrendKey = 'fuse' | 'returnRate' | 'minutes';
export type TrendDirection = 'up' | 'down' | 'flat';

export interface TrendMetric {
  key: TrendKey;
  label: string;
  current: number | null;
  previous: number | null;
  delta: number | null;
  direction: TrendDirection | null;
  confident: boolean;
  series: (number | null)[]; // oldest -> newest, one entry per window
  caption: string;
}

export interface ProgressTrend {
  hasData: boolean;
  weeks: number;
  metrics: TrendMetric[];
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const WEEKS = 6;

interface WeekBucket {
  fuseValues: number[];
  attempts: number;
  returns: number;
  minutes: number;
}

function isLiveFocus(s: SessionData): boolean {
  return isCountableFocusRep(s);
}

function directionOf(delta: number, flatBand: number): TrendDirection {
  if (delta > flatBand) return 'up';
  if (delta < -flatBand) return 'down';
  return 'flat';
}

function captionFor(key: TrendKey, direction: TrendDirection | null, confident: boolean): string {
  if (!confident || direction === null) {
    switch (key) {
      case 'fuse':
        return 'Your fuse trend shows up after a few reps with urges.';
      case 'returnRate':
        return 'Your return trend builds as you log more urges.';
      case 'minutes':
        return 'Your weekly volume trend is taking shape.';
    }
  }
  switch (key) {
    case 'fuse':
      return direction === 'up'
        ? 'Urges are arriving later.'
        : direction === 'down'
          ? 'Try a shorter next rep.'
          : 'Fuse holding steady.';
    case 'returnRate':
      return direction === 'up'
        ? 'Returning more often.'
        : direction === 'down'
          ? 'Returns dipped. Every comeback still counts.'
          : 'Strong return pattern.';
    case 'minutes':
      return direction === 'up'
        ? 'More time in reps.'
        : direction === 'down'
          ? 'Lighter week. Rest is part of training.'
          : 'On pace with last week.';
  }
}

export function getProgressTrend(sessions: SessionData[]): ProgressTrend {
  const now = Date.now();
  const buckets: WeekBucket[] = Array.from({ length: WEEKS }, () => ({
    fuseValues: [],
    attempts: 0,
    returns: 0,
    minutes: 0,
  }));

  // 0 = most recent 7 days; map so the newest window is the last array index.
  const windowIndex = (t: number): number => {
    const ageMs = now - t;
    const w = ageMs < 0 ? 0 : Math.floor(ageMs / WEEK_MS);
    if (w >= WEEKS) return -1;
    return WEEKS - 1 - w;
  };

  for (const s of sessions) {
    const idx = windowIndex(s.startTime);
    if (idx < 0) continue;

    if (s.isEmergencyUrge) {
      // An emergency urge that was saved is an attempt that ended in a return.
      buckets[idx].attempts += 1;
      buckets[idx].returns += 1;
      continue;
    }

    if (!isLiveFocus(s)) continue;
    buckets[idx].minutes += (s.durationSeconds || 0) / 60;

    if (getUrgeCount(s) > 0) {
      const fum = getFirstUrgeMinute(s);
      if (fum !== null) buckets[idx].fuseValues.push(fum);
      buckets[idx].attempts += 1;
      // Counted by saved outcome, the same rule as the Clean/Escaped/Returned totals (R2-Q57).
      if (getRepStatus(s) === 'returned') buckets[idx].returns += 1;
    }
  }

  const fuseSeries = buckets.map(b =>
    b.fuseValues.length ? Math.round(b.fuseValues.reduce((a, c) => a + c, 0) / b.fuseValues.length) : null,
  );
  const returnSeries = buckets.map(b => (b.attempts > 0 ? b.returns / b.attempts : null));
  const minutesSeries = buckets.map(b => (b.minutes > 0 ? Math.round(b.minutes) : null));

  // Smoothed 3-week trend (F-104): comparing only the newest window to the one
  // immediately before it let a single atypical week (one noisy sample)
  // decide the whole reported direction, contradicting the steadier pattern
  // visible in the same card's own multi-week sparkline. Averaging the most
  // recent RECENT_WEEKS weeks against the RECENT_WEEKS before them is far more
  // resistant to one-off noise.
  const RECENT_WEEKS = 3;

  const average = (values: (number | null)[]): number | null => {
    const nums = values.filter((v): v is number => v !== null);
    if (nums.length === 0) return null;
    return nums.reduce((sum, v) => sum + v, 0) / nums.length;
  };

  const build = (
    key: TrendKey,
    label: string,
    series: (number | null)[],
    flatBand: number,
    // True only when EACH of the RECENT_WEEKS most recent weeks individually
    // clears this metric's minimum-sample bar -- not their sum, which is what
    // let one heavy week paper over sibling weeks with zero real data.
    recentWeeksEachQualify: boolean,
    roundResult: boolean,
  ): TrendMetric => {
    const recentGroup = series.slice(series.length - RECENT_WEEKS);
    const priorGroup = series.slice(0, series.length - RECENT_WEEKS);
    const recentAvg = average(recentGroup);
    const priorAvg = average(priorGroup);
    const haveBoth = recentAvg !== null && priorAvg !== null;
    const current = recentAvg !== null && roundResult ? Math.round(recentAvg) : recentAvg;
    const previous = priorAvg !== null && roundResult ? Math.round(priorAvg) : priorAvg;
    // Confidence requires BOTH a qualifying recent 3-week sample AND an actual
    // prior baseline to compare against -- fewer than RECENT_WEEKS*2 weeks of
    // real history (no prior group at all) is exactly the "not enough history
    // for a reliable trend yet" case, which must report the neutral "early
    // progress" state below, not a directional claim.
    const confident = recentWeeksEachQualify && haveBoth;
    const delta = confident ? (current as number) - (previous as number) : null;
    const direction = delta !== null ? directionOf(delta, flatBand) : null;
    return {
      key,
      label,
      current,
      previous,
      delta,
      direction,
      confident,
      series,
      caption: captionFor(key, direction, confident),
    };
  };

  const recentBuckets = buckets.slice(WEEKS - RECENT_WEEKS);
  // Per-week minimum: at least one qualifying data point in EVERY one of the
  // recent 3 weeks, not summed across them (F-104's core fix).
  const fuseWeeksQualify = recentBuckets.every(b => b.fuseValues.length >= 1);
  const returnWeeksQualify = recentBuckets.every(b => b.attempts >= 1);
  // Focus Time previously hardcoded confident: true with no gate at all --
  // it now needs a real per-week minimum too (F-104): at least some tracked
  // time every one of the recent 3 weeks.
  const minutesWeeksQualify = recentBuckets.every(b => b.minutes > 0);

  const all: TrendMetric[] = [
    build('fuse', 'First Urge', fuseSeries, 0.5, fuseWeeksQualify, true),
    build('returnRate', 'Return Rate', returnSeries, 0.05, returnWeeksQualify, false),
    build('minutes', 'Focus Time', minutesSeries, 5, minutesWeeksQualify, true),
  ];

  // Drop metrics with no signal at all across the whole span.
  const metrics = all.filter(m => m.series.some(v => v !== null));

  return {
    hasData: metrics.length > 0,
    weeks: WEEKS,
    metrics,
  };
}
