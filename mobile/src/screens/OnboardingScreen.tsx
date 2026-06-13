import React, { useEffect, useMemo, useState } from 'react';
import { Image, ImageSourcePropType, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { AlertCircle, ArrowLeft, Bell, CheckCircle2, Clock3, Flame, HeartCrack, LogOut, RotateCcw } from 'lucide-react-native';
import { AppText, Button, IconButton, Screen } from '../components';
import { ESCAPE_ROUTES } from '../shared/constants/session';
import { EscapeRoute } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DISPLAY_FONT_BOLD } from '../shared/lib/fonts';
import { Asset } from 'expo-asset';

const EMBER = '#a33028';
const RUST = '#c2380a';
const SAGE = '#5c8567';
const CLAY = '#a37a4f';

type PaywallPlan = 'annual' | 'monthly' | 'weekly';
type PaywallChoice = PaywallPlan | 'free';

// Static snapshots of the real app UI (deliberate captures, not live mirrors —
// retake if the underlying screen changes).
const SHOT_TIMER = require('../../assets/onboarding/timer-rep.png');
const SHOT_URGE = require('../../assets/onboarding/urge-sheet.png');
const SHOT_RETURNED = require('../../assets/onboarding/returned.png');
const SHOT_LEVEL = require('../../assets/onboarding/level-progression.png');
const SHOT_ANALYTICS = require('../../assets/onboarding/analytics.png');

// One tap-through screen of the step-4 walkthrough. The loop (rep → urge →
// return) flows into the reward screens (levels → progress); each is its own
// full screen, advanced by tapping, rather than stacked on one page.
type DemoScreen = {
  phase: 'loop' | 'reward';
  // Small colour-coded kicker above the headline.
  tag: string;
  label: string;
  detail: string;
  color: string;
  image: ImageSourcePropType;
  accessibilityLabel: string;
};

const DEMO_SCREENS: DemoScreen[] = [
  {
    phase: 'loop',
    tag: 'The rep',
    label: 'A rep begins.',
    detail: 'One block, one task. The clock runs while you hold your focus.',
    color: EMBER,
    image: SHOT_TIMER,
    accessibilityLabel: 'A rep begins. Tap anywhere for the next step.',
  },
  {
    phase: 'loop',
    tag: 'The urge',
    label: 'Something pulls you.',
    detail: 'A tab, a thought, the phone. Tempo calls it an urge — and helps you surf it.',
    color: RUST,
    image: SHOT_URGE,
    accessibilityLabel: 'Something pulls you. Tap anywhere for the next step.',
  },
  {
    phase: 'loop',
    tag: 'The return',
    label: 'The return is the rep.',
    detail: 'You come back to the task — and that comeback is exactly what Tempo counts.',
    color: SAGE,
    image: SHOT_RETURNED,
    accessibilityLabel: 'The return is the rep. Tap anywhere to see what it builds.',
  },
  {
    phase: 'reward',
    tag: 'Levels',
    label: 'Reps build levels.',
    detail: 'Every rep at your target nudges you up the stamina ladder.',
    color: CLAY,
    image: SHOT_LEVEL,
    accessibilityLabel: 'Reps build levels. Tap anywhere to continue.',
  },
  {
    phase: 'reward',
    tag: 'Progress',
    label: 'Your return rate climbs.',
    detail: 'Watch your comeback rate grow, week over week.',
    color: SAGE,
    image: SHOT_ANALYTICS,
    accessibilityLabel: 'Your return rate climbs. Tap anywhere to continue.',
  },
];

function Pill<T extends string>({
  value,
  label,
  active,
  onPress,
}: {
  value: T;
  label?: string;
  active: boolean;
  onPress: (value: T) => void;
}) {
  const box = active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift';
  const text = active ? 'text-ember' : 'text-ink-mute';
  return (
    <MotionPressable
      onPress={() => onPress(value)}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      className={'rounded-lg border px-3 py-2 ' + box}
    >
      <Text className={'text-sm font-semibold ' + text}>{label ?? value}</Text>
    </MotionPressable>
  );
}

const FREQ_OPTIONS: Array<{ value: '3x' | '5x' | 'daily'; label: string }> = [
  { value: '3x', label: '3× week' },
  { value: '5x', label: '5× week' },
  { value: 'daily', label: 'Daily' },
];

const FREQ_LABEL: Record<'3x' | '5x' | 'daily', string> = {
  '3x': '3× a week',
  '5x': '5× a week',
  'daily': 'daily',
};

