import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  interpolate,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { ArrowRight, ChevronUp } from 'lucide-react-native';
import { LevelUpPayload } from '../lib/stamina';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD, TYPE_STYLES } from '../lib/fonts';
import { fireHaptic } from '../lib/haptics';
import { useReducedMotionPreference } from '../lib/motion';
import { CELEBRATION_PALETTE } from '../lib/colors';
import { formatDurationLabel } from '../lib/dateTime';
import { playSound } from '../lib/sounds';
import { useForegroundTimeout } from '../lib/foregroundTimeout';

// Warm espresso takeover — a contrast "moment" that still reads as Tempo, not a foreign black modal.
// Dismisses back to the cream app, then the milestone sheet (C) slides up.
const { espresso: ESPRESSO, ember: EMBER, gold: GOLD, paper: PAPER } = CELEBRATION_PALETTE;
const TAP_GUARD_MS = 800; // ignore taps this long so a carried-over tap can't skip the moment

const BURST_COLORS = CELEBRATION_PALETTE.burst;
const EMBER_COLORS = CELEBRATION_PALETTE.sparks;
const BURST_COUNT = 28;
const EMBER_COUNT = 16;
const MEDALLION = 108;
// Bespoke multi-beat celebration sequence; these timings are not generic interaction tokens.
const CELEBRATION_TIMELINE = {
  reducedFade: 180,
  reducedLineDelay: 120,
  reducedLineFade: 150,
  reducedFooterFade: 200,
  hapticReturnDelay: 240,
  fullFade: 220,
  bloomDelay: 60,
  bloom: 900,
  pulseOneDelay: 80,
  pulseTwoDelay: 240,
  pulse: 760,
  burstDelay: 120,
  burst: 1100,
  riseDelay: 120,
  rise: 2200,
  lineADelay: 260,
  lineBDelay: 520,
  lineCDelay: 640,
  lineDDelay: 760,
  fullLineFade: 240,
  footerDelayOffset: 200,
  footerFade: 260,
  reducedDone: 3000,
  fullDone: 3700,
} as const;

// ── Burst particles (erupt outward from the medallion centre) ──────────────────
interface BurstConfig {
  angle: number;
  distance: number;
  size: number;
  isRect: boolean;
  color: string;
  rotTarget: number;
}

function buildBurst(): BurstConfig[] {
  return Array.from({ length: BURST_COUNT }).map((_, i) => {
    const jitter = (Math.random() - 0.5) * 0.4;
    const angle = (i / BURST_COUNT) * Math.PI * 2 + jitter - Math.PI / 2;
    return {
      angle,
      distance: 95 + Math.random() * 85,
      size: 5 + Math.random() * 4,
      isRect: i % 2 === 0,
      color: BURST_COLORS[i % BURST_COLORS.length],
      rotTarget: (Math.random() - 0.5) * 540,
    };
  });
}

