import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import type { PauseBlock } from '../src/shared/types';

const Module = require('module');

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const hookSlots: any[] = [];
let hookCursor = 0;
let dirty = false;
// Live Rate reps re-derive their outcome in an effect; only the tests that opt in run effects.
let effectsEnabled = false;
const pendingEffects: Array<() => void> = [];

const ReactShim: any = {
  Fragment: 'Fragment',
  createElement(type: unknown, props: any, ...children: unknown[]) {
    return { type, props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } };
  },
  useState(initial: unknown) {
    const index = hookCursor++;
    let slot = hookSlots[index];
    if (!slot) {
      slot = { value: typeof initial === 'function' ? (initial as () => unknown)() : initial };
      slot.setter = (value: unknown) => {
        const next = typeof value === 'function' ? (value as (old: unknown) => unknown)(slot.value) : value;
        if (!Object.is(next, slot.value)) {
          slot.value = next;
          dirty = true;
        }
      };
      hookSlots[index] = slot;
    }
    return [slot.value, slot.setter];
  },
  useRef(initial: unknown) {
    const index = hookCursor++;
    return (hookSlots[index] ??= { value: { current: initial } }).value;
  },
  useMemo(factory: () => unknown) {
    hookCursor++;
    return factory();
  },
  useEffect(effect: () => void, deps?: unknown[]) {
    const index = hookCursor++;
    const slot = (hookSlots[index] ??= { deps: undefined });
    const changed = !slot.deps || !deps || deps.some((dep, i) => !Object.is(dep, slot.deps[i]));
    if (!changed) return;
    slot.deps = deps;
    if (effectsEnabled) pendingEffects.push(effect);
  },
};

const iconStubs = Object.fromEntries(
  ['ArrowLeft', 'BookmarkPlus', 'Check', 'Minus', 'Pencil', 'Plus'].map(name => [name, name]),
);
const colorStubs = new Proxy({}, { get: (_target, key) => String(key) });
const componentStubs = Object.fromEntries(
  ['Button', 'Card', 'IconButton', 'Screen', 'StatLabel', 'TextField'].map(name => [name, name]),
);
const reanimatedStub = {
  __esModule: true,
  default: { View: 'AnimatedView' },
  useSharedValue: (value: unknown) => ({ value }),
  useAnimatedStyle: (callback: () => unknown) => callback(),
  withSequence: (...values: unknown[]) => values.at(-1),
  withSpring: (value: unknown) => value,
  withTiming: (value: unknown) => value,
};

const rateSessionPath = path.resolve(__dirname, '../src/screens/RateSessionScreen.tsx');
const originalLoad = Module._load;
const previousTsxLoader = require.extensions['.tsx'];
require.extensions['.tsx'] = (module: any, filename: string) => {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      jsx: ts.JsxEmit.React,
    },
    fileName: filename,
  });
  module._compile(output.outputText, filename);
};
Module._load = function rateSessionTestLoad(request: string, parent: any, isMain: boolean) {
  if (parent?.filename && path.resolve(parent.filename) === rateSessionPath) {
    const stubs: Record<string, unknown> = {
      react: ReactShim,
      'react-native': { Text: 'Text', View: 'View' },
      'react-native-reanimated': reanimatedStub,
      'lucide-react-native': iconStubs,
      '../components': componentStubs,
      '../shared/components/MotionPressable': { MotionPressable: 'MotionPressable' },
      '../shared/components/ConfirmSheet': { ConfirmSheet: 'ConfirmSheet' },
      '../shared/lib/motion': { motion: { duration: { standard: 200 } }, useReducedMotionPreference: () => false },
      '../shared/lib/colors': { COLORS: colorStubs },
      '../shared/lib/escapeRoutes': { orderEscapeRoutesForPicker: () => ({ usual: [], more: [] }) },
      '../shared/lib/rateDiscard': { canDiscardRateRep: () => false },
    };
    if (Object.prototype.hasOwnProperty.call(stubs, request)) return stubs[request];
  }
  return originalLoad.call(this, request, parent, isMain);
};