const UNLOCKED_FEATURES = [
  { icon: RotateCcw, iconColor: SAGE, label: 'Return rate analytics', detail: 'See your focus curve improve week over week' },
  { icon: Clock3, iconColor: EMBER, label: 'Stamina up to 9', detail: '60+ minute blocks for deep work and coding' },
  { icon: Bell, iconColor: CLAY, label: 'Scheduled reps', detail: "Tempo reminds you when it's time to train" },
] as const;

export function Onboarding({
  onComplete,
}: {
  onComplete: (
    trainingFrequency: '3x' | '5x' | 'daily',
    defaultRoute?: EscapeRoute,
    paywallChoice?: PaywallChoice
  ) => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [trainingFrequency, setTrainingFrequency] = useState<'3x' | '5x' | 'daily' | null>(null);
  const [escapeRoute, setEscapeRoute] = useState<EscapeRoute | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<PaywallPlan>('annual');
  const [paywallChoice, setPaywallChoice] = useState<PaywallChoice | null>(null);
  // 0..DEMO_SCREENS.length-1 = a walkthrough screen; === length = the teaser.
  const [demoIndex, setDemoIndex] = useState(0);
  const [isCalculating, setIsCalculating] = useState(false);
  const [unlockedBeat, setUnlockedBeat] = useState(0);

  // Shuffle escape routes once on mount for data integrity
  const shuffledEscapeRoutes = useMemo(
    () => [...ESCAPE_ROUTES].filter(r => r !== 'None').sort(() => Math.random() - 0.5),
    []
  );

  // Warm every walkthrough screenshot up front so advancing through Step 4 never
  // shows a blank or stale frame while the next image decodes.
  useEffect(() => {
    Asset.loadAsync([SHOT_TIMER, SHOT_URGE, SHOT_RETURNED, SHOT_LEVEL, SHOT_ANALYTICS]).catch(() => {});
  }, []);

  const calculatingOpacity = useSharedValue(0);

  const next = () => setStep(prev => (prev + 1) as 1 | 2 | 3 | 4 | 5 | 6);
  const back = () => setStep(prev => (prev - 1) as 1 | 2 | 3 | 4 | 5 | 6);

  useEffect(() => {
    if (step === 4) setDemoIndex(0);
  }, [step]);

  useEffect(() => {
    if (step !== 6) return;
    setUnlockedBeat(0);
    const t1 = setTimeout(() => setUnlockedBeat(1), 300);
    const t2 = setTimeout(() => setUnlockedBeat(2), 600);
    const t3 = setTimeout(() => setUnlockedBeat(3), 900);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [step]);

  const calculatingOverlayStyle = useAnimatedStyle(() => ({
    opacity: calculatingOpacity.value,
  }));

  // Tap advances one screen; the index can reach DEMO_SCREENS.length, which is
  // the teaser screen. Back steps the other way.
  const handleConceptPress = () => {
    setDemoIndex(i => Math.min(i + 1, DEMO_SCREENS.length));
  };

  const handleConceptBack = () => {
    setDemoIndex(i => Math.max(0, i - 1));
  };

  const handleAnalyticsTeaser = () => {
    setIsCalculating(true);
    calculatingOpacity.value = withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) });
    setTimeout(() => {
      calculatingOpacity.value = withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) });
      setTimeout(() => {
        setIsCalculating(false);
        next();
      }, 300);
    }, 2500);
  };

  const complete = (choice: PaywallChoice) => {
    setPaywallChoice(choice);
    if (choice !== 'free') {
      setStep(6);
    } else {
      onComplete(trainingFrequency ?? '3x', escapeRoute ?? undefined, choice);
    }
  };

  return (
    <Screen scroll={false}>
      <View className="flex-1 justify-between">
        <View>
          {step > 1 && step < 6 && (
            <View className="mb-2">
              <IconButton icon={ArrowLeft} label="Back" onPress={back} />
            </View>
          )}

          {/* Progress bar + step counter — hidden on step 1 (hook) and step 6 (thank you) */}
          {step > 1 && step < 6 && (
            <>
              <View className="mb-2 flex-row items-center gap-1.5">
                {([1, 2, 3, 4, 5] as const).map(s => (
                  <View
                    key={s}
                    className={`h-1.5 flex-1 rounded-full ${s < step ? 'bg-ember/40' : s === step ? 'bg-ember' : 'bg-rule'}`}
                  />
                ))}
              </View>
              <Text className="mb-8 text-[11px] font-bold uppercase tracking-widest text-ink-faint">
                Step {step} of 5
              </Text>
            </>
          )}

          {/* Step 1 — Hook */}
          {step === 1 && (
            <View className="pt-10">
              <Image
                source={require('../../tempologoV2.png')}
                style={{ width: 80, height: 80, marginLeft: -8, marginBottom: 44 }}
                resizeMode="contain"
              />
              <Text
                className="text-ink"
                style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 44, lineHeight: 52, marginBottom: 20 }}
              >
                {'Focus is a muscle.\nTrain it like one.'}
              </Text>
              <AppText className="text-base leading-7 text-ink-mute">
                {'Tempo counts the comeback,\nnot the clock.'}
              </AppText>
            </View>
          )}

          {/* Step 2 — Pain acknowledgment + training frequency */}
          {step === 2 && (
            <View className="pt-4">
              <View className="mb-10">
                <View className="mb-6 h-12 w-12 items-center justify-center rounded-full border border-rust/30 bg-rust/10">
                  <HeartCrack size={24} color="#c2380a" />
                </View>
                <Text
                  className="text-ink"
                  style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 30, lineHeight: 38, marginBottom: 20 }}
                >
                  {'Around minute 7,\nsomething pulls you.'}
                </Text>
                <AppText className="text-base leading-7 text-ink-mute">
                  Not because you're weak. Because focus always fights something — the phone, a tab, a thought. Tempo calls this an urge. Training the return is the whole point.
                </AppText>
              </View>

              <View className="mb-8 h-px bg-rule" />

              <Text className="mb-2 text-base font-bold text-ink">How often do you want to train?</Text>
              <AppText className="mb-5 text-sm leading-6 text-ink-mute">
                We'll use this to set your first rep targets.
              </AppText>
              <View className="flex-row gap-3">
                {FREQ_OPTIONS.map(({ value, label }) => (
                  <Pill
                    key={value}
                    value={value}
                    label={label}
                    active={trainingFrequency === value}
                    onPress={setTrainingFrequency}
                  />
                ))}
              </View>
            </View>
          )}

          {/* Step 3 — Escape route */}
          {step === 3 && (
            <View>
              <View className="mb-7 rounded-2xl border border-rust/30 bg-rust/10 p-6">
                <View className="mb-5 h-14 w-14 items-center justify-center rounded-full border border-rust/30 bg-paper">
                  <LogOut size={26} color="#c2380a" />
                </View>
                <Text
                  className="text-ink"
                  style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 26, lineHeight: 32, paddingBottom: 2 }}
                >
                  What pulls you out?
                </Text>
                <AppText className="mt-3 text-sm leading-6 text-ink-mute">
                  Naming it early makes it weaker. We'll pre-fill your urge sheet with this.
                </AppText>
              </View>
              <Text className="mb-4 text-base font-bold text-ink">Your escape route</Text>
              <View className="mb-4 flex-row flex-wrap gap-2.5">
                {shuffledEscapeRoutes.map(item => (
                  <Pill key={item} value={item} active={escapeRoute === item} onPress={setEscapeRoute} />
                ))}
              </View>
            </View>
          )}

          {/* Step 4 — Concept walkthrough (one screen per tap) */}
          {step === 4 && (
            <View className="pb-4">
              <ConceptDemo
                index={demoIndex}
                onPress={handleConceptPress}
                onBack={handleConceptBack}
                onTeaser={handleAnalyticsTeaser}
              />
            </View>
          )}

          {/* Step 5 — Paywall */}
          {step === 5 && (
            <PaywallStep
              trainingFrequency={trainingFrequency}
              escapeRoute={escapeRoute}
              selectedPlan={selectedPlan}
              onSelectPlan={setSelectedPlan}
            />
          )}

          {/* Step 6 — Thank You / Trial Celebration */}
          {step === 6 && (
            <ThankYouStep unlockedBeat={unlockedBeat} />
          )}
        </View>

        {/* CTAs per step */}
        {step === 1 && (
          <Button onPress={next}>Let's go →</Button>
        )}
        {step === 2 && (
          <Button disabled={!trainingFrequency} onPress={next} className={!trainingFrequency ? 'opacity-40' : ''}>
            Next
          </Button>
        )}
        {step === 3 && (
          <View>
            <Button
              disabled={!escapeRoute}
              onPress={next}
              className={!escapeRoute ? 'opacity-40' : ''}
            >
              That's mine
            </Button>
            <Button variant="ghost" onPress={next} className="mt-3">
              Skip for now
            </Button>
          </View>
        )}
        {step === 5 && (
          <View>
            <Button onPress={() => complete(selectedPlan)} className="py-5">Start my free week</Button>
            <Text className="mt-2 text-center text-[11px] leading-4 text-ink-faint">
              7-day free trial · Cancel anytime
            </Text>
            <MotionPressable
              onPress={() => complete('free')}
              accessibilityRole="button"
              className="mt-4 items-center py-2"
            >
              <Text className="text-[13px] text-ink-faint">Continue with limited access</Text>
            </MotionPressable>
          </View>
        )}
        {step === 6 && (
          <Button onPress={() => onComplete(trainingFrequency ?? '3x', escapeRoute ?? undefined, paywallChoice ?? selectedPlan)}>
            Start your first rep →
          </Button>
        )}

        {/* Calculating overlay — absolute fill, renders above step content */}
        {isCalculating && (
          <Animated.View
            style={[StyleSheet.absoluteFillObject, { zIndex: 50, backgroundColor: '#f7f4f0' }, calculatingOverlayStyle]}
            pointerEvents="none"
          >
            <CalculatingOverlay
              trainingFrequency={trainingFrequency}
              escapeRoute={escapeRoute}
            />
          </Animated.View>
        )}
      </View>
    </Screen>
  );
}

