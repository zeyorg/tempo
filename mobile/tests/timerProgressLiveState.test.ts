import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { deriveWarmResumeStateFromProgress } from '../src/shared/lib/activeRepPersistence';
import type { TimerProgressSnapshot } from '../src/screens/TimerScreen';

declare const test: (name: string, fn: () => void) => void;

const appRootSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'AppRoot.tsx'), 'utf8');

function buildSnapshot(overrides: Partial<TimerProgressSnapshot> = {}): TimerProgressSnapshot {
  return {
    repState: 'running',
    accumulatedMs: 0,
    runStartMs: null,
    pauses: [],
    pauseStart: null,
    parkedThoughts: [],
    targetMinutes: 25,
    liveActivityId: null,
    idleNudgeId: null,
    leaveMirrorShown: false,
    leaveStart: null,
    selectedCategory: null,
    ...overrides,
  };
}

test('P1 behavioral: deriveWarmResumeStateFromProgress -- a paused rep remounts showing its real elapsed time, not 0:00', () => {
  // Rep ran for 5 minutes, user paused -- banked 300_000ms with runStartMs
  // cleared to null, exactly what TimerScreen's own pause transition does.
  // A temporary navigation (e.g. a password-reset deep link) then
  // interrupts and later returns to 'timer'.
  const snapshot = buildSnapshot({
    repState: 'paused',
    accumulatedMs: 300_000,
    runStartMs: null,
    pauseStart: Date.now() - 10_000,
  });

  const result = deriveWarmResumeStateFromProgress(snapshot);

  assert.strictEqual(result.activeSessionPatch.durationSeconds, 300, 'a paused rep must remount showing its real 5:00 elapsed, not 0:00');
  assert.strictEqual(result.timerResumeState.repState, 'paused');
  assert.strictEqual(result.timerResumeState.accumulatedMs, 300_000);
  assert.strictEqual(result.timerResumeState.runStartMs, null);
});

test('P1 behavioral: deriveWarmResumeStateFromProgress -- an urge-surf rep remounts showing its real elapsed time, not 0:00', () => {
  // Same mechanism as the paused case -- urge-surf also clears runStartMs
  // to null and banks the running segment (`state === 'urge'` takes the
  // same `state !== 'running'` early-return branch in TimerScreen's
  // wall-clock effect, which is why F-067's cold-resume haptic guard
  // treats paused/urge identically too).
  const snapshot = buildSnapshot({
    repState: 'urge',
    accumulatedMs: 138_000, // 2:18 banked
    runStartMs: null,
    pauseStart: Date.now() - 5_000,
    selectedCategory: 'Phone',
  });

  const result = deriveWarmResumeStateFromProgress(snapshot);

  assert.strictEqual(result.activeSessionPatch.durationSeconds, 138, 'an urge-surf rep must remount showing its real 2:18 elapsed, not 0:00');
  assert.strictEqual(result.timerResumeState.repState, 'urge');
  assert.strictEqual(result.timerResumeState.selectedCategory, 'Phone');
});

test('P1 behavioral: deriveWarmResumeStateFromProgress -- a still-running rep credits time up to the interruption, not just the last banked segment', () => {
  // The rep was running continuously for 90s when navigation interrupted
  // it (runStartMs still set, never banked into accumulatedMs) -- the fix
  // must add the live in-flight segment, not just reuse stale accumulatedMs.
  const runStartMs = Date.now() - 90_000;
  const snapshot = buildSnapshot({ repState: 'running', accumulatedMs: 0, runStartMs });

  const result = deriveWarmResumeStateFromProgress(snapshot);

  assert.ok(
    result.activeSessionPatch.durationSeconds >= 89 && result.activeSessionPatch.durationSeconds <= 91,
    `expected ~90s credited, got ${result.activeSessionPatch.durationSeconds}`,
  );
  assert.strictEqual(result.timerResumeState.runStartMs, runStartMs);
});

test('deriveWarmResumeStateFromProgress carries pauses, target, and every other resume-state field through unchanged', () => {
  const pauses = [] as TimerProgressSnapshot['pauses'];
  const parkedThoughts = [] as TimerProgressSnapshot['parkedThoughts'];
  const snapshot = buildSnapshot({
    repState: 'paused',
    accumulatedMs: 60_000,
    pauses,
    parkedThoughts,
    targetMinutes: 40,
    liveActivityId: 'act-9',
    idleNudgeId: 'nudge-1',
    leaveMirrorShown: true,
    leaveStart: 12345,
    selectedCategory: 'Work',
  });

  const result = deriveWarmResumeStateFromProgress(snapshot);

  assert.strictEqual(result.activeSessionPatch.pauses, pauses, 'pauses must pass through unchanged, not be reconstructed');
  assert.strictEqual(result.activeSessionPatch.targetDurationMinutes, 40);
  assert.strictEqual(result.timerResumeState.parkedThoughts, parkedThoughts, 'parkedThoughts must pass through unchanged');
  assert.strictEqual(result.timerResumeState.priorLiveActivityId, 'act-9', 'liveActivityId maps to priorLiveActivityId');
  assert.strictEqual(result.timerResumeState.idleNudgeId, 'nudge-1');
  assert.strictEqual(result.timerResumeState.leaveMirrorShown, true);
  assert.strictEqual(result.timerResumeState.leaveStart, 12345);
  assert.strictEqual(result.timerResumeState.selectedCategory, 'Work');
});

test('F-030 follow-up wiring: handleTimerProgressChange calls the extracted helper and wires its result into React state', () => {
  // The derivation itself is now covered behaviorally (above) by calling
  // deriveWarmResumeStateFromProgress directly -- this test only proves
  // AppRoot's real handler actually calls it and uses BOTH halves of its
  // result, plus that active-rep persistence is preserved alongside it.
  const start = appRootSource.indexOf('const handleTimerProgressChange = useCallback');
  const end = appRootSource.indexOf('\n  }, [', start);
  assert.notStrictEqual(start, -1, 'handleTimerProgressChange was not found');
  assert.notStrictEqual(end, -1, 'end of handleTimerProgressChange was not found');
  const body = appRootSource.slice(start, end);

  assert.match(body, /deriveWarmResumeStateFromProgress\(snapshot\)/);
  assert.match(body, /setActiveSession\(prev => \(prev \? \{ \.\.\.prev, \.\.\.activeSessionPatch \} : prev\)\);/);
  assert.match(body, /setTimerResumeState\(liveResumeState\);/);
  // The retrying wrapper keeps the existing cold-relaunch durability path.
  assert.match(body, /writeActiveRepWithNotice\(\{/);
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
  const startCall = customizeOnStart.indexOf('const started = handleStartSession(');
  const rearm = customizeOnStart.indexOf('if (fromTomorrowsTask) pendingSessionFromTomorrowsTaskRef.current = true;');
  assert.ok(startCall >= 0 && rearm > startCall);
  assert.ok(customizeOnStart.includes('if (!started) return;'));

  // A category-management detour from Customize must not silently drop the
  // flag by overwriting planDraft without it.
  assert.match(customizeOnStart, /fromTomorrowsTask: planDraft\?\.fromTomorrowsTask \}\);/);
});
