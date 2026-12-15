import React, { useEffect } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { MotionPressable } from './MotionPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Bell } from 'lucide-react-native';
import { DISPLAY_FONT, TYPE_STYLES } from '../lib/fonts';
import { motion, useReducedMotionPreference } from '../lib/motion';

const NOTIFICATION_LINE_FADE_MS = 240;
const NOTIFICATION_LINE_A_DELAY_MS = 320;
const NOTIFICATION_LINE_B_DELAY_MS = 480;

function fmtTrainingTime(t?: string): string {
  if (!t) return '9:00 AM';
  const [hStr, mStr] = t.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function NotificationPrimer({
  visible,
  trainingTime,
  onEnable,
  onDismiss,
}: {
  visible: boolean;
  trainingTime?: string;
  onEnable: () => void;
  onDismiss: () => void;
}) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotionPreference();
  const fade = useSharedValue(0);
  const scale = useSharedValue(0.4);
  const lineA = useSharedValue(0);
  const lineB = useSharedValue(0);

  useEffect(() => {
    if (!visible) {
      fade.value = 0;
      scale.value = 0.4;
      lineA.value = 0;
      lineB.value = 0;
      return;
    }
    if (reduceMotion) {
      fade.value = withTiming(1, { duration: motion.duration.instant });
      scale.value = withTiming(1, { duration: motion.duration.instant });
      lineA.value = withTiming(1, { duration: motion.duration.instant });
      lineB.value = withTiming(1, { duration: motion.duration.instant });
      return;
    }
    fade.value = withTiming(1, { duration: motion.duration.standard, easing: Easing.out(Easing.cubic) });
    scale.value = withSpring(1, { damping: 9, stiffness: 140 });
    lineA.value = withDelay(NOTIFICATION_LINE_A_DELAY_MS, withTiming(1, { duration: NOTIFICATION_LINE_FADE_MS }));
    lineB.value = withDelay(NOTIFICATION_LINE_B_DELAY_MS, withTiming(1, { duration: NOTIFICATION_LINE_FADE_MS }));
    // Drive the whole entrance off `visible` only, matching DraggableSheet's
    // own show/hide effect (DraggableSheet.tsx). `reduceMotion` starts false
    // and can flip asynchronously (motion.ts); if it were a dependency here,
    // that flip would re-run this effect while still visible, re-triggering
    // the delayed line-fade sequences on top of themselves for a visible
    // double-entrance flash (F-070). Reading its value only at the moment
    // the primer opens avoids that replay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, fade, scale, lineA, lineB]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const a = useAnimatedStyle(() => ({ opacity: lineA.value, transform: [{ translateY: (1 - lineA.value) * 8 }] }));
  const b = useAnimatedStyle(() => ({ opacity: lineB.value, transform: [{ translateY: (1 - lineB.value) * 8 }] }));

  if (!visible) return null;

  const timeLabel = fmtTrainingTime(trainingTime);

  return (
    <Animated.View
      pointerEvents="box-none"
      // Full-screen takeover: mark it modal so VoiceOver stops traversing the
      // Dashboard/pager/nav siblings underneath, which stay mounted (just
      // visually hidden) the whole time this is up (F-049).
      accessibilityViewIsModal
      style={[
        { position: 'absolute', top: insets.top, left: insets.left, right: insets.right, bottom: insets.bottom, zIndex: 110 },
        backdropStyle,
      ]}
    >
      <Pressable onPress={onDismiss} className="flex-1 bg-paper/95">
        {/* Scrolls only when large text makes the content taller than the screen,
            so the Enable button stays reachable; centered as before otherwise. */}
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 }}
          showsVerticalScrollIndicator={false}
        >
        <Animated.View
          style={[
            {
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 20,
              height: 80,
              width: 80,
              borderRadius: 999,
              borderWidth: 2,
              borderColor: '#5c8567',
              backgroundColor: 'rgba(92, 133, 103, 0.12)',
            },
            iconStyle,
          ]}
        >
          <Bell size={38} color="#5c8567" strokeWidth={1.8} />
        </Animated.View>

        <Text maxFontSizeMultiplier={1.3} className="mb-1 text-xs font-bold uppercase tracking-widest text-ink-faint">
          FIRST REP COMPLETE
        </Text>
        <Text
          maxFontSizeMultiplier={1.3}
          className="mb-4 text-center font-bold text-ink"
          style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.display32, paddingBottom: 4 }}
        >
          Same time tomorrow?
        </Text>

        <Animated.View style={[{ marginBottom: 32, maxWidth: 300, alignItems: 'center' }, a]}>
          <Text className="text-center text-base leading-7 text-ink-mute">
            {"We'll nudge you at "}
            <Text className="font-semibold text-ink">{timeLabel}</Text>
            {' to keep your weekly rhythm visible.'}
          </Text>
        </Animated.View>

        <Animated.View style={[{ width: '100%', gap: 10 }, b]}>
          <MotionPressable
            onPress={onEnable}
            accessibilityRole="button"
            accessibilityLabel="Enable reminders"
            className="min-h-[60px] w-full items-center justify-center rounded-xl bg-sage px-6"
          >
            <Text
              maxFontSizeMultiplier={1.5}
              className="text-center text-paper"
              style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body18, letterSpacing: 0.1 }}
            >
              Enable reminders
            </Text>
          </MotionPressable>
          <MotionPressable
            onPress={onDismiss}
            accessibilityRole="button"
            accessibilityLabel="Not now"
            className="min-h-[48px] w-full items-center justify-center"
          >
            <Text maxFontSizeMultiplier={1.5} className="text-sm font-semibold text-ink-faint">Not now</Text>
          </MotionPressable>
        </Animated.View>
        </ScrollView>
      </Pressable>
    </Animated.View>
  );
}