// ─── Thank You Step ────────────────────────────────────────────────────────────

function ThankYouStep({ unlockedBeat }: { unlockedBeat: number }) {
  const { width } = useWindowDimensions();
  const headingSize = width < 360 ? 34 : 38;

  return (
    <View className="pt-10">
      <Text
        className="text-ink"
        style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: headingSize, lineHeight: headingSize + 6, marginBottom: 8 }}
      >
        Your free week{'\n'}is locked in.
      </Text>
      <AppText className="mb-8 text-base leading-7 text-ink-mute">
        Here's what you just unlocked.
      </AppText>
      <View className="gap-3">
        {UNLOCKED_FEATURES.map((feature, index) => (
          <ThankYouFeatureRow
            key={feature.label}
            feature={feature}
            visible={unlockedBeat > index}
          />
        ))}
      </View>
    </View>
  );
}

function ThankYouFeatureRow({
  feature,
  visible,
}: {
  feature: typeof UNLOCKED_FEATURES[number];
  visible: boolean;
}) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(10);

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) });
      translateY.value = withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) });
    }
  }, [visible, opacity, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  const Icon = feature.icon;

  return (
    <Animated.View style={animStyle} className="flex-row items-center gap-3">
      <View className="h-9 w-9 items-center justify-center rounded-xl border border-rule bg-paper">
        <Icon size={17} color={feature.iconColor} strokeWidth={1.8} />
      </View>
      <View className="flex-1">
        <Text className="text-sm font-bold text-ink">{feature.label}</Text>
        <AppText className="mt-0.5 text-xs leading-4 text-ink-mute">{feature.detail}</AppText>
      </View>
      <CheckCircle2 size={16} color={SAGE} strokeWidth={2} />
    </Animated.View>
  );
}

