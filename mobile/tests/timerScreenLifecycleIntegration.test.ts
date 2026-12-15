import assert from 'assert';
import path from 'path';
import fs from 'fs';
import ts from 'typescript';
import { deriveLiveRepOutcome } from '../src/shared/lib/activeRepLifecycle';
import * as trainingMetrics from '../src/shared/lib/trainingMetrics';
import type { RepOutcome, SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void | Promise<void>) => void;

const timerScreenPath = path.resolve(__dirname, '../src/screens/TimerScreen.tsx');
const originalNow = Date.now;
const originalSetInterval = globalThis.setInterval;
const originalClearInterval = globalThis.clearInterval;
const originalDev = (globalThis as any).__DEV__;
(globalThis as any).__DEV__ = false;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

type Scheduler = {
  active: Set<string>;
  scheduled: Array<{ delay: number; result: ReturnType<typeof deferred<string | null>> }>;
  cancellations: Array<{ id: string; result: ReturnType<typeof deferred<boolean>> }>;
  deferSchedules: boolean;
  deferCancellations: boolean;
  failCancellation: boolean;
  nextId: number;
};

const runtime: any = {
  now: 1_700_000_000_000,
  platform: 'android',
  reduceMotion: true,
  appState: new Set<(state: string) => void>(),
  alerts: [] as Array<{ title: string; message: string; buttons: Array<{ text: string; onPress?: () => void }> }>,
  progress: [] as any[],
  pushRegistrationCalls: [] as any[],
  liveActivityStarts: [] as any[][],
  liveActivityStartResults: [] as Array<Promise<string | null>>,
  liveActivityListeners: new Set<(event: { activityId: string; token: string }) => void>(),
  liveActivityEnds: [] as string[],
  endRepLiveActivityCalls: [] as string[],
  liveActivityUpdates: [] as any[][],
  consumedActions: [] as Array<{ action: string; atMs: number } | null>,
  scheduleNudge: null as null | ((delay: number) => Promise<string | null>),
  cancelNudge: null as null | ((id: string | null) => Promise<boolean>),
  scheduler: null as Scheduler | null,
  syncUserIdPromise: null as Promise<string | null> | null,
  focusCalls: [] as { node: unknown; eventType: unknown }[],
  legacyFocusCalls: [] as unknown[],
  sounds: [] as string[],
  cancelLiveActivityPushCalls: [] as string[],
};

function resetRuntime() {
  runtime.now = 1_700_000_000_000;
  runtime.platform = 'android';
  runtime.reduceMotion = true;
  runtime.appState = new Set();
  runtime.alerts = [];
  runtime.progress = [];
  runtime.focusCalls = [];
  runtime.legacyFocusCalls = [];
  runtime.pushRegistrationCalls = [];
  runtime.liveActivityStarts = [];
  runtime.liveActivityStartResults = [];
  runtime.liveActivityListeners = new Set();
  runtime.liveActivityEnds = [];
  runtime.endRepLiveActivityCalls = [];
  runtime.liveActivityUpdates = [];
  runtime.consumedActions = [];
  runtime.sounds = [];
  runtime.cancelLiveActivityPushCalls = [];
  runtime.syncUserIdPromise = null;
  runtime.scheduler = {
    active: new Set(), scheduled: [], cancellations: [], deferSchedules: false,
    deferCancellations: false, failCancellation: false, nextId: 0,
  };
  runtime.scheduleNudge = (delay: number, reservedId?: string) => {
    const result = deferred<string | null>();
    runtime.scheduler.scheduled.push({ delay, result });
    const id = reservedId ?? `nudge-${++runtime.scheduler.nextId}`;
    if (runtime.scheduler.deferSchedules) {
      return result.promise.then(resolvedId => {
        if (resolvedId) runtime.scheduler.active.add(resolvedId);
        return resolvedId;
      });
    }
    runtime.scheduler.active.add(id);
    result.resolve(id);
    return Promise.resolve(id);
  };
  runtime.cancelNudge = (id: string | null) => {
    if (id === null) return Promise.resolve(true);
    const result = deferred<boolean>();
    runtime.scheduler.cancellations.push({ id, result });
    if (runtime.scheduler.deferCancellations) {
      return result.promise.then(success => {
        if (success) runtime.scheduler.active.delete(id);
        return success;
      });
    }
    const success = !runtime.scheduler.failCancellation;
    if (success) runtime.scheduler.active.delete(id);
    result.resolve(success);
    return Promise.resolve(success);
  };
}

const hookSlots: any[] = [];
let hookCursor = 0;
let pendingEffects: Array<{ index: number; create: () => void | (() => void); deps?: unknown[] }> = [];
let dirty = false;
let currentTimerView: (props: any) => any;

const ReactShim: any = {
  Fragment: 'Fragment',
  createElement(type: unknown, props: any, ...children: unknown[]) {
    const node = { type, props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } };
    // Refs resolve to the element from the latest render, so focus targets are the nodes the test inspects.
    if (props?.ref) props.ref.current = node;
    return node;
  },
  useState(initial: unknown) {
    const index = hookCursor++;
    let slot = hookSlots[index];
    if (!slot || slot.kind !== 'state') {
      slot = { kind: 'state', value: typeof initial === 'function' ? (initial as () => unknown)() : initial };
      slot.setter = (value: unknown) => {
        const next = typeof value === 'function' ? (value as (old: unknown) => unknown)(slot.value) : value;
        if (!Object.is(next, slot.value)) { slot.value = next; dirty = true; }
      };
      hookSlots[index] = slot;
    }
    return [slot.value, slot.setter];
  },
  useRef(initial: unknown) {
    const index = hookCursor++;
    let slot = hookSlots[index];
    if (!slot || slot.kind !== 'ref') {
      slot = { kind: 'ref', value: { current: initial } };
      hookSlots[index] = slot;
    }
    return slot.value;
  },
  useMemo(factory: () => unknown, deps?: unknown[]) {
    const index = hookCursor++;
    let slot = hookSlots[index];
    if (!slot || slot.kind !== 'memo' || depsChanged(slot.deps, deps)) {
      slot = { kind: 'memo', deps, value: factory() };
      hookSlots[index] = slot;
    }
    return slot.value;
  },
  useEffect(create: () => void | (() => void), deps?: unknown[]) {
    const index = hookCursor++;
    if (!hookSlots[index] || hookSlots[index].kind !== 'effect') hookSlots[index] = { kind: 'effect', deps: undefined, cleanup: undefined };
    pendingEffects.push({ index, create, deps });
  },
};

function depsChanged(previous?: unknown[], next?: unknown[]) {
  if (previous === undefined || next === undefined || previous.length !== next.length) return true;
  return previous.some((value, index) => !Object.is(value, next[index]));
}

const dummy = 'TestComponent';
const fakeAnimated: any = {
  View: dummy,
  Text: dummy,
  createAnimatedComponent: (component: unknown) => component,
};
const easing: any = {
  bezier: (...values: unknown[]) => values,
  out: (value: unknown) => value,
  inOut: (value: unknown) => value,
  cubic: 'cubic',
  quad: 'quad',
};
// Keeps the kind and duration each animation was configured with, so rendered timing can be read.
const timedAnimation = (kind: string, durationMs?: number): any => ({
  kind,
  durationMs,
  duration: (value: number) => timedAnimation(kind, value),
  easing: () => timedAnimation(kind, durationMs),
});
const reanimated = {
  __esModule: true,
  default: fakeAnimated,
  Easing: easing,
  FadeIn: timedAnimation('FadeIn'),
  FadeOut: timedAnimation('FadeOut'),
  SlideInDown: timedAnimation('SlideInDown'),
  useAnimatedProps: (callback: () => unknown) => callback(),
  useAnimatedStyle: (callback: () => unknown) => callback(),
  useSharedValue: (value: unknown) => ReactShim.useRef({ value }).current,
  withRepeat: (value: unknown) => value,
  withSequence: (...values: unknown[]) => values.at(-1),
  withTiming: (value: unknown) => value,
};

const nativeModules = new Map<string, (...args: any[]) => any>();
const fakeLiveActivity = {
  consumePendingLiveActivityAction: () => runtime.consumedActions.shift() ?? null,
  endLiveActivity: (id: string) => { runtime.liveActivityEnds.push(id); },
  onLiveActivityPushToken: (listener: (event: { activityId: string; token: string }) => void) => {
    runtime.liveActivityListeners.add(listener);
    return () => runtime.liveActivityListeners.delete(listener);
  },
  startLiveActivity: (...args: any[]) => {
    runtime.liveActivityStarts.push(args);
    return runtime.liveActivityStartResults.shift() ?? Promise.resolve(`activity-${runtime.liveActivityStarts.length}`);
  },
  updateLiveActivity: (...args: any[]) => { runtime.liveActivityUpdates.push(args); },
};

