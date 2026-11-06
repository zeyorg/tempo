import { createInteractionTiming, createPendingInteraction } from '../src/shared/lib/interactionTiming';
import { createCalendarSelectionStore } from '../src/shared/lib/calendarSelectionStore';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('interaction timing measures one event to commit with a fixed label', () => {
  let now = 10;
  const records: unknown[] = [];
  const timing = createInteractionTiming({ dev: true, optIn: true, now: () => now, report: record => records.push(record) });
  const token = timing.start('calendar-day');
  now = 22.5;
  timing.commit(token);
  timing.commit(token);
  assert.deepStrictEqual(records, [{ interaction: 'calendar-day', interval: 'js-event-to-react-commit', durationMs: 12.5 }]);
});

test('timing is disabled without both development and explicit opt-in', () => {
  for (const [dev, optIn] of [[false, true], [true, false], [false, false]]) {
    let calls = 0;
    const timing = createInteractionTiming({ dev, optIn, now: () => { calls++; return 1; }, report: () => { calls++; } });
    timing.commit(timing.start('tab'));
    assert.strictEqual(calls, 0);
  }
});

test('only fixed labels are reported and cancelled or unknown tokens do not report', () => {
  const records: unknown[] = [];
  const timing = createInteractionTiming({ dev: true, optIn: true, now: () => 10, report: record => records.push(record) });
  assert.strictEqual(timing.start('2026-10-28' as 'tab'), undefined);
  const cancelled = timing.start('settings');
  timing.cancel(cancelled);
  timing.commit(cancelled);
  timing.commit({});
  timing.commit(timing.start('plan-rep'));
  assert.deepStrictEqual(records, [{ interaction: 'plan-rep', interval: 'js-event-to-react-commit', durationMs: 0 }]);
});

test('invalid or backwards clocks cannot produce timing records', () => {
  let now = NaN;
  const records: unknown[] = [];
  const timing = createInteractionTiming({ dev: true, optIn: true, now: () => now, report: record => records.push(record) });
  assert.strictEqual(timing.start('tab'), undefined);
  now = 10;
  const token = timing.start('tab');
  now = 9;
  timing.commit(token);
  timing.commit(token);
  assert.deepStrictEqual(records, []);
});


test('pending transitions only report the exact latest committed target', () => {
  const records: unknown[] = [];
  const timing = createInteractionTiming({ dev: true, optIn: true, now: () => 1, report: record => records.push(record) });
  const pending = createPendingInteraction(timing);
  const first = {};
  const second = {};
  pending.start('calendar-day', first);
  pending.start('calendar-day', second);
  pending.commit(first);
  assert.strictEqual(records.length, 0);
  pending.commit(second);
  assert.strictEqual(records.length, 1);
  pending.start('tab', first);
  pending.cancel();
  pending.commit(first);
  assert.strictEqual(records.length, 1);
});


test('calendar store supersession and unmount cannot report an abandoned selection', () => {
  const records: unknown[] = [];
  const timing = createInteractionTiming({ dev: true, optIn: true, now: () => 1, report: record => records.push(record) });
  const store = createCalendarSelectionStore('a');
  const pending = createPendingInteraction<ReturnType<typeof store.getSnapshot>>(timing);
  const unsubscribe = store.subscribe(() => pending.observe(store.getSnapshot()));
  const first = { selectedDayKey: 'b', scope: 'day' as const };
  pending.start('calendar-day', first);
  store.set(first);
  store.set({ selectedDayKey: 'c', scope: 'day' });
  pending.commit(first);
  assert.strictEqual(records.length, 0);
  const last = { selectedDayKey: 'd', scope: 'day' as const };
  pending.start('calendar-day', last);
  store.set(last);
  pending.commit(store.getSnapshot());
  assert.strictEqual(records.length, 1);
  pending.start('calendar-day', first);
  unsubscribe();
  pending.cancel();
  pending.commit(first);
  assert.strictEqual(records.length, 1);
});
