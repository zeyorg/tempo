import { Platform } from 'react-native';
import * as ExpoHaptics from 'expo-haptics';

export type HapticMoment = 'start' | 'urge' | 'surfComplete' | 'complete' | 'return';

type NativeMod = { play: (moment: string) => boolean };

let _mod: NativeMod | null = null;
let _tried = false;

function getNative(): NativeMod | null {
  if (_tried) return _mod;
  _tried = true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireNativeModule } = require('expo');
    _mod = requireNativeModule('HapticEngine') as NativeMod;
  } catch {
    _mod = null;
  }
  return _mod;
}

function fallback(moment: HapticMoment) {
  switch (moment) {
    case 'start':
      ExpoHaptics.impactAsync(ExpoHaptics.ImpactFeedbackStyle.Light).catch(() => {});
      break;
    case 'urge':
      ExpoHaptics.impactAsync(ExpoHaptics.ImpactFeedbackStyle.Medium).catch(() => {});
      break;
    case 'surfComplete':
      ExpoHaptics.impactAsync(ExpoHaptics.ImpactFeedbackStyle.Medium).catch(() => {});
      break;
    case 'return':
      ExpoHaptics.notificationAsync(ExpoHaptics.NotificationFeedbackType.Success).catch(() => {});
      break;
    case 'complete':
      ExpoHaptics.impactAsync(ExpoHaptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      break;
  }
}

export function playHaptic(moment: HapticMoment): void {
  if (Platform.OS === 'web') return;
  const mod = getNative();
  if (mod) {
    try {
      if (mod.play(moment)) return;
    } catch {
      // Expo Go and older native builds can expose a module that cannot play.
    }
  }
  fallback(moment);
}
