import { Platform } from 'react-native';

type DeviceLockStateMod = {
  isLocked(): boolean;
};

let _mod: DeviceLockStateMod | null = null;
let _tried = false;

function getMod(): DeviceLockStateMod | null {
  if (_tried) return _mod;
  _tried = true;
  if (Platform.OS !== 'ios') return null;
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
