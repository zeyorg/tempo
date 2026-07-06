import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { motion, useReducedMotionPreference } from '../lib/motion';
import { ESCAPE_ROUTES } from '../constants/session';
import { EscapeRoute } from '../types';
import { MotionPressable } from './MotionPressable';
import { DraggableSheet } from './DraggableSheet';
import { DISPLAY_FONT, TYPE_STYLES } from '../lib/fonts';

const EMERGENCY_BREATH_DURATION_MS = 2000;

function Pill<T extends string>({ value, active, onPress }: { value: T; active: boolean; onPress: (value: T) => void }) {
  const box = active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift';
  const text = active ? 'text-ember' : 'text-ink-mute';
  return (
    <MotionPressable onPress={() => onPress(value)} className={'rounded-lg border px-3 py-2 ' + box}>
      <Text className={'text-sm font-semibold ' + text}>{value}</Text>
    </MotionPressable>
  );
}

export function EmergencyUrgeSheet({
  visible,
  defaultRoute,
  onComplete,
  onCancel,
}: {
  visible: boolean;
  defaultRoute?: EscapeRoute;
  onComplete: (route: EscapeRoute) => void;
  onCancel: () => void;
}) {
  const reduceMotion = useReducedMotionPreference();
  const initial: EscapeRoute = defaultRoute && defaultRoute !== 'None' ? defaultRoute : 'Phone';
  const [route, setRoute] = useState<EscapeRoute>(initial);
  const [seconds, setSeconds] = useState(30);
  const breath = useSharedValue(1);

  useEffect(() => {
    if (!visible) {
      setSeconds(30);
      setRoute(initial);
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
    const id = setInterval(() => setSeconds(v => Math.max(0, v - 1)), 1000);
    return () => clearInterval(id);
  }, [visible, initial, reduceMotion, breath]);

  const breathStyle = useAnimatedStyle(() => ({ transform: [{ scale: breath.value }] }));

  const canSave = Boolean(route);
  const elapsed = 30 - seconds;
  const surfReady = seconds === 0;

  return (
    <DraggableSheet
      visible={visible}
      onClose={onCancel}
      fullDrag
      pointerEventsBoxNone
      zIndex={80}
      backdropColor="rgba(247,244,240,0.8)"
      accessibilityLabel="Dismiss emergency urge sheet"
      sheetClassName="rounded-t-2xl border border-rule bg-paper-lift px-5 pb-8"
    >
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
              className="text-3xl font-semibold text-ember"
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
            <Pill key={item} value={item} active={route === item} onPress={setRoute} />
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
          pressScale={0.985}
        >
          <Text className="text-center text-sm font-bold uppercase tracking-wide text-paper">
            {surfReady ? 'Save the win' : `Save urge${elapsed > 0 ? ` · ${elapsed}s` : ''}`}
          </Text>
        </MotionPressable>
    </DraggableSheet>
  );
}