function BurstParticle({ config, burst }: { config: BurstConfig; burst: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const b = burst.value;
    const tx = Math.cos(config.angle) * config.distance * b;
    const ty = Math.sin(config.angle) * config.distance * b + b * b * 34;
    return {
      opacity: interpolate(b, [0, 0.12, 1], [0, 1, 0]),
      transform: [
        { translateX: tx },
        { translateY: ty },
        { scale: interpolate(b, [0, 0.12, 1], [0.2, 1, 0.55]) },
        { rotate: `${b * config.rotTarget}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          width: config.isRect ? config.size : config.size + 1,
          height: config.isRect ? config.size + 3 : config.size + 1,
          borderRadius: config.isRect ? 2 : 999,
          backgroundColor: config.color,
        },
        style,
      ]}
    />
  );
}

// ── Rising embers (slow warm sparks drifting upward, lingering) ────────────────
interface EmberConfig {
  startX: number;
  rise: number;
  sway: number;
  amp: number;
  size: number;
  color: string;
  delay: number;
}

function buildEmbers(): EmberConfig[] {
  return Array.from({ length: EMBER_COUNT }).map(() => ({
    startX: (Math.random() - 0.5) * 90,
    rise: 130 + Math.random() * 130,
    sway: 1 + Math.random() * 2,
    amp: 6 + Math.random() * 12,
    size: 3 + Math.random() * 3,
    color: EMBER_COLORS[Math.floor(Math.random() * EMBER_COLORS.length)],
    delay: Math.random() * 0.45,
  }));
}

function Ember({ config, rise }: { config: EmberConfig; rise: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    // Per-ember stagger: each starts after its delay, then runs to 1.
    const p = Math.max(0, Math.min(1, (rise.value - config.delay) / (1 - config.delay)));
    return {
      opacity: interpolate(p, [0, 0.18, 0.7, 1], [0, 0.95, 0.7, 0]),
      transform: [
        { translateX: config.startX + Math.sin(p * Math.PI * config.sway) * config.amp },
        { translateY: -config.rise * p },
        { scale: interpolate(p, [0, 0.2, 1], [0.4, 1, 0.5]) },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        { position: 'absolute', width: config.size, height: config.size, borderRadius: 999, backgroundColor: config.color },
        style,
      ]}
    />
  );
}

function Effects({ burst, rise }: { burst: SharedValue<number>; rise: SharedValue<number> }) {
  const bursts = useMemo(buildBurst, []);
  const embers = useMemo(buildEmbers, []);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
      {embers.map((c, i) => (
        <Ember key={`e${i}`} config={c} rise={rise} />
      ))}
      {bursts.map((c, i) => (
        <BurstParticle key={`b${i}`} config={c} burst={burst} />
      ))}
    </View>
  );
}

function RingPulse({ pulse, color, base }: { pulse: SharedValue<number>; color: string; base: number }) {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.4, 0]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.7, 2.4]) }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: 'absolute', height: base, width: base, borderRadius: 999, borderWidth: 1.5, borderColor: color },
        style,
      ]}
    />
  );
}

export function LevelUpCelebration({
  visible,
  payload,
  onDone,
  soundEnabled = true,
}: {
  visible: boolean;
  payload: LevelUpPayload | null;
  onDone: () => void;
  soundEnabled?: boolean;
}) {
  const reduceMotion = useReducedMotionPreference();
  const insets = useSafeAreaInsets();
  const [canTap, setCanTap] = useState(false);

  const fade = useSharedValue(0);
  const medallion = useSharedValue(0.5);
  const bloom = useSharedValue(0);
  const pulse1 = useSharedValue(0);
  const pulse2 = useSharedValue(0);
  const burst = useSharedValue(0);
  const rise = useSharedValue(0);
  const lineA = useSharedValue(0); // chevrons + eyebrow
  const lineB = useSharedValue(0); // ascent label
  const lineC = useSharedValue(0); // title
  const lineD = useSharedValue(0); // subtitle
  const lineF = useSharedValue(0); // footer affordance (after guard)

  useEffect(() => {
    if (!visible) {
      fade.value = 0;
      medallion.value = 0.5;
      bloom.value = 0;
      pulse1.value = 0;
      pulse2.value = 0;
      burst.value = 0;
      rise.value = 0;
      lineA.value = 0;
      lineB.value = 0;
      lineC.value = 0;
      lineD.value = 0;
      lineF.value = 0;
      setCanTap(false);
      return;
    }

    fireHaptic('complete');
    playSound('levelUp', soundEnabled);
    const hapticTimer = setTimeout(() => fireHaptic('return'), CELEBRATION_TIMELINE.hapticReturnDelay);
    const guardTimer = setTimeout(() => setCanTap(true), TAP_GUARD_MS);

    if (reduceMotion) {
      fade.value = withTiming(1, { duration: CELEBRATION_TIMELINE.reducedFade });
      medallion.value = withTiming(1, { duration: CELEBRATION_TIMELINE.reducedFade });
      lineA.value = withDelay(CELEBRATION_TIMELINE.reducedLineDelay, withTiming(1, { duration: CELEBRATION_TIMELINE.reducedLineFade }));
      lineB.value = withDelay(CELEBRATION_TIMELINE.reducedLineDelay, withTiming(1, { duration: CELEBRATION_TIMELINE.reducedLineFade }));
      lineC.value = withDelay(CELEBRATION_TIMELINE.reducedLineDelay, withTiming(1, { duration: CELEBRATION_TIMELINE.reducedLineFade }));
      lineD.value = withDelay(CELEBRATION_TIMELINE.reducedLineDelay, withTiming(1, { duration: CELEBRATION_TIMELINE.reducedLineFade }));
      lineF.value = withDelay(TAP_GUARD_MS, withTiming(1, { duration: CELEBRATION_TIMELINE.reducedFooterFade }));
    } else {
      fade.value = withTiming(1, { duration: CELEBRATION_TIMELINE.fullFade, easing: Easing.out(Easing.cubic) });
      medallion.value = withSpring(1, { damping: 10, stiffness: 150 });
      bloom.value = withDelay(CELEBRATION_TIMELINE.bloomDelay, withTiming(1, { duration: CELEBRATION_TIMELINE.bloom, easing: Easing.out(Easing.cubic) }));
      pulse1.value = withDelay(CELEBRATION_TIMELINE.pulseOneDelay, withTiming(1, { duration: CELEBRATION_TIMELINE.pulse, easing: Easing.out(Easing.cubic) }));
      pulse2.value = withDelay(CELEBRATION_TIMELINE.pulseTwoDelay, withTiming(1, { duration: CELEBRATION_TIMELINE.pulse, easing: Easing.out(Easing.cubic) }));
      burst.value = withDelay(CELEBRATION_TIMELINE.burstDelay, withTiming(1, { duration: CELEBRATION_TIMELINE.burst, easing: Easing.out(Easing.cubic) }));
      rise.value = withDelay(CELEBRATION_TIMELINE.riseDelay, withTiming(1, { duration: CELEBRATION_TIMELINE.rise, easing: Easing.out(Easing.quad) }));
      lineA.value = withDelay(CELEBRATION_TIMELINE.lineADelay, withTiming(1, { duration: CELEBRATION_TIMELINE.fullLineFade }));
      lineB.value = withDelay(CELEBRATION_TIMELINE.lineBDelay, withTiming(1, { duration: CELEBRATION_TIMELINE.fullLineFade }));
      lineC.value = withDelay(CELEBRATION_TIMELINE.lineCDelay, withTiming(1, { duration: CELEBRATION_TIMELINE.fullLineFade }));
      lineD.value = withDelay(CELEBRATION_TIMELINE.lineDDelay, withTiming(1, { duration: CELEBRATION_TIMELINE.fullLineFade }));
      lineF.value = withDelay(TAP_GUARD_MS + CELEBRATION_TIMELINE.footerDelayOffset, withTiming(1, { duration: CELEBRATION_TIMELINE.footerFade }));
    }

    return () => {
      clearTimeout(hapticTimer);
      clearTimeout(guardTimer);
    };
    // Drive the whole entrance off `visible` only, matching DraggableSheet's
    // own show/hide effect (DraggableSheet.tsx). Both `reduceMotion`
    // (motion.ts) and `soundEnabled` can change while the celebration is
    // still visible -- as a dependency, either would re-run this effect and
    // replay the haptic/sound/animation/reset-dismiss-timer, and the
    // re-run's cleanup would cancel the already-scheduled haptic/guard
    // timers without rescheduling them (F-060). Reading both values only at
    // the moment the celebration opens avoids that replay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, fade, medallion, bloom, pulse1, pulse2, burst, rise, lineA, lineB, lineC, lineD, lineF]);

  // Background-aware auto-advance (F-085): a plain setTimeout here could fire
  // while backgrounded, cascading straight into the milestone phase (and
  // whatever AppRoot chains after it) with the user never seeing this stage.
  useForegroundTimeout(onDone, reduceMotion ? CELEBRATION_TIMELINE.reducedDone : CELEBRATION_TIMELINE.fullDone, visible);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const medallionStyle = useAnimatedStyle(() => ({ transform: [{ scale: medallion.value }] }));
  const bloomStyle = useAnimatedStyle(() => ({
    opacity: interpolate(bloom.value, [0, 1], [0.32, 0]),
    transform: [{ scale: interpolate(bloom.value, [0, 1], [0.8, 2.8]) }],
  }));
  const a = useAnimatedStyle(() => ({ opacity: lineA.value, transform: [{ translateY: (1 - lineA.value) * 10 }] }));
  const b = useAnimatedStyle(() => ({ opacity: lineB.value, transform: [{ translateY: (1 - lineB.value) * 10 }] }));
  const c = useAnimatedStyle(() => ({ opacity: lineC.value, transform: [{ translateY: (1 - lineC.value) * 10 }] }));
  const d = useAnimatedStyle(() => ({ opacity: lineD.value, transform: [{ translateY: (1 - lineD.value) * 10 }] }));
  const fStyle = useAnimatedStyle(() => ({ opacity: lineF.value }));

  if (!visible || !payload) return null;

  const subtitle = payload.isMax
    ? `${formatDurationLabel(payload.newTarget)} range · longest rep ever`
    : `${formatDurationLabel(payload.newTarget)} range · trained range grew`;

  // Tap only fast-forwards, and only after the guard window — it can never skip the moment.
  const handlePress = () => {
    if (canTap) onDone();
  };

  return (
    <Animated.View
      // Full-screen takeover: mark it modal so VoiceOver stops traversing the
      // Dashboard/pager/nav siblings underneath, which stay mounted (just
      // visually hidden) the whole time this is up (F-049).
      accessibilityViewIsModal
      style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 110, backgroundColor: ESPRESSO }, backdropStyle]}
    >
      <Pressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={`Level ${payload.nextLevel} reached, ${payload.nextName}. ${subtitle}.`}
        style={{ flex: 1, paddingHorizontal: 24, paddingTop: insets.top }}
      >
        {/* Top half: medallion sits on the vertical centre line */}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
          <View style={{ alignItems: 'center', justifyContent: 'center' }}>
            {/* Radial glow */}
            {!reduceMotion && (
              <>
                <View pointerEvents="none" style={{ position: 'absolute', width: 250, height: 250, borderRadius: 999, backgroundColor: EMBER, opacity: 0.12 }} />
                <View pointerEvents="none" style={{ position: 'absolute', width: 172, height: 172, borderRadius: 999, backgroundColor: EMBER, opacity: 0.16 }} />
                <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: MEDALLION, height: MEDALLION, borderRadius: 999, backgroundColor: GOLD }, bloomStyle]} />
              </>
            )}
            {!reduceMotion && <Effects burst={burst} rise={rise} />}
            {!reduceMotion && <RingPulse pulse={pulse1} color="rgba(163,48,40,0.45)" base={MEDALLION} />}
            {!reduceMotion && <RingPulse pulse={pulse2} color="rgba(216,162,74,0.4)" base={MEDALLION} />}

            <Animated.View
              style={[
                {
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: MEDALLION,
                  width: MEDALLION,
                  borderRadius: 999,
                  backgroundColor: EMBER,
                  borderWidth: 2,
                  borderColor: 'rgba(248,242,230,0.2)',
                  shadowColor: EMBER,
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.6,
                  shadowRadius: 20,
                  elevation: 8,
                },
                medallionStyle,
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', letterSpacing: 1.5, color: CELEBRATION_PALETTE.levelLabel, marginBottom: -2 }}>LV</Text>
              <Text style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.display54, color: PAPER }}>{payload.nextLevel}</Text>
            </Animated.View>
          </View>
        </View>

        {/* Bottom half: the payoff text, just below centre */}
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 30 }}>
          <Animated.View style={[{ alignItems: 'center', marginBottom: 14 }, a]}>
            <View style={{ alignItems: 'center', marginBottom: 4 }}>
              <ChevronUp size={15} color={EMBER} strokeWidth={2.6} style={{ marginBottom: -7 }} />
              <ChevronUp size={15} color="rgba(163,48,40,0.45)" strokeWidth={2.6} />
            </View>
            <Text style={{ fontSize: 12, fontWeight: '700', letterSpacing: 2.4, textTransform: 'uppercase', color: CELEBRATION_PALETTE.kicker }}>
              {payload.isMax ? 'Peak reached' : 'Range expanded'}
            </Text>
          </Animated.View>

          {!payload.isMax && (
            <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', columnGap: 8, marginBottom: 16 }, b]}>
              <Text style={{ fontSize: 12, color: CELEBRATION_PALETTE.previousLevel, textDecorationLine: 'line-through' }}>Level {payload.prevLevel}</Text>
              <ArrowRight size={13} color={CELEBRATION_PALETTE.burst[2]} strokeWidth={2.4} />
              <Text style={{ fontSize: 12, color: GOLD, fontWeight: '700' }}>Level {payload.nextLevel}</Text>
            </Animated.View>
          )}

          <Animated.Text style={[{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.display32, color: PAPER, marginBottom: 8 }, c]}>
            {payload.nextName}
          </Animated.Text>
          <Animated.Text
            style={[
              { fontSize: 12, fontWeight: '700', letterSpacing: 1.3, textTransform: 'uppercase', color: CELEBRATION_PALETTE.progressLabel, fontVariant: ['tabular-nums'], textAlign: 'center' },
              d,
            ]}
          >
            {subtitle}
          </Animated.Text>
        </View>

        <Animated.Text
          style={[{ position: 'absolute', bottom: insets.bottom + 24, alignSelf: 'center', fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', color: CELEBRATION_PALETTE.dismiss }, fStyle]}
        >
          Tap to continue
        </Animated.Text>
      </Pressable>
    </Animated.View>
  );
}
