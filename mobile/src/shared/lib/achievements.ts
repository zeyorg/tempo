import { SessionData } from '../types';
import { getStaminaTracking } from './stamina';
import { getFirstUrgeMinute, getFocusRepMetrics, getLastCategorizedUrge, getRepStatus, getSessionEscapeRoute, getUrgeCount, isCountableFocusRep } from './trainingMetrics';

export type SkillStageId = 'awareness' | 'delay' | 'return' | 'friction' | 'endurance' | 'recovery';

export interface SkillStage {
  id: SkillStageId;
  title: string;
  label: string;
  description: string;
  unlocked: boolean;
  current: boolean;
  progress: number;
  nextAction: string;
  progressLabel: string;
}

const SKILL_NEXT_ACTIONS: Record<SkillStageId, string> = {
  awareness: 'Log one focus rep to start the pattern map.',
  delay: 'Tap "I want to escape" and wait 30 seconds on your next urge.',
  return: 'After your next urge, tap Return to Focus and finish the rep.',
  friction: 'Name the route during wrap so the pattern gets clearer.',
  endurance: 'Complete a clean rep at your trained range.',
  recovery: 'Run a 10-minute reset before your next rep.',
};

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progress: number;
  target: number;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function getFocusSessions(sessions: SessionData[]) {
  return sessions.filter(isCountableFocusRep);
}

function getCleanReps(sessions: SessionData[]) {
  return getFocusSessions(sessions).filter(session => getRepStatus(session) === 'completed' && getUrgeCount(session) === 0 && (!session.unloggedEscape || session.unloggedEscape === 'No'));
}

function getRouteCounts(sessions: SessionData[]) {
  return sessions.reduce<Record<string, number>>((counts, session) => {
    const route = getSessionEscapeRoute(session);
    if (route) counts[route] = (counts[route] || 0) + 1;
    return counts;
  }, {});
}