// ─── Calculating Overlay ───────────────────────────────────────────────────────

function CalculatingOverlay({
  trainingFrequency,
  escapeRoute,
}: {
  trainingFrequency: '3x' | '5x' | 'daily' | null;
  escapeRoute: EscapeRoute | null;
}) {
  const item1Opacity = useSharedValue(0);
  const item1Y = useSharedValue(8);
  const item2Opacity = useSharedValue(0);
  const item2Y = useSharedValue(8);
  const dotsOpacity = useSharedValue(0);

  useEffect(() => {
    item1Opacity.value = withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) });
    item1Y.value = withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) });
    const t1 = setTimeout(() => {
      item2Opacity.value = withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) });
      item2Y.value = withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) });
    }, 480);
    const t2 = setTimeout(() => {
      dotsOpacity.value = withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) });
    }, 900);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [item1Opacity, item1Y, item2Opacity, item2Y, dotsOpacity]);

  const item1Style = useAnimatedStyle(() => ({ opacity: item1Opacity.value, transform: [{ translateY: item1Y.value }] }));
  const item2Style = useAnimatedStyle(() => ({ opacity: item2Opacity.value, transform: [{ translateY: item2Y.value }] }));
  const dotsStyle = useAnimatedStyle(() => ({ opacity: dotsOpacity.value }));

  const freqLabel = trainingFrequency ? FREQ_LABEL[trainingFrequency] : '3× a week';
  const routeLabel = escapeRoute ?? 'Your profile';

  return (
    <View className="flex-1 items-center justify-center gap-4 px-8">
      <Text
        className="mb-4 text-ink"
        style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 24, lineHeight: 30 }}
      >
        One moment...
      </Text>
      <Animated.View style={item1Style} className="flex-row items-center gap-3 self-stretch rounded-xl border border-rule bg-paper-lift px-4 py-3">
        <CheckCircle2 size={18} color={SAGE} strokeWidth={2} />
        <AppText className="text-sm text-ink">
          Frequency: <Text className="font-bold text-ink">{freqLabel}</Text>
        </AppText>
      </Animated.View>
      <Animated.View style={item2Style} className="flex-row items-center gap-3 self-stretch rounded-xl border border-rule bg-paper-lift px-4 py-3">
        <CheckCircle2 size={18} color={SAGE} strokeWidth={2} />
        <AppText className="text-sm text-ink">
          Escape route: <Text className="font-bold text-ink">{routeLabel}</Text>
        </AppText>
      </Animated.View>
      <Animated.View style={dotsStyle}>
        <AppText className="text-sm text-ink-mute">Building your training plan...</AppText>
      </Animated.View>
    </View>
  );
}

