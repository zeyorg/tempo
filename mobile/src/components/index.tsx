import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Text, TextInput, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  cancelAnimation,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { Home, List, BarChart3, HeartPulse, Settings, LucideIcon } from 'lucide-react-native';
import { MotionPressable } from '../shared/components/MotionPressable';
import { motion, useReducedMotionPreference } from '../shared/lib/motion';

export function Screen({ children, scroll = true, className = '' }: { children: React.ReactNode; scroll?: boolean; className?: string }) {
  const scrollViewRef = useRef<React.ComponentRef<typeof Animated.ScrollView> | null>(null);
  const [contentH, setContentH] = useState(0);
  const [viewH, setViewH] = useState(0);
  const scrollY = useSharedValue(0);
  const scrollIndicatorOpacity = useSharedValue(0);

  const scheduleScrollIndicatorFade = (delay = SCROLL_INDICATOR_SCROLL_FADE_DELAY) => {
    cancelAnimation(scrollIndicatorOpacity);
    scrollIndicatorOpacity.value = 1;
    scrollIndicatorOpacity.value = withDelay(
      delay,
      withTiming(0, {
        duration: SCROLL_INDICATOR_FADE_DURATION,
        easing: motion.easing.out,
      }),
    );
  };

  const scrollHandler = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
    cancelAnimation(scrollIndicatorOpacity);
    scrollIndicatorOpacity.value = 1;
    scrollIndicatorOpacity.value = withDelay(
      SCROLL_INDICATOR_SCROLL_FADE_DELAY,
      withTiming(0, {
        duration: SCROLL_INDICATOR_FADE_DURATION,
        easing: motion.easing.out,
      }),
    );
  });

  const handleScrollIndicatorDrag = (offsetY: number) => {
    const maxScroll = Math.max(0, contentH - viewH);
    const y = Math.min(maxScroll, Math.max(0, offsetY));

    scrollY.value = y;
    scheduleScrollIndicatorFade(SCROLL_INDICATOR_DRAG_FADE_DELAY);
    scrollViewRef.current?.scrollTo({ y, animated: false });
  };

  useEffect(() => {
    if (contentH <= viewH + 2) {
      scrollIndicatorOpacity.value = withTiming(0, { duration: motion.duration.exit });
      return;
    }

    scrollIndicatorOpacity.value = withSequence(
      withTiming(0.72, { duration: motion.duration.fast }),
      withDelay(
        SCROLL_INDICATOR_HINT_FADE_DELAY,
        withTiming(0, { duration: SCROLL_INDICATOR_FADE_DURATION, easing: motion.easing.out }),
      ),
    );
  }, [contentH, viewH, scrollIndicatorOpacity]);

  const body = scroll ? (
    <View style={{ flex: 1 }}>
      <Animated.ScrollView
        ref={scrollViewRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: 112 }}
        showsVerticalScrollIndicator={false}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        onContentSizeChange={(_, h) => setContentH(h)}
        onLayout={(e) => setViewH(e.nativeEvent.layout.height)}
      >
        {children}
      </Animated.ScrollView>
      <ScrollIndicator
        scrollY={scrollY}
        opacity={scrollIndicatorOpacity}
        contentHeight={contentH}
        viewHeight={viewH}
        onDragToOffset={handleScrollIndicatorDrag}
      />
    </View>
  ) : (
    <View className="flex-1 px-6 pt-8 pb-8">{children}</View>
  );

  return <SafeAreaView edges={['top', 'left', 'right']} className={`flex-1 bg-paper ${className}`}>{body}</SafeAreaView>;
}

