import {
  buildRecoveredManualSession,
  buildRecoveredReturnPauses,
  canStartActiveRepForCurrentOwner,
  getActiveRepOwnerForNewSession,
  getReliableRecoveryElapsedSeconds,
  isActiveRepOwnedByCurrentUser,
  isActiveRepOwnerCurrentForStorageWrite,
  isSessionTooStaleToResume,
  mergeLiveActivityId,
  PersistedActiveRep,
  recomputeResumedElapsedSeconds,
  resolveResumedTimerState,
  STALE_REP_MAX_AGE_MS,
  selectActiveRepSnapshotForRollback,
} from '../src/shared/lib/activeRepPersistence';
import { hasMeaningfulReturn } from '../src/shared/lib/trainingMetrics';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('recompute: running rep -- banked time plus wall-clock since the segment started', () => {
  const now = 1_000_000;
  // Rep ran for 5 minutes (banked), then a new running segment started 90s before "now".
  assert.strictEqual(
    recomputeResumedElapsedSeconds({ accumulatedMs: 5 * 60 * 1000, runStartMs: now - 90_000, now }),
    5 * 60 + 90,
  );
});

test('recompute: paused/urge rep (runStartMs null) -- exactly the banked time, no wall-clock added', () => {
  const now = 2_000_000;
  assert.strictEqual(
    recomputeResumedElapsedSeconds({ accumulatedMs: 12 * 60 * 1000, runStartMs: null, now }),
    12 * 60,
  );
});

test('recompute: Recovery reset (untargeted) resumes the same way as a targeted rep -- pure wall-clock math has no target dependency', () => {
  const now = 500_000;
  assert.strictEqual(
    recomputeResumedElapsedSeconds({ accumulatedMs: 20_000, runStartMs: now - 40_000, now }),
    60,
  );
});

test('recompute: clock skew (runStartMs briefly after now) never goes negative', () => {
  const now = 100_000;
  assert.strictEqual(
    recomputeResumedElapsedSeconds({ accumulatedMs: 3_000, runStartMs: now + 5_000, now }),
    3,
  );
});

test('staleness: fresh rep is never stale', () => {
  const now = 1_700_000_000_000;
  assert.strictEqual(isSessionTooStaleToResume({ sessionStartTime: now - 60_000, now }), false);
});

test('staleness: exactly at the cutoff is not yet stale, just past it is', () => {
  const now = 1_700_000_000_000;
  assert.strictEqual(isSessionTooStaleToResume({ sessionStartTime: now - STALE_REP_MAX_AGE_MS, now }), false);
  assert.strictEqual(isSessionTooStaleToResume({ sessionStartTime: now - STALE_REP_MAX_AGE_MS - 1, now }), true);
});

test('staleness: a custom cutoff overrides the default', () => {
  const now = 1_700_000_000_000;
  const oneHourMs = 60 * 60 * 1000;
  assert.strictEqual(isSessionTooStaleToResume({ sessionStartTime: now - 2 * oneHourMs, now, maxAgeMs: oneHourMs }), true);
});

const STALE_SNAPSHOT: PersistedActiveRep = {
  version: 1,
  ownerId: 'account-a',
  screen: 'timer',
  sessionConfig: {
    id: 'stale-1',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: 1_000_000,
    goal: 'Draft launch plan',
    category: 'Work',
  },
  repState: 'running',
  accumulatedMs: 4 * 60_000,
  runStartMs: 1_300_000,
  pauses: [],
  pauseStart: null,
  parkedThoughts: [],
  targetMinutes: 25,
  liveActivityId: 'activity-1',
  idleNudgeId: null,
  leaveMirrorShown: false,
  leaveStart: null,
  selectedCategory: null,
  savedAt: 1_390_000,
};

test('account-exit rollback prefers a newer queued snapshot only for its initiating owner', () => {
  const latest = {
    ...STALE_SNAPSHOT,
    sessionConfig: { ...STALE_SNAPSHOT.sessionConfig, id: 'latest-queued-rep' },
    savedAt: STALE_SNAPSHOT.savedAt + 1,
  };
  assert.strictEqual(selectActiveRepSnapshotForRollback(null, latest, 'account-a'), latest);
  assert.strictEqual(selectActiveRepSnapshotForRollback(STALE_SNAPSHOT, latest, 'account-a'), latest);
  assert.strictEqual(selectActiveRepSnapshotForRollback(STALE_SNAPSHOT, latest, 'account-b'), STALE_SNAPSHOT);
  assert.strictEqual(selectActiveRepSnapshotForRollback(null, latest, 'account-b'), null);
});