const reactNative: any = {
  Alert: { alert: (title: string, message: string, buttons: any[]) => runtime.alerts.push({ title, message, buttons }) },
  AppState: {
    currentState: 'active',
    addEventListener: (_event: string, listener: (state: string) => void) => {
      runtime.appState.add(listener);
      return { remove: () => runtime.appState.delete(listener) };
    },
  },
  Platform: {
    get OS() { return runtime.platform; },
    select: (values: any) => values?.[runtime.platform] ?? values?.default,
  },
  // Legacy focus APIs are stubbed so a revert to the old focus call fails by assertion, not by an uncaught throw.
  AccessibilityInfo: {
    sendAccessibilityEvent: (node: unknown, eventType: unknown) => { runtime.focusCalls.push({ node, eventType }); },
    setAccessibilityFocus: (tag: unknown) => { runtime.legacyFocusCalls.push(tag); },
  },
  findNodeHandle: (node: unknown) => node,
  Pressable: 'Pressable',
  ScrollView: dummy,
  Text: dummy,
  View: dummy,
  useWindowDimensions: () => ({ fontScale: 1, width: 375, height: 812, scale: 3 }),
};

const notificationModule = require('../src/shared/lib/notifications');

const timerScreenImports: Record<string, () => any> = {
  react: () => ReactShim,
  'react-native': () => reactNative,
  'react-native-safe-area-context': () => ({ SafeAreaView: dummy, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }),
  'react-native-reanimated': () => reanimated,
  'react-native-svg': () => ({ __esModule: true, default: dummy, Circle: dummy }),
  'lucide-react-native': () => new Proxy({}, { get: (_target, key) => String(key) }),
  '../components': () => ({ AppText: dummy, Button: dummy, IconButton: dummy, StatLabel: dummy }),
  '../shared/lib/haptics': () => ({ fireHaptic: () => {} }),
  '../shared/lib/sounds': () => ({ playSound: (key: string) => { runtime.sounds.push(key); }, preloadSound: () => {} }),
  '../shared/lib/dateTime': () => ({ formatClock: (seconds: number) => String(seconds) }),
  '../modules/liveActivity': () => fakeLiveActivity,
  '../supabase/pushTokens': () => ({
    cancelLiveActivityPush: (activityId: string) => { runtime.cancelLiveActivityPushCalls.push(activityId); return Promise.resolve(); },
    registerLiveActivityPushToken: (payload: any) => runtime.pushRegistrationCalls.push(payload),
    endRepLiveActivity: (id: string) => { runtime.endRepLiveActivityCalls.push(id); runtime.liveActivityEnds.push(id); return Promise.resolve(); },
  }),
  '../supabase/sync': () => ({ getSyncUserId: () => runtime.syncUserIdPromise ?? Promise.resolve('account-a') }),
  '../shared/lib/notifications': () => {
    const actual = notificationModule;
    return {
      ...actual,
      cancelIdleWrapUpNudge: (id: string | null) => runtime.cancelNudge(id),
      // TEM-328: reserve the same id this harness's scheduler would mint, so
      // the existing nudge-1/nudge-2 expectations still describe the request.
      createIdleWrapUpNudgeId: () => `nudge-${++runtime.scheduler.nextId}`,
      replaceIdleWrapUpNudge: async (id: string | null, delay: number) => {
        if (!await runtime.cancelNudge(id)) return id;
        return runtime.scheduleNudge(delay);
      },
      scheduleIdleWrapUpNudge: (delay: number, id?: string) => runtime.scheduleNudge(delay, id),
      scheduleIdleWrapUpNudgeAt: (dueAtMs: number, id?: string) => runtime.scheduleNudge(Math.ceil((dueAtMs - runtime.now) / 1000), id),
    };
  },
  '../storage/idleNudgeReconciliation': () => ({ recordPendingIdleNudgeCancel: async () => {} }),
  '../shared/lib/activeRepPersistence': () => ({ mergeLiveActivityId: (snapshot: any, id: string | null) => ({ ...snapshot, liveActivityId: id }) }),
  // The real module: the comeback line banks on the same minimum and helper scoring uses.
  '../shared/lib/trainingMetrics': () => trainingMetrics,
  '../modules/deviceLockState': () => ({ isDeviceLocked: () => false }),
  '../shared/components/MotionPressable': () => ({ MotionPressable: dummy }),
  '../shared/components/ConfirmSheet': () => ({ ConfirmSheet: dummy }),
  '../shared/components/TextInputSheet': () => ({ TextInputSheet: dummy }),
  '../shared/components/textInputSheetInput': () => ({ PARK_THOUGHT_INPUT: {} }),
  '../shared/lib/fonts': () => ({ DISPLAY_FONT: 'test-font', TYPE_STYLES: new Proxy({}, { get: () => ({}) }) }),
  '../shared/lib/motion': () => ({ motion: { duration: { instant: 0 }, easing: {} }, useReducedMotionPreference: () => runtime.reduceMotion }),
  '../shared/lib/colors': () => ({ COLORS: new Proxy({}, { get: () => '#000000' }) }),
};

type ModuleLoad = (this: unknown, request: string, parent: NodeModule | null, isMain: boolean) => unknown;
// Node's loader hook is undocumented and absent from @types/node; type only the hook this test patches.
const Module: { _load: ModuleLoad } = require('module');
const previousLoad = Module._load;
Module._load = function timerScreenTestLoad(request: string, parent: any, isMain: boolean) {
  if (parent?.filename && path.resolve(parent.filename) === timerScreenPath && timerScreenImports[request]) {
    return timerScreenImports[request]();
  }
  return previousLoad.call(this, request, parent, isMain);
};

require.extensions['.tsx'] = function loadTsx(module: any, filename: string) {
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

try {
  currentTimerView = require(timerScreenPath).TimerView;
} finally {
  Module._load = previousLoad;
  if (originalDev === undefined) delete (globalThis as any).__DEV__;
  else (globalThis as any).__DEV__ = originalDev;
}

function makeProps(overrides: Record<string, unknown> = {}) {
  return {
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 0, pauses: [] },
    onFinish: () => {},
    onLeaveEarly: () => {},
    onCancel: () => {},
    idleReminderEnabled: false,
    leaveMirrorEnabled: true,
    soundEnabled: false,
    onProgressChange: (snapshot: any) => runtime.progress.push(snapshot),
    ...overrides,
  };
}

function mountTimer(props: Record<string, unknown>) {
  let tree: any;
  let mounted = true;
  const render = () => {
    for (let attempt = 0; attempt < 20; attempt++) {
      dirty = false;
      hookCursor = 0;
      pendingEffects = [];
      tree = currentTimerView(props);
      for (const effect of pendingEffects) {
        const slot = hookSlots[effect.index];
        if (depsChanged(slot.deps, effect.deps)) {
          slot.cleanup?.();
          slot.deps = effect.deps;
          slot.cleanup = effect.create() ?? undefined;
        }
      }
      if (!dirty) return tree;
    }
    throw new Error('test hook renderer exceeded render limit');
  };
  hookSlots.length = 0;
  render();
  return {
    props,
    get tree() { return tree; },
    render,
    unmount() {
      if (!mounted) return;
      mounted = false;
      for (const slot of hookSlots) {
        if (slot?.kind === 'effect') {
          slot.cleanup?.();
          slot.cleanup = undefined;
        }
      }
    },
  };
}

function findElement(root: any, predicate: (node: any) => boolean): any | null {
  if (!root || typeof root !== 'object') return null;
  if (predicate(root)) return root;
  const children = root.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = findElement(child, predicate);
    if (found) return found;
  }
  return null;
}

function pressByLabel(tree: any, label: string) {
  const button = findElement(tree, node => node.props?.accessibilityLabel === label && typeof node.props?.onPress === 'function');
  assert.ok(button, `button "${label}" exists in rendered TimerView`);
  button.props.onPress();
}

function pressByText(tree: any, text: string) {
  const button = findElement(tree, node => typeof node.props?.onPress === 'function' && findElement(node, child => child.props?.children === text) !== null);
  assert.ok(button, `button with text "${text}" exists in rendered TimerView`);
  button.props.onPress();
}

function collectNodes(root: any, predicate: (node: any) => boolean, found: any[] = []): any[] {
  if (!root || typeof root !== 'object') return found;
  if (predicate(root)) found.push(root);
  const children = root.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) collectNodes(child, predicate, found);
  return found;
}

// The first tap under 60s only shows the inline warning; the second opens the sheet.
function openFinishEarlySheet(mount: ReturnType<typeof mountTimer>) {
  pressByLabel(mount.tree, "I'm done early. Finish the rep now");
  mount.render();
  pressByLabel(mount.tree, "I'm done early. Finish the rep now");
  mount.render();
}

const waitMs = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
// Longer than the sheet's enter (280ms) and exit (130ms) animations.
const FOCUS_SETTLE_MS = 400;

function emitAppState(next: string) {
  for (const listener of [...runtime.appState]) listener(next);
}

function emitLiveActivityToken(event: { activityId: string; token: string }) {
  for (const listener of [...runtime.liveActivityListeners]) listener(event);
}

const settle = async () => { for (let index = 0; index < 12; index++) await Promise.resolve(); };

async function withRuntime(run: () => void | Promise<void>) {
  resetRuntime();
  Date.now = () => runtime.now;
  globalThis.setInterval = (() => 1) as any;
  globalThis.clearInterval = (() => {}) as any;
  try {
    await run();
  } finally {
    Date.now = originalNow;
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
  }
}

