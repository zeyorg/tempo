import { formatDuration } from '../src/shared/lib/format';
import {
  describeAwayDeduction,
  leaveMirrorPromptMessage,
  LeaveMirrorPromptSnapshot,
  liveActivityAfterCorrection,
  resolveLeaveMirrorCorrection,
} from '../src/shared/lib/sessionHelpers';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const LEAVE_START_MS = 1_700_000_000_000;
const TARGET = 1500;

// The prompt as TimerScreen stores it when the return is detected.
function promptAtReturn(awaySeconds: number, elapsedAtReturn: number, target: number): LeaveMirrorPromptSnapshot {
  return {
    leaveStartMs: LEAVE_START_MS,
    awaySeconds,
    elapsedAtReturn,
    deductionSeconds: describeAwayDeduction(awaySeconds, elapsedAtReturn, target).seconds,
    consumed: false,
  };
}

// Focus seconds after Log it is tapped while the timer reads currentElapsed.
function focusAfterLogAt(prompt: LeaveMirrorPromptSnapshot, currentElapsed: number): number {
  const correction = resolveLeaveMirrorCorrection(prompt, currentElapsed);
  assert.ok(correction);
  return correction.elapsedSeconds;
}

test('under target at return: all of the away time comes off', () => {
  assert.strictEqual(describeAwayDeduction(300, 1300, TARGET).seconds, 300);
  assert.strictEqual(focusAfterLogAt(promptAtReturn(300, 1300, TARGET), 1510), 1210);
});

test('target reached before leaving: all of the away time comes off, and focus stays past target', () => {
  // Left at 1800, away 300s, back at 2100.
  assert.strictEqual(describeAwayDeduction(300, 2100, TARGET).seconds, 300);
  assert.strictEqual(focusAfterLogAt(promptAtReturn(300, 2100, TARGET), 2100), 1800);
});

test('long overtime away: all of the away time comes off, and focus stays past target', () => {
  // Left at 1508, away 592s, back at 2100.
  assert.strictEqual(focusAfterLogAt(promptAtReturn(592, 2100, TARGET), 2100), 1508);
});

test('target crossed while away: all of the away time comes off, so the rep drops back under target', () => {
  // Left at 1440, away 180s, back at 1620 (120s past target).
  assert.strictEqual(describeAwayDeduction(180, 1620, TARGET).seconds, 180);
  assert.strictEqual(focusAfterLogAt(promptAtReturn(180, 1620, TARGET), 1620), 1440);
  assert.strictEqual(focusAfterLogAt(promptAtReturn(180, 1620, TARGET), 1650), 1470, 'work after return still counts');
});

test('untargeted rep: all of the away time comes off, and focus never goes below 0', () => {
  assert.strictEqual(describeAwayDeduction(600, 900, 0).seconds, 600);
  assert.strictEqual(focusAfterLogAt(promptAtReturn(600, 900, 0), 900), 300);
  assert.strictEqual(focusAfterLogAt(promptAtReturn(600, 900, 0), 500), 0);
});

test('delayed Log it uses the foreground snapshot, records the real leave time, and consumes once', () => {
  // Crossed at return: all 120s of away time comes off. Then 300s of work after return.
  const prompt = promptAtReturn(120, 1560, TARGET);
  const correction = resolveLeaveMirrorCorrection(prompt, 1860);

  assert.ok(correction);
  assert.strictEqual(correction.elapsedSeconds, 1740, '1440 when they left + 300s of work after return');
  assert.strictEqual(correction.pause.startTime, LEAVE_START_MS, 'the pause starts when the user left, not when they tapped');
  assert.strictEqual(correction.pause.durationSeconds, 120);
  assert.strictEqual(correction.pause.pausedAtElapsedSeconds, 1440);
  assert.strictEqual(correction.pause.returnedToFocusAtElapsedSeconds, 1440);
  assert.strictEqual(resolveLeaveMirrorCorrection(prompt, 1860), null, 'a repeated response must not deduct twice');
});

test('Log it at return drops focus back to when the rep was left, and seconds after return count on top', () => {
  assert.strictEqual(focusAfterLogAt(promptAtReturn(120, 1560, TARGET), 1560), 1440);
  assert.strictEqual(focusAfterLogAt(promptAtReturn(120, 1560, TARGET), 1562), 1442);
});

test('leave prompt deduction is full when the rep was still under target at return', () => {
  assert.deepStrictEqual(describeAwayDeduction(300, 1300, TARGET), { kind: 'full', seconds: 300 });
});