let RateSession: (props: any) => any;
try {
  delete require.cache[rateSessionPath];
  RateSession = require(rateSessionPath).RateSession;
} finally {
  Module._load = originalLoad;
  if (previousTsxLoader) require.extensions['.tsx'] = previousTsxLoader;
  else delete require.extensions['.tsx'];
}

function findElement(node: any, predicate: (element: any) => boolean): any {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (!node || typeof node !== 'object') return null;
  if (predicate(node)) return node;
  return findElement(node.props?.children, predicate);
}

function containsText(node: any, text: string): boolean {
  if (Array.isArray(node)) return node.some(child => containsText(child, text));
  if (node === text) return true;
  return !!node && typeof node === 'object' && containsText(node.props?.children, text);
}

function mountRateSession(props: any, options: { runEffects?: boolean } = {}) {
  hookSlots.length = 0;
  effectsEnabled = options.runEffects === true;
  pendingEffects.length = 0;
  let tree: any;
  const render = () => {
    for (let attempt = 0; attempt < 20; attempt++) {
      dirty = false;
      hookCursor = 0;
      tree = RateSession(props);
      while (pendingEffects.length > 0) pendingEffects.shift()!();
      if (!dirty) return tree;
    }
    throw new Error('test hook renderer exceeded render limit');
  };
  render();
  return { get tree() { return tree; }, render };
}

function mountRecoveredRate(
  outcome: 'completed' | 'returned' | 'failed',
  onSave: (_rating: unknown, extras: any) => void,
  durationSeconds = 1_500,
  targetDurationMinutes = 30,
  pauses: PauseBlock[] = [],
) {
  const startTime = 1_700_000_000_000;
  return mountRateSession({
    activeSession: {
      type: 'Focus',
      mode: 'Focus',
      depth: 'Deep',
      startTime,
      endTime: startTime + durationSeconds * 1_000,
      durationSeconds,
      targetDurationMinutes,
      outcome,
      recoveredFromStaleRep: true,
      pauses,
    },
    onSave,
    onBack: () => {},
    onDiscardRep: () => {},
  });
}

function addRecoveredUrge(mount: any) {
  const addUrge = findElement(mount.tree, node => node.props?.accessibilityLabel === 'Add an urge');
  assert.ok(addUrge, 'recovered Rate exposes the urge editor');
  addUrge.props.onPress();
  mount.render();
}

function selectRecoveredOutcome(mount: any, label: string) {
  const button = findElement(
    mount.tree,
    node => node.type === 'MotionPressable' && containsText(node.props?.children, label),
  );
  assert.ok(button, `${label} outcome is rendered`);
  button.props.onPress();
  mount.render();
}

function saveRecoveredRep(mount: any) {
  const save = findElement(mount.tree, node => node.type === 'Button' && containsText(node.props?.children, 'Save to history'));
  assert.ok(save, 'recovered Rate exposes its save action');
  save.props.onPress();
}

test('a recovered Clean fallback preserves wall-clock scoring without persisting a synthetic return', () => {
  let savedExtras: any;
  const mount = mountRecoveredRate('completed', (_rating, extras) => { savedExtras = extras; });
  addRecoveredUrge(mount);
  saveRecoveredRep(mount);

  assert.strictEqual(savedExtras.outcome, 'returned');
  assert.strictEqual(savedExtras.updatedPauses[0].returnedToFocusAtElapsedSeconds, undefined);
});

test('trimming a recovered rep updates the wall-clock return fallback before saving', () => {
  let savedExtras: any;
  const startTime = 1_700_000_000_000;
  const mount = mountRecoveredRate('completed', (_rating, extras) => { savedExtras = extras; }, 600, 25, [{
    type: 'urge',
    startTime: startTime + 120_000,
    durationSeconds: 0,
    pausedAtElapsedSeconds: 120,
  }]);
  const editDuration = findElement(mount.tree, node => node.props?.accessibilityLabel === 'Edit duration');
  assert.ok(editDuration, 'recovered Rate exposes duration editing');
  editDuration.props.onPress();
  mount.render();
  const minutesField = findElement(mount.tree, node => node.props?.accessibilityLabel === 'Actual duration minutes');
  const secondsField = findElement(mount.tree, node => node.props?.accessibilityLabel === 'Actual duration seconds');
  assert.ok(minutesField && secondsField, 'duration fields are rendered');
  minutesField.props.onChangeText('3');
  secondsField.props.onChangeText('20');
  mount.render();
  saveRecoveredRep(mount);

  assert.strictEqual(savedExtras.durationSeconds, 200);
  assert.strictEqual(savedExtras.outcome, 'failed');
});

