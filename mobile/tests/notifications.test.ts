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

  assert.deepStrictEqual(scheduledRequests.map(request => request.trigger.type), [
    'daily',
    'daily',
    'daily',
    'weekly',
  ]);
  assert.ok(!scheduled.has('tempo-daily-old'));
  assert.ok(scheduled.has('tempo-rep-existing'));
  assert.ok(scheduled.has('idle-nudge'));
  assert.ok(scheduled.has('tempo-other-family'));
});

test('rep reminder rebuild cancels only Tempo daily and rep families', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-old', 'tempo-rep-old', 'idle-nudge', 'tempo-other-family']);

  await scheduleRepReminders([rep({ id: 'new-rep', daysOfWeek: [1, 3] })], 45);

  assert.deepStrictEqual(scheduledRequests.map(request => request.trigger.type), [
    'daily',
    'daily',
    'daily',
    'weekly',
    'weekly',
    'weekly',
  ]);
  assert.ok(!scheduled.has('tempo-daily-old'));
  assert.ok(!scheduled.has('tempo-rep-old'));
  assert.ok(scheduled.has('idle-nudge'));
  assert.ok(scheduled.has('tempo-other-family'));
});
