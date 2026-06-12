import React, { useEffect, useRef } from 'react';
import { Text, TextInput, TextProps, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Home, List, BarChart3, HeartPulse, Settings, LucideIcon } from 'lucide-react-native';
import { MotionPressable } from '../shared/components/MotionPressable';
import { motion, useReducedMotionPreference } from '../shared/lib/motion';

export function Screen({ children, scroll = true, className = '' }: { children: React.ReactNode; scroll?: boolean; className?: string }) {
  const body = scroll ? (
    <Animated.ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 14, paddingBottom: 112 }}
      showsVerticalScrollIndicator={true}
      indicatorStyle="black"
    >
      {children}
    </Animated.ScrollView>
  ) : (
    <View className="flex-1 px-6 pt-8 pb-8">{children}</View>
  );

  return <SafeAreaView edges={['top', 'left', 'right']} className={`flex-1 bg-paper ${className}`}>{body}</SafeAreaView>;
}

const INDICATOR_WIDTH = 3;
const INDICATOR_MIN_H = 28;
const TRACK_INSET = 14;
const TRACK_TOUCH_WIDTH = 44;

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string; key?: React.Key }) {
  return <View className={`rounded-lg bg-paper-lift p-5 ${className}`}>{children}</View>;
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
}: {
  children: React.ReactNode;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'teal';
  disabled?: boolean;
  className?: string;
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

  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-12 items-center justify-center rounded-lg px-4 py-3 ${variants[variant]} ${className}`}
    >
      <Text className={`text-center text-sm font-bold ${text[variant]}`}>{children}</Text>
    </MotionPressable>
  );
}

export function IconButton({ icon: Icon, onPress, label }: { icon: LucideIcon; onPress: () => void; label: string }) {
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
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
  placeholder,
  multiline = false,
  keyboardType,
  className = '',
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
  className?: string;
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor="#a8a39d"
      multiline={multiline}
      textAlignVertical={multiline ? 'top' : 'center'}
      keyboardType={keyboardType}
      className={`rounded-lg border border-rule bg-paper-lift px-4 py-3 text-sm text-ink ${multiline ? 'min-h-24' : 'h-12'} ${className}`}
    />
  );
}

export type NavScreen = 'dashboard' | 'log' | 'recovery' | 'profile' | 'settings';

export function BottomNav({ screen, onNavigate }: { screen: string; onNavigate: (screen: NavScreen) => void }) {
  const items = [
    { key: 'dashboard' as const, label: 'Home', icon: Home },
    { key: 'log' as const, label: 'Reps', icon: List },
    { key: 'recovery' as const, label: 'Reset', icon: HeartPulse },
    { key: 'profile' as const, label: 'Stats', icon: BarChart3 },
    { key: 'settings' as const, label: 'Settings', icon: Settings },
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

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scaleX: 0.55 + progress.value * 0.45 }],
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -progress.value * 1.5 }, { scale: 1 + progress.value * 0.04 }],
  }));

  return (
    <MotionPressable
      onPress={() => onNavigate(item.key)}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={item.label}
      hitSlop={6}
      className="min-h-[52px] flex-1 items-center px-2 pt-1.5 pb-2"
      pressScale={motion.press.subtleScale}
    >
      <Animated.View
        style={[
          {
            marginBottom: 6,
            height: 3,
            width: 28,
            borderRadius: 999,
            backgroundColor: '#c75a2c',
          },
          indicatorStyle,
        ]}
      />
      <Animated.View style={iconStyle}>
        <Icon size={22} color={active ? '#c75a2c' : '#867f78'} />
      </Animated.View>
      <Text className={`mt-1 text-[10px] font-bold uppercase tracking-wide ${active ? 'text-ember' : 'text-ink-faint'}`}>
        {item.label}
      </Text>
    </MotionPressable>
  );
}
