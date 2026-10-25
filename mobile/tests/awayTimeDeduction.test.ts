import {
  leaveMirrorPromptMessage,
  liveActivityAfterCorrection,
  resolveLeaveMirrorCorrection,
  subtractAwayTimeFromElapsed,
} from '../src/shared/lib/sessionHelpers';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const LEAVE_START_MS = 1_700_000_000_000;
const TARGET = 1500;

test('before target: away time is subtracted normally, floored at 0', () => {
  assert.strictEqual(subtractAwayTimeFromElapsed(300, 60, 1500), 240);
  assert.strictEqual(subtractAwayTimeFromElapsed(30, 60, 1500), 0);
});

test('away period entirely within overtime: no deduction at all -- the goal was already secured', () => {
  // 10 minutes into overtime (target 1500, elapsed 2100), away for the last
  // 9m52s of it. Was already at 1508s (past target) when the away period
  // started, so none of it is genuine pre-target distraction -- overtime
  // credit should be untouched, not nearly wiped out down to +8s.
  assert.strictEqual(subtractAwayTimeFromElapsed(2100, 592, 1500), 2100);
  assert.strictEqual(subtractAwayTimeFromElapsed(1530, 10, 1500), 1530);
});

test('away period spans the target boundary: pre-target portion still deducted, floored at target', () => {
  // Away started 60s before target (elapsed 1440) and ran 180s, ending 120s
  // into overtime (elapsed 1620). Some of the away time was genuine
  // pre-target distraction, so the old floor-at-target behavior still
  // applies rather than preserving the full overtime.
  assert.strictEqual(subtractAwayTimeFromElapsed(1620, 180, 1500), 1500);
});

test('untargeted rep (target 0): floors at 0, never at target', () => {
  assert.strictEqual(subtractAwayTimeFromElapsed(500, 600, 0), 0);
});

test('delayed Log it uses the foreground snapshot, records the real leave time, and consumes once', () => {
  const leaveStartMs = 1_700_000_000_000;
  const prompt = {
    leaveStartMs,
    awaySeconds: 120,
    elapsedAtReturn: 1560,
    consumed: false,
  };

  const correction = resolveLeaveMirrorCorrection(prompt, 1860, 1500);

  assert.ok(correction);
  assert.strictEqual(correction.elapsedSeconds, 1740, '1740 focus seconds = 1440 before leaving + 300 after return');
  assert.strictEqual(correction.pause.startTime, leaveStartMs, 'the pause starts when the user left, not when they tapped');
  assert.strictEqual(correction.pause.durationSeconds, 120);
  assert.strictEqual(correction.pause.pausedAtElapsedSeconds, 1440);
  assert.strictEqual(correction.pause.returnedToFocusAtElapsedSeconds, 1440);
  assert.strictEqual(resolveLeaveMirrorCorrection(prompt, 1860, 1500), null, 'a repeated response must not deduct twice');
});

test('a quick response keeps the existing target-floor behavior', () => {
  const prompt = {
    leaveStartMs: 1_700_000_000_000,
    awaySeconds: 120,
    elapsedAtReturn: 1560,
    consumed: false,
  };

  const correction = resolveLeaveMirrorCorrection(prompt, 1562, 1500);

  assert.ok(correction);
  assert.strictEqual(correction.elapsedSeconds, 1500);
});

test('crossed while away and tapped at return: focus lands on target, not the away-adjusted 1440', () => {
  // Left at 1440 (under target), away 120s, back at 1560 (60s past target).
  const prompt = { leaveStartMs: LEAVE_START_MS, awaySeconds: 120, elapsedAtReturn: 1560, consumed: false };

  const correction = resolveLeaveMirrorCorrection(prompt, 1560, TARGET);

  assert.ok(correction);
  assert.strictEqual(correction.elapsedSeconds, 1500);
});

test('Log it never removes more than the away time, whenever it is tapped', () => {
  // The prompt says "up to" the away time, so no tap time may take off more than that.
  for (const awaySeconds of [60, 300, 600]) {
    for (const elapsedAtReturn of [awaySeconds, 900, 1400, 1500, 1560, 1800, 2100]) {
      for (const target of [0, TARGET]) {
        for (const tapAfterReturn of [0, 2, 45, 300]) {
          const currentElapsed = elapsedAtReturn + tapAfterReturn;
          const prompt = { leaveStartMs: LEAVE_START_MS, awaySeconds, elapsedAtReturn, consumed: false };
          const correction = resolveLeaveMirrorCorrection(prompt, currentElapsed, target);
          const context = `away ${awaySeconds}, return ${elapsedAtReturn}, target ${target}, tap +${tapAfterReturn}`;

          assert.ok(correction, context);
          const removed = currentElapsed - correction.elapsedSeconds;
          assert.ok(removed >= 0 && removed <= awaySeconds, context);
        }
      }
    }
  }
});

test('leave prompt copy: not secured says up to the away time comes off', () => {
  assert.strictEqual(
    leaveMirrorPromptMessage(300, 1300, TARGET),
    'You were away for 5m. If an urge pulled you away, tap Log it: up to 5m comes off your focus time. Not now keeps it as focus.',
  );
});

test('leave prompt copy: a target crossed while away is not secured, so it still says up to', () => {
  assert.strictEqual(
    leaveMirrorPromptMessage(180, 1620, TARGET),
    'You were away for 3m. If an urge pulled you away, tap Log it: up to 3m comes off your focus time. Not now keeps it as focus.',
  );
});

test('leave prompt copy: target reached before leaving says no focus time comes off', () => {
  const secured = 'You were away for 5m. If an urge pulled you away, tap Log it: no focus time comes off, because you had already reached your target. Not now keeps it as focus.';

  assert.strictEqual(leaveMirrorPromptMessage(300, 1900, TARGET), secured);
  assert.strictEqual(leaveMirrorPromptMessage(300, 1800, TARGET), secured, 'exactly at target counts as reached');
});

test('leave prompt copy: no target says up to the away time comes off', () => {
  assert.strictEqual(
    leaveMirrorPromptMessage(300, 1900, 0),
    'You were away for 5m. If an urge pulled you away, tap Log it: up to 5m comes off your focus time. Not now keeps it as focus.',
  );
});

test('leave prompt copy formats amounts with formatDuration', () => {
  assert.strictEqual(
    leaveMirrorPromptMessage(150, 1000, TARGET),
    'You were away for 2m 30s. If an urge pulled you away, tap Log it: up to 2m 30s comes off your focus time. Not now keeps it as focus.',
  );
  assert.strictEqual(
    leaveMirrorPromptMessage(3900, 5000, 0),
    'You were away for 1h 5m. If an urge pulled you away, tap Log it: up to 1h 5m comes off your focus time. Not now keeps it as focus.',
  );
});

test('live activity after a leave correction: re-arms only while the target is still ahead', () => {
  assert.strictEqual(liveActivityAfterCorrection(1499, TARGET), 'rearm');
  assert.strictEqual(liveActivityAfterCorrection(TARGET, TARGET), 'cancel', 'at target is not under it');
  assert.strictEqual(liveActivityAfterCorrection(1530, TARGET), 'cancel', 'already over target');
});
