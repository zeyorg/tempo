import assert from 'assert';
import path from 'path';

declare const test: (name: string, fn: () => void | Promise<void>) => void;

const nativeListeners: Array<(event: { activityId: string; token: string }) => void> = [];
const startArguments: unknown[][] = [];
const startResolvers: Array<(activityId: string | null) => void> = [];
let removedSubscriptions = 0;
const nativeModule = {
  isSupported: () => true,
  startActivity: (...args: unknown[]) => {
    startArguments.push(args);
    return new Promise<string | null>(resolve => startResolvers.push(resolve));
  },
  updateActivity: async () => {},
  endActivity: async () => {},
  endOrphanedActivities: async () => {},
  consumePendingAction: () => null,
  addListener: (_eventName: string, listener: (event: { activityId: string; token: string }) => void) => {
    nativeListeners.push(listener);
    return {
      remove: () => { removedSubscriptions++; },
    };
  },
};

const Module = require('module');
const originalLoad = Module._load;
const liveActivityPath = path.join(__dirname, '../src/modules/liveActivity.ts');
Module._load = function liveActivityTestLoad(request: string, parent: { filename?: string } | null, isMain: boolean) {
  if (request === 'expo' && parent?.filename === liveActivityPath) {
    return { requireNativeModule: () => nativeModule };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const {
  endLiveActivity,
  onLiveActivityPushToken,
  startLiveActivity,
} = require('../src/modules/liveActivity');

function emit(event: { activityId: string; token: string }): void {
  nativeListeners.at(-1)?.(event);
}

test('Live Activity bridge buffers early tokens, filters unknown IDs, and deduplicates delivery', async () => {
  const received: Array<{ activityId: string; token: string }> = [];
  const registrations: Array<{ activityId: string; token: string }> = [];
  const pendingRegistrations: Array<{ activityId: string; token: string }> = [];
  let currentActivityId: string | null = null;
  const register = (event: { activityId: string; token: string }) => {
    if (event.activityId === currentActivityId) registrations.push(event);
  };
  const unsubscribe = onLiveActivityPushToken((event: { activityId: string; token: string }) => {
    received.push(event);
    if (currentActivityId === null) pendingRegistrations.push(event);
    else register(event);
  });

  const runningStart = startLiveActivity('Focus', 1, 25, false, 300, 300, false);
  emit({ activityId: 'activity-running', token: 'push-token-a' });
  emit({ activityId: 'activity-running', token: 'push-token-a' });
  emit({ activityId: 'unmatched-activity', token: 'push-token-ignored' });
  assert.deepStrictEqual(received, [], 'the bridge must hold events until startActivity identifies an activity');
  startResolvers[0]('activity-running');
  assert.strictEqual(await runningStart, 'activity-running');
  currentActivityId = 'activity-running';
  pendingRegistrations.splice(0).forEach(register);
  assert.deepStrictEqual(received, [{ activityId: 'activity-running', token: 'push-token-a' }]);
  assert.deepStrictEqual(registrations, [{ activityId: 'activity-running', token: 'push-token-a' }]);

  emit({ activityId: 'activity-running', token: 'push-token-a' });
  emit({ activityId: 'unknown-after-start', token: 'push-token-ignored' });
  assert.strictEqual(received.length, 1, 'duplicate and unknown token events are ignored');
  assert.strictEqual(registrations.length, 1, 'a repeated token is not registered twice');

  const pausedStart = startLiveActivity('Focus', 1, 25, false, 420, 300, true);
  emit({ activityId: 'activity-paused', token: 'push-token-b' });
  emit({ activityId: 'unmatched-activity', token: 'push-token-ignored' });
  startResolvers[1]('activity-paused');
  assert.strictEqual(await pausedStart, 'activity-paused');
  assert.deepStrictEqual(startArguments[0], ['Focus', 1, 25, false, 300, 300, false]);
  assert.deepStrictEqual(startArguments[1], ['Focus', 1, 25, false, 420, 300, true]);
  assert.deepStrictEqual(received, [
    { activityId: 'activity-running', token: 'push-token-a' },
    { activityId: 'activity-paused', token: 'push-token-b' },
  ]);

  endLiveActivity('activity-running');
  emit({ activityId: 'activity-running', token: 'late-token' });
  assert.strictEqual(received.length, 2, 'ended-activity tokens are not delivered');
  endLiveActivity('activity-paused');
  unsubscribe();
  assert.strictEqual(removedSubscriptions, 1, 'the shared native listener is removed when idle');
});
