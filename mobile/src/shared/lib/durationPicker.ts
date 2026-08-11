export const MIN_DURATION_MINUTES = 5;
export const MAX_DURATION_MINUTES = 180;
export const DURATION_MINUTE_STEP = 5;

export interface DurationPickerDraft {
  originalMinutes: number;
  hours: number;
  minutes: number;
}

export function snapDurationMinutes(minutes: number): number {
  const finiteMinutes = Number.isFinite(minutes) ? minutes : MIN_DURATION_MINUTES;
  const snapped = Math.round(finiteMinutes / DURATION_MINUTE_STEP) * DURATION_MINUTE_STEP;
  return Math.min(MAX_DURATION_MINUTES, Math.max(MIN_DURATION_MINUTES, snapped));
}

export function splitDurationMinutes(minutes: number): { hours: number; minutes: number } {
  const normalized = snapDurationMinutes(minutes);
  return { hours: Math.floor(normalized / 60), minutes: normalized % 60 };
}

export function getDurationMinuteOptions(hours: number): number[] {
  if (hours >= 3) return [0];
  const firstMinute = hours <= 0 ? MIN_DURATION_MINUTES : 0;
  return Array.from(
    { length: (55 - firstMinute) / DURATION_MINUTE_STEP + 1 },
    (_, index) => firstMinute + index * DURATION_MINUTE_STEP,
  );
}

export function openDurationPicker(initialMinutes: number): DurationPickerDraft {
  return { originalMinutes: initialMinutes, ...splitDurationMinutes(initialMinutes) };
}

export function setDurationPickerHours(draft: DurationPickerDraft, hours: number): DurationPickerDraft {
  const nextHours = Math.min(3, Math.max(0, Math.round(hours)));
  const minuteOptions = getDurationMinuteOptions(nextHours);
  const nextMinutes = minuteOptions.includes(draft.minutes) ? draft.minutes : minuteOptions[0];
  return { ...draft, hours: nextHours, minutes: nextMinutes };
}

export function setDurationPickerMinutes(draft: DurationPickerDraft, minutes: number): DurationPickerDraft {
  if (!getDurationMinuteOptions(draft.hours).includes(minutes)) return draft;
  return { ...draft, minutes };
}

export function confirmDurationPicker(draft: DurationPickerDraft): number {
  return snapDurationMinutes(draft.hours * 60 + draft.minutes);
}

export function cancelDurationPicker(draft: DurationPickerDraft): number {
  return draft.originalMinutes;
}
