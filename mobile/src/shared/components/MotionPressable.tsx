import React, { useEffect } from 'react';
import { Platform, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';
import { motion, useReducedMotionPreference } from '../lib/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const PRESS_RELEASE_DURATION_MS = 200;

export function MotionPressable({
  children,
  className,
  disabled,
  pressScale = motion.press.scale,
  sinkDepth,
  style,
  onPressIn: onPressInProp,
  onPressOut: onPressOutProp,
  ...props
}: Omit<PressableProps, 'style'> & {
  children: React.ReactNode;
  className?: string;
  pressScale?: number;
  sinkDepth?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const scale = useSharedValue(1);
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(disabled ? 0.45 : 1);
  const reduceMotion = useReducedMotionPreference();

  useEffect(() => {
    opacity.value = disabled ? 0.45 : 1;
  }, [disabled, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: sinkDepth != null
      ? [{ translateY: translateY.value }]
      : [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  const handlePressIn: PressableProps['onPressIn'] = (e) => {
    if (!disabled) {
      if (reduceMotion) {
        opacity.value = withTiming(motion.press.opacity, { duration: motion.duration.instant });
      } else if (sinkDepth != null) {
        translateY.value = withTiming(sinkDepth, { duration: motion.duration.press });
      } else {
        scale.value = withTiming(pressScale, { duration: motion.duration.press, easing: motion.easing.out });
      }
      if (!reduceMotion) {
        opacity.value = withTiming(motion.press.opacity, { duration: motion.duration.press });
      }
    }
    onPressInProp?.(e);
  };

  const handlePressOut: PressableProps['onPressOut'] = (e) => {
    if (reduceMotion || disabled) {
      scale.value = withTiming(1, { duration: motion.duration.instant });
      translateY.value = withTiming(0, { duration: motion.duration.instant });
      opacity.value = withTiming(disabled ? 0.45 : 1, { duration: motion.duration.instant });
    } else if (sinkDepth != null) {
      translateY.value = withTiming(0, { duration: PRESS_RELEASE_DURATION_MS });
      opacity.value = withTiming(1, { duration: PRESS_RELEASE_DURATION_MS });
    } else {
      scale.value = withTiming(1, { duration: PRESS_RELEASE_DURATION_MS });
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
