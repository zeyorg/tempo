import { ScheduledRep } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const Module = require('module');
const load = Module._load;
const scheduledRequests: any[] = [];
let scheduled = new Set<string>();
let nextId = 0;
// Lets tests simulate a cancellation failure (F-011/F-145) without touching
// the "happy path" mock every other test in this file relies on.
let cancelShouldFail = false;
const Notifications = {
  SchedulableTriggerInputTypes: {
    DAILY: 'daily',
    WEEKLY: 'weekly',
    TIME_INTERVAL: 'timeInterval',
  },
  setNotificationHandler: () => {},
  getAllScheduledNotificationsAsync: async () => [...scheduled].map(identifier => ({ identifier })),
  cancelScheduledNotificationAsync: async (identifier: string) => {
    if (cancelShouldFail) throw new Error('simulated OS cancellation failure');
    scheduled.delete(identifier);
  },
  cancelAllScheduledNotificationsAsync: async () => { scheduled.clear(); },
  scheduleNotificationAsync: async (request: any) => {
    scheduledRequests.push(request);
    const identifier = request.identifier || `generated-${++nextId}`;
    scheduled.add(identifier);
    return identifier;
  },
};

Module._load = function notificationLoad(request: string, parent: unknown, isMain: boolean) {
  if (request === 'expo-notifications') return Notifications;
  return load.call(this, request, parent, isMain);
};

const {
  cancelAllReminders,
  replaceIdleWrapUpNudge,
  scheduleIdleWrapUpNudgeAt,
  getScheduledRepNotificationContent,
  reconcileReminders,
  scheduleDailyReminders,
  scheduleRepReminders,
} = require('../src/shared/lib/notifications');
const { resolveLeaveMirrorCorrection } = require('../src/shared/lib/sessionHelpers');

function rep(overrides: Partial<ScheduledRep> = {}): ScheduledRep {
  return {
    id: 'rep-1',
    hour: 9,
    minute: 0,
    daysOfWeek: [1],
    durationMinutes: 45,
    enabled: true,
    ...overrides,
  };
}

test('scheduled rep notification names duration, mode, and category', () => {
  const content = getScheduledRepNotificationContent(rep({
    label: 'Write launch notes',
    mode: 'Intense',
    depth: 'Deep',
    category: 'Work',
  }));

  assert.strictEqual(content.title, 'Write launch notes: 45-min Deep Work rep');
  assert.match(content.body, /45-min Deep Work rep/);
});

test('legacy scheduled reps still get specific notification copy', () => {
  const content = getScheduledRepNotificationContent(rep({ durationMinutes: 25 }));

  assert.strictEqual(content.title, '25-min Moderate rep');
  assert.match(content.body, /25-min Moderate rep/);
});

test('daily reminders use SDK trigger types and preserve other notification families', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-old', 'tempo-rep-existing', 'idle-nudge', 'tempo-other-family']);

  await scheduleDailyReminders(45);

  // Unset training days = every day: 3 nudges x 7 weekdays + the weekly recap.
  // All weekly triggers now — a blanket DAILY trigger also fired on rest days.
  assert.strictEqual(scheduledRequests.length, 22);
  assert.ok(scheduledRequests.every(request => request.trigger.type === 'weekly'));
  assert.ok(!scheduled.has('tempo-daily-old'));
  assert.ok(scheduled.has('tempo-rep-existing'));
  assert.ok(scheduled.has('idle-nudge'));
  assert.ok(scheduled.has('tempo-other-family'));
});

test('rep reminder rebuild cancels only Tempo daily and rep families', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-old', 'tempo-rep-old', 'idle-nudge', 'tempo-other-family']);

  await scheduleRepReminders([rep({ id: 'new-rep', daysOfWeek: [1, 3] })], 45);

  // 22 daily-family requests (3 nudges x 7 days + weekly recap) + 2 rep reminders.
  assert.strictEqual(scheduledRequests.length, 24);
  assert.ok(scheduledRequests.every(request => request.trigger.type === 'weekly'));
  assert.ok(!scheduled.has('tempo-daily-old'));
  assert.ok(!scheduled.has('tempo-rep-old'));
  assert.ok(scheduled.has('idle-nudge'));
  assert.ok(scheduled.has('tempo-other-family'));
});

