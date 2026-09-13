import { ScheduledRep } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const Module = require('module');
const load = Module._load;
const scheduledRequests: any[] = [];
let scheduled = new Set<string>();
let nextId = 0;
const Notifications = {
  SchedulableTriggerInputTypes: {
    DAILY: 'daily',
    WEEKLY: 'weekly',
    TIME_INTERVAL: 'timeInterval',
  },
  setNotificationHandler: () => {},
  getAllScheduledNotificationsAsync: async () => [...scheduled].map(identifier => ({ identifier })),
  cancelScheduledNotificationAsync: async (identifier: string) => { scheduled.delete(identifier); },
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
  getScheduledRepNotificationContent,
  scheduleDailyReminders,
  scheduleRepReminders,
} = require('../src/shared/lib/notifications');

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
