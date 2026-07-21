/**
 * Pure input parsing + sheet state for `TextInputSheet`.
 *
 * Kept in a plain `.ts` file (no React / react-native imports) so the Node test
 * runner can exercise the real submit / validation / cancel logic that the
 * component ships, on every platform branch.
 */

export type SheetInputResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export interface TextInputSheetConfig<T> {
  title: string;
  description?: string;
  placeholder?: string;
  keyboardType: 'numeric' | 'default';
  confirmLabel: string;
  cancelLabel: string;
  multiline?: boolean;
  /** Parses raw text into the applied value, or rejects it with a message. */
  parse: (raw: string) => SheetInputResult<T>;
}

export const DURATION_MIN_MINUTES = 1;
export const DURATION_MAX_MINUTES = 180;

/** Minutes, 1-180 — the limit every custom-duration prompt used before. */
export function parseDurationMinutes(raw: string): SheetInputResult<number> {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: 'Enter a number of minutes.' };
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return { ok: false, error: 'Enter a number of minutes.' };
  const minutes = Math.round(parsed);
  if (minutes < DURATION_MIN_MINUTES || minutes > DURATION_MAX_MINUTES) {
    return {
      ok: false,
      error: `Pick between ${DURATION_MIN_MINUTES} and ${DURATION_MAX_MINUTES} minutes.`,
    };
  }
  return { ok: true, value: minutes };
}

export function parseParkedThought(raw: string): SheetInputResult<string> {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: 'Write the thought down first.' };
  return { ok: true, value: trimmed };
}

export const CUSTOM_DURATION_INPUT: TextInputSheetConfig<number> = {
  title: 'Custom duration',
  description: `Minutes (${DURATION_MIN_MINUTES}–${DURATION_MAX_MINUTES})`,
  placeholder: '45',
  keyboardType: 'numeric',
  confirmLabel: 'Use',
  cancelLabel: 'Cancel',
  parse: parseDurationMinutes,
};

export const CUSTOM_RESET_DURATION_INPUT: TextInputSheetConfig<number> = {
  ...CUSTOM_DURATION_INPUT,
  title: 'Custom reset length',
};

export const PARK_THOUGHT_INPUT: TextInputSheetConfig<string> = {
  title: 'Park a thought',
  description: 'Come back to it after the rep.',
  placeholder: 'What just pulled at you?',
  keyboardType: 'default',
  confirmLabel: 'Park',
  cancelLabel: 'Cancel',
  multiline: true,
  parse: parseParkedThought,
};

export interface TextInputSheetState {
  value: string;
  error: string | null;
}

export function openTextInputSheet(initialValue = ''): TextInputSheetState {
  return { value: initialValue, error: null };
}

export function changeTextInputSheet(
  state: TextInputSheetState,
  value: string,
): TextInputSheetState {
  return { value, error: null };
}

export interface TextInputSheetSubmit {
  /** True when the value was applied and the sheet should close. */
  accepted: boolean;
  state: TextInputSheetState;
}

/**
 * Applies the value when it parses. Rejected input leaves the sheet open with an
 * error and never calls `apply`, so saved data is untouched.
 */
export function submitTextInputSheet<T>(
  state: TextInputSheetState,
  config: TextInputSheetConfig<T>,
  apply: (value: T) => void,
): TextInputSheetSubmit {
  const result = config.parse(state.value);
  if (!result.ok) {
    return { accepted: false, state: { value: state.value, error: result.error } };
  }
  apply(result.value);
  return { accepted: true, state: openTextInputSheet() };
}