test('leave prompt deduction is all of the away time when the target was reached before leaving', () => {
  assert.deepStrictEqual(describeAwayDeduction(300, 1900, TARGET), { kind: 'secured', seconds: 300 });
  assert.deepStrictEqual(describeAwayDeduction(300, 1800, TARGET), { kind: 'secured', seconds: 300 }, 'exactly at target counts as reached');
});

test('leave prompt deduction is all of the away time when the target was crossed while away', () => {
  assert.deepStrictEqual(describeAwayDeduction(300, 1600, TARGET), { kind: 'crossed', seconds: 300 });
  assert.deepStrictEqual(describeAwayDeduction(300, 1500, TARGET), { kind: 'crossed', seconds: 300 }, 'exactly at target at return still crosses it');
});

test('leave prompt deduction with no target is full', () => {
  assert.deepStrictEqual(describeAwayDeduction(300, 1900, 0), { kind: 'full', seconds: 300 });
});

test('the amount in the prompt is exactly what Log it removes, whenever it is tapped', () => {
  for (const awaySeconds of [60, 300, 600]) {
    for (const elapsedAtReturn of [600, 1000, 1400, 1500, 1600, 1800, 1900, 2100]) {
      for (const target of [0, TARGET]) {
        if (elapsedAtReturn < awaySeconds) continue;
        const { seconds } = describeAwayDeduction(awaySeconds, elapsedAtReturn, target);
        const context = `away ${awaySeconds}, return ${elapsedAtReturn}, target ${target}`;
        const message = leaveMirrorPromptMessage(awaySeconds, describeAwayDeduction(awaySeconds, elapsedAtReturn, target));

        assert.strictEqual(
          focusAfterLogAt(promptAtReturn(awaySeconds, elapsedAtReturn, target), elapsedAtReturn),
          elapsedAtReturn - seconds,
          context,
        );
        assert.strictEqual(
          focusAfterLogAt(promptAtReturn(awaySeconds, elapsedAtReturn, target), elapsedAtReturn + 45),
          elapsedAtReturn + 45 - seconds,
          context,
        );
        assert.ok(message.includes(`${formatDuration(seconds)} comes off your focus time`), context);
      }
    }
  }
});

test('leave prompt copy: normal variant names the amount that comes off', () => {
  assert.strictEqual(
    leaveMirrorPromptMessage(300, describeAwayDeduction(300, 1300, TARGET)),
    'You were away for 5m. If an urge pulled you away, tap Log it: 5m comes off your focus time. Not now keeps it as focus.',
  );
});

test('leave prompt copy: crossing variant says the rep is taken back under target', () => {
  assert.strictEqual(
    leaveMirrorPromptMessage(180, describeAwayDeduction(180, 1620, TARGET)),
    "You were away for 3m. If an urge pulled you away, tap Log it: 3m comes off your focus time, so you're back under your target. Not now keeps it as focus.",
  );
});

test('leave prompt copy: reached-before-leaving variant says the rep still counts', () => {
  assert.strictEqual(
    leaveMirrorPromptMessage(300, describeAwayDeduction(300, 1900, TARGET)),
    'You were away for 5m. If an urge pulled you away, tap Log it: 5m comes off your focus time. You had already reached your target, so it still counts. Not now keeps it as focus.',
  );
});

test('leave prompt copy formats amounts with formatDuration', () => {
  assert.strictEqual(
    leaveMirrorPromptMessage(150, describeAwayDeduction(150, 1000, TARGET)),
    'You were away for 2m 30s. If an urge pulled you away, tap Log it: 2m 30s comes off your focus time. Not now keeps it as focus.',
  );
  assert.strictEqual(
    leaveMirrorPromptMessage(45, describeAwayDeduction(45, 1000, TARGET)),
    'You were away for 45s. If an urge pulled you away, tap Log it: 45s comes off your focus time. Not now keeps it as focus.',
  );
  assert.strictEqual(
    leaveMirrorPromptMessage(3900, describeAwayDeduction(3900, 5000, 0)),
    'You were away for 1h 5m. If an urge pulled you away, tap Log it: 1h 5m comes off your focus time. Not now keeps it as focus.',
  );
});

test('live activity after a leave correction: re-arms only while the target is still ahead', () => {
  assert.strictEqual(liveActivityAfterCorrection(1499, TARGET), 'rearm');
  assert.strictEqual(liveActivityAfterCorrection(TARGET, TARGET), 'cancel', 'at target is not under it');
  assert.strictEqual(liveActivityAfterCorrection(1530, TARGET), 'cancel', 'already over target');
});
