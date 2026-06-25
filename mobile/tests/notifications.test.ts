import { getScheduledRepNotificationContent } from '../src/shared/lib/notifications';
import { ScheduledRep } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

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
