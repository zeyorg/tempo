import { Platform } from 'react-native';

type PushTokenEvent = { activityId: string; token: string };

type LiveActivityMod = {
  isSupported(): boolean;
  startActivity(goal: string, repNumber: number, targetMinutes: number, isRecovery: boolean, initialElapsedSeconds: number, wrapUpBufferSeconds: number, initialIsPaused: boolean): Promise<string | null>;
  updateActivity(activityId: string, elapsedSeconds: number, isPaused: boolean, targetMinutes: number, wrapUpBufferSeconds: number): Promise<void>;
  endActivity(activityId: string): Promise<void>;
  endOrphanedActivities(keepActivityId: string | null): Promise<void>;
  consumePendingAction(activityId: string): { action: string; atMs: number } | null;
  addListener(eventName: 'onPushToken', listener: (event: PushTokenEvent) => void): { remove(): void };
};

let _mod: LiveActivityMod | null = null;
let _tried = false;
let nativePushTokenSubscription: { remove(): void } | null = null;
let liveActivityStarts = 0;
let pendingPushTokenEvents: PushTokenEvent[] = [];
const activeActivityIds = new Set<string>();
const pushTokenListeners = new Set<(event: PushTokenEvent) => void>();
const deliveredPushTokens = new Map<string, Set<string>>();

function getMod(): LiveActivityMod | null {
  if (_tried) return _mod;
  _tried = true;
  if (Platform.OS !== 'ios') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireNativeModule } = require('expo');
    _mod = requireNativeModule('LiveActivity') as LiveActivityMod;
  } catch {
    _mod = null;
  }
  return _mod;
}

function emitPushToken(event: PushTokenEvent): void {
  const delivered = deliveredPushTokens.get(event.activityId) ?? new Set<string>();
  if (delivered.has(event.token)) return;
  delivered.add(event.token);
  deliveredPushTokens.set(event.activityId, delivered);
  pushTokenListeners.forEach(listener => listener(event));
}

function ensurePushTokenSubscription(mod: LiveActivityMod): void {
  if (nativePushTokenSubscription) return;
  nativePushTokenSubscription = mod.addListener('onPushToken', event => {
    if (!event || typeof event.activityId !== 'string' || typeof event.token !== 'string') return;
    if (activeActivityIds.has(event.activityId)) {
      emitPushToken(event);
    } else if (liveActivityStarts > 0 && !pendingPushTokenEvents.some(
      pending => pending.activityId === event.activityId && pending.token === event.token,
    )) {
      pendingPushTokenEvents.push(event);
    }
  });
}

function removePushTokenSubscriptionIfIdle(): void {
  if (liveActivityStarts > 0 || pushTokenListeners.size > 0) return;
  nativePushTokenSubscription?.remove();
  nativePushTokenSubscription = null;
  pendingPushTokenEvents = [];
}

export async function startLiveActivity(
  goal: string,
  repNumber: number,
  targetMinutes: number,
  isRecovery: boolean,
  initialElapsedSeconds = 0,
  wrapUpBufferSeconds: number,
  initialIsPaused = false,
): Promise<string | null> {
  const mod = getMod();
  if (!mod || !mod.isSupported()) return null;
  ensurePushTokenSubscription(mod);
  liveActivityStarts++;
  try {
    const activityId = await mod.startActivity(
      goal, repNumber, targetMinutes, isRecovery, initialElapsedSeconds, wrapUpBufferSeconds, initialIsPaused,
    );
    if (!activityId) return null;
    activeActivityIds.add(activityId);
    const matchingEvents = pendingPushTokenEvents.filter(event => event.activityId === activityId);
    pendingPushTokenEvents = pendingPushTokenEvents.filter(event => event.activityId !== activityId);
    matchingEvents.forEach(emitPushToken);
    return activityId;
  } finally {
    liveActivityStarts--;
    if (liveActivityStarts === 0) pendingPushTokenEvents = [];
    removePushTokenSubscriptionIfIdle();
  }
}

export function updateLiveActivity(
  activityId: string,
  elapsedSeconds: number,
  isPaused: boolean,
  targetMinutes: number,
  wrapUpBufferSeconds: number,
): void {
  getMod()?.updateActivity(activityId, elapsedSeconds, isPaused, targetMinutes, wrapUpBufferSeconds)
    .catch(() => console.warn('Live Activity update failed'));
}

export function endLiveActivity(activityId: string): void {
  activeActivityIds.delete(activityId);
  deliveredPushTokens.delete(activityId);
  pendingPushTokenEvents = pendingPushTokenEvents.filter(event => event.activityId !== activityId);
  getMod()?.endActivity(activityId).catch(() => console.warn('Live Activity end failed'));
  removePushTokenSubscriptionIfIdle();
}

// Ends every Tempo Live Activity the OS still has running except
// keepActivityId (TEM-251) -- the sweep used when there's no persisted
// session to resume into, so a Live Activity orphaned by a killed app (or a
// cleared AsyncStorage) can never linger indefinitely. Pass null to end all
// of them.
// shortcut: the sweep ends the OS activity but its server push row stays active until target time, so the sender may push once to an ended activity; upgrade by deactivating this device's rows here if a device run shows a visible update.
export function endOrphanedLiveActivities(keepActivityId: string | null): void {
  getMod()?.endOrphanedActivities(keepActivityId).catch(() => console.warn('Live Activity cleanup failed'));
  for (const activityId of activeActivityIds) {
    if (activityId !== keepActivityId) {
      activeActivityIds.delete(activityId);
      deliveredPushTokens.delete(activityId);
    }
  }
  pendingPushTokenEvents = keepActivityId
    ? pendingPushTokenEvents.filter(event => event.activityId === keepActivityId)
    : [];
  removePushTokenSubscriptionIfIdle();
}

// Reads and clears a pending action left by a lock-screen button tap
// (Resume / Pause / "I want to escape"), scoped to the given activity so a
// stale action from an ended/killed rep can't apply to a different one.
// Returns { action: 'resume' | 'pause' | 'urge', atMs } -- atMs is when the
// button was actually tapped (epoch ms), used by AppRoot's cold-relaunch
// recovery math to credit/bank focus time up to that moment instead of
// whenever JS happens to come back and read it (F-001) -- or null.
export function consumePendingLiveActivityAction(activityId: string): { action: string; atMs: number } | null {
  return getMod()?.consumePendingAction(activityId) ?? null;
}

// Subscribes to the native push-token event fired once a Live Activity's
// APNs push token is ready (see LiveActivity.swift's onPushToken). Returns an
// unsubscribe function; a no-op subscription on unsupported platforms.
export function onLiveActivityPushToken(listener: (event: { activityId: string; token: string }) => void): () => void {
  const mod = getMod();
  if (!mod) return () => {};
  pushTokenListeners.add(listener);
  ensurePushTokenSubscription(mod);
  return () => {
    pushTokenListeners.delete(listener);
    removePushTokenSubscriptionIfIdle();
  };
}