test('daily nudges are scheduled only on the selected training days', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();

  // Monday, Wednesday, Friday (0=Sunday..6=Saturday).
  await scheduleDailyReminders(45, [1, 3, 5]);

  const nudges = scheduledRequests.filter(r => r.identifier !== 'tempo-daily-weekly');
  assert.strictEqual(nudges.length, 9); // 3 nudges x 3 days
  // expo weekdays are 1=Sunday..7=Saturday, so Mon/Wed/Fri are 2/4/6.
  assert.deepStrictEqual([...new Set(nudges.map(r => r.trigger.weekday))].sort(), [2, 4, 6]);
  assert.deepStrictEqual([...new Set(nudges.map(r => r.trigger.hour))].sort((a, b) => a - b), [9, 15, 21]);
  // Rest days get nothing.
  assert.ok(!nudges.some(r => [1, 3, 5, 7].includes(r.trigger.weekday)));
});

test('changing training days cancels the obsolete daily requests and creates the new set', async () => {
  scheduled = new Set();
  await scheduleDailyReminders(45, [1, 3, 5]);
  const afterFirst = [...scheduled];
  assert.ok(afterFirst.some(id => id === 'tempo-daily-morning-3'));

  scheduledRequests.length = 0;
  await scheduleDailyReminders(45, [2]); // switch to Tuesday only

  assert.ok(!scheduled.has('tempo-daily-morning-3'), 'obsolete Wednesday request should be cancelled');
  assert.ok(scheduled.has('tempo-daily-morning-2'), 'new Tuesday request should exist');
  assert.strictEqual(scheduledRequests.filter(r => r.identifier !== 'tempo-daily-weekly').length, 3);
});

test('empty or unset training days fall back to every day', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  await scheduleDailyReminders(45, []);
  const nudges = scheduledRequests.filter(r => r.identifier !== 'tempo-daily-weekly');
  assert.strictEqual(nudges.length, 21);
  assert.strictEqual(new Set(nudges.map(r => r.trigger.weekday)).size, 7);
});

test('timer Log it replaces the old idle nudge once, and clears it instead of scheduling in the past', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  cancelShouldFail = false;

  let id = await replaceIdleWrapUpNudge(null, 240);
  assert.ok(id);
  assert.strictEqual(scheduled.size, 1);

  const correction = resolveLeaveMirrorCorrection({
    leaveStartMs: 1_700_000_000_000,
    awaySeconds: 120,
    elapsedAtReturn: 1560,
    deductionSeconds: 120,
    consumed: false,
  }, 1860);
  assert.ok(correction);
  id = await replaceIdleWrapUpNudge(id, 1800 - correction.elapsedSeconds);
  assert.strictEqual(scheduled.size, 1, 'the previous request is cancelled before one corrected request is scheduled');
  assert.strictEqual(scheduledRequests.at(-1).trigger.seconds, 60);

  id = await replaceIdleWrapUpNudge(id, 30);
  assert.strictEqual(scheduled.size, 1, 'a repeated correction still leaves exactly one request');
  assert.strictEqual(scheduledRequests.at(-1).trigger.seconds, 30);

  id = await replaceIdleWrapUpNudge(id, 1800 - 1900);
  assert.strictEqual(id, null, 'a corrected time past the threshold leaves no replacement');
  assert.strictEqual(scheduled.size, 0);
  assert.strictEqual(scheduledRequests.length, 3);
});

