import { Platform } from 'react-native';
import { playHaptic } from '../../modules/hapticEngine';

type RewardMoment = 'start' | 'urge' | 'surfComplete' | 'complete' | 'return';

export function fireHaptic(moment: RewardMoment) {
  if (Platform.OS === 'web') return;
  playHaptic(moment);
}