test('stale recovery: running duration stops at the last reliable saved snapshot', () => {
  assert.strictEqual(getReliableRecoveryElapsedSeconds(STALE_SNAPSHOT), 5 * 60 + 30);
});

test('stale recovery: paused and urge snapshots use accumulated time only', () => {
  assert.strictEqual(getReliableRecoveryElapsedSeconds({ ...STALE_SNAPSHOT, repState: 'paused' }), 4 * 60);
  assert.strictEqual(getReliableRecoveryElapsedSeconds({ ...STALE_SNAPSHOT, repState: 'urge' }), 4 * 60);
});

test('stale recovery: manual history preserves editable rep context without counting as live training', () => {
  const recovered = buildRecoveredManualSession(STALE_SNAPSHOT);
  assert.strictEqual(recovered.isManual, true);
  assert.strictEqual(recovered.recoveredFromStaleRep, true);
  assert.strictEqual(recovered.durationSeconds, 5 * 60 + 30);
  assert.strictEqual(recovered.endTime, STALE_SNAPSHOT.sessionConfig.startTime! + (5 * 60 + 30) * 1_000);
  assert.strictEqual(recovered.targetDurationMinutes, 25);
  assert.strictEqual(recovered.category, 'Work');
});

test('stale recovery: an explicitly untargeted snapshot does not resurrect the original target', () => {
  const recovered = buildRecoveredManualSession({
    ...STALE_SNAPSHOT,
    targetMinutes: 0,
    sessionConfig: { ...STALE_SNAPSHOT.sessionConfig, targetDurationMinutes: 25 },
  });
  assert.strictEqual(recovered.targetDurationMinutes, undefined);
});

test('stale recovery: Returned requires an urge and enough recorded time', () => {
  const startTime = 1_000_000;
  const base = {
    id: 'returned-recovery',
    type: 'Focus' as const,
    mode: 'Moderate' as const,
    depth: 'Deep' as const,
    startTime,
    endTime: startTime + 300_000,
    durationSeconds: 300,
    targetDurationMinutes: 25,
    goal: 'Recovered rep',
    outcome: 'returned' as const,
    isManual: true,
    recoveredFromStaleRep: true,
  };
  assert.strictEqual(hasMeaningfulReturn({ ...base, pauses: [] }), false);

  const tooLatePauses = buildRecoveredReturnPauses([
    { type: 'urge', startTime: startTime + 60_000, durationSeconds: 0, pausedAtElapsedSeconds: 60 },
  ], 300, 25, startTime);
  assert.strictEqual(tooLatePauses[0].returnedToFocusAtElapsedSeconds, 60);
  assert.strictEqual(hasMeaningfulReturn({ ...base, pauses: tooLatePauses }), false);

  const validPauses = buildRecoveredReturnPauses([
    { type: 'urge', startTime: startTime + 60_000, durationSeconds: 0, pausedAtElapsedSeconds: 60 },
  ], 360, 5, startTime);
  assert.strictEqual(validPauses[0].returnedToFocusAtElapsedSeconds, 270);
  assert.strictEqual(hasMeaningfulReturn({ ...base, durationSeconds: 360, endTime: startTime + 360_000, targetDurationMinutes: 5, pauses: validPauses }), true);
  assert.strictEqual(hasMeaningfulReturn({ ...base, durationSeconds: 60, endTime: startTime + 60_000, pauses: buildRecoveredReturnPauses(validPauses, 60, 25, startTime) }), false);
  const recordedReturn = [{ ...validPauses[0], returnedToFocusAtElapsedSeconds: 120 }];
  assert.strictEqual(buildRecoveredReturnPauses(recordedReturn, 600, 5)[0].returnedToFocusAtElapsedSeconds, 120);
});

// --- Late Live Activity startup vs. newer timer progress (TEM-254) ---
//
// Mirrors TimerScreen's ordering: a latest-snapshot ref refreshed on every
// state change, and a startLiveActivity promise that resolves LATER and may
// only contribute its activity ID.

interface Snapshot {
  repState: 'running' | 'paused' | 'urge';
  accumulatedMs: number;
  runStartMs: number | null;
  pauses: { start: number; end: number }[];
  pauseStart: number | null;
  parkedThoughts: { id: string; text: string }[];
  targetMinutes: number;
  liveActivityId: string | null;
}

