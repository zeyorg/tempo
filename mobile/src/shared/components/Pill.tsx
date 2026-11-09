import React, { useEffect } from 'react';
import { Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { MotionPressable } from './MotionPressable';
import { motion, useReducedMotionPreference } from '../lib/motion';

export function Pill<T extends string>({ value, label, active, onPress }: { value: T; label?: string; active: boolean; onPress: (value: T) => void }) {
  const reduceMotion = useReducedMotionPreference();
  const selScale = useSharedValue(1);
  useEffect(() => {
    if (active) {
      if (reduceMotion) {
        selScale.value = 1;
        return;
      }
      selScale.value = withSequence(
        withSpring(1.04, { damping: 10, stiffness: 300 }),
        withTiming(1, { duration: motion.duration.standard }),
      );
    }
  }, [active, reduceMotion, selScale]);
  const selStyle = useAnimatedStyle(() => ({ transform: [{ scale: selScale.value }] }));
  const box = active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift';
  const text = active ? 'text-ember' : 'text-ink-mute';
  return (
    <Animated.View style={selStyle}>
      <MotionPressable onPress={() => onPress(value)} accessibilityRole="button" accessibilityState={{ selected: active }} className={'rounded-lg border px-3 py-2 ' + box}>
        <Text className={'text-sm font-semibold ' + text}>{label || value}</Text>
      </MotionPressable>
    </Animated.View>
  );
}
