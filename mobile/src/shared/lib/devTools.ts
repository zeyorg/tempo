// Rep-history builders. Used by the test suite as fixtures and by the
// __DEV__-only seed menu (5 taps on the Home logo). Never reachable in release.
//
// SCREENSHOT_SEED_ENABLED additionally unlocks the seed/premium path when
// EXPO_PUBLIC_SCREENSHOT_SEED=1 is set at bundle time. The iOS screenshot
// workflow builds Release (embedded bundle), where __DEV__ is false, so this
// is the only way its premium pass can capture seeded analytics screens. The
// variable is only ever set by that workflow's build step; shipped builds
// never set it, so the path stays inert for users.
export const SCREENSHOT_SEED_ENABLED =
  typeof __DEV__ !== 'undefined' && __DEV__
    ? true
    : process.env.EXPO_PUBLIC_SCREENSHOT_SEED === '1';
import { createId } from '../../id';
import { PauseBlock, SessionData, SessionMode, SessionRating, UserState } from '../types';
import { STAMINA_LEVELS } from './stamina';

// Maps the dev-facing outcome vocabulary to the RepOutcome stored on a session.
export type DevOutcome = 'clean' | 'returned' | 'escaped';

const OUTCOME_TO_REP: Record<DevOutcome, SessionData['outcome']> = {
  clean: 'completed',
  returned: 'returned',
  escaped: 'failed',
};

