export const MIN_DURATION_MINUTES = 5;
export const MAX_DURATION_MINUTES = 180;
export const DURATION_MINUTE_STEP = 5;

export interface DurationPickerDraft {
  originalMinutes: number;
  hours: number;
  minutes: number;
  hasChanged: boolean;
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
  return { originalMinutes: initialMinutes, hasChanged: false, ...splitDurationMinutes(initialMinutes) };
}

export function setDurationPickerHours(draft: DurationPickerDraft, hours: number): DurationPickerDraft {
  const nextHours = Math.min(3, Math.max(0, Math.round(hours)));
  const minuteOptions = getDurationMinuteOptions(nextHours);
  const nextMinutes = minuteOptions.includes(draft.minutes) ? draft.minutes : minuteOptions[0];
  if (nextHours === draft.hours && nextMinutes === draft.minutes) return draft;
  return { ...draft, hours: nextHours, minutes: nextMinutes, hasChanged: true };
}

export function setDurationPickerMinutes(draft: DurationPickerDraft, minutes: number): DurationPickerDraft {
  if (!getDurationMinuteOptions(draft.hours).includes(minutes)) return draft;
  if (minutes === draft.minutes) return draft;
  return { ...draft, minutes, hasChanged: true };
}

export function confirmDurationPicker(draft: DurationPickerDraft): number {
  // Older saved durations may be any whole minute from 1 through 180. Keep
  // those values when the user only opens the picker and taps Done; once a
  // wheel changes, the new five-minute-step value is intentional.
  if (
    !draft.hasChanged
    && Number.isInteger(draft.originalMinutes)
    && draft.originalMinutes >= 1
    && draft.originalMinutes <= MAX_DURATION_MINUTES
  ) {
    return draft.originalMinutes;
  }
  return snapDurationMinutes(draft.hours * 60 + draft.minutes);
}

export function cancelDurationPicker(draft: DurationPickerDraft): number {
  return draft.originalMinutes;
}