test('a stored Returned survives refused Clean and keeps the no-recorded-return copy', () => {
  let savedExtras: any;
  const mount = mountRecoveredRate('returned', (_rating, extras) => { savedExtras = extras; });
  selectRecoveredOutcome(mount, 'Clean');
  addRecoveredUrge(mount);
  assert.ok(containsText(mount.tree, 'Finished without a recorded return'));
  saveRecoveredRep(mount);

  assert.strictEqual(savedExtras.outcome, 'returned');
  assert.strictEqual(savedExtras.updatedPauses[0].returnedToFocusAtElapsedSeconds, undefined);
});

test('explicit Returned selection on a recovered rep does not record an estimated return as real', () => {
  let savedExtras: any;
  const mount = mountRecoveredRate('completed', (_rating, extras) => { savedExtras = extras; });
  addRecoveredUrge(mount);
  selectRecoveredOutcome(mount, 'Returned');
  assert.ok(containsText(mount.tree, 'Finished without a recorded return'));
  saveRecoveredRep(mount);

  assert.strictEqual(savedExtras.outcome, 'returned');
  assert.strictEqual(savedExtras.updatedPauses[0].returnedToFocusAtElapsedSeconds, undefined);
});

test('a recovered Escaped rep still shows the inferred comeback as estimated', () => {
  const mount = mountRecoveredRate('failed', () => {});
  addRecoveredUrge(mount);
  assert.ok(containsText(mount.tree, 'Back on task 5.0 min (estimated) · needs 5 min'));
});

// A live rep (not recovered) whose urge has no recorded return. Its wall-clock
// fallback runs to the rep's end, so trimming the rep must move that end too.
function mountLiveRateWithUnrecordedUrge(onSave: (_rating: unknown, extras: any) => void) {
  const startTime = 1_700_000_000_000;
  return mountRateSession({
    activeSession: {
      type: 'Focus',
      mode: 'Focus',
      depth: 'Deep',
      startTime,
      endTime: startTime + 600_000,
      durationSeconds: 600,
      targetDurationMinutes: 25,
      pauses: [{ type: 'urge', startTime: startTime + 120_000, durationSeconds: 0, pausedAtElapsedSeconds: 120 }],
    },
    onSave,
    onBack: () => {},
    onDiscardRep: () => {},
  }, { runEffects: true });
}

function trimRepDuration(mount: any, minutes: string, seconds: string) {
  const editDuration = findElement(mount.tree, node => node.props?.accessibilityLabel === 'Edit duration');
  assert.ok(editDuration, 'Rate exposes duration editing');
  editDuration.props.onPress();
  mount.render();
  const minutesField = findElement(mount.tree, node => node.props?.accessibilityLabel === 'Actual duration minutes');
  const secondsField = findElement(mount.tree, node => node.props?.accessibilityLabel === 'Actual duration seconds');
  assert.ok(minutesField && secondsField, 'duration fields are rendered');
  minutesField.props.onChangeText(minutes);
  secondsField.props.onChangeText(seconds);
  mount.render();
}

// Live reps label their save action 'Save Rep'; recovered reps use 'Save to history'.
function saveLiveRep(mount: any) {
  const save = findElement(mount.tree, node => node.type === 'Button' && containsText(node.props?.children, 'Save Rep'));
  assert.ok(save, 'live Rate exposes its save action');
  save.props.onPress();
}

test('trimming a live rep moves the unrecorded-return fallback to the trimmed end before saving', () => {
  let savedExtras: any;
  const mount = mountLiveRateWithUnrecordedUrge((_rating, extras) => { savedExtras = extras; });
  trimRepDuration(mount, '3', '20');
  saveLiveRep(mount);

  assert.strictEqual(savedExtras.durationSeconds, 200);
  assert.strictEqual(savedExtras.outcome, 'failed');
});