// ─── Paywall Step ──────────────────────────────────────────────────────────────

function PaywallStep({
  trainingFrequency,
  escapeRoute,
  selectedPlan,
  onSelectPlan,
}: {
  trainingFrequency: '3x' | '5x' | 'daily' | null;
  escapeRoute: EscapeRoute | null;
  selectedPlan: PaywallPlan;
  onSelectPlan: (plan: PaywallPlan) => void;
}) {
  const freqLabel = trainingFrequency ? FREQ_LABEL[trainingFrequency] : null;
  const statContext = freqLabel
    ? `trainers going ${freqLabel}, by week 2`
    : 'average for Tempo trainers, by week 2';

  return (
    <View className="pb-2 pt-1">
      {/* Hero */}
      <View className="items-center">
        <Text
          className="text-center text-ink"
          style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 34, lineHeight: 40, paddingBottom: 2 }}
        >
          Keep training.
        </Text>
        <AppText className="mt-1.5 text-center text-[15px] leading-5 text-ink-mute">
          See everything Tempo tracks.
        </AppText>
      </View>

      {/* Escape route recap */}
      {escapeRoute && (
        <View className="mt-3 rounded-xl border border-rule bg-paper-lift px-4 py-2.5">
          <AppText className="text-sm leading-5 text-ink-mute">
            You named <Text className="font-bold text-ink">{escapeRoute}</Text> as your pull.{'\n'}
            Tempo tracks your urge patterns so you can train through it.
          </AppText>
        </View>
      )}

      {/* Personalized stat */}
      <View className="mt-3 flex-row items-center gap-3 rounded-xl border border-rule bg-paper-lift px-4 py-2.5">
        <Text
          className="text-ink"
          style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 30, lineHeight: 34, fontVariant: ['tabular-nums'] }}
        >
          78%
        </Text>
        <View className="flex-1">
          <Text className="text-sm font-bold text-ink">return rate</Text>
          <AppText className="text-xs leading-4 text-ink-mute" numberOfLines={1}>{statContext}</AppText>
        </View>
      </View>

      {/* Feature bullets */}
      <View className="mt-3 gap-2">
        <PaywallFeature icon={RotateCcw} iconColor={SAGE} label="Return rate analytics" detail="See your focus curve improve week over week" />
        <PaywallFeature icon={Clock3} iconColor={EMBER} label="Stamina up to 9" detail="60+ minute blocks for deep work and coding" />
        <PaywallFeature icon={Bell} iconColor={CLAY} label="Scheduled reps" detail="Tempo reminds you when it's time to train" />
      </View>

      {/* Plan selector */}
      <View className="mt-4 gap-2">
        <PlanRow
          label="Annual"
          price="$39.99"
          period="/yr"
          weeklyEquivalent="$0.77 / week"
          weeklyEquivalentColor="text-ink-mute"
          badge="Best Value · Save 58%"
          badgeColor={SAGE}
          detail="7-day free trial"
          selected={selectedPlan === 'annual'}
          onPress={() => onSelectPlan('annual')}
        />
        <PlanRow
          label="Monthly"
          price="$7.99"
          period="/mo"
          weeklyEquivalent="$1.85 / week"
          weeklyEquivalentColor="text-ink-faint"
          badge="Flexible"
          detail="7-day free trial"
          selected={selectedPlan === 'monthly'}
          onPress={() => onSelectPlan('monthly')}
        />
        <PlanRow
          label="Weekly"
          price="$2.99"
          period="/wk"
          weeklyEquivalent="$2.99 / week"
          weeklyEquivalentColor="text-ink-faint"
          badge="Try it out"
          badgeColor={CLAY}
          detail="7-day free trial"
          selected={selectedPlan === 'weekly'}
          onPress={() => onSelectPlan('weekly')}
        />
      </View>
    </View>
  );
}

