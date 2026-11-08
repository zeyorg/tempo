import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { motion, useReducedMotionPreference } from '../lib/motion';
import { ESCAPE_ROUTES } from '../constants/session';
import { EscapeRoute, UserPreferences } from '../types';
import { MotionPressable } from './MotionPressable';
import { DISPLAY_FONT, TYPE_STYLES } from '../lib/fonts';
import { DraggableSheet } from './DraggableSheet';

const EMERGENCY_BREATH_DURATION_MS = 2000;
const EMERGENCY_URGE_SECONDS = 30;

function Pill<T extends string>({ value, label, active, onPress }: { value: T; label?: string; active: boolean; onPress: (value: T) => void }) {
  const box = active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift';
  const text = active ? 'text-ember' : 'text-ink-mute';
  return (
    <MotionPressable onPress={() => onPress(value)} accessibilityRole="button" accessibilityState={{ selected: active }} className={'rounded-lg border px-3 py-2 ' + box}>
      <Text className={'text-sm font-semibold ' + text}>{label || value}</Text>
    </MotionPressable>
  );
}

export function EmergencyUrgeSheet({
  visible,
  defaultRoute,
  preferences,
  onComplete,
  onCancel,
}: {
  visible: boolean;
  defaultRoute?: EscapeRoute;
  preferences?: UserPreferences;
  onComplete: (route: EscapeRoute) => void;
  onCancel: () => void;
}) {
  const reduceMotion = useReducedMotionPreference();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const initial: EscapeRoute = defaultRoute && defaultRoute !== 'None' ? defaultRoute : 'Phone';
  const [route, setRoute] = useState<EscapeRoute>(initial);
  const [seconds, setSeconds] = useState(EMERGENCY_URGE_SECONDS);
  const breath = useSharedValue(1);
  // Wall-clock anchored, matching TimerScreen's own elapsed pattern (F-086):
  // a plain decrementing interval freezes while the JS thread is suspended
  // (backgrounded), so seconds resumes exactly where it left off instead of
  // crediting the real time the user spent riding out the urge.
  const startRef = useRef<number | null>(null);

  // Wall-clock countdown: anchored once per visible session, independent of
  // `reduceMotion`. This used to live in the same effect as the breathing
  // animation below, keyed on `reduceMotion` too -- an async reduceMotion
  // flip (see motion.ts) re-ran that effect and re-anchored `startRef` to
  // "now", skewing the displayed countdown by however long the flip took to
  // land (up to ~1s) even though `seconds` itself was never reset (F-074).
  // Splitting the anchor/interval into its own effect with no `reduceMotion`
  // dependency means a later flip can no longer touch it.
  useEffect(() => {
    if (!visible) {
      setSeconds(EMERGENCY_URGE_SECONDS);
      setRoute(initial);
      startRef.current = null;
      return;
    }
    startRef.current = Date.now();
    const tick = () => {
      const elapsedSeconds = Math.floor((Date.now() - (startRef.current ?? Date.now())) / 1000);
      setSeconds(Math.max(0, EMERGENCY_URGE_SECONDS - elapsedSeconds));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [visible, initial]);

  // Breathing animation: legitimately reacts to `reduceMotion` -- unlike the
  // countdown above, it's fine (desired, even) for a flip to switch it
  // between the repeating breath cycle and the reduced-motion static state.
  useEffect(() => {
    if (!visible) {
      breath.value = 1;
      return;
    }
    if (reduceMotion) {
      breath.value = withTiming(1, { duration: motion.duration.instant });
    } else {
      breath.value = withRepeat(
        withSequence(
          withTiming(1.05, { duration: EMERGENCY_BREATH_DURATION_MS, easing: Easing.in(Easing.quad) }),
          withTiming(1, { duration: EMERGENCY_BREATH_DURATION_MS, easing: Easing.out(Easing.quad) }),
        ),
        -1,
      );
    }
  }, [visible, reduceMotion, breath]);

  const breathStyle = useAnimatedStyle(() => ({ transform: [{ scale: breath.value }] }));

  const canSave = Boolean(route);
  const elapsed = EMERGENCY_URGE_SECONDS - seconds;
  const surfReady = seconds === 0;
  // F-081: RateSessionScreen/DashboardScreen/SettingsScreen all substitute the
  // user's custom "Other" label the same way -- this sheet had no path to the
  // preferences object at all, so it always rendered the literal enum value.
  const customOtherLabel = preferences?.customDefaultEscapeRoute?.trim() || 'Other';

  return (
    <DraggableSheet
      visible={visible}
      onClose={onCancel}
      presentInModal
      sheetStyle={{ backgroundColor: '#fdf8f0', borderTopLeftRadius: 20, borderTopRightRadius: 20 }}
    >
      <ScrollView style={{ maxHeight: Math.max(0, height - insets.top - 60) }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: Math.max(24, insets.bottom + 12) }}>
        <View className="mb-3 flex-row items-center justify-between">
          <Text className="text-lg font-bold text-ink">Emergency urge</Text>
          <MotionPressable onPress={onCancel} className="rounded-lg border border-rule px-3 py-1" accessibilityRole="button">
            <Text className="text-xs font-bold uppercase text-ink-mute">Close</Text>
          </MotionPressable>
        </View>

        <View className="mb-4 items-center">
          <Animated.View
            style={breathStyle}
            className="mb-2 h-20 w-20 items-center justify-center rounded-full border border-ember/40 bg-ember/10"
          >
            <Text
              className="font-semibold text-ember"
              style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], ...TYPE_STYLES.display32, paddingBottom: 4 }}
            >
              {seconds}
            </Text>
          </Animated.View>
          <Text className="text-xs font-bold uppercase tracking-widest text-ink-mute">
            {surfReady ? 'You did it' : 'Breathe. Ride the wave'}
          </Text>
        </View>

        <Text className="mb-2 text-sm text-ink-mute">Name the route. Naming weakens it.</Text>
        <View className="mb-5 flex-row flex-wrap gap-2">
          {ESCAPE_ROUTES.filter(item => item !== 'None').map(item => (
            <Pill
              key={item}
              value={item}
              label={item === 'Other' ? customOtherLabel : item}
              active={route === item}
              onPress={setRoute}
            />
          ))}
        </View>

        <MotionPressable
          onPress={() => canSave && onComplete(route)}
          disabled={!canSave}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSave }}
          className={
            'min-h-12 items-center justify-center rounded-lg px-4 py-3 ' +
            (canSave ? 'bg-rust' : 'bg-rust/30')
          }
        >
          <Text className="text-center text-sm font-bold uppercase tracking-wide text-paper">
            {surfReady ? 'Save the win' : `Save urge${elapsed > 0 ? ` · ${elapsed}s` : ''}`}
          </Text>
        </MotionPressable>
      </ScrollView>
    </DraggableSheet>
  );
}
