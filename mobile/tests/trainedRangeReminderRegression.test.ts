// Regression test for F-006: reminder copy includes a trained range derived
// from the current saved sessions and Premium entitlement. The owner-aware
// reconciliation queue recomputes that range when either changes and passes
// both one-off and recurring reps through the confirmed-cancellation gate.
// AppRoot cannot render in this test runner, so the wiring is checked here;
// queue and notification behavior are covered by reminderRetry.test.ts and
// notifications.test.ts.
import fs from 'fs';
import path from 'path';
import { capStaminaForPlan, getStaminaTracking } from '../src/shared/lib/stamina';
import type { SessionData, UserState } from '../src/shared/types';
import { buildStateAtLevel } from './fixtures/repFixtures';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const baseState = { onboardingComplete: true, sessions: [] } as unknown as UserState;
const sessionsAt = (level: number): SessionData[] => buildStateAtLevel(baseState, level).sessions;

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');

test('F-006: owner-aware reminder reconciliation recomputes trained range from the latest saved sessions', () => {
  const sessions = sessionsAt(5);
  const freeTarget = capStaminaForPlan(getStaminaTracking(sessions), false).currentDurationTarget;
  const premiumTarget = capStaminaForPlan(getStaminaTracking(sessions), true).currentDurationTarget;
  const queueStart = appRoot.indexOf('reconcile: (state, ownerId) => {');
  const queueEnd = appRoot.indexOf('record: recordReminderCancellationOutcome', queueStart);
  const queue = appRoot.slice(queueStart, queueEnd);
  const reconcileStart = appRoot.indexOf('const reconcileNotificationState = useCallback(() => {');
  const effectStart = appRoot.indexOf('useEffect(() => {', reconcileStart);
  const effectEnd = appRoot.indexOf(']);', effectStart);
  const effect = appRoot.slice(effectStart, effectEnd);

  assert.strictEqual(freeTarget, 45);
  assert.strictEqual(premiumTarget, 60);
  assert.ok(queue.includes('getStaminaTracking(state.sessions)'));
  assert.ok(queue.includes('isPremiumUser(preferences, premiumAtStart)'));
  assert.ok(queue.includes('return reconcileReminders(preferences, trainedRange, {'));
  assert.ok(queue.includes('plannedReps: state.plannedReps ?? []'));
  assert.ok(queue.includes('sessions: state.sessions'));
  assert.ok(queue.includes('hasPremiumEntitlementRef.current === premiumAtStart'));
  assert.ok(effect.includes('userState.sessions'));
  assert.ok(effect.includes('hasPremiumEntitlement'));
  assert.ok(effect.includes('reconcileNotificationState();'));
  assert.doesNotMatch(queue, /scheduleDailyReminders\(/);
});