function PaywallFeature({
  icon: Icon,
  iconColor,
  label,
  detail,
}: {
  icon: typeof Clock3;
  iconColor: string;
  label: string;
  detail: string;
}) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="h-9 w-9 items-center justify-center rounded-xl border border-rule bg-paper">
        <Icon size={17} color={iconColor} strokeWidth={1.8} />
      </View>
      <View className="flex-1">
        <Text className="text-sm font-bold text-ink">{label}</Text>
        <AppText className="mt-0.5 text-xs leading-4 text-ink-mute">{detail}</AppText>
      </View>
    </View>
  );
}

function PlanRow({
  label,
  price,
  period,
  weeklyEquivalent,
  weeklyEquivalentColor = 'text-ink-faint',
  badge,
  badgeColor,
  detail,
  selected,
  onPress,
}: {
  label: string;
  price: string;
  period: string;
  weeklyEquivalent?: string;
  weeklyEquivalentColor?: string;
  badge: string;
  badgeColor?: string;
  detail?: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`flex-row items-center justify-between rounded-xl border px-4 py-3 ${
        selected ? 'border-ember bg-ember/5' : 'border-rule bg-paper-lift'
      }`}
      pressScale={0.985}
    >
      <View className="min-w-0 flex-1 flex-row items-center gap-3">
        {/* Radio dot */}
        <View
          className={`h-4 w-4 items-center justify-center rounded-full border-2 ${
            selected ? 'border-ember' : 'border-rule'
          }`}
        >
          {selected && <View className="h-2 w-2 rounded-full bg-ember" />}
        </View>
        <View className="min-w-0 flex-1">
          <Text className={`text-sm font-bold ${selected ? 'text-ink' : 'text-ink-mute'}`}>{label}</Text>
          {detail ? (
            <AppText className="mt-0.5 text-xs leading-4 text-ink-faint">{detail}</AppText>
          ) : null}
        </View>
      </View>
      <View className="ml-3 items-end gap-1">
        <View className="flex-row items-baseline gap-0.5">
          <Text
            className={selected ? 'text-ink' : 'text-ink-mute'}
            style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 20, lineHeight: 24, fontVariant: ['tabular-nums'] }}
          >
            {price}
          </Text>
          <Text className="text-xs text-ink-faint">{period}</Text>
        </View>
        {weeklyEquivalent ? (
          <Text
            className={`text-[11px] leading-3 ${weeklyEquivalentColor}`}
            style={{ fontVariant: ['tabular-nums'] }}
            numberOfLines={1}
          >
            {weeklyEquivalent}
          </Text>
        ) : null}
        <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: badgeColor ? `${badgeColor}22` : '#c75a2c22' }}>
          <Text
            className="text-[10px] font-bold tracking-wide"
            style={{ color: badgeColor ?? EMBER }}
            numberOfLines={1}
          >
            {badge}
          </Text>
        </View>
      </View>
    </MotionPressable>
  );
}

// ─── Concept Demo ──────────────────────────────────────────────────────────────

// Each screenshot's true width/height — read from the bundled asset so the
// device frame matches the real capture and never distorts or mis-crops. On
// web a require'd image already carries width/height; native needs
// resolveAssetSource. Falls back to a phone aspect if neither is available.
function imageAspect(image: ImageSourcePropType): number {
  const anyImage = image as { width?: number; height?: number };
  let width = anyImage?.width;
  let height = anyImage?.height;
  if ((!width || !height) && typeof Image.resolveAssetSource === 'function') {
    const src = Image.resolveAssetSource(image as number);
    width = src?.width;
    height = src?.height;
  }
  return width && height ? width / height : 375 / 812;
}

// Small colour-coded kicker (dot + uppercase tag) used above each headline.
function Kicker({ tag, color }: { tag: string; color: string }) {
  return (
    <View className="flex-row items-center gap-2">
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      <Text className="text-[11px] font-bold uppercase tracking-widest" style={{ color }}>
        {tag}
      </Text>
    </View>
  );
}