function createTimerHarness(initial: Snapshot) {
  const persisted: Snapshot[] = [];
  let latest: Snapshot = initial;
  return {
    persisted,
    latest: () => latest,
    // Stands in for a user-driven state change: refreshes the ref and persists.
    change(patch: Partial<Snapshot>) {
      latest = { ...latest, ...patch };
      persisted.push(latest);
    },
    // Stands in for the startLiveActivity().then() handler.
    resolveLiveActivity(id: string | null) {
      latest = mergeLiveActivityId(latest, id);
      persisted.push(latest);
    },
  };
}

const BASE_SNAPSHOT: Snapshot = {
  repState: 'running',
  accumulatedMs: 0,
  runStartMs: 1_700_000_000_000,
  pauses: [],
  pauseStart: null,
  parkedThoughts: [],
  targetMinutes: 25,
  liveActivityId: null,
};

test('mergeLiveActivityId: returns a new object changing only the activity id', () => {
  const merged = mergeLiveActivityId(BASE_SNAPSHOT, 'act-1');
  assert.notStrictEqual(merged, BASE_SNAPSHOT);
  assert.strictEqual(BASE_SNAPSHOT.liveActivityId, null); // input untouched
  assert.strictEqual(merged.liveActivityId, 'act-1');
  assert.deepStrictEqual({ ...merged, liveActivityId: null }, BASE_SNAPSHOT);
});

test('late Live Activity startup keeps pause, urge, parked thought, and target edits made while it was in flight', async () => {
  const h = createTimerHarness(BASE_SNAPSHOT);

  // A delayed fake native promise -- resolves only after the edits below.
  let resolveStart: (id: string) => void = () => {};
  const startLiveActivity = new Promise<string>(resolve => { resolveStart = resolve; });

  // 1. Pause.
  h.change({ repState: 'paused', accumulatedMs: 60_000, runStartMs: null, pauseStart: 1_700_000_060_000 });
  // 2. Urge surf.
  h.change({ repState: 'urge', pauseStart: null, pauses: [{ start: 1_700_000_060_000, end: 1_700_000_090_000 }] });
  // 3. Park a thought.
  h.change({ parkedThoughts: [{ id: 't1', text: 'email Dana' }] });
  // 4. Edit the target.
  h.change({ targetMinutes: 40 });

  resolveStart('act-9');
  h.resolveLiveActivity(await startLiveActivity);

  const final = h.latest();
  assert.strictEqual(final.liveActivityId, 'act-9');
  // Every newer change survived.
  assert.strictEqual(final.repState, 'urge');
  assert.strictEqual(final.accumulatedMs, 60_000);
  assert.strictEqual(final.runStartMs, null);
  assert.strictEqual(final.pauseStart, null);
  assert.deepStrictEqual(final.pauses, [{ start: 1_700_000_060_000, end: 1_700_000_090_000 }]);
  assert.deepStrictEqual(final.parkedThoughts, [{ id: 't1', text: 'email Dana' }]);
  assert.strictEqual(final.targetMinutes, 40);
  // The last persisted write is the merged snapshot, not a mount-time replay.
  assert.deepStrictEqual(h.persisted[h.persisted.length - 1], final);
});

test('resume math reconstructs the latest timer state from the merged snapshot', () => {
  const h = createTimerHarness(BASE_SNAPSHOT);
  h.change({ repState: 'paused', accumulatedMs: 8 * 60 * 1000, runStartMs: null, pauseStart: 1_700_000_480_000 });
  h.resolveLiveActivity('act-3');

  const persistedSnapshot = h.latest();
  assert.strictEqual(
    recomputeResumedElapsedSeconds({
      accumulatedMs: persistedSnapshot.accumulatedMs,
      runStartMs: persistedSnapshot.runStartMs,
      now: 1_700_000_900_000,
    }),
    8 * 60, // paused: banked only, no wall-clock added
  );
  assert.strictEqual(persistedSnapshot.repState, 'paused');
  assert.strictEqual(persistedSnapshot.liveActivityId, 'act-3');
});

