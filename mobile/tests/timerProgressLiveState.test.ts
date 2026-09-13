import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { recomputeResumedElapsedSeconds } from '../src/shared/lib/activeRepPersistence';

declare const test: (name: string, fn: () => void) => void;

const appRootSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'AppRoot.tsx'), 'utf8');

// Mirrors TimerScreen.tsx's literal seeding formula for the `elapsed` state
// it displays on (re)mount -- see:
//   const [elapsed, setElapsed] = useState(() => sessionConfig.durationSeconds ?? 0);
// Reproduced here (not imported) because TimerScreen.tsx is a React
// component this test harness cannot mount; this one line is the entire
// seed contract the behavioral tests below exercise.
function seedDisplayedElapsed(sessionConfigDurationSeconds: number | undefined): number {
  return sessionConfigDurationSeconds ?? 0;
}

test('P1 behavioral: a paused rep interrupted by temporary navigation remounts showing its real elapsed time, not 0:00', () => {
  // Rep ran for 5 minutes, user paused -- banked 300_000ms with runStartMs
  // cleared to null, exactly what TimerScreen's own pause transition does.
  // A temporary navigation (e.g. a password-reset deep link) then
  // interrupts and later returns to 'timer'.
  const pausedSnapshot = { accumulatedMs: 300_000, runStartMs: null as number | null };

  // The EXACT computation AppRoot's handleTimerProgressChange now runs to
  // derive activeSession.durationSeconds from the live snapshot.
  const mirroredDurationSeconds = recomputeResumedElapsedSeconds({
    accumulatedMs: pausedSnapshot.accumulatedMs,
    runStartMs: pausedSnapshot.runStartMs,
    now: Date.now(),
  });

  // Fed through TimerScreen's OWN seed formula, exactly as a remount would.
  const displayedOnRemount = seedDisplayedElapsed(mirroredDurationSeconds);
  assert.strictEqual(displayedOnRemount, 300, 'a paused rep must remount showing its real 5:00 elapsed, not 0:00');

  // Regression guard: before this fix, activeSession.durationSeconds was
  // never updated by handleTimerProgressChange at all, so it stayed at
  // whatever it was at rep START -- undefined for a normal (non-manual)
  // rep. Feeding THAT through the identical seed formula reproduces the
  // exact bug this test protects against.
  assert.strictEqual(seedDisplayedElapsed(undefined), 0, 'sanity check: this is the exact 0:00 regression the fix addresses');
});

test('P1 behavioral: an urge-surf rep interrupted by temporary navigation remounts showing its real elapsed time, not 0:00', () => {
  // Same mechanism as the paused case -- urge-surf also clears runStartMs
  // to null and banks the running segment (`state === 'urge'` takes the
  // same `state !== 'running'` early-return branch in TimerScreen's
  // wall-clock effect, which is why F-067's cold-resume haptic guard
  // treats paused/urge identically too).
  const urgeSnapshot = { accumulatedMs: 138_000, runStartMs: null as number | null }; // 2:18 banked

  const mirroredDurationSeconds = recomputeResumedElapsedSeconds({
    accumulatedMs: urgeSnapshot.accumulatedMs,
    runStartMs: urgeSnapshot.runStartMs,
    now: Date.now(),
  });
  const displayedOnRemount = seedDisplayedElapsed(mirroredDurationSeconds);
  assert.strictEqual(displayedOnRemount, 138, 'an urge-surf rep must remount showing its real 2:18 elapsed, not 0:00');
});

test('P1 behavioral: a still-running rep interrupted by temporary navigation credits time up to the interruption, not just the last banked segment', () => {
  // The rep was running continuously for 90s when navigation interrupted
  // it (runStartMs still set, never banked into accumulatedMs) -- the fix
  // must add the live in-flight segment, not just reuse stale accumulatedMs.
  const runStartMs = Date.now() - 90_000;
  const runningSnapshot = { accumulatedMs: 0, runStartMs };

  const mirroredDurationSeconds = recomputeResumedElapsedSeconds({
    accumulatedMs: runningSnapshot.accumulatedMs,
    runStartMs: runningSnapshot.runStartMs,
    now: Date.now(),
  });
  const displayedOnRemount = seedDisplayedElapsed(mirroredDurationSeconds);
  assert.ok(displayedOnRemount >= 89 && displayedOnRemount <= 91, `expected ~90s credited, got ${displayedOnRemount}`);
});

