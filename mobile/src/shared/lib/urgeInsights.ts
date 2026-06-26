import { EscapeRoute, SessionData } from '../types';
import { getActualEscapeRoutes } from './escapeRoutes';
import { getFirstUrgeMinute, getRepStatus, getUrgeCount, hasMeaningfulReturn } from './trainingMetrics';

export interface UrgeRouteShare {
  route: EscapeRoute;
  count: number;
  share: number; // 0..1
}

export interface UrgeOutcomeBreakdown {
  route: EscapeRoute;
  returned: number;
  failed: number;
  total: number;
}

export interface UrgeHourBucket {
  hour: number; // 0..23
  count: number;
}

export interface UrgeCategoryShare {
  category: string;
  count: number;
  share: number;
}

export interface UrgeCategoryOutcome {
  category: string;
  returned: number;
  failed: number;
  total: number;
}

export interface UrgeInsights {
  totalUrges: number;
  routeShares: UrgeRouteShare[]; // sorted desc by count
  topRoute: UrgeRouteShare | null;
  averageFirstUrgeMinute: number | null;
  firstUrgeDataPoints: number; // number of sessions with urge timing data
  returnRate: number | null; // 0..1 across urges that had a return chance
  returnsCount: number;
  attemptsCount: number;
  hourBuckets: UrgeHourBucket[]; // 24 entries
  peakHour: number | null;
  routeOutcomes: UrgeOutcomeBreakdown[];
  categoryShares: UrgeCategoryShare[]; // per-urge categories, sorted desc
  categoryOutcomes: UrgeCategoryOutcome[]; // category × session outcome
}

function isLiveFocus(session: SessionData) {
  return !session.isEmergencyUrge && session.mode !== 'Recovery' && (session.durationSeconds || 0) >= 60 && !session.isManual;
}

export function getUrgeInsights(sessions: SessionData[]): UrgeInsights {
  const live = sessions.filter(isLiveFocus);
  const urgeSessions = live.filter(s => getUrgeCount(s) > 0 || getActualEscapeRoutes(s).length > 0);
  const emergency = sessions.filter(s => s.isEmergencyUrge);
  const totalUrges = urgeSessions.reduce((sum, session) => {
    const routeFallback = getActualEscapeRoutes(session).length > 0 ? 1 : 0;
    return sum + Math.max(getUrgeCount(session), routeFallback);
  }, 0) + emergency.length;

  const routeCounts = new Map<EscapeRoute, number>();
  for (const s of urgeSessions) {
    for (const r of getActualEscapeRoutes(s)) {
      routeCounts.set(r, (routeCounts.get(r) || 0) + 1);
    }
  }
  for (const s of emergency) {
    for (const r of getActualEscapeRoutes(s)) {
      routeCounts.set(r, (routeCounts.get(r) || 0) + 1);
    }
  }
  const routeOccurrenceTotal = Array.from(routeCounts.values()).reduce((a, b) => a + b, 0);
  const routeShares: UrgeRouteShare[] = Array.from(routeCounts.entries())
    .map(([route, count]) => ({ route, count, share: routeOccurrenceTotal > 0 ? count / routeOccurrenceTotal : 0 }))
    .sort((a, b) => b.count - a.count);

  const firstUrgeMinutes = live.map(getFirstUrgeMinute).filter((v): v is number => v !== null);
  const averageFirstUrgeMinute = firstUrgeMinutes.length
    ? Math.round(firstUrgeMinutes.reduce((a, b) => a + b, 0) / firstUrgeMinutes.length)
    : null;

  // Return rate: among focus reps that had at least one urge, how many had a meaningful return.
  const attemptsCount = live.filter(s => getUrgeCount(s) > 0).length;
  const returnsCount = live.filter(s => getUrgeCount(s) > 0 && hasMeaningfulReturn(s)).length
    + emergency.length; // emergency urges always counted as returns once saved
  const returnAttempts = attemptsCount + emergency.length;
  const returnRate = returnAttempts > 0 ? returnsCount / returnAttempts : null;

  // Hour-of-day distribution of urges (live + emergency)
  const hourBuckets: UrgeHourBucket[] = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
  const recordUrgeAt = (timestamp: number) => {
    const h = new Date(timestamp).getHours();
    hourBuckets[h].count += 1;
  };
  for (const s of live) {
    for (const p of s.pauses || []) {
      if (p.type === 'urge') recordUrgeAt(p.startTime);
    }
  }
  for (const s of emergency) {
    recordUrgeAt(s.startTime);
  }
  const peakHour = hourBuckets.reduce<{ count: number; hour: number | null }>(
    (best, b) => (b.count > best.count ? { count: b.count, hour: b.hour } : best),
    { count: 0, hour: null },
  ).hour;

  // Route × outcome crosstab
  const routeOutcomes = new Map<EscapeRoute, UrgeOutcomeBreakdown>();
  const upsert = (route: EscapeRoute, key: 'returned' | 'failed') => {
    const existing = routeOutcomes.get(route) || { route, returned: 0, failed: 0, total: 0 };
    existing[key] += 1;
    existing.total += 1;
    routeOutcomes.set(route, existing);
  };
  for (const s of urgeSessions) {
    const status = getRepStatus(s);
    for (const r of getActualEscapeRoutes(s)) {
      upsert(r, status === 'returned' ? 'returned' : 'failed');
    }
  }
  for (const s of emergency) {
    for (const r of getActualEscapeRoutes(s)) {
      upsert(r, 'returned');
    }
  }
  const routeOutcomeList = Array.from(routeOutcomes.values()).sort((a, b) => b.total - a.total);

  // Per-urge category aggregation
  const catCounts = new Map<string, number>();
  const catOutcomes = new Map<string, UrgeCategoryOutcome>();
  for (const s of live) {
    const status = getRepStatus(s);
    const outcome = status === 'returned' ? 'returned' : 'failed';
    for (const p of s.pauses || []) {
      if (p.type !== 'urge' || !p.category) continue;
      catCounts.set(p.category, (catCounts.get(p.category) || 0) + 1);
      const existing = catOutcomes.get(p.category) || { category: p.category, returned: 0, failed: 0, total: 0 };
      existing[outcome] += 1;
      existing.total += 1;
      catOutcomes.set(p.category, existing);
    }
  }
  const totalCatUrges = Array.from(catCounts.values()).reduce((a, b) => a + b, 0);
  const categoryShares: UrgeCategoryShare[] = Array.from(catCounts.entries())
    .map(([category, count]) => ({ category, count, share: totalCatUrges > 0 ? count / totalCatUrges : 0 }))
    .sort((a, b) => b.count - a.count);
  const categoryOutcomes: UrgeCategoryOutcome[] = Array.from(catOutcomes.values()).sort((a, b) => b.total - a.total);

  return {
    totalUrges,
    routeShares,
    topRoute: routeShares[0] || null,
    averageFirstUrgeMinute,
    firstUrgeDataPoints: firstUrgeMinutes.length,
    returnRate,
    returnsCount,
    attemptsCount: returnAttempts,
    hourBuckets,
    peakHour,
    routeOutcomes: routeOutcomeList,
    categoryShares,
    categoryOutcomes,
  };
}
