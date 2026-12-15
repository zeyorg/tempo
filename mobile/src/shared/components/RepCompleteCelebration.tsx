import React, { useEffect } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  SharedValue,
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
import { useForegroundTimeout } from '../lib/foregroundTimeout';
import { COLORS } from '../lib/colors';
import { fireHaptic } from '../lib/haptics';

export type CelebrationOutcome = 'completed' | 'returned' | 'logged' | 'recovery' | 'challenge';

export interface CelebrationStats {
  durationLabel?: string;
  urgesHandledLabel?: string;
  todayCountLabel?: string;
  staminaLabel?: string;
  /**
   * True when `staminaLabel` represents level/range progress specifically (not a
   * different progression system, e.g. a challenge streak or weekly rhythm line).
   * Drives the extra visual weight and segment-fill animation below — callers
   * setting a non-level `staminaLabel` (e.g. `3-day starter · 1/3`) should leave
   * this unset.
   */
  staminaLabelIsLevelProgress?: boolean;
  /**
   * Present only alongside `staminaLabelIsLevelProgress`: drives the animated
   * segment-fill row. `completed` is the segment count AFTER this rep (the
   * newly earned segment, index `completed - 1`, is the one that animates in
   * with a fill sweep and haptic); `required` is the total segments needed to
   * reach the next level.
   */
  levelSegments?: { completed: number; required: number };
}

