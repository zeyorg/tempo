import { isSessionTooStaleToResume, mergeLiveActivityId, recomputeResumedElapsedSeconds, STALE_REP_MAX_AGE_MS } from '../src/shared/lib/activeRepPersistence';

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
