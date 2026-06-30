// ponytail: bridge until Expo Router v4 (SDK 56) replaces this with Stack.navigator transitions
import React from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, SlideInLeft, SlideInRight } from 'react-native-reanimated';
import { useReducedMotionPreference } from '../lib/motion';

export type TransitionType = 'forward' | 'back';

const TAB_EASING = Easing.bezier(0.22, 1, 0.36, 1);

const TRANSITIONS: Record<TransitionType, { entering: any; exiting: any }> = {
  forward: {
    entering: SlideInRight.duration(280).easing(TAB_EASING),
    exiting: FadeOut.duration(130),
  },
  back: {
    entering: SlideInLeft.duration(280).easing(TAB_EASING),
    exiting: FadeOut.duration(130),
  },
};

const REDUCED = {
  entering: FadeIn.duration(140),
  exiting: FadeOut.duration(0),
};

export function ScreenTransition({
  type,
  children,
}: {
  type: TransitionType;
  children: React.ReactNode;
}) {
  const reduceMotion = useReducedMotionPreference();
  const { entering, exiting } = reduceMotion ? REDUCED : TRANSITIONS[type];

  return (
    <Animated.View entering={entering} exiting={exiting} style={StyleSheet.absoluteFill} pointerEvents="box-none" className="flex-1">
      {children}
    </Animated.View>
  );
}