function runningResumeState(overrides: Record<string, unknown> = {}) {
  return {
    repState: 'running', accumulatedMs: 0, runStartMs: null, pauseStart: null,
    parkedThoughts: [], priorLiveActivityId: null, idleNudgeId: null,
    leaveMirrorShown: false, leaveStart: null, selectedCategory: null,
    ...overrides,
  };
}

test('TimerView passes a pending start-owner lookup to the push-registration helper', async () => withRuntime(async () => {
  runtime.platform = 'ios';
  const owner = deferred<string | null>();
  runtime.syncUserIdPromise = owner.promise;
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 600, pauses: [] },
    resumeState: runningResumeState(),
  }));
  await settle();
  emitLiveActivityToken({ activityId: 'activity-1', token: 'a'.repeat(64) });
  await settle();
  assert.strictEqual(runtime.pushRegistrationCalls.length, 1, 'TimerView calls the registration helper while owner lookup is pending');
  assert.strictEqual(typeof runtime.pushRegistrationCalls[0].expectedUserId?.then, 'function');
  owner.resolve('account-a');
  await settle();
  mount.unmount();
}));

test('TimerView manual urge action keeps the escape label and its accessibility hint', async () => withRuntime(async () => {
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 600, pauses: [] },
    resumeState: runningResumeState(),
  }));
  await settle();
  const button = findElement(mount.tree, node => node.props?.accessibilityLabel === 'I want to escape. Start an urge surf');
  assert.ok(button, 'the manual urge action is available while a focus rep is running');
  assert.strictEqual(button.props.accessibilityHint, 'Timer pauses; no focus time comes off.');
  assert.ok(
    findElement(mount.tree, node => node.props?.children === 'I want to escape'),
    'the escape label is visible without subtext',
  );
  assert.ok(
    !findElement(mount.tree, node => node.props?.children === 'Timer pauses; no focus time comes off.'),
    'the pause disclosure is not rendered as visible subtext',
  );
  mount.unmount();
}));

test('TimerView finish then unmount cannot overwrite AppRoot rate persistence after nudge cancellation resolves', async () => withRuntime(async () => {
  runtime.scheduler.deferCancellations = true;
  let persisted: any = null;
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 1500, pauses: [] },
    resumeState: runningResumeState(),
    idleReminderEnabled: true,
    onProgressChange: (snapshot: any) => { runtime.progress.push(snapshot); persisted = { screen: 'timer', ...snapshot }; },
    onFinish: () => { persisted = { screen: 'rate' }; },
  }));
  await settle();
  assert.strictEqual(runtime.scheduler.active.size, 1);
  pressByLabel(mount.tree, 'Finish rep');
  assert.deepStrictEqual(persisted, { screen: 'rate' });
  mount.unmount();
  await settle();
  assert.strictEqual(runtime.scheduler.cancellations.length, 1);
  runtime.scheduler.cancellations[0].result.resolve(true);
  await settle();
  assert.strictEqual(persisted.screen, 'rate', 'nudge cleanup must not publish timer progress after finish');
}));

test('TimerView finish suppresses an in-flight nudge result before unmount commits', async () => withRuntime(async () => {
  runtime.scheduler.deferSchedules = true;
  let persisted: any = null;
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 1500, pauses: [] },
    resumeState: runningResumeState(),
    idleReminderEnabled: true,
    onProgressChange: (snapshot: any) => { runtime.progress.push(snapshot); persisted = { screen: 'timer', ...snapshot }; },
    onFinish: () => { persisted = { screen: 'rate' }; },
  }));
  await settle();
  pressByLabel(mount.tree, 'Finish rep');
  assert.strictEqual(persisted.screen, 'rate');
  runtime.scheduler.scheduled[0].result.resolve('late-after-finish');
  await settle();
  assert.strictEqual(persisted.screen, 'rate', 'a resolved schedule cannot write after the finish boundary');
  assert.strictEqual(runtime.progress.some((snapshot: any) => snapshot.idleNudgeId === 'late-after-finish'), false);
  mount.unmount();
}));

test('TimerView discard then unmount cannot restore a cleared active rep after nudge cancellation resolves', async () => withRuntime(async () => {
  runtime.scheduler.deferCancellations = true;
  let persisted: any = { screen: 'timer' };
  const mount = mountTimer(makeProps({
    resumeState: runningResumeState(),
    idleReminderEnabled: true,
    onProgressChange: (snapshot: any) => { runtime.progress.push(snapshot); persisted = { screen: 'timer', ...snapshot }; },
    onCancel: () => { persisted = null; },
  }));
  await settle();
  assert.strictEqual(runtime.scheduler.active.size, 1);
  // AppRoot's discard callback is the persistence boundary; the component then unmounts.
  (mount as any).props?.onCancel?.();
  mount.unmount();
  await settle();
  runtime.scheduler.cancellations[0].result.resolve(true);
  await settle();
  assert.strictEqual(persisted, null, 'cleanup must not resurrect the discarded rep');
}));

test('TimerView cancels a nudge that resolves after unmount without publishing stale progress', async () => withRuntime(async () => {
  runtime.scheduler.deferSchedules = true;
  const mount = mountTimer(makeProps({
    resumeState: runningResumeState(),
    idleReminderEnabled: true,
    onProgressChange: (snapshot: any) => { runtime.progress.push(snapshot); },
  }));
  await settle();
  assert.strictEqual(runtime.scheduler.scheduled.length, 1);
  mount.unmount();
  const writesBeforeResolution = runtime.progress.length;
  runtime.scheduler.scheduled[0].result.resolve('late-nudge');
  await settle();
  assert.deepStrictEqual(runtime.scheduler.cancellations.map((call: { id: string }) => call.id), ['late-nudge']);
  assert.strictEqual(runtime.progress.length, writesBeforeResolution, 'late scheduler results cannot publish after unmount');
}));

test('TimerView retries a failed cancellation after a delayed nudge is paused', async () => withRuntime(async () => {
  runtime.scheduler.deferSchedules = true;
  runtime.scheduler.deferCancellations = true;
  const mount = mountTimer(makeProps({ resumeState: runningResumeState(), idleReminderEnabled: true }));
  await settle();
  assert.strictEqual(runtime.scheduler.scheduled.length, 1);
  pressByLabel(mount.tree, 'Pause');
  mount.render();
  runtime.scheduler.scheduled[0].result.resolve('delayed-nudge');
  await settle();
  assert.strictEqual(runtime.scheduler.cancellations.length, 1);
  runtime.scheduler.cancellations[0].result.resolve(false);
  await settle();
  assert.strictEqual(runtime.scheduler.cancellations.length, 2, 'a failed cancellation is retried without another render');
  assert.strictEqual(runtime.scheduler.scheduled.length, 1);
  runtime.scheduler.cancellations[1].result.resolve(true);
  await settle();
  assert.strictEqual(runtime.scheduler.active.size, 0);
  mount.unmount();
}));

test('TimerView bounds failed cancellations and retries persisted ownership after restart', async () => withRuntime(async () => {
  runtime.scheduler.active.add('persisted-nudge');
  runtime.scheduler.failCancellation = true;
  const props = makeProps({ resumeState: runningResumeState({ repState: 'paused', idleNudgeId: 'persisted-nudge' }), idleReminderEnabled: true });
  const first = mountTimer(props);
  await settle();
  assert.strictEqual(runtime.scheduler.cancellations.length, 2);
  assert.deepStrictEqual([...runtime.scheduler.active], ['persisted-nudge']);
  assert.strictEqual(runtime.scheduler.scheduled.length, 0);
  first.render();
  await settle();
  assert.strictEqual(runtime.scheduler.cancellations.length, 2);
  first.unmount();
  await settle();
  assert.strictEqual(runtime.scheduler.cancellations.length, 4);
  runtime.scheduler.failCancellation = false;
  const restarted = mountTimer(props);
  await settle();
  assert.strictEqual(runtime.scheduler.active.size, 0);
  assert.strictEqual(runtime.progress.at(-1).idleNudgeId, null);
  assert.strictEqual(runtime.scheduler.scheduled.length, 0);
  restarted.unmount();
}));

test('TimerView retries an unmount cancellation without publishing progress', async () => withRuntime(async () => {
  const mount = mountTimer(makeProps({ resumeState: runningResumeState(), idleReminderEnabled: true }));
  await settle();
  assert.strictEqual(runtime.scheduler.active.size, 1);
  runtime.scheduler.deferCancellations = true;
  mount.unmount();
  const writes = runtime.progress.length;
  await settle();
  runtime.scheduler.cancellations[0].result.resolve(false);
  await settle();
  assert.strictEqual(runtime.scheduler.cancellations.length, 2);
  runtime.scheduler.cancellations[1].result.resolve(true);
  await settle();
  assert.strictEqual(runtime.scheduler.active.size, 0);
  assert.strictEqual(runtime.progress.length, writes);
}));

test('TimerView cancels a restored idle nudge when reminders are opted out', async () => withRuntime(async () => {
  runtime.scheduler.active.add('restored-nudge');
  const mount = mountTimer(makeProps({
    resumeState: runningResumeState({ idleNudgeId: 'restored-nudge' }),
    idleReminderEnabled: false,
  }));
  await settle();
  assert.deepStrictEqual(runtime.scheduler.cancellations.map((call: { id: string }) => call.id), ['restored-nudge']);
  assert.strictEqual(runtime.scheduler.scheduled.length, 0);
  assert.strictEqual(runtime.scheduler.active.size, 0);
  assert.strictEqual(runtime.progress.at(-1).idleNudgeId, null);
  mount.unmount();
}));

