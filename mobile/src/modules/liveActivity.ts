import { Platform } from 'react-native';

type PushTokenEvent = { activityId: string; token: string };

type LiveActivityMod = {
  isSupported(): boolean;
  startActivity(goal: string, repNumber: number, targetMinutes: number, isRecovery: boolean, initialElapsedSeconds: number, wrapUpBufferSeconds: number): Promise<string | null>;
  updateActivity(activityId: string, elapsedSeconds: number, isPaused: boolean, targetMinutes: number, wrapUpBufferSeconds: number): Promise<void>;
  endActivity(activityId: string): Promise<void>;
  endOrphanedActivities(keepActivityId: string | null): Promise<void>;
  consumePendingAction(activityId: string): { action: string; atMs: number } | null;
  addListener(eventName: 'onPushToken', listener: (event: PushTokenEvent) => void): { remove(): void };
};

let _mod: LiveActivityMod | null = null;
let _tried = false;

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

export async function startLiveActivity(
  goal: string,
  repNumber: number,
  targetMinutes: number,
  isRecovery: boolean,
  initialElapsedSeconds = 0,
  wrapUpBufferSeconds: number,
): Promise<string | null> {
  const mod = getMod();
  if (!mod || !mod.isSupported()) return null;
  return mod.startActivity(goal, repNumber, targetMinutes, isRecovery, initialElapsedSeconds, wrapUpBufferSeconds);
}

export function updateLiveActivity(
  activityId: string,
  elapsedSeconds: number,
  isPaused: boolean,
  targetMinutes: number,
  wrapUpBufferSeconds: number,
): void {
  getMod()?.updateActivity(activityId, elapsedSeconds, isPaused, targetMinutes, wrapUpBufferSeconds);
}

export function endLiveActivity(activityId: string): void {
  getMod()?.endActivity(activityId);
}

// Ends every Tempo Live Activity the OS still has running except
// keepActivityId (TEM-251) -- the sweep used when there's no persisted
// session to resume into, so a Live Activity orphaned by a killed app (or a
// cleared AsyncStorage) can never linger indefinitely. Pass null to end all
// of them.
export function endOrphanedLiveActivities(keepActivityId: string | null): void {
  getMod()?.endOrphanedActivities(keepActivityId);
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
  const subscription = mod.addListener('onPushToken', listener);
  return () => subscription.remove();
}
