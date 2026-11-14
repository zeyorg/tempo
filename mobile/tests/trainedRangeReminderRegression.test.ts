// Regression test for F-006: reminder copy includes a trained range derived
// from the current saved sessions and Premium entitlement. TEM-327's owner-fenced
// reconciliation recomputes that range from the live snapshot before scheduling,
// and the same pass carries one-off and recurring reps.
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

  const callbackStart = appRoot.indexOf('const applyReminderReconciliation = useCallback(');
  const callbackEnd = appRoot.indexOf('const createCurrentReminderStateGetter', callbackStart);
  assert.ok(callbackStart >= 0 && callbackEnd > callbackStart, 'the reconciliation callback must exist');
  const reconcile = appRoot.slice(callbackStart, callbackEnd);

  // The copy's range is derived from the sessions snapshot, never from a
  // captured scalar, and the caller's live getter re-derives it after any
  // native await.
  assert.ok(reconcile.includes('getStaminaTracking(currentSessions)'));
  assert.ok(reconcile.includes('isPremiumUser(prefs, hasPremiumEntitlement)'));
  assert.ok(reconcile.includes('trainedRange: getRange(current.preferences, current.sessions)'));
  // Both reminder families travel in the same owner-fenced pass.
  assert.ok(reconcile.includes('plansFor(current.sessions, current.plannedReps)'));
  assert.ok(reconcile.includes('sessions: currentSessions'));
  assert.doesNotMatch(reconcile, /scheduleDailyReminders\(/);

  const effectStart = appRoot.indexOf('const reconcileNotifications = async () => {');
  const depsStart = appRoot.indexOf('}, [applyReminderReconciliation, isAccountBoundaryInProgress', effectStart);
  const depsEnd = appRoot.indexOf(']);', depsStart);
  assert.ok(effectStart >= 0 && depsStart > effectStart && depsEnd > depsStart, 'the mount/foreground effect must exist');
  const deps = appRoot.slice(depsStart, depsEnd);
  assert.ok(deps.includes('userState.sessions'));
  assert.ok(deps.includes('userState.plannedReps'));

  assert.strictEqual(freeTarget, 45);
  assert.strictEqual(premiumTarget, 60);
});