// A live rep whose saved wall-clock span (600 s) is longer than its active duration (400 s),
// as when a pause ran inside the rep. Its unrecorded urge at 120 s used to score on that span (R2-Q57 stopped that).
function mountLiveRateWithPausedSpan(onSave: (_rating: unknown, extras: any) => void) {
  const startTime = 1_700_000_000_000;
  return mountRateSession({
    activeSession: {
      type: 'Focus',
      mode: 'Focus',
      depth: 'Deep',
      startTime,
      endTime: startTime + 600_000,
      durationSeconds: 400,
      targetDurationMinutes: 25,
      pauses: [{ type: 'urge', startTime: startTime + 120_000, durationSeconds: 0, pausedAtElapsedSeconds: 120 }],
    },
    onSave,
    onBack: () => {},
    onDiscardRep: () => {},
  }, { runEffects: true });
}

function typeRepDuration(mount: any, minutes: string, seconds: string) {
  const minutesField = findElement(mount.tree, node => node.props?.accessibilityLabel === 'Actual duration minutes');
  const secondsField = findElement(mount.tree, node => node.props?.accessibilityLabel === 'Actual duration seconds');
  assert.ok(minutesField && secondsField, 'duration fields stay rendered while editing');
  minutesField.props.onChangeText(minutes);
  secondsField.props.onChangeText(seconds);
  mount.render();
}

test('retyping an unchanged live duration leaves the Rate default unchanged', () => {
  let savedExtras: any;
  const mount = mountLiveRateWithPausedSpan((_rating, extras) => { savedExtras = extras; });
  trimRepDuration(mount, '06', '40');
  typeRepDuration(mount, '06', '41');
  typeRepDuration(mount, '06', '40');
  saveLiveRep(mount);

  // R2-Q57: an unrecorded urge defaults to Escaped on a live rep. The saved end time no longer changes
  // the outcome, so this pins the outcome only.
  assert.strictEqual(savedExtras.durationSeconds, 400);
  assert.strictEqual(savedExtras.outcome, 'failed');
});

test('a manual Returned on a live rep with no recorded return saves as Returned and says so', () => {
  let savedExtras: any;
  const mount = mountLiveRateWithUnrecordedUrge((_rating, extras) => { savedExtras = extras; });
  selectRecoveredOutcome(mount, 'Returned');
  assert.ok(containsText(mount.tree, 'Finished without a recorded return'));
  saveLiveRep(mount);

  assert.strictEqual(savedExtras.outcome, 'returned');
  assert.strictEqual(savedExtras.updatedPauses[0].returnedToFocusAtElapsedSeconds, undefined);
});

test('a manual Returned override on a live rep is kept when the duration is trimmed', () => {
  let savedExtras: any;
  const mount = mountLiveRateWithUnrecordedUrge((_rating, extras) => { savedExtras = extras; });
  selectRecoveredOutcome(mount, 'Returned');
  trimRepDuration(mount, '3', '20');
  saveLiveRep(mount);

  assert.strictEqual(savedExtras.durationSeconds, 200);
  assert.strictEqual(savedExtras.outcome, 'returned');
});

test('a Returned pick backed by a recorded return is re-validated when trimming removes that return', () => {
  let savedExtras: any;
  const startTime = 1_700_000_000_000;
  const mount = mountRateSession({
    activeSession: {
      type: 'Focus',
      mode: 'Focus',
      depth: 'Deep',
      startTime,
      endTime: startTime + 1_500_000,
      durationSeconds: 1500,
      targetDurationMinutes: 25,
      pauses: [{ type: 'urge', startTime: startTime + 600_000, durationSeconds: 300, pausedAtElapsedSeconds: 600, returnedToFocusAtElapsedSeconds: 900 }],
    },
    onSave: (_rating: unknown, extras: any) => { savedExtras = extras; },
    onBack: () => {},
    onDiscardRep: () => {},
  }, { runEffects: true });
  selectRecoveredOutcome(mount, 'Returned');
  trimRepDuration(mount, '16', '40');
  saveLiveRep(mount);

  assert.strictEqual(savedExtras.durationSeconds, 1000);
  assert.strictEqual(savedExtras.outcome, 'failed');
});
