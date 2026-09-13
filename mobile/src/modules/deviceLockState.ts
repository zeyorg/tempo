import { Platform } from 'react-native';

type DeviceLockStateMod = {
  isLocked(): boolean;
};

let _mod: DeviceLockStateMod | null = null;
let _tried = false;

function getMod(): DeviceLockStateMod | null {
  if (_tried) return _mod;
  _tried = true;
  // Web has no lock-screen concept; iOS and Android both ship a native
  // DeviceLockState module (F-002 -- the Android side used to not exist at
  // all, silently misclassifying every device-lock as an unlocked leave).
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireNativeModule } = require('expo');
    _mod = requireNativeModule('DeviceLockState') as DeviceLockStateMod;
  } catch {
    _mod = null;
  }
  return _mod;
}

// Best-effort. Defaults to "not locked" (the more conservative assumption for
// the leave-mirror, which only fires on unlocked-away) when unsupported.
export function isDeviceLocked(): boolean {
  return getMod()?.isLocked() ?? false;
}