test('a failed old-nudge cancellation does not create a duplicate replacement', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  cancelShouldFail = false;
  const id = await replaceIdleWrapUpNudge(null, 60);
  assert.ok(id);

  cancelShouldFail = true;
  try {
    assert.strictEqual(await replaceIdleWrapUpNudge(id, 30), id);
    assert.strictEqual(scheduled.size, 1);
    assert.strictEqual(scheduledRequests.length, 1);
  } finally {
    cancelShouldFail = false;
  }
});

test('absolute idle-nudge deadlines are rechecked after notification loading', async () => {
  const originalNow = Date.now;
  const start = 1_700_000_000_000;
  scheduledRequests.length = 0;
  scheduled = new Set();
  try {
    Date.now = () => start;
    const pastDeadline = scheduleIdleWrapUpNudgeAt(start + 1_000);
    Date.now = () => start + 2_000;
    assert.strictEqual(await pastDeadline, null, 'loading delay must not create a request for an expired deadline');
    assert.strictEqual(scheduledRequests.length, 0);

    Date.now = () => start;
    const id = await scheduleIdleWrapUpNudgeAt(start + 5_000);
    assert.ok(id);
    assert.strictEqual(scheduledRequests.at(-1).trigger.seconds, 5);
  } finally {
    Date.now = originalNow;
  }
});

test('rebuilding daily nudges leaves scheduled-rep reminders intact', async () => {
  scheduled = new Set();
  await scheduleRepReminders([rep({ id: 'keep-me', daysOfWeek: [1] })], 45, [1, 3]);
  assert.ok(scheduled.has('tempo-rep-keep-me-1'));

  // A daily-only rebuild must not touch the rep family.
  await scheduleDailyReminders(45, [5]);
  assert.ok(scheduled.has('tempo-rep-keep-me-1'), 'scheduled-rep reminder should survive a daily rebuild');
});

test('F-005: the weekly recap fires on Monday, not Sunday', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  await scheduleDailyReminders(45);
  const weekly = scheduledRequests.find(r => r.identifier === 'tempo-daily-weekly');
  assert.ok(weekly, 'expected a weekly recap request');
  // expo weekdays are 1=Sunday..7=Saturday, so Monday is 2.
  assert.strictEqual(weekly.trigger.weekday, 2);
});

test('F-111: the weekly recap uses truthful, generic copy instead of promising an unbuilt personalized summary', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  await scheduleDailyReminders(45);
  const weekly = scheduledRequests.find(r => r.identifier === 'tempo-daily-weekly');
  assert.ok(weekly);
  assert.strictEqual(weekly.content.title, 'Weekly check-in');
  assert.doesNotMatch(weekly.content.body, /strongest skill/i);
});

// F-011/F-145: cancelAllReminders must report real success/failure instead of
// always resolving, so callers can tell a genuine OS failure apart from an
// empty schedule.
test('F-145: cancelAllReminders reports true when every matching request is actually cancelled', async () => {
  cancelShouldFail = false;
  scheduled = new Set(['tempo-daily-old', 'tempo-rep-old', 'idle-nudge']);
  const result = await cancelAllReminders();
  assert.strictEqual(result, true);
  assert.ok(!scheduled.has('tempo-daily-old'));
  assert.ok(!scheduled.has('tempo-rep-old'));
  assert.ok(scheduled.has('idle-nudge'), 'a non-Tempo-prefixed request is untouched');
});

test('F-145: cancelAllReminders reports false when the OS rejects a cancellation, and does not silently pretend to have cleared it', async () => {
  cancelShouldFail = true;
  scheduled = new Set(['tempo-daily-old', 'tempo-rep-old']);
  try {
    const result = await cancelAllReminders();
    assert.strictEqual(result, false);
  } finally {
    cancelShouldFail = false;
  }
});

