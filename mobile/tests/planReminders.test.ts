import {
  buildPlanReminderRequests,
  getPlanReminderFireDate,
  getPlanReminderIdentifier,
  PLAN_REMINDER_PREFIX,
  reconcilePlanReminderFamilyWith,
} from '../src/shared/lib/planReminders';
import type { PlannedRep, SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

// Stands in for expo-notifications: pending requests keyed by identifier, as the OS keeps them.
function fakeNotifications(options: {
  permission?: 'granted' | 'denied';
  cancelFails?: boolean;
  scheduleFailsFor?: string[];
} = {}) {
  const pending = new Map<string, any>();
  const calls = { permissionRequests: 0 };
  const N = {
    SchedulableTriggerInputTypes: { DATE: 'date', WEEKLY: 'weekly', TIME_INTERVAL: 'timeInterval' },
    getPermissionsAsync: async () => ({ status: options.permission ?? 'granted' }),
    requestPermissionsAsync: async () => {
      calls.permissionRequests += 1;
      return { status: 'granted' };
    },
    getAllScheduledNotificationsAsync: async () => [...pending.keys()].map(identifier => ({ identifier })),
    cancelScheduledNotificationAsync: async (identifier: string) => {
      if (options.cancelFails) throw new Error('os refused cancellation');
      pending.delete(identifier);
    },
    scheduleNotificationAsync: async (request: any) => {
      if (options.scheduleFailsFor?.includes(request.identifier)) throw new Error('os refused');
      pending.set(request.identifier, request);
      return request.identifier;
    },
  };
  return { N, pending, calls };
}

const NOW = new Date(2026, 9, 27, 9, 0, 0, 0);

function plan(id: string, overrides: Partial<PlannedRep> = {}): PlannedRep {
  return {
    id,
    dayKey: '2026-10-27',
    time: '14:00',
    goal: `Goal ${id}`,
    durationMinutes: 25,
    mode: 'Moderate',
    depth: 'Deep',
    reminderEnabled: true,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function completedSession(id: string, planId: string, dayKey: string): SessionData {
  const start = new Date(2026, 9, 27, 14, 5, 0, 0).getTime();
  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: start,
    endTime: start + 26 * 60_000,
    durationSeconds: 26 * 60,
    targetDurationMinutes: 25,
    goal: 'Done',
    outcome: 'completed',
    planReference: { kind: 'one-off', sourceId: planId, occurrenceDayKey: dayKey },
  };
}

test('one-off timed reminders become dated triggers only when enabled, timed, future, and not completed', () => {
  const { N } = fakeNotifications();
  const requests = buildPlanReminderRequests(N, {
    now: NOW,
    sessions: [completedSession('done-session', 'done', '2026-10-27')],
    plannedReps: [
      plan('due'),
      plan('off', { reminderEnabled: false }),
      plan('untimed', { time: undefined }),
      plan('passed', { time: '08:00' }),
      plan('done', { time: '15:00' }),
      plan('removed', { deletedAt: 5, updatedAt: 5 }),
    ],
  });
  assert.deepStrictEqual(requests.map(request => request.identifier), ['tempo-plan-due']);
  assert.strictEqual(requests[0].trigger.type, 'date');
  assert.strictEqual(requests[0].trigger.date.getTime(), new Date(2026, 9, 27, 14, 0, 0, 0).getTime());
  assert.strictEqual(requests[0].content.title, 'Goal due: 25-min Moderate rep');
});

test('a reminder exactly at now is not scheduled and no fire date exists without a time', () => {
  assert.strictEqual(getPlanReminderFireDate(plan('untimed', { time: undefined })), null);
  assert.strictEqual(getPlanReminderFireDate(plan('off', { reminderEnabled: false })), null);
  const atNow = buildPlanReminderRequests(fakeNotifications().N, {
    now: new Date(2026, 9, 27, 14, 0, 0, 0),
    sessions: [],
    plannedReps: [plan('exact')],
  });
  assert.deepStrictEqual(atNow, []);
});

test('plan reminder identifiers form their own family, separate from the daily and rep families', () => {
  const identifier = getPlanReminderIdentifier('abc');
  assert.strictEqual(identifier, 'tempo-plan-abc');
  assert.ok(identifier.startsWith(PLAN_REMINDER_PREFIX));
  assert.ok(!identifier.startsWith('tempo-rep-'));
  assert.ok(!identifier.startsWith('tempo-daily-'));
  assert.ok(!identifier.startsWith('tempo-trial-'));
});

test('reconcile cancels only the plan family, replaces stale plan requests, and never duplicates on repeat', async () => {
  const { N, pending } = fakeNotifications();
  pending.set('tempo-plan-old', { identifier: 'tempo-plan-old' });
  pending.set('tempo-rep-r-1', { identifier: 'tempo-rep-r-1' });
  pending.set('tempo-daily-morning-1', { identifier: 'tempo-daily-morning-1' });
  pending.set('idle-nudge', { identifier: 'idle-nudge' });
  pending.set('tempo-trial-reminder', { identifier: 'tempo-trial-reminder' });

  const input = { now: NOW, sessions: [], plannedReps: [plan('a')], enabled: true };
  const first = await reconcilePlanReminderFamilyWith(N, input);
  assert.deepStrictEqual(first, { cancelled: true, scheduled: 1, failed: 0, permissionDenied: false });
  assert.ok(!pending.has('tempo-plan-old'), 'stale plan request is cancelled');
  assert.ok(pending.has('tempo-plan-a'));
  for (const kept of ['tempo-rep-r-1', 'tempo-daily-morning-1', 'idle-nudge', 'tempo-trial-reminder']) {
    assert.ok(pending.has(kept), `${kept} is outside the plan family and stays`);
  }

  const second = await reconcilePlanReminderFamilyWith(N, input);
  assert.strictEqual(second.scheduled, 1);
  assert.strictEqual([...pending.keys()].filter(id => id.startsWith('tempo-plan-')).length, 1, 'a repeat run leaves exactly one plan request');
});

test('a failed plan cancellation schedules nothing and reports the failure instead of pretending success', async () => {
  const { N, pending } = fakeNotifications({ cancelFails: true });
  pending.set('tempo-plan-old', { identifier: 'tempo-plan-old' });
  const result = await reconcilePlanReminderFamilyWith(N, { now: NOW, sessions: [], plannedReps: [plan('a')], enabled: true });
  assert.strictEqual(result.cancelled, false);
  assert.strictEqual(result.scheduled, 0);
  assert.ok(pending.has('tempo-plan-old'), 'the prior request is still live and is not duplicated');
  assert.strictEqual(pending.has('tempo-plan-a'), false);
});

test('turning notifications off cancels the plan family and schedules nothing', async () => {
  const { N, pending } = fakeNotifications();
  pending.set('tempo-plan-old', { identifier: 'tempo-plan-old' });
  const result = await reconcilePlanReminderFamilyWith(N, { now: NOW, sessions: [], plannedReps: [plan('a')], enabled: false });
  assert.deepStrictEqual(result, { cancelled: true, scheduled: 0, failed: 0, permissionDenied: false });
  assert.strictEqual(pending.size, 0);
});

test('denied permission schedules nothing, reports it honestly, and never asks for permission itself', async () => {
  const { N, pending, calls } = fakeNotifications({ permission: 'denied' });
  const result = await reconcilePlanReminderFamilyWith(N, { now: NOW, sessions: [], plannedReps: [plan('a')], enabled: true });
  assert.deepStrictEqual(result, { cancelled: true, scheduled: 0, failed: 0, permissionDenied: true });
  assert.strictEqual(pending.size, 0);
  assert.strictEqual(calls.permissionRequests, 0);
});

test('a rejected schedule is counted while the other plan reminders still schedule', async () => {
  const { N, pending } = fakeNotifications({ scheduleFailsFor: ['tempo-plan-bad'] });
  const result = await reconcilePlanReminderFamilyWith(N, {
    now: NOW,
    sessions: [],
    plannedReps: [plan('bad'), plan('good')],
    enabled: true,
  });
  assert.deepStrictEqual(result, { cancelled: true, scheduled: 1, failed: 1, permissionDenied: false });
  assert.ok(pending.has('tempo-plan-good'));
  assert.ok(!pending.has('tempo-plan-bad'));
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(next => { resolve = next; });
  return { promise, resolve };
}

// TEM-274 cross-account defect: a pass superseded while it awaits the OS must not leave any of its
// plan requests scheduled, because the title names the previous account's plan.
test('an account switch during the permission await schedules no account A plan reminder', async () => {
  const { N, pending } = fakeNotifications();
  let owner = 'account-a';
  const permissionRequested = deferred<void>();
  const permission = deferred<{ status: string }>();
  const paused = {
    ...N,
    getPermissionsAsync: () => {
      permissionRequested.resolve();
      return permission.promise;
    },
  };
  const run = reconcilePlanReminderFamilyWith(paused, {
    now: NOW,
    sessions: [],
    plannedReps: [plan('a', { goal: 'private account A plan' })],
    enabled: true,
    isCurrent: () => owner === 'account-a',
  });
  await permissionRequested.promise;
  owner = 'account-b';
  permission.resolve({ status: 'granted' });
  await run;
  assert.deepStrictEqual([...pending.keys()].filter(id => id.startsWith(PLAN_REMINDER_PREFIX)), []);
});

test('an account switch during a schedule await withdraws the request that just resolved and starts no more', async () => {
  const { N, pending } = fakeNotifications();
  let owner = 'account-a';
  const firstStarted = deferred<void>();
  const firstReleased = deferred<void>();
  let scheduleCalls = 0;
  const paused = {
    ...N,
    scheduleNotificationAsync: async (request: any) => {
      scheduleCalls += 1;
      if (scheduleCalls === 1) {
        firstStarted.resolve();
        await firstReleased.promise;
      }
      return N.scheduleNotificationAsync(request);
    },
  };
  const run = reconcilePlanReminderFamilyWith(paused, {
    now: NOW,
    sessions: [],
    plannedReps: [plan('a', { goal: 'private account A plan' }), plan('b')],
    enabled: true,
    isCurrent: () => owner === 'account-a',
  });
  await firstStarted.promise;
  owner = 'account-b';
  firstReleased.resolve();
  const result = await run;
  assert.strictEqual(scheduleCalls, 1, 'the second request never starts once the pass is superseded');
  assert.deepStrictEqual([...pending.keys()].filter(id => id.startsWith(PLAN_REMINDER_PREFIX)), []);
  assert.deepStrictEqual(result, { cancelled: true, scheduled: 0, failed: 0, permissionDenied: false });
});

test('a withdrawal the OS refuses after a switch is reported as not cancelled, not hidden', async () => {
  const { N, pending } = fakeNotifications();
  let owner = 'account-a';
  let refuseCancellation = false;
  const firstStarted = deferred<void>();
  const firstReleased = deferred<void>();
  let scheduleCalls = 0;
  const paused = {
    ...N,
    cancelScheduledNotificationAsync: async (identifier: string) => {
      if (refuseCancellation) throw new Error('os refused cancellation');
      return N.cancelScheduledNotificationAsync(identifier);
    },
    scheduleNotificationAsync: async (request: any) => {
      scheduleCalls += 1;
      if (scheduleCalls === 1) {
        firstStarted.resolve();
        await firstReleased.promise;
      }
      return N.scheduleNotificationAsync(request);
    },
  };
  const run = reconcilePlanReminderFamilyWith(paused, {
    now: NOW,
    sessions: [],
    plannedReps: [plan('a', { goal: 'private account A plan' })],
    enabled: true,
    isCurrent: () => owner === 'account-a',
  });
  await firstStarted.promise;
  owner = 'account-b';
  refuseCancellation = true;
  firstReleased.resolve();
  const result = await run;
  assert.strictEqual(result.cancelled, false, 'a stale request the OS kept must not be reported as cleared');
  assert.ok(pending.has('tempo-plan-a'), 'the kept request is still live, so the caller can retry');
});