test('TimerView serializes a running → pause → resume nudge update behind pending cancellation', async () => withRuntime(async () => {
  const start = runtime.now;
  runtime.scheduler.active.add('restored-nudge');
  runtime.scheduler.deferCancellations = true;
  const mount = mountTimer(makeProps({
    resumeState: runningResumeState({ idleNudgeId: 'restored-nudge' }),
    idleReminderEnabled: true,
  }));
  await settle();
  assert.deepStrictEqual(runtime.scheduler.cancellations.map((call: { id: string }) => call.id), ['restored-nudge']);
  assert.strictEqual(runtime.scheduler.scheduled.length, 0);

  runtime.now = start + 5_000;
  pressByLabel(mount.tree, 'Pause');
  mount.render();
  runtime.now = start + 10_000;
  pressByLabel(mount.tree, 'Resume timer');
  mount.render();
  await settle();
  assert.strictEqual(runtime.scheduler.scheduled.length, 0, 'pause/resume cannot schedule while the old cancellation is pending');

  runtime.now = start + 15_000;
  runtime.scheduler.cancellations[0].result.resolve(true);
  await settle();
  assert.deepStrictEqual(runtime.scheduler.scheduled.map((call: { delay: number }) => call.delay), [2390]);
  assert.strictEqual(runtime.scheduler.active.size, 1);
  mount.unmount();
}));

test('TimerView serializes a target correction behind an in-flight nudge schedule', async () => withRuntime(async () => {
  runtime.scheduler.deferSchedules = true;
  const mount = mountTimer(makeProps({
    resumeState: runningResumeState(),
    idleReminderEnabled: true,
  }));
  await settle();
  assert.strictEqual(runtime.scheduler.scheduled.length, 1);
  pressByLabel(mount.tree, 'Extend target by 1 minute');
  mount.render();
  await settle();
  pressByLabel(mount.tree, 'Extend target by 1 minute');
  mount.render();
  await settle();
  assert.strictEqual(runtime.scheduler.scheduled.length, 1, 'repeated correction generations must wait for the in-flight request ID');

  runtime.scheduler.scheduled[0].result.resolve('superseded-nudge');
  runtime.scheduler.deferSchedules = false;
  await settle();
  assert.deepStrictEqual(runtime.scheduler.cancellations.map((call: { id: string }) => call.id), ['superseded-nudge']);
  assert.deepStrictEqual(runtime.scheduler.scheduled.map((call: { delay: number }) => call.delay), [2400, 2520]);
  assert.strictEqual(runtime.scheduler.active.size, 1);
  mount.unmount();
}));

test('TimerView applies a warm Live Activity pause at the native tap time', async () => withRuntime(async () => {
  runtime.platform = 'ios';
  const start = runtime.now;
  let finished: any = null;
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 0, pauses: [] },
    resumeState: runningResumeState(),
    onFinish: (durationSeconds: number, pauses: any[]) => { finished = { durationSeconds, pauses }; },
  }));
  await settle();
  // The harness resolves startLiveActivity to activity-1 and keeps the rep
  // running from `start`. The user locks at 5:00, taps Pause at 5:00, and
  // opens the app at 15:00.
  runtime.now = start + 900_000;
  runtime.consumedActions.push({ action: 'pause', atMs: start + 300_000 });
  emitAppState('active');
  mount.render();
  await settle();

  const paused = [...runtime.progress].reverse().find((snapshot: any) => snapshot.repState === 'paused');
  assert.ok(paused, 'the pending pause is applied');
  assert.strictEqual(paused.accumulatedMs, 300_000, 'focus is banked up to the native tap, not the unlock');
  assert.strictEqual(paused.pauseStart, start + 300_000, 'the pause starts at the native tap');

  mount.render();
  pressByLabel(mount.tree, 'Resume timer');
  mount.render();
  await settle();
  pressByLabel(mount.tree, "I'm done early. Finish the rep now");
  await settle();
  mount.render();
  pressByText(mount.tree, 'Finish rep');
  assert.ok(finished);
  assert.strictEqual(finished!.durationSeconds, 300);
  assert.strictEqual(finished!.pauses.length, 1);
  assert.strictEqual(finished!.pauses[0].startTime, start + 300_000);
  assert.strictEqual(finished!.pauses[0].durationSeconds, 600, 'the pause runs from the tap to the finish, not from unlock');
  mount.unmount();
}));

test('TimerView executes foreground delayed Log it with real AppState timing and persists the corrected focus state once', async () => withRuntime(async () => {
  const start = runtime.now;
  let persisted: any = null;
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 0, pauses: [] },
    resumeState: runningResumeState(),
    idleReminderEnabled: true,
    onProgressChange: (snapshot: any) => { runtime.progress.push(snapshot); persisted = { screen: 'timer', ...snapshot }; },
  }));
  await settle();

  runtime.now = start + 1440_000;
  emitAppState('background');
  runtime.now = start + 1560_000;
  emitAppState('active');
  mount.render();
  assert.strictEqual(runtime.alerts.length, 1);
  const logIt = runtime.alerts[0].buttons.find((button: { text: string }) => button.text === 'Log it');
  assert.ok(logIt?.onPress, 'foreground return shows the production Log it action');
  assert.strictEqual(runtime.alerts[0].message, 'You were away for 2m. If an urge pulled you away, tap Log it: up to 2m comes off your focus time. Not now keeps it as focus.', 'the foreground prompt names the amount that can come off');

  runtime.now = start + 1860_000;
  logIt.onPress();
  logIt.onPress();
  mount.render();
  await settle();
  const corrected = runtime.progress.at(-1);
  assert.strictEqual(corrected.accumulatedMs, 1_740_000);
  assert.strictEqual(corrected.pauses.length, 1);
  assert.strictEqual(corrected.pauses[0].startTime, start + 1440_000);
  assert.strictEqual(corrected.pauses[0].pausedAtElapsedSeconds, 1440);
  assert.strictEqual(persisted.accumulatedMs, 1_740_000, 'corrected state reaches the real progress callback boundary');
  assert.deepStrictEqual(runtime.scheduler.scheduled.map((call: { delay: number }) => call.delay), [2400, 660]);
  assert.strictEqual(runtime.scheduler.active.size, 1, 'the corrected timer leaves exactly one nudge');
  mount.unmount();
}));

test('TimerView cold-resume delayed Log it uses the saved departure and preserves quick-response target floor', async () => withRuntime(async () => {
  const start = runtime.now;
  const leaveStart = start + 1440_000;
  runtime.now = start + 1560_000;
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 0, pauses: [] },
    resumeState: runningResumeState({ leaveStart, runStartMs: start }),
    idleReminderEnabled: false,
  }));
  assert.strictEqual(runtime.alerts.length, 1, 'cold resume reconciles the saved leave immediately');
  assert.strictEqual(runtime.alerts[0].message, 'You were away for 2m. If an urge pulled you away, tap Log it: up to 2m comes off your focus time. Not now keeps it as focus.', 'the cold-resume prompt names the amount that can come off');
  const quickLog = runtime.alerts[0].buttons.find((button: { text: string }) => button.text === 'Log it');
  runtime.now = start + 1562_000;
  quickLog?.onPress?.();
  quickLog?.onPress?.();
  mount.render();
  await settle();
  assert.strictEqual(runtime.progress.at(-1).accumulatedMs, 1_500_000, 'the established target floor remains for a quick reply');
  assert.strictEqual(runtime.progress.at(-1).pauses.length, 1, 'a duplicate response records the leave once');
  assert.strictEqual(runtime.progress.at(-1).pauses[0].startTime, leaveStart);
  mount.unmount();
}));

test('TimerView at-or-over Log it calls push cancellation and invalidates its captured registration predicate', async () => withRuntime(async () => {
  runtime.platform = 'ios';
  const start = runtime.now;
  const owner = deferred<string | null>();
  runtime.syncUserIdPromise = owner.promise;
  runtime.liveActivityStartResults.push(Promise.resolve('activity-over'));
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 0, pauses: [] },
    resumeState: runningResumeState(),
  }));
  await settle();
  emitLiveActivityToken({ activityId: 'activity-over', token: 'token-over' });
  await settle();
  const pendingRegistration = runtime.pushRegistrationCalls[0];
  assert.strictEqual(typeof pendingRegistration?.expectedUserId?.then, 'function', 'owner lookup remains pending');
  assert.strictEqual(typeof pendingRegistration?.isStillCurrent, 'function', 'TimerView passes a currentness predicate');
  assert.strictEqual(pendingRegistration.isStillCurrent(), true, 'registration is valid before the correction');

  // Left at 1600s (target already reached), back at 1720s: nothing comes off, so focus stays at 1720s.
  runtime.now = start + 1600_000;
  emitAppState('background');
  runtime.now = start + 1720_000;
  emitAppState('active');
  mount.render();
  assert.strictEqual(
    runtime.alerts[0].message,
    'You were away for 2m. If an urge pulled you away, tap Log it: no focus time comes off, because you had already reached your target. Not now keeps it as focus.',
    'the secured prompt says no focus time comes off',
  );
  const logIt = runtime.alerts[0].buttons.find((button: { text: string }) => button.text === 'Log it');
  const liveActivityUpdatesBeforeLogIt = runtime.liveActivityUpdates.length;
  logIt.onPress();
  mount.render();
  await settle();

  assert.ok(runtime.liveActivityUpdates.length > liveActivityUpdatesBeforeLogIt, 'Log it triggers a new recorded Live Activity update call');
  assert.strictEqual(runtime.liveActivityUpdates.at(-1)[1], 1720, 'the latest recorded Live Activity update call receives the corrected 1720s focus');
  assert.deepStrictEqual(runtime.cancelLiveActivityPushCalls, ['activity-over'], 'at or over target: TimerView calls the cancellation helper');
  assert.strictEqual(runtime.pushRegistrationCalls.length, 1, 'at or over target: no additional registration-helper call is made');
  owner.resolve('account-a');
  await settle();
  assert.strictEqual(pendingRegistration.isStillCurrent(), false, 'captured predicate is false after owner lookup resolves');
  mount.unmount();
}));