export interface SeedRepOpts {
  count: number;
  durationMinutes: number;
  outcome: DevOutcome;
  urges: number;
  mode?: SessionMode;
  depth?: 'Deep' | 'Shallow';
  daysAgo?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const REP_GOALS = [
  'Deep work on product design',
  'Writing session: first draft',
  'Study block: computer science',
  'Code review and refactoring',
  'Reading research papers',
  'Finish the quarterly report',
  'UI design explorations',
  'Lecture notes and review',
  'Email inbox: zero it out',
  'Work through the backlog',
  'Thesis outline and structure',
  'Learn new framework concepts',
  'Marketing copy first pass',
  'Problem set: linear algebra',
  'Architecture planning doc',
  'Client proposal draft',
  'Grinding through the to-do list',
  'Essay draft: introduction',
  'Sprint planning and tickets',
  'Focus on the hard problem first',
];

function pickGoal(index: number): string {
  return REP_GOALS[index % REP_GOALS.length];
}

// Anchor a session to a believable hour on a past (or current) day so seeded reps
// never collide and always read as "today" when daysAgo is 0.
function at(daysAgo: number, hour: number, minute = 0): number {
  const date = new Date(Date.now() - daysAgo * DAY_MS);
  date.setHours(hour, minute, 0, 0);
  return date.getTime();
}

function ratingFor(outcome: DevOutcome, mode: SessionMode): SessionRating {
  return {
    focus: outcome === 'escaped' ? 'Poor' : outcome === 'returned' ? 'Okay' : 'Strong',
    energyAfter: mode === 'Recovery' ? 'Energized' : outcome === 'escaped' ? 'Drained' : 'Stable',
    distraction: outcome === 'escaped' ? 'High' : 'Low',
  };
}

// Build `urges` urge pause blocks spread evenly across the rep. Every urge returns
// to focus except, for an escaped rep, the final one (that's the escape).
function buildUrges(repStart: number, durationSeconds: number, urges: number, outcome: DevOutcome): PauseBlock[] {
  const blocks: PauseBlock[] = [];
  for (let u = 1; u <= urges; u++) {
    const pausedAt = Math.max(1, Math.floor((durationSeconds * u) / (urges + 1)));
    const isEscapeUrge = outcome === 'escaped' && u === urges;
    const returnedAt = Math.min(durationSeconds, pausedAt + 30);
    blocks.push({
      type: 'urge',
      startTime: repStart + pausedAt * 1000,
      durationSeconds: 30,
      pausedAtElapsedSeconds: pausedAt,
      category: 'Phone',
      ...(isEscapeUrge ? {} : { returnedToFocusAtElapsedSeconds: returnedAt }),
    });
  }
  return blocks;
}

/**
 * Build `count` synthetic reps matching the requested shape. Escaped reps end early
 * (~40% of target) so they read as failed and earn no level credit; clean/returned
 * reps run the full target. Reps are staggered across the day so they never share a
 * timestamp.
 */
export function buildSeededReps(opts: SeedRepOpts): SessionData[] {
  const mode: SessionMode = opts.mode ?? 'Moderate';
  const depth = opts.depth ?? 'Deep';
  const daysAgo = opts.daysAgo ?? 0;
  // Enforce at least one urge block for returned reps so status derivation
  // sees a real urge and classifies the rep as 'returned', not 'completed'.
  const urges = opts.outcome === 'returned' ? Math.max(1, opts.urges) : opts.urges;
  const targetSeconds = Math.max(60, Math.round(opts.durationMinutes * 60));
  const durationSeconds = opts.outcome === 'escaped' ? Math.max(60, Math.floor(targetSeconds * 0.4)) : targetSeconds;

  const reps: SessionData[] = [];
  for (let i = 0; i < opts.count; i++) {
    // Spread across days once the 12-slot hour window fills to avoid timestamp collisions.
    const dayOffset = daysAgo + Math.floor(i / 12);
    const startTime = at(dayOffset, 8 + (i % 12), (i % 2) * 30);
    reps.push({
      id: createId(),
      type: 'Focus',
      mode,
      depth,
      startTime,
      endTime: startTime + durationSeconds * 1000,
      durationSeconds,
      targetDurationMinutes: opts.durationMinutes,
      goal: pickGoal(i),
      outcome: OUTCOME_TO_REP[opts.outcome],
      rating: ratingFor(opts.outcome, mode),
      predictedEscapeRoute: 'Phone',
      actualEscapeRoute: opts.outcome === 'escaped' ? 'Phone' : 'None',
      unloggedEscape: opts.outcome === 'escaped' ? 'Checked phone' : 'No',
      ...(opts.outcome === 'escaped' ? { earlyEndReason: 'Distracted' as const } : {}),
      pauses: buildUrges(startTime, durationSeconds, urges, opts.outcome),
    });
  }
  return reps;
}

// Single-rep convenience for the "log one rep now" control.
// Stamps the rep as ending right now so it appears at the top of the log,
// regardless of what time the seeded-rep anchor hour (8am) would have placed it.
export function buildLoggedRep(opts: Omit<SeedRepOpts, 'count'>): SessionData {
  const rep = buildSeededReps({ ...opts, count: 1 })[0];
  const now = Date.now();
  return { ...rep, startTime: now - rep.durationSeconds * 1000, endTime: now };
}

export function appendReps(state: UserState, reps: SessionData[]): UserState {
  return { ...state, sessions: [...state.sessions, ...reps] };
}

/**
 * Rebuild a deterministic rep history whose derived stamina level equals `targetLevel`.
 * Walks the ladder: for every level below the target it emits exactly that tier's
 * `completionsRequired` clean, completed, Deep reps at the tier's duration target.
 * Each tier's reps satisfy its requirement and level the user up with zero progress
 * into the next, landing precisely on `targetLevel`. Existing sessions are wiped;
 * preferences and onboarding state are preserved.
 */
export function buildStateAtLevel(base: UserState, targetLevel: number): UserState {
  const clamped = Math.max(1, Math.min(STAMINA_LEVELS.length, Math.round(targetLevel)));

  const sessions: SessionData[] = [];
  let globalIndex = 0;
  for (let lvl = 0; lvl < clamped - 1; lvl++) {
    const tier = STAMINA_LEVELS[lvl];
    for (let r = 0; r < tier.completionsRequired; r++) {
      const daysAgo = Math.max(1, 60 - globalIndex);
      const startTime = at(daysAgo, 9 + (globalIndex % 8), (globalIndex % 2) * 20);
      const durationSeconds = tier.durationTarget * 60;
      sessions.push({
        id: createId(),
        type: 'Focus',
        mode: 'Moderate',
        depth: 'Deep',
        startTime,
        endTime: startTime + durationSeconds * 1000,
        durationSeconds,
        targetDurationMinutes: tier.durationTarget,
        goal: pickGoal(globalIndex),
        outcome: 'completed',
        rating: ratingFor('clean', 'Moderate'),
        actualEscapeRoute: 'None',
        unloggedEscape: 'No',
        pauses: [],
      });
      globalIndex++;
    }
  }

  return {
    ...base,
    onboardingComplete: base.onboardingComplete ?? true,
    sessions,
  };
}

/**
 * Dev seed: a level-6 ladder history plus ~90 days of mixed clean / returned /
 * escaped reps, so every analytics section (trends, patterns, records) has data.
 */
export function buildDevAnalyticsState(base: UserState): UserState {
  const laddered = buildStateAtLevel(base, 6);
  const mixed: SessionData[] = [];
  for (let day = 0; day < 90; day++) {
    if (day % 7 === 3) continue; // rest day, keeps consistency realistic
    const outcome: DevOutcome = day % 5 === 0 ? 'escaped' : day % 2 === 0 ? 'returned' : 'clean';
    mixed.push(...buildSeededReps({
      count: 1 + (day % 3),
      durationMinutes: [15, 25, 40, 50][day % 4],
      outcome,
      urges: outcome === 'clean' ? 0 : 1 + (day % 3),
      mode: day % 6 === 0 ? 'Recovery' : 'Moderate',
      depth: day % 4 === 0 ? 'Shallow' : 'Deep',
      daysAgo: day,
    }));
  }
  return appendReps(laddered, mixed);
}

// Heavy variant for the CI premium pass: ~18 months of history reaching
// 1,000+ reps, so 4-digit totals ("1,0xx reps logged", "1,xxx handled")
// render on analytics surfaces. Selected only by the screenshot workflow
// (EXPO_PUBLIC_SCREENSHOT_SEED_HEAVY=1 baked into .env.local alongside the
// seed flag); never reachable in shipped builds.
declare const __DEV__: boolean | undefined;
export const SCREENSHOT_SEED_HEAVY =
  typeof __DEV__ !== 'undefined' && __DEV__
    ? false
    : process.env.EXPO_PUBLIC_SCREENSHOT_SEED_HEAVY === '1';

export function buildHeavyDevAnalyticsState(base: UserState): UserState {
  const laddered = buildStateAtLevel(base, 6);
  const mixed: SessionData[] = [];
  for (let day = 0; day < 540; day++) {
    if (day % 8 === 3) continue; // rest day, keeps consistency realistic
    const outcome: DevOutcome = day % 5 === 0 ? 'escaped' : day % 2 === 0 ? 'returned' : 'clean';
    mixed.push(...buildSeededReps({
      count: 2 + (day % 2),
      durationMinutes: [15, 25, 40, 50][day % 4],
      outcome,
      urges: outcome === 'clean' ? 0 : 1 + (day % 3),
      mode: day % 6 === 0 ? 'Recovery' : 'Moderate',
      depth: day % 4 === 0 ? 'Shallow' : 'Deep',
      daysAgo: day,
    }));
  }
  return appendReps(laddered, mixed);
}
