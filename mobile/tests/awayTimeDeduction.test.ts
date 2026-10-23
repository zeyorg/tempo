import {
  describeAwayDeduction,
  leaveMirrorPromptMessage,
  resolveLeaveMirrorCorrection,
  subtractAwayTimeFromElapsed,
} from '../src/shared/lib/sessionHelpers';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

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

// The leave prompt names the amount before the user taps Log it, so these pin
// the variant it shows to what subtractAwayTimeFromElapsed really removes.
test('leave prompt deduction is full when the rep was still under target at return', () => {
  assert.deepStrictEqual(describeAwayDeduction(300, 1300, 1500), { kind: 'full', seconds: 300 });
});

test('leave prompt deduction is secured when the target was reached before leaving', () => {
  assert.deepStrictEqual(describeAwayDeduction(300, 1900, 1500), { kind: 'secured' });
  assert.deepStrictEqual(describeAwayDeduction(300, 1800, 1500), { kind: 'secured' }, 'exactly at target counts as reached');
});

test('leave prompt deduction is capped when the away time would pull focus below target', () => {
  assert.deepStrictEqual(describeAwayDeduction(300, 1600, 1500), { kind: 'capped' });
  assert.deepStrictEqual(describeAwayDeduction(300, 1500, 1500), { kind: 'capped' });
});

test('leave prompt deduction with no target is full', () => {
  assert.deepStrictEqual(describeAwayDeduction(300, 1900, 0), { kind: 'full', seconds: 300 });
});

test('leave prompt deduction variant matches what subtractAwayTimeFromElapsed removes', () => {
  for (const awaySeconds of [60, 300, 600]) {
    for (const elapsedAtReturn of [600, 1000, 1400, 1500, 1600, 1800, 1900, 2100]) {
      for (const target of [0, 1500]) {
        if (elapsedAtReturn < awaySeconds) continue;
        const kept = subtractAwayTimeFromElapsed(elapsedAtReturn, awaySeconds, target, elapsedAtReturn);
        const variant = describeAwayDeduction(awaySeconds, elapsedAtReturn, target);
        const context = `away ${awaySeconds}, return ${elapsedAtReturn}, target ${target}`;
        if (variant.kind === 'secured') {
          assert.strictEqual(kept, elapsedAtReturn, context);
        } else if (variant.kind === 'capped') {
          assert.strictEqual(kept, target, context);
        } else {
          assert.strictEqual(elapsedAtReturn - kept, variant.seconds, context);
        }
      }
    }
  }
});

test('leave prompt message says how much focus time comes off for each variant', () => {
  assert.strictEqual(
    leaveMirrorPromptMessage(300, 1300, 1500),
    'You were away for 5m. If an urge pulled you away, tap Log it. 5m comes off your focus time.',
  );
  assert.strictEqual(
    leaveMirrorPromptMessage(300, 1600, 1500),
    'You were away for 5m. If an urge pulled you away, tap Log it. Your focus time stays at your target.',
  );
  assert.strictEqual(
    leaveMirrorPromptMessage(300, 1900, 1500),
    'You were away for 5m. Nothing comes off your focus time, because you had already reached your target. If an urge pulled you away, tap Log it to record it.',
  );
});

test('leave prompt message shows seconds under a minute and whole minutes (rounded down) above it', () => {
  assert.strictEqual(
    leaveMirrorPromptMessage(45, 1000, 1500),
    'You were away for 45 s. If an urge pulled you away, tap Log it. 45 s comes off your focus time.',
  );
  assert.strictEqual(
    leaveMirrorPromptMessage(150, 1000, 1500),
    'You were away for 2m. If an urge pulled you away, tap Log it. 2m comes off your focus time.',
  );
});