test('TimerView does not call push registration for a buffered token after at-or-over Log it', async () => withRuntime(async () => {
  runtime.platform = 'ios';
  const start = runtime.now;
  const startResult = deferred<string | null>();
  runtime.liveActivityStartResults.push(startResult.promise);
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 0, pauses: [] },
    resumeState: runningResumeState(),
  }));
  await settle();

  // The activity ID is not available yet, so this token is buffered by TimerView.
  emitLiveActivityToken({ activityId: 'activity-late-token', token: 'token-late' });
  runtime.now = start + 1600_000;
  emitAppState('background');
  runtime.now = start + 1720_000;
  emitAppState('active');
  mount.render();
  const logIt = runtime.alerts[0].buttons.find((button: { text: string }) => button.text === 'Log it');
  assert.ok(logIt);
  logIt.onPress?.();
  mount.render();
  await settle();

  startResult.resolve('activity-late-token');
  await settle();
  assert.strictEqual(runtime.pushRegistrationCalls.length, 0, 'the buffered token causes no registration-helper call after the correction');
  mount.unmount();
}));

test('TimerView Extend after at-or-over Log it calls push registration with the new target', async () => withRuntime(async () => {
  runtime.platform = 'ios';
  const start = runtime.now;
  runtime.liveActivityStartResults.push(Promise.resolve('activity-extend'));
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 0, pauses: [] },
    resumeState: runningResumeState(),
  }));
  await settle();
  emitLiveActivityToken({ activityId: 'activity-extend', token: 'token-extend' });
  await settle();

  runtime.now = start + 1600_000;
  emitAppState('background');
  runtime.now = start + 1720_000;
  emitAppState('active');
  mount.render();
  const logIt = runtime.alerts[0].buttons.find((button: { text: string }) => button.text === 'Log it');
  logIt.onPress();
  mount.render();
  await settle();
  assert.deepStrictEqual(runtime.cancelLiveActivityPushCalls, ['activity-extend'], 'at or over target: Log it calls the cancellation helper');
  const registrationsBefore = runtime.pushRegistrationCalls.length;

  pressByLabel(mount.tree, 'Extend target by 1 minute');
  mount.render();
  await settle();
  // The target effect can also call registration on this change, so the count may rise by more than one.
  assert.ok(runtime.pushRegistrationCalls.length > registrationsBefore, 'an explicit extension calls the registration helper');
  assert.strictEqual(runtime.pushRegistrationCalls.at(-1).targetMinutes, 26, 'the latest registration call uses the new target');
  mount.unmount();
}));

test('TimerView Log it that drops focus under a raised target calls push registration and lets the target chime replay', async () => withRuntime(async () => {
  runtime.platform = 'ios';
  const start = runtime.now;
  runtime.liveActivityStartResults.push(Promise.resolve('activity-rearm'));
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 0, pauses: [] },
    resumeState: runningResumeState(),
  }));
  await settle();
  emitLiveActivityToken({ activityId: 'activity-rearm', token: 'token-rearm' });
  await settle();

  // Focus reaches the 25m target and the chime plays; the target is then extended to 27m.
  runtime.now = start + 1500_000;
  emitAppState('active');
  mount.render();
  assert.deepStrictEqual(runtime.sounds, ['targetReached']);
  pressByLabel(mount.tree, 'Extend target by 1 minute');
  mount.render();
  pressByLabel(mount.tree, 'Extend target by 1 minute');
  mount.render();
  await settle();
  const registrationsBeforeLogIt = runtime.pushRegistrationCalls.length;

  // Left at 1500s, back at 1560s: 1m away, and focus is still under the 27m target on return.
  emitAppState('background');
  runtime.now = start + 1560_000;
  emitAppState('active');
  mount.render();
  assert.strictEqual(
    runtime.alerts[0].message,
    'You were away for 1m. If an urge pulled you away, tap Log it: up to 1m comes off your focus time. Not now keeps it as focus.',
  );
  const logIt = runtime.alerts[0].buttons.find((button: { text: string }) => button.text === 'Log it');
  logIt.onPress();
  mount.render();
  await settle();

  assert.strictEqual(runtime.liveActivityUpdates.at(-1)[1], 1500, 'the latest recorded Live Activity update call receives the corrected 1500s focus');
  assert.strictEqual(runtime.pushRegistrationCalls.length, registrationsBeforeLogIt + 1, 'under target: TimerView makes one additional registration-helper call');
  const registrationCall = runtime.pushRegistrationCalls.at(-1);
  assert.strictEqual(registrationCall.activityId, 'activity-rearm');
  assert.strictEqual(registrationCall.targetMinutes, 27);
  assert.strictEqual(registrationCall.virtualStartDate.getTime(), start + 60_000, 'virtual start = correction time minus 1500s of focus');
  assert.deepStrictEqual(runtime.cancelLiveActivityPushCalls, [], 'under target: no cancellation-helper call is recorded');

  // Focus runs on to the 27m target: the chime plays again for this crossing.
  runtime.now = start + 1680_000;
  emitAppState('active');
  mount.render();
  assert.deepStrictEqual(runtime.sounds, ['targetReached', 'targetReached']);
  mount.unmount();
}));

test('TimerView rebases a buffered token deadline from the latest paused-to-running timer refs', async () => withRuntime(async () => {
  runtime.platform = 'ios';
  const start = runtime.now;
  const startResult = deferred<string | null>();
  runtime.liveActivityStartResults.push(startResult.promise);
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 300, pauses: [] },
    resumeState: runningResumeState({
      repState: 'paused', accumulatedMs: 300_000, runStartMs: null,
      pauseStart: start - 10_000,
    }),
  }));
  assert.strictEqual(runtime.liveActivityStarts.length, 1);
  assert.deepStrictEqual(runtime.liveActivityStarts[0].slice(4), [300, 900, true]);
  emitLiveActivityToken({ activityId: 'activity-resumed', token: 'early-token' });
  emitLiveActivityToken({ activityId: 'activity-resumed', token: 'early-token' });
  emitLiveActivityToken({ activityId: 'unknown-activity', token: 'ignored-token' });
  runtime.now = start + 10_000;
  pressByLabel(mount.tree, 'Resume timer');
  mount.render();
  runtime.now = start + 20_000;
  startResult.resolve('activity-resumed');
  await settle();

  assert.strictEqual(runtime.pushRegistrationCalls.length, 1);
  assert.strictEqual(await runtime.pushRegistrationCalls[0].expectedUserId, 'account-a', 'the owner captured at rep start must travel with the registration call');
  assert.strictEqual(runtime.pushRegistrationCalls[0].virtualStartDate.getTime(), start - 290_000,
    'registration-call deadline is based on 310 focused seconds at resolution, not the 300-second mount snapshot');
  emitLiveActivityToken({ activityId: 'unknown-after-start', token: 'ignored-after-start' });
  assert.strictEqual(runtime.pushRegistrationCalls.length, 1, 'tokens for unknown activities do not cause another registration-helper call after the start ID resolves');
  assert.strictEqual(runtime.liveActivityUpdates.at(-1)[1], 310);
  mount.unmount();
}));

test('TimerView starts restored paused, urge, and running Live Activities with matching first-frame inputs', async () => withRuntime(async () => {
  runtime.platform = 'ios';
  const states = [
    { repState: 'paused', initialIsPaused: true },
    { repState: 'urge', initialIsPaused: true },
    { repState: 'running', initialIsPaused: false },
  ];
  for (const item of states) {
    const mount = mountTimer(makeProps({
      sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 300, pauses: [] },
      resumeState: runningResumeState({ repState: item.repState, accumulatedMs: 300_000, runStartMs: null }),
    }));
    const args = runtime.liveActivityStarts.at(-1);
    assert.strictEqual(args?.[4], 300);
    assert.strictEqual(args?.[6], item.initialIsPaused);
    mount.unmount();
    await settle();
  }
}));