const HEADLINE: Record<CelebrationOutcome, { title: string; eyebrow: string; color: string; bgColor: string; borderColor: string }> = {
  completed: { title: 'Rep complete', eyebrow: 'CLEAN', color: '#5c8567', bgColor: 'rgba(92, 133, 103, 0.15)', borderColor: '#5c8567' },
  returned: { title: 'The comeback is the rep', eyebrow: 'TRAINED THE TURN', color: '#a37a4f', bgColor: 'rgba(163, 122, 79, 0.1)', borderColor: '#a37a4f' },
  logged: { title: 'Logged', eyebrow: 'QUICK CHECK-IN', color: COLORS.inkSoft, bgColor: '#fdf8f0', borderColor: '#ddd4c4' },
  recovery: { title: 'Reset saved', eyebrow: 'RECOVERED', color: '#5c8567', bgColor: 'rgba(92, 133, 103, 0.15)', borderColor: '#5c8567' },
  challenge: { title: 'Challenge complete', eyebrow: 'TRAINING MILESTONE', color: COLORS.rust, bgColor: 'rgba(194, 56, 10, 0.1)', borderColor: COLORS.rust },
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
// Segment fill starts once the staminaLabel line has settled in (LINE_D_DELAY_MS)
// and takes a bit longer than the line fades so the "newly earned" sweep reads
// as its own beat rather than part of the entrance choreography.
const SEGMENT_FILL_DELAY_MS = LINE_D_DELAY_MS + 120;
const SEGMENT_FILL_DURATION_MS = 420;

function LevelSegmentRow({
  required,
  completed,
  fillProgress,
}: {
  required: number;
  completed: number;
  fillProgress: SharedValue<number>;
}) {
  const newSegmentIndex = completed - 1;
  const fillStyle = useAnimatedStyle(() => ({ width: `${fillProgress.value * 100}%` }));

  return (
    <View
      style={{ flexDirection: 'row', columnGap: 5, width: '100%' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: required }).map((_, i) => {
        const isEarlierSegment = i < newSegmentIndex;
        const isNewSegment = i === newSegmentIndex;
        return (
          <View
            key={i}
            style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: '#ddd4c4', overflow: 'hidden' }}
          >
            {isEarlierSegment && (
              <View style={{ width: '100%', height: '100%', borderRadius: 4, backgroundColor: COLORS.ember }} />
            )}
            {isNewSegment && (
              <Animated.View style={[{ height: '100%', borderRadius: 4, backgroundColor: COLORS.ember }, fillStyle]} />
            )}
          </View>
        );
      })}
    </View>
  );
}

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
  const insets = useSafeAreaInsets();
  // At AX sizes the centered stack can outgrow the screen; pad it clear of the
  // status bar / home indicator so the scrolled-to ends stay readable.
  const largeText = useWindowDimensions().fontScale > 1.5;
  const fade = useSharedValue(0);
  const scale = useSharedValue(0.4);
  const lineA = useSharedValue(0);
  const lineB = useSharedValue(0);
  const lineC = useSharedValue(0);
  const lineD = useSharedValue(0);
  const segmentFill = useSharedValue(0);

  // Newly-earned level segment: primitives only, so the effect below doesn't
  // re-run (and re-fire the haptic) on every parent re-render while `visible`
  // stays true — only when the celebration actually opens with a new segment.
  const hasNewLevelSegment = !!stats?.staminaLabelIsLevelProgress && !!stats?.levelSegments && stats.levelSegments.completed > 0;

  useEffect(() => {
    if (!visible) {
      fade.value = 0;
      scale.value = 0.4;
      lineA.value = 0;
      lineB.value = 0;
      lineC.value = 0;
      lineD.value = 0;
      segmentFill.value = 0;
      return;
    }
    if (reduceMotion) {
      fade.value = withTiming(1, { duration: motion.duration.fast });
      scale.value = withTiming(1, { duration: motion.duration.fast });
      lineA.value = withDelay(motion.duration.instant, withTiming(1, { duration: motion.duration.instant }));
      lineB.value = withDelay(motion.duration.instant, withTiming(1, { duration: motion.duration.instant }));
      lineC.value = withDelay(motion.duration.instant, withTiming(1, { duration: motion.duration.instant }));
      lineD.value = withDelay(motion.duration.instant, withTiming(1, { duration: motion.duration.instant }));
      segmentFill.value = withDelay(motion.duration.instant, withTiming(1, { duration: motion.duration.instant }));
    } else {
      fade.value = withTiming(1, { duration: motion.duration.standard, easing: Easing.out(Easing.cubic) });
      scale.value = withSpring(1, { damping: 9, stiffness: 140 });
      lineA.value = withDelay(LINE_A_DELAY_MS, withTiming(1, { duration: CELEBRATION_LINE_FADE_MS }));
      lineB.value = withDelay(LINE_B_DELAY_MS, withTiming(1, { duration: CELEBRATION_LINE_FADE_MS }));
      lineC.value = withDelay(LINE_C_DELAY_MS, withTiming(1, { duration: CELEBRATION_LINE_FADE_MS }));
      lineD.value = withDelay(LINE_D_DELAY_MS, withTiming(1, { duration: CELEBRATION_LINE_FADE_MS }));
      segmentFill.value = withDelay(
        SEGMENT_FILL_DELAY_MS,
        withTiming(1, { duration: SEGMENT_FILL_DURATION_MS, easing: Easing.out(Easing.cubic) })
      );
    }

    // One restrained haptic when a level segment is newly earned this celebration.
    // Reuses the existing 'return' pattern (already used for personal-best detection
    // in AppRoot.tsx) rather than introducing a new haptic moment. Timed to land
    // with the fill sweep; instant (no delay) under reduced motion, matching the
    // instant visual above.
    let haptic: ReturnType<typeof setTimeout> | undefined;
    if (hasNewLevelSegment) {
      haptic = setTimeout(() => fireHaptic('return'), reduceMotion ? 0 : SEGMENT_FILL_DELAY_MS);
    }

    return () => {
      if (haptic) clearTimeout(haptic);
    };
    // Drive the whole entrance off `visible` only, matching DraggableSheet's
    // own show/hide effect (DraggableSheet.tsx). `reduceMotion` starts false
    // and can flip asynchronously (motion.ts); if it were a dependency here,
    // that flip would re-run this effect while still visible -- replaying the
    // entrance animation and double-firing `fireHaptic('return')`, and its
    // cleanup would cancel the already-scheduled haptic timeout without
    // rescheduling it (F-069). Reading `reduceMotion`'s value only at the
    // moment the celebration opens (and ignoring a later flip) avoids both.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, fade, scale, lineA, lineB, lineC, lineD, segmentFill, hasNewLevelSegment]);

  // Background-aware auto-dismiss (F-085): a plain setTimeout here could fire
  // while the app is backgrounded, cascading straight through the rest of the
  // celebration chain (challenge -> level-up -> notification primer) with the
  // user never seeing any of it. Restarts the full window on foreground
  // return instead of crediting background time toward the dismiss.
  useForegroundTimeout(onDismiss, autoDismissMs, visible);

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
      // Full-screen takeover: mark it modal so VoiceOver stops traversing the
      // Dashboard/pager/nav siblings underneath, which stay mounted (just
      // visually hidden) the whole time this is up (F-049).
      accessibilityViewIsModal
      style={[
        { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 100 },
        backdropStyle,
      ]}
    >
      <Pressable onPress={onDismiss} className="flex-1 bg-paper/95">
        <ScrollView
          className="flex-1"
          contentContainerStyle={{
            flexGrow: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 24,
            paddingTop: largeText ? insets.top + 16 : 0,
            paddingBottom: largeText ? insets.bottom + 16 : 0,
          }}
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
              borderColor: meta.borderColor,
              backgroundColor: meta.bgColor,
            },
            iconStyle,
          ]}
        >
          <OutcomeIcon outcome={outcome} color={meta.color} />
        </Animated.View>
        <Text maxFontSizeMultiplier={1.3} className="mb-1 text-xs font-bold uppercase tracking-widest text-ink-faint">{meta.eyebrow}</Text>
        <Text
          maxFontSizeMultiplier={1.3}
          className="mb-5 font-bold text-ink"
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
              <Text maxFontSizeMultiplier={1.3} className="text-xs font-bold uppercase tracking-widest text-ember">{personalBest.label}</Text>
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
                  stats.staminaLabelIsLevelProgress
                    ? { borderColor: 'rgba(163,48,40,0.35)', backgroundColor: 'rgba(163,48,40,0.07)' }
                    : { borderColor: 'rgba(92,133,103,0.35)', backgroundColor: 'rgba(92,133,103,0.07)' },
                  d,
                ]}
              >
                <Text
                  className="text-center text-sm"
                  style={{
                    color: stats.staminaLabelIsLevelProgress ? COLORS.ember : COLORS.sageDeep,
                    fontWeight: stats.staminaLabelIsLevelProgress ? '700' : '600',
                  }}
                >
                  {stats.staminaLabel}
                </Text>
                {stats.staminaLabelIsLevelProgress && stats.levelSegments && (
                  <View style={{ marginTop: 10 }}>
                    <LevelSegmentRow
                      required={stats.levelSegments.required}
                      completed={stats.levelSegments.completed}
                      fillProgress={segmentFill}
                    />
                  </View>
                )}
              </Animated.View>
            )}
          </View>
        )}

        {session && stats?.todayCountLabel && (
          <Animated.View style={[{ marginTop: 24 }, b]}>
            <Text maxFontSizeMultiplier={1.3} className="text-xs font-semibold uppercase tracking-wide text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
              {stats.todayCountLabel}
            </Text>
          </Animated.View>
        )}

        {session && stats?.staminaLabel && (
          <Animated.View style={[{ marginTop: stats?.todayCountLabel ? 6 : 24, alignItems: 'center' }, d]}>
            <Text
              maxFontSizeMultiplier={1.3}
              className="uppercase tracking-widest"
              style={{
                color: stats.staminaLabelIsLevelProgress ? COLORS.ember : COLORS.sageDeep,
                fontSize: stats.staminaLabelIsLevelProgress ? 13 : 12,
                fontWeight: stats.staminaLabelIsLevelProgress ? '800' : '700',
              }}
            >
              {stats.staminaLabel}
            </Text>
            {stats.staminaLabelIsLevelProgress && stats.levelSegments && (
              <View style={{ marginTop: 10, width: '100%', maxWidth: 220 }}>
                <LevelSegmentRow
                  required={stats.levelSegments.required}
                  completed={stats.levelSegments.completed}
                  fillProgress={segmentFill}
                />
              </View>
            )}
          </Animated.View>
        )}

        <Text maxFontSizeMultiplier={1.3} className="mt-10 text-xs uppercase tracking-widest text-ink-mute">Tap anywhere to dismiss</Text>
        </ScrollView>
      </Pressable>
    </Animated.View>
  );
}
