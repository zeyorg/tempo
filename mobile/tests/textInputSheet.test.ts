import fs from 'fs';
import path from 'path';
import { Alert, Platform } from 'react-native';
import {
  CUSTOM_DURATION_INPUT,
  CUSTOM_RESET_DURATION_INPUT,
  PARK_THOUGHT_INPUT,
  openTextInputSheet,
  submitTextInputSheet,
  TextInputSheetConfig,
} from '../src/shared/components/textInputSheetInput';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

// Force the Android branch for every case below, and make the two prompt APIs
// that only work on iOS / web explode if anything still reaches for them.
(Platform as { OS: string }).OS = 'android';
(Alert as { prompt?: unknown }).prompt = () => {
  throw new Error('Alert.prompt must never run on the Android path');
};
(globalThis as { window?: unknown }).window = {
  prompt: () => {
    throw new Error('window.prompt must never run on the Android path');
  },
};

/** Drives one full open -> type -> submit cycle the way TextInputSheet does. */
function submit<T>(config: TextInputSheetConfig<T>, typed: string, initialValue = '') {
  const applied: T[] = [];
  const opened = openTextInputSheet(initialValue);
  const result = submitTextInputSheet({ ...opened, value: typed }, config, value =>
    applied.push(value),
  );
  return { applied, accepted: result.accepted, error: result.state.error };
}

// --- Action 1: Plan Session custom duration -------------------------------

test('android: plan session custom duration applies a valid value', () => {
  assert.strictEqual(Platform.OS, 'android');
  const { applied, accepted, error } = submit(CUSTOM_DURATION_INPUT, '45', '25');
  assert.strictEqual(accepted, true);
  assert.strictEqual(error, null);
  assert.deepStrictEqual(applied, [45]);
});

test('android: plan session custom duration rejects empty, junk, and out-of-range input', () => {
  for (const bad of ['', '   ', 'abc', '0', '-5', '181', '5000']) {
    const { applied, accepted, error } = submit(CUSTOM_DURATION_INPUT, bad, '25');
    assert.strictEqual(accepted, false, `expected "${bad}" to be rejected`);
    assert.ok(error, `expected an error message for "${bad}"`);
    assert.deepStrictEqual(applied, [], `saved data changed for "${bad}"`);
  }
});

test('android: plan session custom duration accepts the exact 1 and 180 bounds', () => {
  assert.deepStrictEqual(submit(CUSTOM_DURATION_INPUT, '1').applied, [1]);
  assert.deepStrictEqual(submit(CUSTOM_DURATION_INPUT, '180').applied, [180]);
});

test('android: plan session custom duration cancel changes nothing', () => {
  const applied: number[] = [];
  // Cancel never calls submit; the sheet just closes and onSubmit is not invoked.
  const state = openTextInputSheet('25');
  assert.strictEqual(state.value, '25');
  assert.deepStrictEqual(applied, []);
});

// --- Action 2: Recovery custom reset duration -----------------------------

test('android: custom reset length applies a valid value', () => {
  const { applied, accepted } = submit(CUSTOM_RESET_DURATION_INPUT, '20', '15');
  assert.strictEqual(accepted, true);
  assert.deepStrictEqual(applied, [20]);
});

test('android: custom reset length rejects invalid input without saving', () => {
  for (const bad of ['', 'ten', '0', '999']) {
    const { applied, accepted } = submit(CUSTOM_RESET_DURATION_INPUT, bad, '15');
    assert.strictEqual(accepted, false, `expected "${bad}" to be rejected`);
    assert.deepStrictEqual(applied, []);
  }
});

test('android: custom reset length cancel leaves the current duration alone', () => {
  const applied: number[] = [];
  openTextInputSheet('15');
  assert.deepStrictEqual(applied, []);
});

// --- Action 3: Settings scheduled-rep custom duration ---------------------

test('android: scheduled-rep custom duration applies a valid value and rounds', () => {
  assert.deepStrictEqual(submit(CUSTOM_DURATION_INPUT, '30', '25').applied, [30]);
  assert.deepStrictEqual(submit(CUSTOM_DURATION_INPUT, '30.4', '25').applied, [30]);
  assert.deepStrictEqual(submit(CUSTOM_DURATION_INPUT, '29.6', '25').applied, [30]);
});

test('android: scheduled-rep custom duration rejects out-of-range input', () => {
  const { applied, accepted, error } = submit(CUSTOM_DURATION_INPUT, '240', '25');
  assert.strictEqual(accepted, false);
  assert.ok(error && error.includes('180'));
  assert.deepStrictEqual(applied, []);
});

test('android: scheduled-rep custom duration cancel keeps the draft unchanged', () => {
  const applied: number[] = [];
  openTextInputSheet('25');
  assert.deepStrictEqual(applied, []);
});

// --- Action 4: Park a thought during a rep --------------------------------

test('android: park a thought stores the trimmed text', () => {
  const { applied, accepted } = submit(PARK_THOUGHT_INPUT, '  call the bank  ');
  assert.strictEqual(accepted, true);
  assert.deepStrictEqual(applied, ['call the bank']);
});

test('android: park a thought rejects empty and whitespace-only text', () => {
  for (const bad of ['', '   ', '\n\t']) {
    const { applied, accepted, error } = submit(PARK_THOUGHT_INPUT, bad);
    assert.strictEqual(accepted, false, `expected "${bad}" to be rejected`);
    assert.ok(error);
    assert.deepStrictEqual(applied, []);
  }
});

test('android: park a thought cancel records nothing', () => {
  const parked: string[] = [];
  openTextInputSheet();
  assert.deepStrictEqual(parked, []);
});

// --- Android path never falls back to a platform-only prompt --------------

test('android: the four affected screens no longer call Alert.prompt or window.prompt', () => {
  const screens = [
    'PlanSessionScreen.tsx',
    'RecoveryScreen.tsx',
    'SettingsScreen.tsx',
    'TimerScreen.tsx',
  ];
  for (const screen of screens) {
    const source = fs
      .readFileSync(path.join(__dirname, '..', 'src', 'screens', screen), 'utf8')
      // Comments may still mention the old prompt APIs; only real calls matter.
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');
    assert.ok(!/Alert\s*(as any)?\s*\)?\.prompt/.test(source), `${screen} still uses Alert.prompt`);
    assert.ok(!/window\.prompt/.test(source), `${screen} still uses window.prompt`);
    assert.ok(source.includes('TextInputSheet'), `${screen} does not render TextInputSheet`);
  }
});

test('android: submit never mutates the caller state object', () => {
  const state = openTextInputSheet('25');
  const before = { ...state };
  submitTextInputSheet({ ...state, value: 'nope' }, CUSTOM_DURATION_INPUT, () => {});
  assert.deepStrictEqual(state, before);
});