function getTopRoute(sessions: SessionData[]) {
  return Object.entries(getRouteCounts(sessions)).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

function getComebackReps(sessions: SessionData[]) {
  const sorted = getFocusSessions(sessions).sort((a, b) => a.startTime - b.startTime);
  return sorted.filter((session, index) => {
    if (getRepStatus(session) === 'failed') return false;
    const previous = sorted[index - 1];
    return previous && getRepStatus(previous) === 'failed';
  }).length;
}

function getLatestFirstUrgeImproved(sessions: SessionData[]) {
  const focusSessions = getFocusSessions(sessions);
  const firstUrges = focusSessions.map(getFirstUrgeMinute).filter((value): value is number => value !== null);
  if (firstUrges.length < 2) return false;
  const latest = [...focusSessions].sort((a, b) => b.startTime - a.startTime).map(getFirstUrgeMinute).find((value): value is number => value !== null);
  if (!latest) return false;
  const previousAverage = Math.round(firstUrges.slice(0, -1).reduce((sum, value) => sum + value, 0) / Math.max(1, firstUrges.length - 1));
  return latest > previousAverage;
}

export function getSkillStages(sessions: SessionData[]): SkillStage[] {
  const metrics = getFocusRepMetrics(sessions);
  const recoveryCount = sessions.filter(session => session.mode === 'Recovery').length;
  const cleanBest = metrics.longestCleanRep;
  const routeCounts = getRouteCounts(getFocusSessions(sessions));
  const repeatedRoute = Object.values(routeCounts).some(count => count >= 2);
  const currentId: SkillStageId =
    metrics.totalReps < 3 ? 'awareness'
      : metrics.urgesHandled > 0 && metrics.successfulReturns === 0 ? 'delay'
        : repeatedRoute && metrics.unloggedEscapeCount >= 2 ? 'friction'
          : metrics.completedReps >= 3 && metrics.failedReps <= Math.max(1, metrics.returnedReps) ? 'endurance'
            : metrics.successfulReturns > 0 ? 'return'
              : recoveryCount > 0 ? 'recovery'
                : 'awareness';

  const stageData: Array<Omit<SkillStage, 'current' | 'nextAction' | 'progressLabel'>> = [
    {
      id: 'awareness',
      title: 'Awareness',
      label: 'Notice',
      description: 'Catch the moment attention starts negotiating.',
      unlocked: metrics.totalReps > 0 || metrics.emergencyUrges > 0,
      progress: Math.min(1, (metrics.totalReps + metrics.emergencyUrges) / 3),
    },
    {
      id: 'delay',
      title: 'Delay',
      label: 'Wait',
      description: 'Put 30 seconds between urge and action.',
      unlocked: metrics.urgesHandled > 0 || metrics.emergencyUrges > 0,
      progress: Math.min(1, (metrics.urgesHandled + metrics.emergencyUrges) / 3),
    },
    {
      id: 'return',
      title: 'Return',
      label: 'Come Back',
      description: 'Resume after discomfort and keep working.',
      unlocked: metrics.successfulReturns > 0,
      progress: Math.min(1, metrics.successfulReturns / 3),
    },
    {
      id: 'friction',
      title: 'Friction',
      label: 'Block',
      description: 'Name the escape route and make the pattern visible.',
      unlocked: repeatedRoute,
      progress: Math.min(1, Math.max(...Object.values(routeCounts), 0) / 2),
    },
    {
      id: 'endurance',
      title: 'Endurance',
      label: 'Extend',
      description: 'Build longer clean reps without rushing range.',
      unlocked: cleanBest >= 15 || metrics.completedReps >= 2,
      progress: Math.min(1, cleanBest / 25),
    },
    {
      id: 'recovery',
      title: 'Recovery',
      label: 'Reset',
      description: 'Use reset reps before attention gets brittle.',
      unlocked: recoveryCount > 0,
      progress: Math.min(1, recoveryCount / 3),
    },
  ];

  const progressLabels: Record<SkillStageId, string> = {
    awareness: `${metrics.totalReps + metrics.emergencyUrges}/3 reps logged`,
    delay: `${metrics.urgesHandled + metrics.emergencyUrges}/3 urges caught`,
    return: `${metrics.successfulReturns}/3 returns`,
    friction: `${Math.max(...Object.values(routeCounts), 0)}/2 route repeats`,
    endurance: `${cleanBest}/25m longest clean rep`,
    recovery: `${recoveryCount}/3 resets`,
  };

  return stageData.map(stage => ({
    ...stage,
    current: stage.id === currentId,
    nextAction: SKILL_NEXT_ACTIONS[stage.id],
    progressLabel: progressLabels[stage.id],
  }));
}

export function getAchievements(sessions: SessionData[]): Achievement[] {
  const metrics = getFocusRepMetrics(sessions);
  const stamina = getStaminaTracking(sessions);
  const cleanReps = getCleanReps(sessions);
  const repeatedRouteCount = Math.max(0, ...Object.values(getRouteCounts(getFocusSessions(sessions))));
  const comebackReps = getComebackReps(sessions);
  const rangeUnlocks = Math.max(0, stamina.level - 1);
  const longerFuse = getLatestFirstUrgeImproved(sessions);

  const items: Achievement[] = [
    { id: 'first-catch', title: 'First Catch', description: 'Logged an urge instead of letting it stay invisible.', unlocked: metrics.urgesHandled + metrics.emergencyUrges >= 1, progress: metrics.urgesHandled + metrics.emergencyUrges, target: 1 },
    { id: 'delay-win', title: '30-Second Win', description: 'Completed one urge surf.', unlocked: metrics.urgesHandled + metrics.emergencyUrges >= 1, progress: metrics.urgesHandled + metrics.emergencyUrges, target: 1 },
    { id: 'returned-once', title: 'Returned Once', description: 'Came back after an urge and kept working.', unlocked: metrics.successfulReturns >= 1, progress: metrics.successfulReturns, target: 1 },
    { id: 'returned-three', title: 'Return Rep', description: 'Returned after urges three times.', unlocked: metrics.successfulReturns >= 3, progress: metrics.successfulReturns, target: 3 },
    { id: 'pattern-found', title: 'Pattern Found', description: 'Saw the same escape route show up twice.', unlocked: repeatedRouteCount >= 2, progress: repeatedRouteCount, target: 2 },
    { id: 'friction-builder', title: 'Route Named', description: 'Named an actual escape route after a rep.', unlocked: metrics.unloggedEscapeCount >= 1, progress: metrics.unloggedEscapeCount, target: 1 },
    { id: 'clean-rep', title: 'Clean Rep', description: 'Finished a target rep without an urge or escape.', unlocked: cleanReps.length >= 1, progress: cleanReps.length, target: 1 },
    { id: 'longer-fuse', title: 'Longer Fuse', description: 'Latest first urge appeared later than your previous average.', unlocked: longerFuse, progress: longerFuse ? 1 : 0, target: 1 },
    { id: 'range-unlock', title: 'Range Unlock', description: 'Unlocked a longer trained focus range.', unlocked: rangeUnlocks >= 1, progress: rangeUnlocks, target: 1 },
    { id: 'comeback-rep', title: 'Comeback Rep', description: 'Followed a failed rep with a completed or returned rep.', unlocked: comebackReps >= 1, progress: comebackReps, target: 1 },
  ];

  return items.map(item => ({ ...item, progress: Math.min(item.progress, item.target) }));
}

// Picks the unlocked achievement with the most recent unlock timestamp (F-099),
// not whichever happens to sit last in getAchievements' fixed `items` array
// order. Achievements with no recorded timestamp (not yet backfilled, or
// unlocked before this map existed) sort as unlocked at epoch 0, i.e. last --
// they only lose a tiebreak to an achievement with a real recorded time.
export function getLatestUnlockedMilestone(
  achievements: Achievement[],
  unlockedAt: Record<string, number> = {},
): Achievement | null {
  const unlocked = achievements.filter(achievement => achievement.unlocked);
  if (unlocked.length === 0) return null;
  return [...unlocked].sort((a, b) => (unlockedAt[b.id] ?? 0) - (unlockedAt[a.id] ?? 0))[0];
}

export interface AchievementUnlockStampResult {
  /** Updated id -> unlock-epoch-ms map, ready to persist. */
  unlockedAt: Record<string, number>;
  /** This render's locked/unlocked snapshot, to feed back in as `previouslyUnlocked` next time. */
  unlockedNow: Record<string, boolean>;
  /** True when at least one id was (re-)stamped this call. */
  changed: boolean;
}

// Detects a genuine locked -> unlocked TRANSITION for each achievement (not
// just "no timestamp recorded yet") and stamps a fresh timestamp for each one.
// Most achievements only ever go locked -> unlocked once and stay unlocked,
// but longer-fuse (latest first-urge minute vs. the rolling average) is NOT
// monotonic -- it can unlock, re-lock on a later rep, and re-unlock again.
// Comparing against `previouslyUnlocked` (the last snapshot taken) rather than
// merely checking `id in unlockedAt` means a re-unlock always gets a fresh
// timestamp instead of forever quoting its original unlock time (F-099 review
// follow-up).
//
// `previouslyUnlocked` has no entry at all for an id on the very first call
// after a fresh mount (e.g. an app relaunch, where the caller's in-memory
// snapshot resets to `{}` every cold start even though `knownUnlockedAt` is
// durably persisted). Treating a missing entry as `false` in that case made
// every already-unlocked achievement look like a brand-new transition on
// EVERY relaunch and overwrite its real historical timestamp with `now` each
// time (F-099 cold-start regression). Falling back to "does a timestamp
// already exist" only when there is no live snapshot to consult fixes this:
// once a session is running, `previouslyUnlocked` always has an entry for
// every id (from the prior call's `unlockedNow`, which covers the full fixed
// achievement list every time), so this fallback only ever applies on that
// first post-relaunch call -- the longer-fuse re-lock/re-unlock cycle above
// still works exactly as before within a session.
export function stampAchievementUnlocks(
  achievements: Achievement[],
  previouslyUnlocked: Record<string, boolean>,
  knownUnlockedAt: Record<string, number>,
  now: number = Date.now(),
): AchievementUnlockStampResult {
  const unlockedAt = { ...knownUnlockedAt };
  let changed = false;
  for (const achievement of achievements) {
    const wasUnlocked = achievement.id in previouslyUnlocked
      ? previouslyUnlocked[achievement.id] === true
      : achievement.id in knownUnlockedAt;
    if (achievement.unlocked && !wasUnlocked) {
      unlockedAt[achievement.id] = now;
      changed = true;
    }
  }
  const unlockedNow = Object.fromEntries(achievements.map(a => [a.id, a.unlocked]));
  return { unlockedAt, unlockedNow, changed };
}

// The best-known completion instant for a session, used as its historical
// "unlock moment" candidate below. `endTime` should always be present per the
// SessionData contract, but this is defensive against any legacy/malformed
// record slipping through storage/sync -- falling back to a derived instant
// rather than skipping the session keeps the replay in getAchievements' own
// deterministic order.
function sessionCompletionTime(session: SessionData): number {
  return session.endTime ?? (session.startTime + (session.durationSeconds || 0) * 1000);
}

// One-time historical backfill for accounts that already have session history
// but no (or an incomplete) achievementUnlockedAt map -- e.g. any account
// upgrading to this feature for the first time. Without this, every already-
// unlocked achievement looks like a brand-new unlock on the very first
// post-upgrade launch and gets stamped with `now`, making "Latest milestone"
// an arbitrary same-instant tie decided by getAchievements' fixed array
// order instead of a truthful "when did the user actually earn this"
// chronology (F-099 upgrade-path regression).
//
// Replays sessions in chronological COMPLETION order (the order the user
// actually experienced them) and detects each achievement's real locked ->
// unlocked transitions exactly the way live tracking (stampAchievementUnlocks)
// would have, had it existed from the start. This naturally handles
// longer-fuse's non-monotonic relock/re-unlock cycle too: because later
// transitions overwrite earlier ones as the replay proceeds forward in time,
// an achievement that unlocked, re-locked, and re-unlocked ends up stamped
// with its LAST (most recent, still-in-effect) unlock instant -- the same
// answer live tracking would have recorded.
//
// Only ever fills in a timestamp for an id that is BOTH currently unlocked
// AND missing from `existingUnlockedAt` -- an already-persisted timestamp is
// always authoritative and is never touched or recomputed here.
export function backfillAchievementUnlockTimestamps(
  sessions: SessionData[],
  existingUnlockedAt: Record<string, number>,
): Record<string, number> {
  const missingIds = new Set(
    getAchievements(sessions)
      .filter(achievement => achievement.unlocked && !(achievement.id in existingUnlockedAt))
      .map(achievement => achievement.id),
  );
  if (missingIds.size === 0) return existingUnlockedAt;

  const ordered = [...sessions].sort((a, b) => sessionCompletionTime(a) - sessionCompletionTime(b));
  const backfilled: Record<string, number> = {};
  let previouslyUnlocked: Record<string, boolean> = {};

  for (let i = 0; i < ordered.length; i++) {
    const sessionsSoFar = ordered.slice(0, i + 1);
    const achievementsSoFar = getAchievements(sessionsSoFar);
    const at = sessionCompletionTime(ordered[i]);
    for (const achievement of achievementsSoFar) {
      const wasUnlocked = previouslyUnlocked[achievement.id] === true;
      if (achievement.unlocked && !wasUnlocked && missingIds.has(achievement.id)) {
        backfilled[achievement.id] = at;
      }
    }
    previouslyUnlocked = Object.fromEntries(achievementsSoFar.map(a => [a.id, a.unlocked]));
  }

  return { ...existingUnlockedAt, ...backfilled };
}

// The subset of CloudSyncStatus['kind'] this decision needs to know about.
// Duplicated here (rather than importing CloudSyncStatus from supabase/)
// deliberately -- shared/lib must not depend on the supabase/ layer.
export type ObservedCloudSyncStatusKind = 'idle' | 'syncing' | 'synced' | 'error';

// Decides whether it's safe to permanently finalize the one-time achievement
// history backfill above (F-099 upgrade-path fix). Cloud sync can bring in
// real historical sessions well after local storage finishes loading (a
// fresh install/new device signed into an existing account), so finalizing
// while a sync attempt might still be pending, hasn't even been observed to
// start yet, or most recently FAILED, would lock in a backfill computed
// against an incomplete session list.
//
// Tempo is offline-first: a user can launch offline, the initial pull can
// fail with a transient network error, and a LATER foreground reconciliation
// retry can succeed and merge in the account's real historical sessions
// (`useCloudSync.ts`'s foreground-reconcile effect runs this exact retry any
// time `initialPullSettledRef` is true -- which becomes true whether the
// initial pull succeeded OR failed). Treating an observed `'error'` as
// "settled" (as an earlier version of this fix did, since it only checked
// "not currently syncing") would finalize on that failed attempt, and the
// later successful retry's newly-merged historical sessions would then be
// misread as brand-new live unlocks and "now"-stamped.
//
// Safe to finalize only when:
//  - no sync will ever happen at all (`isSupabaseConfigured` is false); or
//  - a sync attempt has been observed to start AND has authoritatively
//    settled with a real answer -- `'synced'` (a reconciliation actually
//    completed), or the applicable `'idle'` (the attempt established there
//    is no signed-in cloud account to reconcile with; gating this on
//    `hasObservedSyncStart` is what distinguishes this genuine settled
//    "not applicable" answer from the UNTOUCHED default `'idle'` before any
//    attempt has even begun, since every real `'idle'` this decision cares
//    about is only ever set from inside a reconciliation's own `.then()`,
//    which always transitions through `'syncing'` first).
// NOT safe on `'syncing'` (still in flight) or `'error'` (a transient
// failure that a later retry can still resolve) -- an offline launch must
// leave the backfill unarmed and unfinalized indefinitely, however many
// failed attempts occur, until a real settle eventually happens.
export function isSafeToFinalizeAchievementBackfill(params: {
  isSupabaseConfigured: boolean;
  hasObservedSyncStart: boolean;
  syncStatusKind: ObservedCloudSyncStatusKind;
}): boolean {
  const { isSupabaseConfigured, hasObservedSyncStart, syncStatusKind } = params;
  if (!isSupabaseConfigured) return true;
  if (!hasObservedSyncStart) return false;
  return syncStatusKind === 'synced' || syncStatusKind === 'idle';
}

function unlockedAtRecordsEqual(a: Record<string, number>, b: Record<string, number>): boolean {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every(id => a[id] === b[id]);
}

export interface AchievementTrackingStep {
  /** Updated id -> unlock-epoch-ms map, ready to persist. */
  unlockedAt: Record<string, number>;
  /**
   * When non-null, the caller (AppRoot) must overwrite
   * previousAchievementUnlockedRef.current with this value. `null` means
   * "leave the live-tracking baseline exactly as it is" -- used throughout
   * the UNSETTLED phase so the baseline stays unarmed until settlement.
   */
  armBaseline: Record<string, boolean> | null;
  /** True when `unlockedAt` actually changed and should be persisted. */
  changed: boolean;
  /** True when the caller should persist achievementHistoryBackfilled=true now. */
  shouldFinalize: boolean;
}

// Coordinates the full F-099 achievement-unlock-timestamp lifecycle across
// three phases, so live stamping (stampAchievementUnlocks, called here
// UNMODIFIED) never runs against a stale pre-cloud-history baseline. This is
// the fix for a review-follow-up regression in the upgrade-path backfill: a
// fresh install/new device signed into an existing account loads local
// storage with no/incomplete sessions, and the achievement effect used to
// call stampAchievementUnlocks immediately with an empty local session list --
// arming `previousAchievementUnlockedRef` as a full map of `false` values
// for every achievement (since nothing is unlocked yet locally). Once cloud
// sync later merged in the account's real historical sessions,
// backfillAchievementUnlockTimestamps correctly reconstructed the old
// unlock timestamps, but stampAchievementUnlocks still saw the STALE,
// already-armed `false` entries in its `previouslyUnlocked` argument and
// treated every newly-merged unlock as a brand-new transition, overwriting
// the correct historical timestamps with `now`. The fix is not to change
// stampAchievementUnlocks itself (that would break its correct handling of
// longer-fuse's non-monotonic relock/re-unlock) -- it's to never call it at
// all with a baseline that might already be stale, by controlling exactly
// when the baseline gets armed:
//
//  1. UNSETTLED (cloud sync is configured and has not yet been observed to
//     both start and settle): only refine the backfilled
//     `achievementUnlockedAt` map as more of the account's real session
//     history becomes locally known. stampAchievementUnlocks is never
//     invoked and `armBaseline` is `null` -- the caller's baseline is left
//     completely untouched (still unarmed), so it can never go stale.
//  2. SETTLING (the render where cloud sync first settles, while still not
//     yet finalized): computes the FINAL backfill against the (now
//     believed-complete) session list, then calls stampAchievementUnlocks
//     exactly once with the caller's baseline (still unarmed, i.e. `{}`) and
//     that final backfill as `knownUnlockedAt`. Because the final backfill
//     guarantees an entry for every currently-unlocked achievement,
//     stampAchievementUnlocks' own existing "no baseline entry -> fall back
//     to knownUnlockedAt" logic (unmodified, from the F-099 cold-start fix)
//     naturally treats every one of them as already known rather than a
//     fresh transition -- no special-casing is needed here beyond calling
//     the two functions in this order. Its `unlockedNow` output becomes the
//     armed baseline from this point forward, and the caller should persist
//     `achievementHistoryBackfilled = true`.
//  3. STEADY STATE (already finalized): plain live stamping against the
//     caller-supplied (already-armed) baseline -- ordinary future unlocks,
//     including longer-fuse's non-monotonic relock/re-unlock, are detected
//     and "now"-stamped exactly as stampAchievementUnlocks already does. An
//     ordinary app relaunch (not a cloud-hydration race) still resets the
//     in-memory baseline to unarmed every mount even once finalized --
//     stampAchievementUnlocks' own existing fallback-to-knownUnlockedAt
//     logic (persisted, durable) is what correctly handles that case, same
//     as before this fix.
export function advanceAchievementUnlockTracking(
  sessions: SessionData[],
  persistedUnlockedAt: Record<string, number>,
  alreadyFinalized: boolean,
  cloudSyncSettled: boolean,
  previouslyUnlocked: Record<string, boolean> | null,
  now: number = Date.now(),
): AchievementTrackingStep {
  if (!alreadyFinalized && !cloudSyncSettled) {
    const unlockedAt = backfillAchievementUnlockTimestamps(sessions, persistedUnlockedAt);
    return {
      unlockedAt,
      armBaseline: null,
      changed: !unlockedAtRecordsEqual(unlockedAt, persistedUnlockedAt),
      shouldFinalize: false,
    };
  }

  const knownUnlockedAt = alreadyFinalized
    ? persistedUnlockedAt
    : backfillAchievementUnlockTimestamps(sessions, persistedUnlockedAt);
  const result = stampAchievementUnlocks(getAchievements(sessions), previouslyUnlocked ?? {}, knownUnlockedAt, now);
  return {
    unlockedAt: result.unlockedAt,
    armBaseline: result.unlockedNow,
    changed: result.changed || !alreadyFinalized,
    shouldFinalize: !alreadyFinalized,
  };
}

export function getSessionProgressSignals(session: SessionData) {
  const status = getRepStatus(session);
  const urges = getUrgeCount(session);
  const firstUrge = getFirstUrgeMinute(session);
  const isClean = status === 'completed' && urges === 0 && (!session.unloggedEscape || session.unloggedEscape === 'No');
  // Counted by saved outcome, the same rule as the Clean/Escaped/Returned totals (R2-Q57).
  const returned = urges > 0 && status === 'returned';
  const signals: string[] = [];

  // Legacy sessions name the escape route via a dedicated post-rep question;
  // newer sessions fold that into the live-tagged category on the urge that
  // ended the rep, so fall back to it when the legacy field is unset.
  const lastCategorizedUrge = getLastCategorizedUrge(session);
  const namedPattern = session.actualEscapeRoute && session.actualEscapeRoute !== 'None'
    ? session.actualEscapeRoute
    : lastCategorizedUrge?.category;

  if (session.isEmergencyUrge) signals.push('30-second urge surf logged.');
  if (urges > 0) signals.push('Awareness rep: you caught the urge instead of letting it stay invisible.');
  if (firstUrge !== null) signals.push(`First urge appeared at minute ${firstUrge}.`);
  if (returned) signals.push('Return rep: you came back after discomfort and kept working.');
  // Pattern naming is the whole point of live category tagging -- push it
  // ahead of "Failed urge rep" so the 3-signal cap below doesn't silently
  // drop it in the most common failed+tagged-urge scenario.
  if (namedPattern) signals.push(`Pattern data improved: ${namedPattern} was named.`);
  if (status === 'failed' && urges > 0) signals.push('Failed urge rep: you noticed the urge, but the rep broke.');
  if (isClean) signals.push('Clean rep: no urge pause or escape route broke the target.');
  if (status === 'failed' && signals.length === 0) signals.push('Failure signal saved. Future reps can be set up against this pattern.');

  return signals.slice(0, 3);
}
