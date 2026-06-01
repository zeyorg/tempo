import React from 'react';
import { Platform, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import { motion, pressableFeedback } from '../lib/motion';

export function MotionPressable({
  children,
  className,
  disabled,
  pressScale = motion.press.scale,
  style,
  ...props
}: PressableProps & {
  children: React.ReactNode;
  className?: string;
  pressScale?: number;
}) {
  const webMotionClass = Platform.OS === 'web' ? 'transition duration-150 ease-out' : '';
  const pressableClassName = [className, webMotionClass].filter(Boolean).join(' ');

  return (
    <Pressable
      {...props}
      className={pressableClassName}
      disabled={disabled}
      style={({ pressed }) => {
        const base = pressableFeedback(pressed, Boolean(disabled), pressScale) as StyleProp<ViewStyle>;
        if (typeof style === 'function') return [base, style({ pressed })];
        return [base, style as StyleProp<ViewStyle>];
      }}
    >
      {children}
    </Pressable>
  );
}
