import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { Easing } from 'react-native-reanimated';

export const motion = {
  duration: {
    instant: 0,
    press: 120,
    fast: 160,
    standard: 220,
    exit: 140,
  },
  easing: {
    out: Easing.bezier(0.23, 1, 0.32, 1),
    inOut: Easing.bezier(0.77, 0, 0.175, 1),
  },
  press: {
    opacity: 0.86,
    subtleOpacity: 0.72,
    scale: 0.97,
    subtleScale: 0.985,
  },
  transition: {
    frequent: 'instant',
    screen: 'subtle-fade',
    sheet: 'slide-from-edge',
  },
} as const;

export function useReducedMotionPreference() {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;

    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch(() => undefined);

    const subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduceMotion);

    return () => {
      mounted = false;
      subscription?.remove?.();
    };
  }, []);

  return reduceMotion;
}

export function pressableFeedback(pressed: boolean, disabled = false, scale: number = motion.press.scale) {
  return {
    opacity: disabled ? 0.45 : pressed ? motion.press.opacity : 1,
    transform: [{ scale: pressed && !disabled ? scale : 1 }],
  };
}
