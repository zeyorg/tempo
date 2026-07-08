import { Platform } from 'react-native';

type LiveActivityMod = {
  isSupported(): boolean;
  startActivity(goal: string, repNumber: number, targetMinutes: number, isRecovery: boolean, initialElapsedSeconds: number): Promise<string | null>;
  updateActivity(activityId: string, elapsedSeconds: number, isPaused: boolean, targetMinutes: number): Promise<void>;
  endActivity(activityId: string): Promise<void>;
  consumePendingAction(activityId: string): string | null;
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
): Promise<string | null> {
  const mod = getMod();
  if (!mod || !mod.isSupported()) return null;
  return mod.startActivity(goal, repNumber, targetMinutes, isRecovery, initialElapsedSeconds);
}

export function updateLiveActivity(
  activityId: string,
  elapsedSeconds: number,
  isPaused: boolean,
  targetMinutes: number,
): void {
  getMod()?.updateActivity(activityId, elapsedSeconds, isPaused, targetMinutes);
}

export function endLiveActivity(activityId: string): void {
  getMod()?.endActivity(activityId);
}

// Reads and clears a pending action left by a lock-screen button tap
// (Resume / "I want to escape"), scoped to the given activity so a stale
// action from an ended/killed rep can't apply to a different one. Returns
// 'resume', 'urge', or null.
export function consumePendingLiveActivityAction(activityId: string): string | null {
  return getMod()?.consumePendingAction(activityId) ?? null;
}