const INDICATOR_WIDTH = 3;
const INDICATOR_MIN_H = 28;
const TRACK_INSET = 14;
const TRACK_TOUCH_WIDTH = 44;
const SCROLL_INDICATOR_FADE_DURATION = motion.duration.standard * 1.25;
const SCROLL_INDICATOR_SCROLL_FADE_DELAY = 650 - (SCROLL_INDICATOR_FADE_DURATION - motion.duration.standard);
const SCROLL_INDICATOR_HINT_FADE_DELAY = 900 - (SCROLL_INDICATOR_FADE_DURATION - motion.duration.standard);
const SCROLL_INDICATOR_DRAG_FADE_DELAY = 720;
const preventTextSelectionStyle = { touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle;

function ScrollIndicator({
  scrollY,
  opacity,
  contentHeight,
  viewHeight,
  onDragToOffset,
}: {
  scrollY: SharedValue<number>;
  opacity: SharedValue<number>;
  contentHeight: number;
  viewHeight: number;
  onDragToOffset: (offsetY: number) => void;
}) {
  // Keep layout dims as shared values so useAnimatedStyle always has fresh data on the UI thread
  const trackHSv = useSharedValue(1);
  const maxScrollSv = useSharedValue(1);
  const normalThumbHSv = useSharedValue(INDICATOR_MIN_H);
  const maxThumbYSv = useSharedValue(1);

  useEffect(() => {
    const tH = Math.max(1, viewHeight - TRACK_INSET * 2);
    const nTH = viewHeight > 0 && contentHeight > 0
      ? Math.max(INDICATOR_MIN_H, (viewHeight / contentHeight) * tH)
      : INDICATOR_MIN_H;
    trackHSv.value = tH;
    maxScrollSv.value = Math.max(1, contentHeight - viewHeight);
    normalThumbHSv.value = nTH;
    maxThumbYSv.value = Math.max(1, tH - nTH);
  }, [viewHeight, contentHeight, trackHSv, maxScrollSv, normalThumbHSv, maxThumbYSv]);

  // JS-thread copies for PanResponder callbacks (don't need UI-thread reactivity)
  const trackH = Math.max(1, viewHeight - TRACK_INSET * 2);
  const maxScroll = Math.max(1, contentHeight - viewHeight);
  const normalThumbH = viewHeight > 0 && contentHeight > 0
    ? Math.max(INDICATOR_MIN_H, (viewHeight / contentHeight) * trackH)
    : INDICATOR_MIN_H;
  const maxThumbY = Math.max(1, trackH - normalThumbH);
  const dragOffsetFromThumbTop = useRef(normalThumbH / 2);

  const dragToLocation = useCallback((locationY: number, thumbOffset = dragOffsetFromThumbTop.current) => {
    const thumbY = Math.min(maxThumbY, Math.max(0, locationY - thumbOffset));
    onDragToOffset((thumbY / maxThumbY) * maxScroll);
  }, [maxScroll, maxThumbY, onDragToOffset]);

  const panResponder = useMemo(
    () =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: event => {
        const currentThumbY = maxScroll > 0 ? (scrollY.value / maxScroll) * maxThumbY : 0;
        const touchY = event.nativeEvent.locationY;
        const touchIsOnThumb = touchY >= currentThumbY && touchY <= currentThumbY + normalThumbH;
        dragOffsetFromThumbTop.current = touchIsOnThumb
          ? Math.min(normalThumbH, Math.max(0, touchY - currentThumbY))
          : normalThumbH / 2;
        dragToLocation(event.nativeEvent.locationY);
      },
      onPanResponderMove: event => dragToLocation(event.nativeEvent.locationY),
      onPanResponderTerminationRequest: () => false,
    }),
    [dragToLocation, maxScroll, maxThumbY, normalThumbH, scrollY],
  );

  const thumbStyle = useAnimatedStyle(() => {
    const sy = scrollY.value;
    const tH = trackHSv.value;
    const mS = maxScrollSv.value;
    const nTH = normalThumbHSv.value;
    let h = nTH;
    let ty = 0;

    if (sy < 0) {
      h = Math.max(INDICATOR_MIN_H, nTH + sy * 0.5);
      ty = 0;
    } else if (sy > mS) {
      const over = sy - mS;
      h = Math.max(INDICATOR_MIN_H, nTH - over * 0.5);
      ty = tH - h;
    } else {
      ty = mS > 0 ? (sy / mS) * (tH - nTH) : 0;
    }

    return { height: h, opacity: opacity.value, transform: [{ translateY: ty }] };
  });

  if (viewHeight === 0 || contentHeight <= viewHeight + 2) return null;

  return (
    <View
      {...panResponder.panHandlers}
      accessibilityRole="adjustable"
      accessibilityLabel="Scroll"
      style={[
        {
          position: 'absolute',
          right: 0,
          top: TRACK_INSET,
          bottom: TRACK_INSET,
          width: TRACK_TOUCH_WIDTH,
          alignItems: 'flex-end',
          paddingRight: 4,
        },
        preventTextSelectionStyle,
      ]}
    >
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: 0,
            right: 4,
            width: INDICATOR_WIDTH,
            borderRadius: INDICATOR_WIDTH,
            backgroundColor: 'rgba(42, 37, 33, 0.35)',
          },
          thumbStyle,
        ]}
      />
    </View>
  );
}

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string; key?: React.Key }) {
  return <View className={`rounded-lg bg-paper-lift p-5 ${className}`}>{children}</View>;
}

export function StatLabel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <Text className={`mb-2 text-[11px] font-bold uppercase tracking-wide text-ink-faint ${className}`}>{children}</Text>;
}

export function AppText({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <Text className={`text-ink ${className}`}>{children}</Text>;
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
