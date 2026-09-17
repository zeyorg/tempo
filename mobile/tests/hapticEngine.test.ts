import assert from 'assert';

declare function test(name: string, fn: () => void | Promise<void>): void;

const Module = require('module') as {
  _load: (request: string, parent: NodeModule | undefined, isMain: boolean) => unknown;
};

const hapticCalls: string[] = [];
const nativeModule = { play: () => false };
const expoHaptics = {
  ImpactFeedbackStyle: { Light: 'Light', Medium: 'Medium', Heavy: 'Heavy' },
  NotificationFeedbackType: { Success: 'Success' },
  impactAsync: (style: string) => {
    hapticCalls.push(`impact:${style}`);
    return Promise.resolve();
  },
  notificationAsync: (type: string) => {
    hapticCalls.push(`notification:${type}`);
    return Promise.resolve();
  },
};

const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === 'expo') return { requireNativeModule: () => nativeModule };
  if (request === 'expo-haptics') return expoHaptics;
  return originalLoad(request, parent, isMain);
};

const { playHaptic } = require('../src/modules/hapticEngine') as typeof import('../src/modules/hapticEngine');
const { fireHaptic, setHapticsEnabled } = require('../src/shared/lib/haptics') as typeof import('../src/shared/lib/haptics');

// Bootstrap the native-module cache while the test loader is installed. Later
// calls exercise the production fallback without affecting other test files.
playHaptic('start');
Module._load = originalLoad;

test('Expo fallback distinguishes urge-surf completion from a return', () => {
  hapticCalls.length = 0;

  playHaptic('surfComplete');
  playHaptic('return');

  assert.deepStrictEqual(hapticCalls, ['impact:Medium', 'notification:Success']);
});

test('native haptic failure falls back to Expo feedback', () => {
  hapticCalls.length = 0;

  playHaptic('start');

  assert.deepStrictEqual(hapticCalls, ['impact:Light']);
});

test('haptics preference gates production feedback independently of sound', () => {
  hapticCalls.length = 0;
  setHapticsEnabled(false);

  fireHaptic('return');
  assert.deepStrictEqual(hapticCalls, []);

  setHapticsEnabled(true);
  fireHaptic('return');
  assert.deepStrictEqual(hapticCalls, ['notification:Success']);
});