// Shows the screenshot at the largest size that fits both maxHeight and
// maxWidth, sitting on its own elevated card. Width is derived from the
// capture's real aspect so nothing is distorted — tall phone captures fill the
// height; wide crops (e.g. the level sheet) are bound by width instead. The
// shadow lives on an outer view; the inner view clips the image (iOS won't
// render a shadow on a view that also has overflow:hidden).
function WholeShot({
  image,
  maxHeight,
  maxWidth,
}: {
  image: ImageSourcePropType;
  maxHeight: number;
  maxWidth: number;
}) {
  const aspect = imageAspect(image);
  let height = maxHeight;
  let width = Math.round(height * aspect);
  if (width > maxWidth) {
    width = maxWidth;
    height = Math.round(width / aspect);
  }
  return (
    <View
      style={{
        width,
        height,
        borderRadius: 24,
        backgroundColor: '#f4efe8',
        shadowColor: '#3a2a18',
        shadowOpacity: 0.18,
        shadowRadius: 22,
        shadowOffset: { width: 0, height: 14 },
        elevation: 10,
      }}
    >
      <View
        style={{
          width,
          height,
          borderRadius: 24,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: '#e6ddcf',
        }}
      >
        <Image source={image} style={{ width, height }} resizeMode="cover" />
      </View>
    </View>
  );
}

// One walkthrough screen: the screenshot rests on a wash of its beat's accent
// colour (depth + the rep→urge→return→reward colour story), with the caption in
// its own zone below — never covering the live UI. Each beat slides up and
// cross-fades in; the caption follows a beat later.
function ConceptDemo({
  index,
  onPress,
  onBack,
  onTeaser,
}: {
  index: number;
  onPress: () => void;
  onBack: () => void;
  onTeaser: () => void;
}) {
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const total = DEMO_SCREENS.length;
  const isTeaser = index >= total;
  const screen = isTeaser ? null : DEMO_SCREENS[index];
  const canGoBack = index > 0;

  // Size the device as large as the page allows: bound by height (leaving room
  // for the kicker, caption, and dots) and by width (so wide crops fit).
  const shotMaxH = Math.min(470, Math.max(320, windowHeight - 372));
  const shotMaxW = windowWidth - 72;

  // Story motion: the stage slides up + fades on every beat; the caption is
  // staggered just behind it so the eye lands on the screen, then the words.
  const fade = useSharedValue(0);
  const slideY = useSharedValue(16);
  const captionT = useSharedValue(0);

  useEffect(() => {
    fade.value = 0;
    slideY.value = 16;
    captionT.value = 0;
    fade.value = withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) });
    slideY.value = withSpring(0, { damping: 18, stiffness: 170, mass: 0.7 });
    captionT.value = withDelay(90, withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) }));
  }, [index, fade, slideY, captionT]);

  const stageStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: slideY.value }],
  }));
  const captionStyle = useAnimatedStyle(() => ({
    opacity: captionT.value,
    transform: [{ translateY: (1 - captionT.value) * 8 }],
  }));

  const accent = isTeaser ? SAGE : screen!.color;
  const kickerTag = isTeaser ? 'The payoff' : `${screen!.tag} · ${index + 1} of ${total}`;

  return (
    <View>
      {/* Kicker carries the step; Back sits opposite. Fixed height so the
          stage below never jumps when Back appears/disappears. */}
      <View className="mb-3 flex-row items-center justify-between" style={{ height: 28 }}>
        <Kicker tag={kickerTag} color={accent} />
        {canGoBack ? (
          <MotionPressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Back to the previous step"
            hitSlop={10}
            className="flex-row items-center gap-1 rounded-full border border-rule bg-paper-lift px-2.5 py-1"
          >
            <ArrowLeft size={13} color="#6a635d" />
            <Text className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">Back</Text>
          </MotionPressable>
        ) : null}
      </View>

      <Animated.View style={stageStyle}>
        {isTeaser ? (
          <AnalyticsTeaser onPress={onTeaser} />
        ) : (
          <MotionPressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={screen!.accessibilityLabel}
            pressScale={0.99}
          >
            {/* Accent stage */}
            <View
              style={{
                alignItems: 'center',
                paddingVertical: 12,
                borderRadius: 30,
                backgroundColor: `${accent}14`,
                borderWidth: 1,
                borderColor: `${accent}24`,
              }}
            >
              <WholeShot image={screen!.image} maxHeight={shotMaxH} maxWidth={shotMaxW} />
            </View>

            {/* Caption — its own zone, nothing hidden */}
            <Animated.View style={[captionStyle, { marginTop: 16, paddingHorizontal: 6 }]}>
              <Text
                className="text-center text-ink"
                style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 25, lineHeight: 30 }}
              >
                {screen!.label}
              </Text>
              <AppText className="mx-auto mt-1.5 max-w-[300px] text-center text-[13.5px] leading-5 text-ink-mute">
                {screen!.detail}
              </AppText>
            </Animated.View>

            {/* Progress dots + a single tap affordance */}
            <View className="mt-4 flex-row items-center justify-center gap-2">
              {DEMO_SCREENS.map((item, i) => (
                <View
                  key={item.tag}
                  className="rounded-full"
                  style={{
                    width: i === index ? 18 : 7,
                    height: 7,
                    backgroundColor: i <= index ? item.color : '#ddd4c4',
                  }}
                />
              ))}
            </View>
            <Text className="mt-2.5 text-center text-[11px] font-bold uppercase tracking-widest text-ink-faint">
              Tap to continue
            </Text>
          </MotionPressable>
        )}
      </Animated.View>
    </View>
  );
}