test('TimerView ignores token startup after cleanup and handles null or rejected starts without calling push registration', async () => withRuntime(async () => {
  runtime.platform = 'ios';
  const pending = deferred<string | null>();
  runtime.liveActivityStartResults.push(pending.promise);
  const mount = mountTimer(makeProps({ resumeState: runningResumeState() }));
  emitLiveActivityToken({ activityId: 'late-activity', token: 'late-token' });
  mount.unmount();

  // A replacement screen may start before the abandoned native promise settles.
  const replacement = mountTimer(makeProps({ resumeState: runningResumeState() }));
  await settle();
  emitLiveActivityToken({ activityId: 'activity-2', token: 'current-token' });
  await settle();
  pending.resolve('late-activity');
  await settle();
  assert.ok(runtime.liveActivityEnds.includes('late-activity'));
  assert.ok(runtime.endRepLiveActivityCalls.includes('late-activity'), 'start-then-discard calls endRepLiveActivity for the late activity');
  assert.deepStrictEqual(runtime.pushRegistrationCalls.map((item: { activityId: string }) => item.activityId), ['activity-2']);
  assert.strictEqual(runtime.progress.some((snapshot: any) => snapshot.liveActivityId === 'late-activity'), false);
  replacement.unmount();

  resetRuntime();
  runtime.platform = 'ios';
  runtime.liveActivityStartResults.push(Promise.resolve(null));
  const nullStart = mountTimer(makeProps({ resumeState: runningResumeState() }));
  await settle();
  nullStart.unmount();
  assert.strictEqual(runtime.pushRegistrationCalls.length, 0);

  runtime.liveActivityStartResults.push(Promise.reject(new Error('native start failed')));
  const rejectedStart = mountTimer(makeProps({ resumeState: runningResumeState() }));
  await settle();
  rejectedStart.unmount();
  assert.strictEqual(runtime.pushRegistrationCalls.length, 0);
}));

test('TimerView unmount calls endRepLiveActivity for the activity it ends', async () => withRuntime(async () => {
  runtime.platform = 'ios';
  runtime.liveActivityStartResults.push(Promise.resolve('activity-unmount'));
  const mount = mountTimer(makeProps({ resumeState: runningResumeState() }));
  await settle();
  mount.unmount();
  assert.ok(runtime.liveActivityEnds.includes('activity-unmount'));
  assert.ok(runtime.endRepLiveActivityCalls.includes('activity-unmount'));
}));

test('TimerView finish calls endRepLiveActivity once the rep leaves the screen', async () => withRuntime(async () => {
  runtime.platform = 'ios';
  runtime.liveActivityStartResults.push(Promise.resolve('activity-finish'));
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 1500, pauses: [] },
    resumeState: runningResumeState(),
  }));
  await settle();
  pressByLabel(mount.tree, 'Finish rep');
  mount.unmount(); // AppRoot navigates to Rate, which unmounts the timer
  await settle();
  assert.ok(runtime.liveActivityEnds.includes('activity-finish'));
  assert.ok(runtime.endRepLiveActivityCalls.includes('activity-finish'));
}));

test('TimerView leave calls endRepLiveActivity once the rep leaves the screen', async () => withRuntime(async () => {
  runtime.platform = 'ios';
  runtime.liveActivityStartResults.push(Promise.resolve('activity-leave'));
  let left = false;
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 600, pauses: [] },
    resumeState: runningResumeState(),
    onLeaveEarly: () => { left = true; },
  }));
  await settle();
  findElement(mount.tree, node => node.props?.label === 'Leave early').props.onPress();
  mount.render();
  findElement(mount.tree, node => node.props?.title === 'Leave this rep?').props.onConfirm();
  mount.render();
  pressByLabel(mount.tree, "Had to go, life stuff. Escaped if you had an urge and didn't come back.");
  assert.ok(left, 'the leave choice reports the rep as left early');
  mount.unmount(); // AppRoot navigates to Rate, which unmounts the timer
  await settle();
  assert.ok(runtime.liveActivityEnds.includes('activity-leave'));
  assert.ok(runtime.endRepLiveActivityCalls.includes('activity-leave'));
}));

type LeaveArgs = [number, SessionData['pauses'], RepOutcome | undefined, unknown, number];

function openLeaveChoices(mount: ReturnType<typeof mountTimer>) {
  findElement(mount.tree, node => node.props?.label === 'Leave early').props.onPress();
  mount.render();
  findElement(mount.tree, node => node.props?.title === 'Leave this rep?').props.onConfirm();
  mount.render();
}

test('TimerView "Had to go" caption and label say an urge without a return is Escaped', async () => withRuntime(async () => {
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 600, pauses: [] },
    resumeState: runningResumeState(),
  }));
  await settle();
  openLeaveChoices(mount);
  assert.ok(findElement(mount.tree, node => node.props?.children === "Escaped if you had an urge and didn't come back."), 'the Had to go caption states the urge rule');
  assert.ok(findElement(mount.tree, node => node.props?.accessibilityLabel === "Had to go, life stuff. Escaped if you had an urge and didn't come back."), 'the Had to go label matches the caption');
  mount.unmount();
}));

test('TimerView "Had to go" with no urge derives a Clean rep', async () => withRuntime(async () => {
  const leaves: LeaveArgs[] = [];
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 600, pauses: [] },
    resumeState: runningResumeState(),
    onLeaveEarly: (...args: LeaveArgs) => { leaves.push(args); },
  }));
  await settle();
  openLeaveChoices(mount);
  pressByLabel(mount.tree, "Had to go, life stuff. Escaped if you had an urge and didn't come back.");
  assert.strictEqual(leaves.length, 1);
  const [elapsed, pauses, outcome, , targetMinutes] = leaves[0];
  assert.deepStrictEqual(pauses, []);
  assert.strictEqual(deriveLiveRepOutcome({ pauses, durationSeconds: elapsed, targetDurationMinutes: targetMinutes, endTime: runtime.now, outcome }), 'completed');
  mount.unmount();
}));

test('TimerView "Had to go" after an urge with no return derives an Escaped rep', async () => withRuntime(async () => {
  const leaves: LeaveArgs[] = [];
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 600, pauses: [] },
    resumeState: runningResumeState(),
    onLeaveEarly: (...args: LeaveArgs) => { leaves.push(args); },
  }));
  await settle();
  pressByLabel(mount.tree, 'I want to escape. Start an urge surf');
  mount.render();
  openLeaveChoices(mount);
  pressByLabel(mount.tree, "Had to go, life stuff. Escaped if you had an urge and didn't come back.");
  assert.strictEqual(leaves.length, 1);
  const [elapsed, pauses, outcome, , targetMinutes] = leaves[0];
  assert.ok(pauses?.some(pause => pause.type === 'urge'), 'the open urge is recorded before Had to go');
  assert.strictEqual(deriveLiveRepOutcome({ pauses, durationSeconds: elapsed, targetDurationMinutes: targetMinutes, endTime: runtime.now, outcome }), 'failed');
  mount.unmount();
}));

test('TimerView "Had to go" after a long urge with no return saves Escaped, not Returned', async () => withRuntime(async () => {
  const leaves: LeaveArgs[] = [];
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 600, pauses: [] },
    resumeState: runningResumeState(),
    onLeaveEarly: (...args: LeaveArgs) => { leaves.push(args); },
  }));
  await settle();
  pressByLabel(mount.tree, 'I want to escape. Start an urge surf');
  mount.render();
  runtime.now += 6 * 60 * 1000; // still in the urge six minutes later: Return to task was never pressed
  openLeaveChoices(mount);
  pressByLabel(mount.tree, "Had to go, life stuff. Escaped if you had an urge and didn't come back.");
  assert.strictEqual(leaves.length, 1);
  const [elapsed, pauses, outcome, , targetMinutes] = leaves[0];
  assert.strictEqual(deriveLiveRepOutcome({ pauses, durationSeconds: elapsed, targetDurationMinutes: targetMinutes, endTime: runtime.now, outcome }), 'failed');
  mount.unmount();
}));

test('TimerView "Had to go" mid-urge still derives Returned when an earlier comeback already banked', async () => withRuntime(async () => {
  const leaves: LeaveArgs[] = [];
  const earlierComeback = { type: 'urge' as const, startTime: runtime.now - 9 * 60 * 1000, durationSeconds: 30, pausedAtElapsedSeconds: 60, returnedToFocusAtElapsedSeconds: 60 };
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 600, pauses: [earlierComeback] },
    resumeState: runningResumeState({ accumulatedMs: 600_000 }),
    onLeaveEarly: (...args: LeaveArgs) => { leaves.push(args); },
  }));
  await settle();
  pressByLabel(mount.tree, 'I want to escape. Start an urge surf');
  mount.render();
  runtime.now += 6 * 60 * 1000;
  openLeaveChoices(mount);
  pressByLabel(mount.tree, "Had to go, life stuff. Escaped if you had an urge and didn't come back.");
  assert.strictEqual(leaves.length, 1);
  const [elapsed, pauses, outcome, , targetMinutes] = leaves[0];
  assert.strictEqual(outcome, undefined, 'an earlier banked comeback leaves the saved outcome to the normal rule');
  assert.strictEqual(deriveLiveRepOutcome({ pauses, durationSeconds: elapsed, targetDurationMinutes: targetMinutes, endTime: runtime.now, outcome }), 'returned');
  mount.unmount();
}));

