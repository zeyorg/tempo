import type { RepsCalendarState } from './repsCalendar';

export function createCalendarSelectionStore(dayKey: string) {
  let selection: RepsCalendarState = { selectedDayKey: dayKey, scope: 'day' };
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => selection,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set: (next: RepsCalendarState) => {
      if (next.selectedDayKey === selection.selectedDayKey && next.scope === selection.scope) return;
      selection = next;
      listeners.forEach(listener => listener());
    },
  };
}

export type CalendarSelectionStore = ReturnType<typeof createCalendarSelectionStore>;
