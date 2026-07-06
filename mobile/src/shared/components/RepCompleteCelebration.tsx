import React, { useEffect } from 'react';
import { Pressable, Text, View, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Check, Heart, Trophy, Waves } from 'lucide-react-native';
import { RepCategory, SessionData } from '../types';
import { PersonalBest } from '../lib/personalBests';
import { RepCard } from './RepCard';
import { DISPLAY_FONT, TYPE_STYLES } from '../lib/fonts';
import { motion, useReducedMotionPreference } from '../lib/motion';
import { COLORS } from '../lib/colors';

export type CelebrationOutcome = 'completed' | 'returned' | 'logged' | 'recovery' | 'challenge';

export interface CelebrationStats {
  durationLabel?: string;
  urgesHandledLabel?: string;
  todayCountLabel?: string;
  staminaLabel?: string;
}

const HEADLINE: Record<CelebrationOutcome, { title: string; eyebrow: string; color: string; bgColor: string; borderColor: string }> = {
  completed: { title: 'Rep complete', eyebrow: 'CLEAN', color: '#5c8567', bgColor: 'rgba(92, 133, 103, 0.15)', borderColor: '#5c8567' },
  returned: { title: 'The comeback is the rep', eyebrow: 'TRAINED THE TURN', color: '#a37a4f', bgColor: 'rgba(163, 122, 79, 0.1)', borderColor: '#a37a4f' },
  logged: { title: 'Logged', eyebrow: 'QUICK CHECK-IN', color: COLORS.inkSoft, bgColor: '#fdf8f0', borderColor: '#ddd4c4' },
  recovery: { title: 'Reset saved', eyebrow: 'RECOVERED', color: '#5c8567', bgColor: 'rgba(92, 133, 103, 0.15)', borderColor: '#5c8567' },
  challenge: { title: 'Challenge unlocked', eyebrow: 'NEW BADGE', color: COLORS.rust, bgColor: 'rgba(194, 56, 10, 0.1)', borderColor: COLORS.rust },
};

const statCardStyle: ViewStyle = {
  borderRadius: 8,
  borderWidth: 1,
  borderColor: '#ddd4c4',
  backgroundColor: '#fdf8f0',
  paddingHorizontal: 16,
  paddingVertical: 12,
};
const CELEBRATION_LINE_FADE_MS = 240;
const LINE_A_DELAY_MS = 280;
const LINE_B_DELAY_MS = 420;
const LINE_C_DELAY_MS = 560;
const LINE_D_DELAY_MS = 700;

function OutcomeIcon({ outcome, color }: { outcome: CelebrationOutcome; color: string }) {
  if (outcome === 'returned') return <Waves size={42} color={color} strokeWidth={2.5} />;
  if (outcome === 'recovery') return <Heart size={42} color={color} strokeWidth={2.5} />;
  if (outcome === 'challenge') return <Trophy size={42} color={color} strokeWidth={2.5} />;
  if (outcome === 'logged') return <Check size={42} color={color} strokeWidth={2.5} />;
  return <Check size={48} color={color} strokeWidth={3} />;
}

