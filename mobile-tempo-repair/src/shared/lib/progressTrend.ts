import { SessionData } from '../types';
import { getFirstUrgeMinute, getUrgeCount, hasMeaningfulReturn } from './trainingMetrics';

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
  return !s.isEmergencyUrge && s.mode !== 'Recovery' && (s.durationSeconds || 0) >= 60;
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
        ? 'Your focus fuse is getting longer.'
        : direction === 'down'
          ? 'Fuse dipped. Try a shorter next target.'
          : 'Fuse is holding steady.';
    case 'returnRate':
      return direction === 'up'
        ? "You're coming back more often."
        : direction === 'down'
          ? 'Returns dipped. Every comeback still counts.'
          : 'Steady on your returns.';
    case 'minutes':
      return direction === 'up'
        ? 'More focused time than the week before.'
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
      if (hasMeaningfulReturn(s)) buckets[idx].returns += 1;
    }
  }

  const fuseSeries = buckets.map(b =>
    b.fuseValues.length ? Math.round(b.fuseValues.reduce((a, c) => a + c, 0) / b.fuseValues.length) : null,
  );
  const returnSeries = buckets.map(b => (b.attempts > 0 ? b.returns / b.attempts : null));
  const minutesSeries = buckets.map(b => (b.minutes > 0 ? Math.round(b.minutes) : null));

  const last = WEEKS - 1;
  const prev = WEEKS - 2;

  const build = (
    key: TrendKey,
    label: string,
    series: (number | null)[],
    flatBand: number,
    confident: boolean,
  ): TrendMetric => {
    const current = series[last];
    const previous = series[prev];
    const haveBoth = current !== null && previous !== null;
    const delta = haveBoth ? (current as number) - (previous as number) : null;
    const direction = delta !== null && confident ? directionOf(delta, flatBand) : null;
    return {
      key,
      label,
      current,
      previous,
      delta,
      direction,
      confident: confident && haveBoth,
      series,
      caption: captionFor(key, direction, confident && haveBoth),
    };
  };

  const fuseDataPoints = buckets[last].fuseValues.length + buckets[prev].fuseValues.length;
  const returnAttempts = buckets[last].attempts + buckets[prev].attempts;

  const all: TrendMetric[] = [
    build('fuse', 'Focus fuse', fuseSeries, 0.5, fuseDataPoints >= 3),
    build('returnRate', 'Return rate', returnSeries, 0.05, returnAttempts >= 3),
    build('minutes', 'Focused time', minutesSeries, 5, true),
  ];

  // Drop metrics with no signal at all across the whole span.
  const metrics = all.filter(m => m.series.some(v => v !== null));

  return {
    hasData: metrics.length > 0,
    weeks: WEEKS,
    metrics,
  };
}