test('P1 wiring: handleTimerProgressChange actually computes and assigns the live duration', () => {
  // Proves AppRoot's real handler calls recomputeResumedElapsedSeconds and
  // assigns its result to durationSeconds -- the connection point the
  // three behavioral tests above depend on but cannot observe directly
  // without mounting AppRoot itself. A source check alone would be
  // insufficient (per the review that flagged this class of test as weak),
  // which is why it supplements, rather than replaces, the tests above.
  const start = appRootSource.indexOf('const handleTimerProgressChange = useCallback');
  const end = appRootSource.indexOf('}, [activeSession]);', start);
  const body = appRootSource.slice(start, end);
  // Anchors on the exact argument list, not just the call/assignment
  // existing textually -- a regex checking only presence would still pass
  // if a future edit swapped accumulatedMs/runStartMs, hardcoded `now`, or
  // fed the wrong snapshot fields in, silently reintroducing the bug.
  const callStart = body.indexOf('const liveDurationSeconds = recomputeResumedElapsedSeconds({');
  assert.notStrictEqual(callStart, -1, 'recomputeResumedElapsedSeconds call not found');
  const callBody = body.slice(callStart, body.indexOf('});', callStart) + 3);
  assert.match(callBody, /accumulatedMs: snapshot\.accumulatedMs,/);
  assert.match(callBody, /runStartMs: snapshot\.runStartMs,/);
  assert.match(callBody, /now: Date\.now\(\),/);
  assert.match(body, /durationSeconds: liveDurationSeconds,/);
});

test('F-030 follow-up: timer progress reports mirror into live React state, not just AsyncStorage', () => {
  const start = appRootSource.indexOf('const handleTimerProgressChange = useCallback');
  const end = appRootSource.indexOf('}, [activeSession]);', start);
  assert.notStrictEqual(start, -1, 'handleTimerProgressChange was not found');
  assert.notStrictEqual(end, -1, 'end of handleTimerProgressChange was not found');
  const body = appRootSource.slice(start, end);

  // Without these, navigating away from 'timer' and back within the same
  // app session (e.g. an interrupting password-reset deep link) remounts
  // TimerView from stale start-of-rep data and silently resets to 0:00.
  assert.match(body, /setActiveSession\(prev/);
  assert.match(body, /pauses: snapshot\.pauses/);
  assert.match(body, /setTimerResumeState\(\{/);
  assert.match(body, /repState: snapshot\.repState/);
  assert.match(body, /accumulatedMs: snapshot\.accumulatedMs/);
  assert.match(body, /runStartMs: snapshot\.runStartMs/);
  // saveActiveRep (AsyncStorage) must still happen -- this is additive, not
  // a replacement for the existing cold-relaunch durability path.
  assert.match(body, /saveActiveRep\(\{/);
});

test('F-053 follow-up: the tomorrows-task intent survives a Ritual -> Customize -> Ritual round trip', () => {
  // Ritual's onBack must capture the ref's value into planDraft BEFORE
  // resetting the ref -- otherwise there is nothing left to re-arm from.
  const wasFromIdx = appRootSource.indexOf('const wasFromTomorrowsTask = pendingSessionFromTomorrowsTaskRef.current;');
  assert.notStrictEqual(wasFromIdx, -1, 'Ritual onBack must read the ref into a local before resetting it');
  const refResetIdx = appRootSource.indexOf('pendingSessionFromTomorrowsTaskRef.current = false;', wasFromIdx);
  assert.ok(refResetIdx > wasFromIdx, 'the ref must be reset AFTER capturing its value, not before');
  const onBackBody = appRootSource.slice(wasFromIdx, appRootSource.indexOf('navigate(backToRecovery', wasFromIdx));
  assert.match(onBackBody, /fromTomorrowsTask: wasFromTomorrowsTask/);

  // PlanSession's onStart calls handleStartSession directly (never
  // handleResumeTomorrowsTask), so it must re-arm the ref itself from
  // planDraft, or the task is never cleared on the second attempt.
  const customizeStart = appRootSource.indexOf("if (screen === 'customize')");
  const customizeOnStart = appRootSource.slice(customizeStart, appRootSource.indexOf('onUpgrade=', customizeStart));
  assert.match(customizeOnStart, /if \(planDraft\?\.fromTomorrowsTask\) pendingSessionFromTomorrowsTaskRef\.current = true;/);

  // A category-management detour from Customize must not silently drop the
  // flag by overwriting planDraft without it.
  assert.match(customizeOnStart, /fromTomorrowsTask: planDraft\?\.fromTomorrowsTask \}\);/);
});
