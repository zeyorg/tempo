import { createCalendarSelectionStore } from '../src/shared/lib/calendarSelectionStore';
import assert from 'assert';

declare const test: (name: string, fn: () => void) => void;

test('calendar selection stays isolated and repeated external day selections win', () => {
  const store = createCalendarSelectionStore('2026-10-28');
  let notifications = 0;
  const unsubscribe = store.subscribe(() => { notifications++; });
  store.set({ selectedDayKey: '2026-10-20', scope: 'week' });
  assert.deepStrictEqual(store.getSnapshot(), { selectedDayKey: '2026-10-20', scope: 'week' });
  store.set({ selectedDayKey: '2026-10-28', scope: 'day' });
  store.set({ selectedDayKey: '2026-10-20', scope: 'week' });
  store.set({ selectedDayKey: '2026-10-28', scope: 'day' });
  assert.deepStrictEqual(store.getSnapshot(), { selectedDayKey: '2026-10-28', scope: 'day' });
  assert.equal(notifications, 4);
  unsubscribe();
  store.set({ selectedDayKey: '2026-10-29', scope: 'day' });
  assert.equal(notifications, 4);
});