test('rapid start-then-discard ends an activity that resolves after cleanup and persists nothing', async () => {
  const h = createTimerHarness(BASE_SNAPSHOT);
  const ended: string[] = [];
  let cancelled = false;

  let resolveStart: (id: string) => void = () => {};
  const startLiveActivity = new Promise<string>(resolve => { resolveStart = resolve; });

  const startup = startLiveActivity.then(id => {
    if (cancelled) {
      if (id) ended.push(id);
      return;
    }
    h.resolveLiveActivity(id);
  });

  cancelled = true; // effect cleanup runs first
  resolveStart('act-orphan');
  await startup;

  assert.deepStrictEqual(ended, ['act-orphan']);
  assert.strictEqual(h.latest().liveActivityId, null);
  assert.strictEqual(h.persisted.length, 0);
});

// --- F-001: cold-relaunch resume against a native lock-screen action ---

test('resolveResumedTimerState: no pending action resumes exactly like before -- wall-clock up to relaunch', () => {
  const now = 1_700_000_600_000;
  const result = resolveResumedTimerState({
    repState: 'running',
    accumulatedMs: 0,
    runStartMs: 1_700_000_000_000,
    pauseStart: null,
    pendingAction: null,
    now,
  });
  assert.strictEqual(result.resumedRepState, 'running');
  assert.strictEqual(result.resumedElapsedSeconds, 600);
  assert.strictEqual(result.resumedRunStartMs, now);
  assert.strictEqual(result.resumedPauseStart, null);
});

test('resolveResumedTimerState: repro A -- a native Pause freezes elapsed at the tap, not at relaunch', () => {
  const runStartMs = 1_700_000_000_000;
  const pauseTappedAt = runStartMs + 300_000; // native Pause at T+300s
  const relaunchAt = runStartMs + 600_000; // relaunch at T+600s
  const result = resolveResumedTimerState({
    repState: 'running',
    accumulatedMs: 0,
    runStartMs,
    pauseStart: null,
    pendingAction: { action: 'pause', atMs: pauseTappedAt },
    now: relaunchAt,
  });
  // Credits exactly the 300s up to the native Pause, never the full 600s to relaunch.
  assert.strictEqual(result.resumedElapsedSeconds, 300);
  assert.strictEqual(result.resumedRepState, 'paused');
  assert.strictEqual(result.resumedRunStartMs, null);
  assert.strictEqual(result.resumedPauseStart, pauseTappedAt);
});

test('resolveResumedTimerState: repro B -- a native Resume rebases the new running segment to the tap, not relaunch', () => {
  const bankedMs = 4 * 60 * 1000; // 4 minutes banked before the pause
  const resumeTappedAt = 1_700_000_000_000;
  const relaunchAt = resumeTappedAt + 180_000; // relaunch 3 minutes after the native Resume
  const result = resolveResumedTimerState({
    repState: 'paused',
    accumulatedMs: bankedMs,
    runStartMs: null,
    pauseStart: resumeTappedAt - 60_000,
    pendingAction: { action: 'resume', atMs: resumeTappedAt },
    now: relaunchAt,
  });
  // The banked total stays exactly as it was -- the 3 minutes since the
  // native Resume live in runStartMs, not folded into accumulatedMs here.
  assert.strictEqual(result.resumedElapsedSeconds, bankedMs / 1000);
  assert.strictEqual(result.resumedRepState, 'running');
  assert.strictEqual(result.resumedRunStartMs, resumeTappedAt);
  // The old pause must not survive as an open pause while the rep is running.
  // It is closed at the native Resume instead, so finish() cannot append a
  // phantom valid pause that runs from the old pause to the finish time.
  assert.strictEqual(result.resumedPauseStart, null);
  assert.deepStrictEqual(result.completedPause, {
    type: 'valid',
    startTime: resumeTappedAt - 60_000,
    durationSeconds: 60,
    pausedAtElapsedSeconds: bankedMs / 1000,
  });
});

test('resolveResumedTimerState: a native urge tap freezes elapsed the same way a pause does', () => {
  const runStartMs = 1_700_000_000_000;
  const urgeTappedAt = runStartMs + 120_000;
  const relaunchAt = runStartMs + 500_000;
  const result = resolveResumedTimerState({
    repState: 'running',
    accumulatedMs: 0,
    runStartMs,
    pauseStart: null,
    pendingAction: { action: 'urge', atMs: urgeTappedAt },
    now: relaunchAt,
  });
  assert.strictEqual(result.resumedElapsedSeconds, 120);
  assert.strictEqual(result.resumedRepState, 'urge');
  assert.strictEqual(result.resumedRunStartMs, null);
  assert.strictEqual(result.resumedPauseStart, urgeTappedAt);
});