test('TimerView "Had to go" during a valid Pause saves a valid pause, not an urge, so the rep stays Clean', async () => withRuntime(async () => {
  const leaves: LeaveArgs[] = [];
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 600, pauses: [] },
    resumeState: runningResumeState(),
    onLeaveEarly: (...args: LeaveArgs) => { leaves.push(args); },
  }));
  await settle();
  pressByLabel(mount.tree, 'Pause');
  mount.render();
  runtime.now += 2 * 60 * 1000; // paused for two minutes; no urge was ever started
  openLeaveChoices(mount);
  pressByLabel(mount.tree, "Had to go, life stuff. Escaped if you had an urge and didn't come back.");
  assert.strictEqual(leaves.length, 1);
  const [elapsed, pauses, outcome, , targetMinutes] = leaves[0];
  assert.deepStrictEqual(pauses?.map(pause => pause.type), ['valid'], 'the open pause is saved as valid, not as an urge');
  assert.strictEqual(deriveLiveRepOutcome({ pauses, durationSeconds: elapsed, targetDurationMinutes: targetMinutes, endTime: runtime.now, outcome }), 'completed');
  mount.unmount();
}));

test('TimerView relaunch into paused cancels the persisted idle nudge and schedules none', async () => withRuntime(async () => {
  runtime.scheduler.active.add('persisted-nudge');
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 600, pauses: [] },
    resumeState: runningResumeState({ repState: 'paused', idleNudgeId: 'persisted-nudge' }),
    idleReminderEnabled: true,
  }));
  await settle();
  assert.deepStrictEqual(runtime.scheduler.cancellations.map((call: any) => call.id), ['persisted-nudge']);
  assert.strictEqual(runtime.scheduler.scheduled.length, 0);
  assert.strictEqual(runtime.scheduler.active.size, 0);
  mount.unmount();
}));

test('TimerView relaunch into urge cancels the persisted idle nudge and schedules none', async () => withRuntime(async () => {
  runtime.scheduler.active.add('persisted-nudge');
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 600, pauses: [] },
    resumeState: runningResumeState({ repState: 'urge', pauseStart: runtime.now - 5_000, idleNudgeId: 'persisted-nudge' }),
    idleReminderEnabled: true,
  }));
  await settle();
  assert.deepStrictEqual(runtime.scheduler.cancellations.map((call: any) => call.id), ['persisted-nudge']);
  assert.strictEqual(runtime.scheduler.scheduled.length, 0);
  assert.strictEqual(runtime.scheduler.active.size, 0);
  mount.unmount();
}));

test('TimerView relaunch into running replaces the persisted idle nudge with one fresh request from current elapsed', async () => withRuntime(async () => {
  runtime.scheduler.active.add('persisted-nudge');
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 600, pauses: [] },
    resumeState: runningResumeState({ accumulatedMs: 600_000, runStartMs: runtime.now, idleNudgeId: 'persisted-nudge' }),
    idleReminderEnabled: true,
  }));
  await settle();
  assert.deepStrictEqual(runtime.scheduler.cancellations.map((call: any) => call.id), ['persisted-nudge']);
  // 25 min target + 15 min buffer - 10 min elapsed
  assert.deepStrictEqual(runtime.scheduler.scheduled.map((call: any) => call.delay), [1800]);
  assert.deepStrictEqual([...runtime.scheduler.active], ['nudge-1']);
  mount.unmount();
}));

test('TEM-292: the finish-early sheet is a VoiceOver modal and hides the timer behind it until Keep going', async () => withRuntime(async () => {
  const mount = mountTimer(makeProps());
  await settle();
  openFinishEarlySheet(mount);

  const sheet = findElement(mount.tree, node => node.props?.accessibilityViewIsModal === true);
  assert.ok(sheet, 'the sheet overlay is accessibilityViewIsModal');
  assert.ok(findElement(sheet, node => node.props?.children === 'Finish this rep early?'), 'the modal holds the sheet title');
  const hidden = collectNodes(mount.tree, node => node.props?.accessibilityElementsHidden === true);
  assert.ok(hidden.some(root => findElement(root, node => node.props?.accessibilityLabel === 'Pause')), 'Pause is hidden while the sheet is open');
  assert.ok(hidden.some(root => findElement(root, node => node.props?.label === 'Leave early')), 'Leave early is hidden while the sheet is open');
  assert.ok(hidden.every(root => root.props.importantForAccessibility === 'no-hide-descendants'), 'Android hides the same containers');
  assert.ok(!hidden.some(root => findElement(root, node => node.props?.accessibilityViewIsModal === true)), 'the sheet itself is never hidden');
  const scrim = findElement(sheet, node => node.props?.style?.backgroundColor === 'rgba(247,244,240,0.85)');
  assert.ok(scrim, 'the tap-only scrim is in the sheet overlay');
  assert.strictEqual(scrim.props.accessible, false, 'the tap-only scrim is skipped by VoiceOver');

  pressByText(mount.tree, 'Keep going');
  mount.render();
  assert.strictEqual(findElement(mount.tree, node => node.props?.accessibilityViewIsModal === true), null, 'the sheet is gone after Keep going');
  assert.strictEqual(collectNodes(mount.tree, node => node.props?.accessibilityElementsHidden === true).length, 0, 'the timer is visible to assistive tech again');
  mount.unmount();
}));

test('TEM-292: a backdrop tap dismisses with press-region semantics', async () => withRuntime(async () => {
  const mount = mountTimer(makeProps());
  await settle();
  openFinishEarlySheet(mount);
  const scrim = findElement(mount.tree, node => node.props?.style?.backgroundColor === 'rgba(247,244,240,0.85)');
  assert.ok(scrim, 'the finish-early sheet has a backdrop');
  assert.strictEqual(scrim.type, 'Pressable', 'the backdrop uses tap-region semantics');
  assert.strictEqual(typeof scrim.props.onPress, 'function', 'a tap dismisses the sheet');
  assert.strictEqual(scrim.props.onStartShouldSetResponder, undefined, 'the backdrop does not own drags that end over the sheet');
  scrim.props.onPress();
  mount.render();
  assert.strictEqual(findElement(mount.tree, node => node.props?.accessibilityViewIsModal === true), null, 'a backdrop tap closes the sheet');
  mount.unmount();
}));

test('TEM-292: web backdrop uses pointer-release semantics without joining keyboard focus', async () => withRuntime(async () => {
  runtime.platform = 'web';
  const mount = mountTimer(makeProps());
  await settle();
  openFinishEarlySheet(mount);
  const scrim = findElement(mount.tree, node => node.props?.style?.backgroundColor === 'rgba(247,244,240,0.85)');
  assert.ok(scrim, 'the web finish-early sheet has a backdrop');
  assert.strictEqual(scrim.props.onPress, undefined, 'the web backdrop is not a focusable Pressable');
  assert.strictEqual(typeof scrim.props.onPointerUp, 'function', 'a pointer release over the scrim dismisses the sheet');
  assert.strictEqual(scrim.props.onClick, undefined, 'the backdrop has no keyboard-activated click behavior');
  assert.strictEqual(scrim.props.tabIndex, undefined, 'the backdrop is omitted from the web keyboard focus order');
  scrim.props.onPointerUp();
  mount.render();
  assert.strictEqual(findElement(mount.tree, node => node.props?.accessibilityViewIsModal === true), null, 'a web backdrop click closes the sheet');
  mount.unmount();
}));

test('TEM-292: the start intro is removed while the finish-early sheet is open', async () => withRuntime(async () => {
  const mount = mountTimer(makeProps({ startBadge: { repNumber: 1, consistencyLabel: 'Week 1' } }));
  try {
    await settle();
    assert.ok(findElement(mount.tree, node => node.props?.children === 'Now training'), 'the start intro is visible before opening the sheet');

    openFinishEarlySheet(mount);

    assert.ok(findElement(mount.tree, node => node.props?.children === 'Finish this rep early?'), 'the finish-early sheet is open');
    assert.strictEqual(findElement(mount.tree, node => node.props?.children === 'Now training'), null, 'the start intro is removed while the sheet is open');
    pressByText(mount.tree, 'Keep going');
    mount.render();
    assert.strictEqual(findElement(mount.tree, node => node.props?.accessibilityViewIsModal === true), null, 'the sheet is gone after Keep going');
    assert.ok(findElement(mount.tree, node => node.props?.children === 'Now training'), 'the start intro is visible again after dismissing the sheet');
  } finally {
    mount.unmount();
  }
}));
test('TEM-318: the finish-early sheet says Escaped when an urge has no return recorded', async () => withRuntime(async () => {
  const mount = mountTimer(makeProps({
    sessionConfig: {
      mode: 'Focus',
      targetDurationMinutes: 25,
      durationSeconds: 600,
      pauses: [{ type: 'urge', startTime: runtime.now - 60 * 1000, durationSeconds: 30, pausedAtElapsedSeconds: 30 }],
    },
    resumeState: runningResumeState(),
  }));
  try {
    await settle();
    openFinishEarlySheet(mount);
    const copy = findElement(mount.tree, node => Array.isArray(node.props?.children) && node.props.children.includes('You had an urge with no return recorded. Logs as Escaped.'));
    assert.ok(copy, 'an urge with no recorded return says it logs as Escaped');
  } finally {
    mount.unmount();
  }
}));