// ─── Analytics Teaser ─────────────────────────────────────────────────────────

function AnalyticsTeaser({ onPress }: { onPress: () => void }) {
  return (
    <View className="mt-1">
      <MotionPressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Preview your focus data. Tap to unlock your dashboard."
        className="overflow-hidden rounded-2xl border border-rule bg-paper-lift p-4"
        pressScale={0.985}
      >
        {/* Example dashboard the user is training toward */}
        <View style={{ opacity: 0.92 }}>
          <FakeHeroSummary />
        </View>
        <View className="mt-4 items-center rounded-xl border border-ember/30 bg-ember/10 px-4 py-3.5">
          <Text className="text-center text-[15px] font-bold text-ink">This will be your data.</Text>
          <Text className="mt-1 text-center text-sm font-bold text-ember">Unlock your full dashboard →</Text>
        </View>
      </MotionPressable>
      <AppText className="mt-3 text-center text-xs leading-4 text-ink-mute">
        Trainers complete an average of 4 reps in their first week.
      </AppText>
    </View>
  );
}

// One-shot count-up for a reveal (not a per-frame driver) — eases 0→target on
// mount so the payoff number lands rather than just appearing. A timeout
// guarantees the final value even if requestAnimationFrame is paused (tab
// backgrounded, reduced motion), so the number can never get stuck mid-count.
function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const settle = setTimeout(() => setValue(target), duration + 60);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
    };
  }, [target, duration]);
  return value;
}

function FakeHeroSummary() {
  const pct = useCountUp(87);
  return (
    <View>
      <View className="flex-row items-end gap-2.5">
        <View className="mb-1.5 h-9 w-9 items-center justify-center rounded-lg bg-sage/15">
          <RotateCcw size={18} color={SAGE} strokeWidth={1.9} />
        </View>
        <Text
          className="text-ink"
          style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 34, lineHeight: 38, fontVariant: ['tabular-nums'] }}
        >
          {pct}%
        </Text>
        <Text className="mb-2 text-[15px] leading-5 text-ink-mute">
          return rate
        </Text>
      </View>
      <AppText className="mt-1 text-xs leading-4 text-ink-mute">
        12 reps · 4.2 hr focus · 6-day streak.
      </AppText>
      <View className="mt-3 flex-row gap-2">
        <FakeSnapshotCard value="12" label="Reps" detail="first week" color={EMBER} Icon={Clock3} />
        <FakeSnapshotCard value="4.2 hr" label="Focus" detail="trained" color={SAGE} Icon={CheckCircle2} />
        <FakeSnapshotCard value="6-day" label="Streak" detail="showing up" color={CLAY} Icon={Flame} />
      </View>
    </View>
  );
}

function FakeSnapshotCard({
  value,
  label,
  detail,
  color,
  Icon,
}: {
  value: string;
  label: string;
  detail: string;
  color: string;
  Icon: typeof Clock3;
}) {
  return (
    <View className="flex-1 rounded-lg border border-rule bg-paper-lift p-2.5">
      <View className="mb-1.5 h-6 w-6 items-center justify-center rounded-md bg-paper">
        <Icon size={14} color={color} strokeWidth={2} />
      </View>
      <Text
        className="text-base font-bold text-ink"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.78}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {value}
      </Text>
      <Text className="mt-1 text-[10px] font-bold uppercase tracking-wide text-ink-faint">
        {label}
      </Text>
      <Text className="mt-1 text-xs text-ink-mute" numberOfLines={1}>
        {detail}
      </Text>
    </View>
  );
}