export function RepCompleteCelebration({
  visible,
  outcome,
  stats,
  session,
  categories,
  personalBest,
  onDismiss,
  autoDismissMs = 3200,
}: {
  visible: boolean;
  outcome: CelebrationOutcome;
  stats?: CelebrationStats;
  session?: SessionData;
  categories: RepCategory[];
  personalBest?: PersonalBest | null;
  onDismiss: () => void;
  autoDismissMs?: number;
}) {
  const reduceMotion = useReducedMotionPreference();
  const fade = useSharedValue(0);
  const scale = useSharedValue(0.4);
  const lineA = useSharedValue(0);
  const lineB = useSharedValue(0);
  const lineC = useSharedValue(0);
  const lineD = useSharedValue(0);

  useEffect(() => {
    if (!visible) {
      fade.value = 0;
      scale.value = 0.4;
      lineA.value = 0;
      lineB.value = 0;
      lineC.value = 0;
      lineD.value = 0;
      return;
    }
    if (reduceMotion) {
      fade.value = withTiming(1, { duration: motion.duration.fast });
      scale.value = withTiming(1, { duration: motion.duration.fast });
      lineA.value = withDelay(motion.duration.instant, withTiming(1, { duration: motion.duration.instant }));
      lineB.value = withDelay(motion.duration.instant, withTiming(1, { duration: motion.duration.instant }));
      lineC.value = withDelay(motion.duration.instant, withTiming(1, { duration: motion.duration.instant }));
      lineD.value = withDelay(motion.duration.instant, withTiming(1, { duration: motion.duration.instant }));
    } else {
      fade.value = withTiming(1, { duration: motion.duration.standard, easing: Easing.out(Easing.cubic) });
      scale.value = withSpring(1, { damping: 9, stiffness: 140 });
      lineA.value = withDelay(LINE_A_DELAY_MS, withTiming(1, { duration: CELEBRATION_LINE_FADE_MS }));
      lineB.value = withDelay(LINE_B_DELAY_MS, withTiming(1, { duration: CELEBRATION_LINE_FADE_MS }));
      lineC.value = withDelay(LINE_C_DELAY_MS, withTiming(1, { duration: CELEBRATION_LINE_FADE_MS }));
      lineD.value = withDelay(LINE_D_DELAY_MS, withTiming(1, { duration: CELEBRATION_LINE_FADE_MS }));
    }

    const timer = setTimeout(onDismiss, autoDismissMs);
    return () => clearTimeout(timer);
  }, [visible, autoDismissMs, onDismiss, reduceMotion, fade, scale, lineA, lineB, lineC, lineD]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const a = useAnimatedStyle(() => ({ opacity: lineA.value, transform: [{ translateY: (1 - lineA.value) * 8 }] }));
  const b = useAnimatedStyle(() => ({ opacity: lineB.value, transform: [{ translateY: (1 - lineB.value) * 8 }] }));
  const c = useAnimatedStyle(() => ({ opacity: lineC.value, transform: [{ translateY: (1 - lineC.value) * 8 }] }));
  const d = useAnimatedStyle(() => ({ opacity: lineD.value, transform: [{ translateY: (1 - lineD.value) * 8 }] }));

  if (!visible) return null;
  const meta = HEADLINE[outcome];

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 100 },
        backdropStyle,
      ]}
    >
      <Pressable onPress={onDismiss} className="flex-1 items-center justify-center bg-paper/95 px-6">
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
              borderColor: meta.borderColor,
              backgroundColor: meta.bgColor,
            },
            iconStyle,
          ]}
        >
          <OutcomeIcon outcome={outcome} color={meta.color} />
        </Animated.View>
        <Text className="mb-1 text-xs font-bold uppercase tracking-widest text-ink-faint">{meta.eyebrow}</Text>
        <Text
          className="mb-5 text-3xl font-bold text-ink"
          style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.display32, paddingBottom: 4 }}
        >
          {meta.title}
        </Text>

        {personalBest && (
          <Animated.View
            style={[
              {
                marginBottom: 20,
                marginTop: -8,
                maxWidth: 320,
                alignItems: 'center',
                borderRadius: 10,
                borderWidth: 1,
                borderColor: 'rgba(199, 90, 44, 0.35)',
                backgroundColor: 'rgba(199, 90, 44, 0.08)',
                paddingHorizontal: 18,
                paddingVertical: 12,
                flexDirection: 'row',
                gap: 10,
              },
              a,
            ]}
            pointerEvents="none"
          >
            <Trophy size={20} color={COLORS.rust} strokeWidth={2.4} />
            <View style={{ flexShrink: 1 }}>
              <Text className="text-xs font-bold uppercase tracking-widest text-ember">{personalBest.label}</Text>
              <Text className="mt-0.5 text-sm leading-[18px] text-ink-mute">{personalBest.detail}</Text>
            </View>
          </Animated.View>
        )}

        {session && (
          <Animated.View style={[{ width: '100%' }, a]} pointerEvents="none">
            <RepCard session={session} categories={categories} highlight />
          </Animated.View>
        )}

        {!session && (
          <View className="w-full gap-3" style={{ maxWidth: 320 }}>
            {stats?.durationLabel && (
              <Animated.View style={[statCardStyle, a]}>
                <Text className="text-center text-sm text-ink-mute">{stats.durationLabel}</Text>
              </Animated.View>
            )}
            {stats?.urgesHandledLabel && (
              <Animated.View style={[statCardStyle, b]}>
                <Text className="text-center text-sm text-ink-mute">{stats.urgesHandledLabel}</Text>
              </Animated.View>
            )}
            {stats?.todayCountLabel && (
              <Animated.View style={[statCardStyle, c]}>
                <Text className="text-center text-sm text-ink-mute">{stats.todayCountLabel}</Text>
              </Animated.View>
            )}
            {stats?.staminaLabel && (
              <Animated.View
                style={[
                  statCardStyle,
                  stats.staminaLabel.includes('unlocked')
                    ? { borderColor: 'rgba(163,48,40,0.35)', backgroundColor: 'rgba(163,48,40,0.07)' }
                    : { borderColor: 'rgba(92,133,103,0.35)', backgroundColor: 'rgba(92,133,103,0.07)' },
                  d,
                ]}
              >
                <Text
                  className="text-center text-sm font-semibold"
                  style={{ color: stats.staminaLabel.includes('unlocked') ? '#a33028' : '#5c8567' }}
                >
                  {stats.staminaLabel}
                </Text>
              </Animated.View>
            )}
          </View>
        )}

        {session && stats?.todayCountLabel && (
          <Animated.View style={[{ marginTop: 24 }, b]}>
            <Text className="text-xs font-semibold uppercase tracking-wide text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
              {stats.todayCountLabel}
            </Text>
          </Animated.View>
        )}

        {session && stats?.staminaLabel && (
          <Animated.View style={[{ marginTop: stats?.todayCountLabel ? 6 : 24, alignItems: 'center' }, d]}>
            <Text
              className="text-xs font-bold uppercase tracking-widest"
              style={{ color: stats.staminaLabel.includes('unlocked') ? '#a33028' : '#5c8567' }}
            >
              {stats.staminaLabel}
            </Text>
          </Animated.View>
        )}

        <Text className="mt-10 text-xs uppercase tracking-widest text-ink-mute">Tap anywhere to dismiss</Text>
      </Pressable>
    </Animated.View>
  );
}
