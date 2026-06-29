import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { Easing } from 'react-native-reanimated';

export const motion = {
  duration: {
    instant: 0,
    press: 80,
    fast: 160,
    standard: 220,
    exit: 140,
  },
  easing: {
    out: Easing.bezier(0.23, 1, 0.32, 1),
    inOut: Easing.bezier(0.77, 0, 0.175, 1),
  },
  press: {
    opacity: 0.82,
    subtleOpacity: 0.72,
    scale: 0.93,
    subtleScale: 0.97,
  },
  spring: {
    press:         { damping: 12, stiffness: 200 },
    pressSubtle:   { damping: 16, stiffness: 240 },
    screenArrival: { damping: 18, stiffness: 200 },
    tabSlide:      { damping: 14, stiffness: 180 },
    celebration:   { damping: 8,  stiffness: 150 },
    sheetSnap:     { damping: 20, stiffness: 220, mass: 0.6 },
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
