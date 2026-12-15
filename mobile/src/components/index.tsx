import React, { useEffect, useRef } from 'react';
import { StyleProp, Text, TextInput, TextProps, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Home, List, LucideIcon } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import { MotionPressable } from '../shared/components/MotionPressable';
import { motion, useReducedMotionPreference } from '../shared/lib/motion';

export function Screen({
  children,
  scroll = true,
  className = '',
  contentPaddingHorizontal = 24,
  contentPaddingBottom = 32,
  footer,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  className?: string;
  contentPaddingHorizontal?: number;
  contentPaddingBottom?: number;
  footer?: React.ReactNode;
}) {
  const body = scroll ? (
    <View className="flex-1">
      <Animated.ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: contentPaddingHorizontal, paddingTop: 14, paddingBottom: footer ? 16 : 112 }}
        showsVerticalScrollIndicator={true}
        indicatorStyle="black"
      >
        {children}
      </Animated.ScrollView>
      {footer}
    </View>
  ) : (
    <View className="flex-1">
      <View className="flex-1 px-6 pt-8" style={{ paddingBottom: contentPaddingBottom }}>{children}</View>
      {footer}
    </View>
  );

  return <SafeAreaView edges={['top', 'left', 'right']} className={`flex-1 bg-paper ${className}`}>{body}</SafeAreaView>;
}

const INDICATOR_WIDTH = 3;
const INDICATOR_MIN_H = 28;
const TRACK_INSET = 14;
const TRACK_TOUCH_WIDTH = 44;

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string; key?: React.Key }) {
  return <View className={`rounded-lg border border-rule bg-paper-lift p-5 ${className}`}>{children}</View>;
}

export function StatLabel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <Text className={`mb-2 text-[11px] font-bold uppercase tracking-wide text-ink-faint ${className}`}>{children}</Text>;
}

export function SectionLabel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <Text className={`mb-2 text-[12px] font-semibold uppercase tracking-wide text-ink-mute ${className}`}>{children}</Text>;
}

export function AppText({ children, className = '', ...rest }: { children: React.ReactNode; className?: string } & TextProps) {
  return <Text className={`text-ink ${className}`} {...rest}>{children}</Text>;
}

export function Button({
  children,
  onPress,
  variant = 'primary',
  disabled = false,
  className = '',
  style,
}: {
  children: React.ReactNode;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'teal';
  disabled?: boolean;
  className?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const variants = {
    primary: 'bg-ember',
    secondary: 'bg-paper-lift border border-rule',
    ghost: 'bg-transparent',
    danger: 'bg-transparent border border-rust/50',
    teal: 'bg-sage',
  };
  const text = {
    primary: 'text-paper',
    secondary: 'text-ink',
    ghost: 'text-ink-mute',
    danger: 'text-rust',
    teal: 'text-paper',
  };

  const isPrimaryAction = variant === 'primary' || variant === 'teal';
  const sizeClass = isPrimaryAction
    ? 'min-h-[56px] rounded-xl px-5 py-4'
    : 'min-h-[52px] rounded-xl px-4 py-3';
  const textClass = isPrimaryAction ? 'text-base font-bold' : 'text-sm font-bold';

  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={style}
      className={`items-center justify-center ${sizeClass} ${variants[variant]} ${disabled ? 'opacity-50' : ''} ${className}`}
    >
      <Text className={`text-center ${textClass} ${text[variant]}`} maxFontSizeMultiplier={1.5}>{children}</Text>
    </MotionPressable>
  );
}

export function IconButton({ icon: Icon, onPress, label, disabled = false }: { icon: LucideIcon; onPress: () => void; label: string; disabled?: boolean }) {
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      className="h-11 w-11 items-center justify-center rounded-full border border-rule bg-paper-lift"
    >
      <Icon size={18} color="#2a2521" />
    </MotionPressable>
  );
}