// F-011: reconcileReminders must not schedule a replacement set of reminders
// until cancellation of the prior set is CONFIRMED successful -- otherwise a
// switched-away or deleted account's reminders could end up interleaved with
// the new account's.
test('F-011: reconcileReminders does not schedule when cancellation fails, and reports failure', async () => {
  cancelShouldFail = true;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-old']);
  try {
    const succeeded = await reconcileReminders(
      { notificationsEnabled: true, scheduledReps: [rep({ id: 'new-account-rep' })] },
      45,
    );
    assert.strictEqual(succeeded, false);
    assert.strictEqual(scheduledRequests.length, 0, 'must not schedule the new account\'s reminders while the old ones are still stuck');
  } finally {
    cancelShouldFail = false;
  }
});

test('F-011: reconcileReminders schedules the new preferences once cancellation is confirmed successful', async () => {
  cancelShouldFail = false;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-old', 'tempo-rep-old']);
  const succeeded = await reconcileReminders(
    { notificationsEnabled: true, scheduledReps: [rep({ id: 'new-account-rep', daysOfWeek: [3] })] },
    45,
  );
  assert.strictEqual(succeeded, true);
  assert.ok(!scheduled.has('tempo-daily-old'), 'the old account\'s reminders are gone');
  assert.ok(scheduled.has('tempo-rep-new-account-rep-3'), 'the new account\'s reminder was scheduled');
});

test('F-011: reconcileReminders skips scheduling (but still confirms cancellation) when the new preferences have notifications off', async () => {
  cancelShouldFail = false;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-old']);
  const succeeded = await reconcileReminders({ notificationsEnabled: false }, undefined);
  assert.strictEqual(succeeded, true);
  assert.strictEqual(scheduledRequests.length, 0);
});

// F-011/F-145: a failed account-switch cancellation followed shortly after by
// a completely different caller (first-rep opt-in, or the notification
// primer's Enable button) must not let that second caller schedule anything
// while the prior account's reminders are still confirmed-uncancelled --
// every caller independently re-attempts and re-confirms cancellation through
// the same gate, rather than any of them assuming an earlier attempt's
// success. Only once the OS genuinely allows cancellation to succeed does a
// later attempt schedule.
test('F-011/F-145: an account-switch cancellation failure blocks scheduling for a later, unrelated caller until cancellation genuinely succeeds', async () => {
  const newAccountPrefs = { notificationsEnabled: true, scheduledReps: [rep({ id: 'race-rep', daysOfWeek: [4] })] };

  // Attempt 1: account switch. The OS is still holding the prior account's
  // reminders and refuses to cancel them.
  cancelShouldFail = true;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-prior-account']);
  const accountSwitchSucceeded = await reconcileReminders(newAccountPrefs, 45);
  assert.strictEqual(accountSwitchSucceeded, false);
  assert.strictEqual(scheduledRequests.length, 0, 'the new account\'s reminders must not be scheduled yet');
  assert.ok(scheduled.has('tempo-daily-prior-account'), 'the prior account\'s reminder is still live');

  // Attempt 2: shortly after, an unrelated caller (first-rep opt-in / the
  // notification primer's Enable button) fires against the SAME still-broken
  // OS state. It must independently re-confirm cancellation, not assume
  // attempt 1 already handled it -- so it must also refuse to schedule.
  const firstRepOptInSucceeded = await reconcileReminders(newAccountPrefs, 45);
  assert.strictEqual(firstRepOptInSucceeded, false);
  assert.strictEqual(scheduledRequests.length, 0, 'the second, unrelated caller must not schedule either while cancellation is still unconfirmed');
  assert.ok(scheduled.has('tempo-daily-prior-account'), 'the prior account\'s reminder is still live after the second failed attempt');

  // The OS recovers. The next attempt (whichever caller retries next) finally
  // confirms cancellation and is the first one allowed to schedule.
  cancelShouldFail = false;
  const retrySucceeded = await reconcileReminders(newAccountPrefs, 45);
  assert.strictEqual(retrySucceeded, true);
  assert.ok(!scheduled.has('tempo-daily-prior-account'), 'the prior account\'s reminder is finally gone');
  assert.ok(scheduled.has('tempo-rep-race-rep-4'), 'the new account\'s reminder is now scheduled, only after confirmed cancellation');
});
