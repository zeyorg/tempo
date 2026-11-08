import React, { useEffect } from 'react';

import { Platform, Pressable, PressableProps, StyleProp, View, ViewStyle } from 'react-native';
import { cssInterop } from 'nativewind';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';
import { motion, useReducedMotionPreference } from '../lib/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
// Register only on web. Native interop on this animated wrapper breaks iPhone layout.
if (Platform.OS === 'web') {
  cssInterop(AnimatedPressable, { className: 'style' });
}

const PRESS_RELEASE_DURATION_MS = 200;

// Sink and dim only. Shrinking a view blurs its text on iOS.
export function MotionPressable({
  children,
  className,
  disabled,
  sinkDepth = motion.press.sinkDepth,
  style,
  onPressIn: onPressInProp,
  onPressOut: onPressOutProp,
  ...props
}: Omit<PressableProps, 'style'> & {
  children: React.ReactNode;
  className?: string;
  sinkDepth?: number;
  style?: StyleProp<ViewStyle>;
  ref?: React.Ref<View>;
}) {
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(disabled ? 0.45 : 1);
  const reduceMotion = useReducedMotionPreference();

  useEffect(() => {
    opacity.value = disabled ? 0.45 : 1;
  }, [disabled, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  const handlePressIn: PressableProps['onPressIn'] = (e) => {
    if (!disabled) {
      if (reduceMotion) {
        opacity.value = withTiming(motion.press.opacity, { duration: motion.duration.instant });
      } else {
        translateY.value = withTiming(sinkDepth, { duration: motion.duration.press });
        opacity.value = withTiming(motion.press.opacity, { duration: motion.duration.press });
      }
    }
    onPressInProp?.(e);
  };

  const handlePressOut: PressableProps['onPressOut'] = (e) => {
    if (reduceMotion || disabled) {
      translateY.value = withTiming(0, { duration: motion.duration.instant });
      opacity.value = withTiming(disabled ? 0.45 : 1, { duration: motion.duration.instant });
    } else {
      translateY.value = withTiming(0, { duration: PRESS_RELEASE_DURATION_MS });
      opacity.value = withTiming(1, { duration: PRESS_RELEASE_DURATION_MS });
    }
    onPressOutProp?.(e);
  };

  const webMotionClass = Platform.OS === 'web' ? 'transition duration-150 ease-out' : '';
  const pressableClassName = [className, webMotionClass].filter(Boolean).join(' ');

  return (
    <AnimatedPressable
      {...props}
      className={pressableClassName}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[animatedStyle, style] as StyleProp<ViewStyle>}
    >
      {children}
    </AnimatedPressable>
  );
}
