import { Platform } from 'react-native';
import { playHaptic } from '../../modules/hapticEngine';

type RewardMoment = 'start' | 'urge' | 'surfComplete' | 'complete' | 'return';

let hapticsEnabled = true;

export function setHapticsEnabled(enabled: boolean) {
  hapticsEnabled = enabled;
}

export function fireHaptic(moment: RewardMoment) {
  if (Platform.OS === 'web' || !hapticsEnabled) return;
  playHaptic(moment);
}