test('TEM-292: VoiceOver focus moves to the finish-early title on open and back to the trigger on close', async () => withRuntime(async () => {
  runtime.platform = 'ios';
  const mount = mountTimer(makeProps());
  await settle();
  openFinishEarlySheet(mount);
  await waitMs(FOCUS_SETTLE_MS);
  const title = findElement(mount.tree, node => node.props?.children === 'Finish this rep early?');
  assert.deepStrictEqual(runtime.focusCalls.at(-1), { node: title, eventType: 'focus' }, 'focus lands on the sheet title once it has slid in');

  pressByText(mount.tree, 'Keep going');
  mount.render();
  await waitMs(FOCUS_SETTLE_MS);
  const trigger = findElement(mount.tree, node => node.props?.accessibilityLabel === "I'm done early. Finish the rep now");
  assert.deepStrictEqual(runtime.focusCalls.at(-1), { node: trigger, eventType: 'focus' }, 'focus returns to the trigger once the sheet closes');
  assert.deepStrictEqual(runtime.legacyFocusCalls, [], 'the deprecated setAccessibilityFocus is never called');
  mount.unmount();
}));

// Reads the sheet panel's enter and exit timing from the rendered overlay.
function finishEarlySheetTiming(mount: ReturnType<typeof mountTimer>) {
  const overlay = findElement(mount.tree, node => node.props?.accessibilityViewIsModal === true);
  assert.ok(overlay, 'the finish-early sheet overlay is rendered');
  const panel = findElement(overlay, node => node.props?.entering?.kind === 'SlideInDown');
  assert.ok(panel, 'the sheet panel slides in');
  assert.strictEqual(panel.props.exiting.kind, 'FadeOut', 'the sheet panel fades out');
  return { enter: panel.props.entering.durationMs, exit: panel.props.exiting.durationMs };
}

test('TEM-292: the finish-early sheet keeps its reduced-motion timing', async () => withRuntime(async () => {
  const mount = mountTimer(makeProps());
  try {
    await settle();
    openFinishEarlySheet(mount);
    // withRuntime turns reduce motion on: the sheet enters and exits at motion.duration.instant.
    assert.deepStrictEqual(finishEarlySheetTiming(mount), { enter: 0, exit: 0 });
    // Flipping the flag off shows the reduced timing comes from the flag, not a constant.
    runtime.reduceMotion = false;
    mount.render();
    assert.deepStrictEqual(finishEarlySheetTiming(mount), { enter: 280, exit: 130 });
  } finally {
    mount.unmount(); // a failed assertion must still clear the sheet's focus timer
  }
}));

test('TEM-292: Finish rep and Keep going keep their labels and 44pt minimum targets', async () => withRuntime(async () => {
  const mount = mountTimer(makeProps());
  await settle();
  openFinishEarlySheet(mount);
  for (const label of ['Finish rep', 'Keep going']) {
    const button = findElement(mount.tree, node => typeof node.props?.onPress === 'function' && findElement(node, child => child.props?.children === label) !== null);
    assert.ok(button, `"${label}" button is in the sheet`);
    const minHeight = Number(/min-h-\[(\d+)px\]/.exec(button.props.className)?.[1]);
    assert.ok(minHeight >= 44, `"${label}" keeps a 44pt minimum height`);
  }
  mount.unmount();
}));

test('TEM-292: the finish-early focus move is skipped on web, where react-native-web has no sendAccessibilityEvent', async () => withRuntime(async () => {
  runtime.platform = 'web';
  const mount = mountTimer(makeProps());
  await settle();
  openFinishEarlySheet(mount);
  await waitMs(FOCUS_SETTLE_MS);
  pressByText(mount.tree, 'Keep going');
  mount.render();
  await waitMs(FOCUS_SETTLE_MS);
  assert.deepStrictEqual(runtime.focusCalls, [], 'react-native-web has no sendAccessibilityEvent, so web must not call it');
  mount.unmount();
}));

// TEM-320: the comeback line is the timer's only return status, so its wording, banking point, and size are pinned here.
const RETURN_AT_2_30 = { type: 'urge' as const, startTime: 1_700_000_000_000, durationSeconds: 30, pausedAtElapsedSeconds: 120, returnedToFocusAtElapsedSeconds: 150 };
const RETURN_SESSION_BASE = {
  id: 'timer-comeback',
  type: 'Focus' as const,
  mode: 'Light' as const,
  depth: 'Deep' as const,
  startTime: 1_700_000_000_000,
  endTime: 1_700_000_000_000,
  durationSeconds: 0,
  targetDurationMinutes: 25,
  goal: 'Comeback',
  rating: { focus: 'Strong' as const, energyAfter: 'Stable' as const, distraction: 'Low' as const },
};

function comebackLineIn(tree: any) {
  return findElement(tree, node => typeof node.props?.children === 'string' && /return in progress$|^Return banked/.test(node.props.children));
}

// Mounts a running 25-minute rep that has been going for `elapsedSeconds`, with the 2:30 return already pressed.
function mountComebackAt(elapsedSeconds: number) {
  return mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: elapsedSeconds, pauses: [RETURN_AT_2_30] },
    resumeState: runningResumeState({ accumulatedMs: elapsedSeconds * 1000, runStartMs: runtime.now }),
  }));
}

test('TEM-320: TimerView comeback line shows the time left until the return banks, then the banked text', async () => withRuntime(async () => {
  // A 25-minute plan needs 5 minutes back on task: the 2:30 return banks at 7:30 elapsed.
  const beforeBank = mountComebackAt(200);
  await settle();
  assert.strictEqual(comebackLineIn(beforeBank.tree)?.props.children, 'Stay focused 5 min more · return in progress');
  beforeBank.unmount();

  const oneSecondShort = mountComebackAt(449);
  await settle();
  assert.strictEqual(comebackLineIn(oneSecondShort.tree)?.props.children, 'Stay focused under a min more · return in progress');
  // The banked text and scoring flip at the same second.
  assert.strictEqual(trainingMetrics.hasMeaningfulReturn({ ...RETURN_SESSION_BASE, durationSeconds: 449, pauses: [RETURN_AT_2_30] }), false);
  oneSecondShort.unmount();

  const banked = mountComebackAt(450);
  await settle();
  assert.strictEqual(comebackLineIn(banked.tree)?.props.children, 'Return banked · the comeback counts');
  assert.strictEqual(trainingMetrics.hasMeaningfulReturn({ ...RETURN_SESSION_BASE, durationSeconds: 450, pauses: [RETURN_AT_2_30] }), true);
  banked.unmount();
}));

test('TEM-320: TimerView countdown uses the longest of multiple recorded returns', async () => withRuntime(async () => {
  const pauses = [
    { ...RETURN_AT_2_30, startTime: RETURN_AT_2_30.startTime - 120_000, pausedAtElapsedSeconds: 30, returnedToFocusAtElapsedSeconds: 60 },
    { ...RETURN_AT_2_30, startTime: RETURN_AT_2_30.startTime + 120_000, pausedAtElapsedSeconds: 170, returnedToFocusAtElapsedSeconds: 200 },
  ];
  const mount = mountTimer(makeProps({
    sessionConfig: { mode: 'Focus', targetDurationMinutes: 25, durationSeconds: 250, pauses },
    resumeState: runningResumeState({ accumulatedMs: 250_000, runStartMs: runtime.now }),
  }));
  await settle();

  assert.strictEqual(comebackLineIn(mount.tree)?.props.children, 'Stay focused 2 min more · return in progress');
  mount.unmount();
}));

test('TEM-320: TimerView comeback line stays one line in tabular numerals at text-sm, with a 12px shrink floor', async () => withRuntime(async () => {
  const mount = mountComebackAt(200);
  await settle();
  const line = comebackLineIn(mount.tree);
  assert.ok(line, 'the comeback line is rendered on the timer');
  assert.strictEqual(line.props.numberOfLines, 1, 'the comeback line is limited to one line');
  assert.deepStrictEqual(line.props.style?.fontVariant, ['tabular-nums'], 'the countdown digits use tabular numerals');
  assert.match(line.props.className, /^text-sm\b/, 'the comeback line uses the 14px text-sm step, not text-xs 12px');
  assert.strictEqual(line.props.adjustsFontSizeToFit, true, 'the line shrinks to fit on device before it truncates');
  assert.ok(14 * line.props.minimumFontScale >= 12, 'adjustsFontSizeToFit never shrinks the line below 12px');
  mount.unmount();
}));

test('TimerView settles when the parent echoes pause progress after resume', async () => withRuntime(async () => {
  const props = makeProps();
  props.onProgressChange = (snapshot: any) => {
    runtime.progress.push(snapshot);
    if (snapshot.pauses.length) {
      props.sessionConfig = { ...props.sessionConfig, pauses: snapshot.pauses };
      dirty = true;
    }
  };
  const mount = mountTimer(props);
  pressByLabel(mount.tree, 'Pause');
  mount.render();
  runtime.now += 5000;
  pressByLabel(mount.tree, 'Resume timer');
  mount.render();
  assert.strictEqual(runtime.progress.at(-1).pauses.length, 1);
  mount.unmount();
}));
