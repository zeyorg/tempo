// ponytail: bridge until Expo Router v4 (SDK 56) replaces this with Stack.navigator transitions
import React from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, SlideInLeft, SlideInRight } from 'react-native-reanimated';
import { motion, useReducedMotionPreference } from '../lib/motion';

export type TransitionType = 'forward' | 'back';

const TAB_EASING = Easing.bezier(0.22, 1, 0.36, 1);
const TAB_ENTER_DURATION_MS = 280;
const TAB_EXIT_DURATION_MS = 130;

const TRANSITIONS: Record<TransitionType, { entering: any; exiting: any }> = {
  forward: {
    entering: SlideInRight.duration(TAB_ENTER_DURATION_MS).easing(TAB_EASING),
    exiting: FadeOut.duration(TAB_EXIT_DURATION_MS),
  },
  back: {
    entering: SlideInLeft.duration(TAB_ENTER_DURATION_MS).easing(TAB_EASING),
    exiting: FadeOut.duration(TAB_EXIT_DURATION_MS),
  },
};

const REDUCED = {
  entering: FadeIn.duration(motion.duration.instant),
  exiting: FadeOut.duration(motion.duration.instant),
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