export function TextField({
  value,
  onChangeText,
  onBlur,
  placeholder,
  multiline = false,
  keyboardType,
  accessibilityLabel,
  maxLength,
  className = '',
  editable = true,
  textSize = 'sm',
}: {
  value: string;
  onChangeText: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
  accessibilityLabel?: string;
  /** F-092: threaded straight to the native TextInput's own maxLength prop. */
  maxLength?: number;
  className?: string;
  /** Read-only while false, e.g. while a plan save is pending. */
  editable?: boolean;
  /** Body text size: title fields use base, everything else keeps sm. */
  textSize?: 'sm' | 'base';
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      onBlur={onBlur}
      placeholder={placeholder}
      accessibilityLabel={accessibilityLabel}
      placeholderTextColor="#a8a39d"
      multiline={multiline}
      textAlignVertical={multiline ? 'top' : 'center'}
      keyboardType={keyboardType}
      maxLength={maxLength}
      editable={editable}
      className={`rounded-lg border border-rule bg-paper-lift px-4 py-3 ${textSize === 'base' ? 'text-base' : 'text-sm'} text-ink ${multiline ? 'min-h-24' : 'min-h-12'} ${className}`}
    />
  );
}

export type NavScreen = 'dashboard' | 'log' | 'recovery' | 'profile' | 'settings';

function HeartPulseNavIcon({ size = 22, color = '#867f78', fill = 'transparent', strokeWidth = 1.8 }: {
  size?: number; color?: string; fill?: string; strokeWidth?: number;
}) {
  const active = !!fill && fill !== 'transparent' && fill !== 'none';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"
        fill="none"
        stroke={active ? '#a33028' : color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"
        fill="none"
        stroke={active ? '#a33028' : color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function FlatUserNavIcon({ size = 22, color = '#867f78' }: {
  size?: number; color?: string; fill?: string; strokeWidth?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 11.2a4.4 4.4 0 1 0 0-8.8 4.4 4.4 0 0 0 0 8.8Z" fill={color} />
      <Path d="M6.8 15h10.4c1 0 1.8.8 1.8 1.8v3.6H5v-3.6C5 15.8 5.8 15 6.8 15Z" fill={color} />
    </Svg>
  );
}

export function BottomNav({ screen, onNavigate }: { screen: string; onNavigate: (screen: NavScreen) => void }) {
  const items = [
    { key: 'dashboard' as const, label: 'Home', icon: Home },
    { key: 'log' as const, label: 'Reps', icon: List },
    { key: 'recovery' as const, label: 'Reset', icon: HeartPulseNavIcon as unknown as LucideIcon },
    { key: 'profile' as const, label: 'You', icon: FlatUserNavIcon as unknown as LucideIcon },
  ];

  return (
    <SafeAreaView edges={['bottom']} className="border-t border-rule bg-paper">
      <View className="flex-row items-center justify-around px-2 pt-2 pb-1">
        {items.map(item => {
          const active = screen === item.key;
          return (
            <BottomNavItem
              key={item.key}
              item={item}
              active={active}
              onNavigate={onNavigate}
            />
          );
        })}
      </View>
    </SafeAreaView>
  );
}

function BottomNavItem({
  item,
  active,
  onNavigate,
}: {
  item: { key: NavScreen; label: string; icon: LucideIcon };
  active: boolean;
  onNavigate: (screen: NavScreen) => void;
}) {
  const reduceMotion = useReducedMotionPreference();
  const progress = useSharedValue(active ? 1 : 0);
  const Icon = item.icon;

  useEffect(() => {
    progress.value = withTiming(active ? 1 : 0, {
      duration: reduceMotion ? motion.duration.instant : motion.duration.fast,
      easing: motion.easing.out,
    });
  }, [active, progress, reduceMotion]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -progress.value * 2 }],
  }));

  // Label text needs 4.5:1 on paper; the icon stays #867f78, which clears the 3:1 graphics rule.
  const labelStyle = useAnimatedStyle(() => ({
    color: interpolateColor(progress.value, [0, 1], ['#6f6860', '#a33028']),
  }));

  return (
    <MotionPressable
      onPress={() => onNavigate(item.key)}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      aria-selected={active}
      accessibilityLabel={item.label}
      hitSlop={6}
      className="min-h-[52px] flex-1 items-center px-2 pt-1 pb-2"
    >
      <Animated.View
        className="h-7 min-w-10 items-center justify-center rounded-full bg-transparent"
        style={iconStyle}
      >
        <Icon
          size={22}
          color={active ? '#a33028' : '#867f78'}
          fill={active ? '#a33028' : 'transparent'}
          strokeWidth={active ? 2.2 : 1.8}
        />
      </Animated.View>
      <Animated.Text className="mt-1 text-[10px] font-bold uppercase tracking-wide" style={labelStyle} numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {item.label}
      </Animated.Text>
    </MotionPressable>
  );
}