test('resolveResumedTimerState: a future-skewed action timestamp is clamped to relaunch, never overshoots', () => {
  const runStartMs = 1_700_000_000_000;
  const relaunchAt = runStartMs + 60_000;
  const result = resolveResumedTimerState({
    repState: 'running',
    accumulatedMs: 0,
    runStartMs,
    pauseStart: null,
    pendingAction: { action: 'pause', atMs: relaunchAt + 999_000 }, // clock skew
    now: relaunchAt,
  });
  assert.strictEqual(result.resumedElapsedSeconds, 60);
});

test('resolveResumedTimerState: a mismatched action (e.g. resume while already running) is ignored', () => {
  const now = 1_700_000_600_000;
  const runStartMs = 1_700_000_000_000;
  const result = resolveResumedTimerState({
    repState: 'running',
    accumulatedMs: 0,
    runStartMs,
    pauseStart: null,
    pendingAction: { action: 'resume', atMs: runStartMs + 100_000 },
    now,
  });
  assert.strictEqual(result.resumedRepState, 'running');
  assert.strictEqual(result.resumedElapsedSeconds, 600);
  assert.strictEqual(result.resumedRunStartMs, now);
});

// --- An unowned cache (fresh install, reinstall, or cleared data) must not block reps ---
//
// iOS keeps the keychain session across an uninstall while deleting the app
// container, so the first launch after a reinstall is signed in with no owner
// tag. Starting a rep may never depend on the first cloud pull landing: an
// offline launch has to stay usable, and a rep started there has to survive a
// relaunch and sync under the signed-in account.

test('unowned cache: a signed-in device with no local cache may start a rep', () => {
  assert.strictEqual(canStartActiveRepForCurrentOwner(null, 'acct-a', true), true);
  assert.strictEqual(canStartActiveRepForCurrentOwner('acct-a', 'acct-a', true), true);
  // A cache owned by another account is still a real refusal.
  assert.strictEqual(canStartActiveRepForCurrentOwner('acct-b', 'acct-a', true), false);
  assert.strictEqual(canStartActiveRepForCurrentOwner('legacy-unknown', 'acct-a', true), false);
  // Signed out is unchanged.
  assert.strictEqual(canStartActiveRepForCurrentOwner(null, null, true), true);
  assert.strictEqual(canStartActiveRepForCurrentOwner('acct-a', null, true), false);
});

test('unowned cache: a new rep is tagged with the signed-in account, never left unowned', () => {
  assert.strictEqual(getActiveRepOwnerForNewSession(null, 'acct-a'), 'acct-a');
  // Signed out keeps the local-only tag behaviour.
  assert.strictEqual(getActiveRepOwnerForNewSession(null, null), null);
  assert.strictEqual(getActiveRepOwnerForNewSession('legacy-unknown', null), 'tempo:legacy-local-only');
  // An owned cache keeps its owner.
  assert.strictEqual(getActiveRepOwnerForNewSession('acct-a', 'acct-a'), 'acct-a');
});

test('unowned cache: a rep tagged with the signed-in account resumes after a relaunch', () => {
  assert.strictEqual(isActiveRepOwnedByCurrentUser('acct-a', null, 'acct-a'), true);
  // A different account never inherits it.
  assert.strictEqual(isActiveRepOwnedByCurrentUser('acct-a', null, 'acct-b'), false);
  assert.strictEqual(isActiveRepOwnedByCurrentUser('acct-a', 'acct-b', 'acct-b'), false);
  // The steady state is unchanged.
  assert.strictEqual(isActiveRepOwnedByCurrentUser('acct-a', 'acct-a', 'acct-a'), true);
});

test('unowned cache: progress writes are allowed only while the live owner matches the rep', () => {
  assert.strictEqual(isActiveRepOwnerCurrentForStorageWrite('acct-a', null, 'acct-a'), true);
  assert.strictEqual(isActiveRepOwnerCurrentForStorageWrite('acct-a', null, 'acct-b'), false);
  assert.strictEqual(isActiveRepOwnerCurrentForStorageWrite('acct-a', null, null), false);
  // An owned cache still rejects another account's rep.
  assert.strictEqual(isActiveRepOwnerCurrentForStorageWrite('acct-a', 'acct-b', 'acct-a'), false);
});
