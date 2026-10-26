// Regression test for F-006: the morning reminder's "trained range" text is
// baked in at schedule time, so a stamina level-up must trigger a daily-family
// rebuild or the already-scheduled reminder keeps quoting a stale, lower
// target indefinitely. F-011/F-145: that rebuild must go through the
// confirmed-cancellation gate (narrowly scoped to the daily family only, so
// scheduled-rep reminders are untouched), not a bare scheduleDailyReminders.
// The fix lives inside AppRoot.tsx's handleFinishRep, which this repo's test
// runner cannot render, so it is asserted structurally against the source text.
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');

test('F-006: saving a rep rebuilds the daily reminder family when the trained range changed', () => {
  const marker = 'const prevTrainedRange = capStaminaForPlan(getStaminaTracking(userState.sessions), premium).currentDurationTarget;';
  const index = appRoot.indexOf(marker);
  assert.ok(index >= 0, 'expected to find the trained-range rebuild check in AppRoot.tsx');
  const block = appRoot.slice(index, index + 800);
  assert.match(block, /const nextTrainedRange = capStaminaForPlan\(getStaminaTracking\(\[\.\.\.userState\.sessions, savedSession\]\), premium\)\.currentDurationTarget;/);
  assert.match(block, /if \(nextTrainedRange !== prevTrainedRange\) \{/);
  assert.match(block, /applyDailyReminderReconciliation\(nextTrainedRange, userState\.preferences\?\.trainingDays, userState\.preferences\?\.trainingTime\)/);
  assert.doesNotMatch(block, /scheduleDailyReminders\(/);
  // Must be gated on notifications actually being enabled -- an unconditional
  // rebuild would otherwise schedule reminders for a user who never opted in.
  const guardIndex = appRoot.indexOf('if (userState.preferences?.notificationsEnabled === true) {');
  assert.ok(
    guardIndex >= 0 && index - guardIndex > 0 && index - guardIndex < 200,
    'expected the trained-range rebuild to be immediately inside a notificationsEnabled === true guard',
  );
});
