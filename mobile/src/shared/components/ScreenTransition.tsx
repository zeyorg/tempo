// ponytail: bridge until Expo Router v4 (SDK 56) replaces this with Stack.navigator transitions
import React from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInLeft, SlideInRight } from 'react-native-reanimated';
import { motion, useReducedMotionPreference } from '../lib/motion';

export type TransitionType = 'tab' | 'forward' | 'back';

const D = motion.spring.screenArrival.damping;
const S = motion.spring.screenArrival.stiffness;

const TRANSITIONS: Record<TransitionType, { entering: any; exiting: any }> = {
  tab: {
    entering: FadeIn.duration(160),
    exiting: FadeOut.duration(120),
  },
  forward: {
    entering: SlideInRight.duration(320).springify().damping(D).stiffness(S),
    exiting: FadeOut.duration(130),
  },
  back: {
    entering: SlideInLeft.duration(280).springify().damping(D).stiffness(S),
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
    <Animated.View entering={entering} exiting={exiting} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {children}
    </Animated.View>
  );
}
