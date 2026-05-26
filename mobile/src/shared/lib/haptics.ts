import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

type RewardMoment = 'start' | 'urge' | 'surfComplete' | 'complete' | 'return';

export function fireHaptic(moment: RewardMoment) {
  if (Platform.OS === 'web') return;

  const run = async () => {
    switch (moment) {
      case 'start':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'urge':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'surfComplete':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'complete':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        break;
      case 'return':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        break;
    }
  };

  run().catch(() => undefined);
}