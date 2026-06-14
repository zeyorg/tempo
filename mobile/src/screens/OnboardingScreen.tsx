import React, { useEffect, useMemo, useState } from 'react';
import { Image, ImageSourcePropType, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { AlertCircle, ArrowLeft, Bell, Check, CheckCircle2, ChevronDown, ChevronRight, Clock3, Flame, HeartCrack, LogOut, Plus, RotateCcw, ShieldCheck, Target, X } from 'lucide-react-native';
import { AppText, Button, IconButton, Screen } from '../components';
import { ESCAPE_ROUTES } from '../shared/constants/session';
import { EscapeRoute } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../shared/lib/fonts';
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

function EscapeRouteRow({
  value,
  active,
  onPress,
}: {
  value: EscapeRoute;
  active: boolean;
  onPress: (value: EscapeRoute) => void;
}) {
  return (
    <MotionPressable
      onPress={() => onPress(value)}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      className={`min-h-12 flex-row items-center rounded-xl border px-3.5 ${
        active ? 'border-ember bg-ember/10' : 'border-rule bg-paper-lift'
      }`}
      pressScale={0.985}
    >
      <View
        className={`mr-3 h-5 w-5 items-center justify-center rounded border ${
          active ? 'border-ember bg-ember' : 'border-rule bg-paper'
        }`}
      >
        {active ? (
          <Check size={11} color="#fff" strokeWidth={2.8} />
        ) : (
          <LogOut size={11} color="#867f78" strokeWidth={1.8} />
        )}
      </View>
      <Text className={`min-w-0 flex-1 text-[15px] font-bold ${active ? 'text-ember' : 'text-ink'}`} numberOfLines={1}>
        {value}
      </Text>
      {active ? <CheckCircle2 size={17} color={EMBER} strokeWidth={2.1} /> : null}
    </MotionPressable>
  );
}

function OtherRouteButton({
  active,
  onPress,
}: {
  active: boolean;
  onPress: (value: EscapeRoute) => void;
}) {
  return (
    <MotionPressable
      onPress={() => onPress('Other')}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      className={`min-h-11 flex-row items-center justify-center gap-2 rounded-xl border border-dashed px-3.5 ${
        active ? 'border-ember bg-ember/10' : 'border-rule/70 bg-paper'
      }`}
      pressScale={0.985}
    >
      <Plus size={14} color={active ? EMBER : '#a09890'} strokeWidth={2.2} />
      <Text className={`text-[14px] font-semibold ${active ? 'text-ember' : 'text-ink-mute'}`}>
        Other
      </Text>
      {active ? <CheckCircle2 size={15} color={EMBER} strokeWidth={2.1} /> : null}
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

const FREQ_SHORT_LABEL: Record<'3x' | '5x' | 'daily', string> = {
  '3x': '3x/week',
  '5x': '5x/week',
  daily: 'Daily',
};

const FREQ_REP_COUNT: Record<'3x' | '5x' | 'daily', number> = {
  '3x': 3,
  '5x': 5,
  daily: 7,
};

const PAYWALL_FEATURES = [
  { icon: RotateCcw, iconColor: SAGE, label: 'Return rate', detail: 'Track how often you come back after an urge.' },
  { icon: Target, iconColor: CLAY, label: 'Urge patterns', detail: 'See which escape routes pull you out most.' },
  { icon: Bell, iconColor: EMBER, label: 'Scheduled reps', detail: 'Set a rep time. Show up when it matters.' },
] as const;

const PLAN_TERMS: Record<PaywallPlan, string> = {
  annual: '$39.99/year when purchases are enabled.',
  monthly: '$7.99/month when purchases are enabled.',
  weekly: '$2.99/week when purchases are enabled.',
};

const PLAN_OPTIONS: Record<PaywallPlan, {
  label: string;
  total: string;
  cadence: string;
  weekly: string;
  badge?: string;
  badgeColor?: string;
}> = {
  annual: {
    label: 'Annual plan',
    total: '$39.99',
    cadence: 'per year',
    weekly: '$0.77',
    badge: 'Best value',
    badgeColor: SAGE,
  },
  monthly: {
    label: 'Monthly plan',
    total: '$7.99',
    cadence: 'per month',
    weekly: '$1.85',
  },
  weekly: {
    label: 'Weekly plan',
    total: '$2.99',
    cadence: 'per week',
    weekly: '$2.99',
  },
};

export function Onboarding({
  onComplete,
}: {
  onComplete: (
    trainingFrequency: '3x' | '5x' | 'daily',
    defaultRoutes?: EscapeRoute[],
    paywallChoice?: PaywallChoice
  ) => void;
}) {
  const { height: windowHeight } = useWindowDimensions();
  const escapeCompact = windowHeight < 780;
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [trainingFrequency, setTrainingFrequency] = useState<'3x' | '5x' | 'daily' | null>(null);
  const [escapeRoutes, setEscapeRoutes] = useState<EscapeRoute[]>([]);
  const toggleEscapeRoute = (r: EscapeRoute) =>
    setEscapeRoutes(prev => prev.includes(r) ? prev.filter(x => x !== r) : [...prev, r]);
  const [selectedPlan, setSelectedPlan] = useState<PaywallPlan>('annual');
  // 0..DEMO_SCREENS.length-1 = a walkthrough screen; === length = the teaser.
  const [demoIndex, setDemoIndex] = useState(0);
  const [isCalculating, setIsCalculating] = useState(false);

  // Shuffle escape routes once on mount for data integrity
  const shuffledEscapeRoutes = useMemo(
    () => [...ESCAPE_ROUTES].filter(r => r !== 'None' && r !== 'Other').sort(() => Math.random() - 0.5),
    []
  );

  // Warm every walkthrough screenshot up front so advancing through Step 4 never
  // shows a blank or stale frame while the next image decodes.
  useEffect(() => {
    Asset.loadAsync([SHOT_TIMER, SHOT_URGE, SHOT_RETURNED, SHOT_LEVEL, SHOT_ANALYTICS]).catch(() => {});
  }, []);

  const calculatingOpacity = useSharedValue(0);

  const next = () => setStep(prev => Math.min(prev + 1, 5) as 1 | 2 | 3 | 4 | 5);
  const back = () => setStep(prev => Math.max(prev - 1, 1) as 1 | 2 | 3 | 4 | 5);

  useEffect(() => {
    if (step === 4) setDemoIndex(0);
  }, [step]);

  useEffect(() => {
    if (step === 5 && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      requestAnimationFrame(() => window.scrollTo(0, 0));
    }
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
    if (isCalculating) return;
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
    onComplete(trainingFrequency ?? '3x', escapeRoutes.length > 0 ? escapeRoutes : undefined, choice);
  };

  return (
    <Screen scroll={false}>
      <View className={step === 5 ? 'flex-1' : 'flex-1 justify-between'}>
        <View className={step === 5 ? 'flex-1' : ''} style={step === 5 ? { minHeight: 0 } : undefined}>
          {step > 1 && step < 5 && (
            <View className="mb-2">
              <IconButton icon={ArrowLeft} label="Back" onPress={back} />
            </View>
          )}

          {/* Progress bar + step counter — hidden on step 1 (hook) and step 6 (thank you) */}
          {step > 1 && step < 5 && (
            <>
              <View className="mb-8 flex-row items-center gap-1.5">
                {([1, 2, 3, 4] as const).map(s => (
                  <View
                    key={s}
                    className={`h-1.5 flex-1 rounded-full ${s < step ? 'bg-ember/40' : s === step ? 'bg-ember' : 'bg-rule'}`}
                  />
                ))}
              </View>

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
              <View className={`${escapeCompact ? 'mb-2 px-3 py-2' : 'mb-3 px-4 py-3'} flex-row items-center gap-3 rounded-xl border border-rust/30 bg-rust/10`}>
                <View className={`${escapeCompact ? 'h-8 w-8' : 'h-10 w-10'} items-center justify-center rounded-full border border-rust/30 bg-paper`}>
                  <LogOut size={escapeCompact ? 18 : 21} color="#c2380a" />
                </View>
                <View className="min-w-0 flex-1">
                  <Text
                    className="text-ink"
                    style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: escapeCompact ? 21 : 23, lineHeight: escapeCompact ? 25 : 27, paddingBottom: 2 }}
                  >
                    What pulls you out?
                  </Text>
                  {!escapeCompact && (
                    <AppText className="mt-1 text-[12px] leading-4 text-ink-mute">
                      Tempo will pre-fill your urge sheet.
                    </AppText>
                  )}
                </View>
              </View>
              <Text className="mb-2 text-[15px] font-bold text-ink">Your escape routes</Text>
              <View className="mb-2 gap-1.5">
                {shuffledEscapeRoutes.map(item => (
                  <EscapeRouteRow
                    key={item}
                    value={item}
                    active={escapeRoutes.includes(item)}
                    onPress={toggleEscapeRoute}
                  />
                ))}
                <OtherRouteButton
                  active={escapeRoutes.includes('Other')}
                  onPress={toggleEscapeRoute}
                />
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
              escapeRoutes={escapeRoutes}
              selectedPlan={selectedPlan}
              onSelectPlan={setSelectedPlan}
              onClose={() => complete('free')}
            />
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
              disabled={escapeRoutes.length === 0}
              onPress={next}
              className={escapeRoutes.length === 0 ? 'opacity-40' : ''}
            >
              {escapeRoutes.length > 1 ? "Those are mine" : "That's mine"}
            </Button>
            <Button variant="ghost" onPress={next} className="mt-3">
              Skip for now
            </Button>
          </View>
        )}
        {step === 5 && (
          <View className="bg-paper pt-3">
            <TrustRow />
            <PaywallContinueButton onPress={() => complete(selectedPlan)} />
            <Text className="mt-2 text-center text-[11px] leading-4 text-ink-faint">
              {PLAN_TERMS[selectedPlan]} Subscriptions are not live yet.
            </Text>
            <FooterLinks />
          </View>
        )}

        {/* Calculating overlay — absolute fill, renders above step content */}
        {isCalculating && (
          <Animated.View
            style={[StyleSheet.absoluteFillObject, { zIndex: 50, backgroundColor: '#f7f4f0' }, calculatingOverlayStyle]}
            pointerEvents="none"
          >
            <CalculatingOverlay
              trainingFrequency={trainingFrequency}
              escapeRoutes={escapeRoutes}
            />
          </Animated.View>
        )}
      </View>
    </Screen>
  );
}

// ─── Thank You Step ────────────────────────────────────────────────────────────

// ─── Calculating Overlay ───────────────────────────────────────────────────────

function CalculatingOverlay({
  trainingFrequency,
  escapeRoutes,
}: {
  trainingFrequency: '3x' | '5x' | 'daily' | null;
  escapeRoutes: EscapeRoute[];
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
  const routeLabel = escapeRoutes.length === 0
    ? 'Your profile'
    : escapeRoutes.length === 1
    ? escapeRoutes[0]
    : `${escapeRoutes[0]} +${escapeRoutes.length - 1}`;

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
  escapeRoutes,
  selectedPlan,
  onSelectPlan,
  onClose,
}: {
  trainingFrequency: '3x' | '5x' | 'daily' | null;
  escapeRoutes: EscapeRoute[];
  selectedPlan: PaywallPlan;
  onSelectPlan: (plan: PaywallPlan) => void;
  onClose: () => void;
}) {
  const [showWeeklyPlan, setShowWeeklyPlan] = useState(false);
  const { height } = useWindowDimensions();
  const compact = height < 780;
  const planCompact = compact || showWeeklyPlan;

  return (
    <View className="flex-1 pb-2 pt-1" style={compact ? { marginTop: 96 } : undefined}>
      <View className={`${compact ? 'mb-1' : 'mb-3'} flex-row items-center justify-between`}>
        <View className="flex-row items-center">
          <Image
            source={require('../../tempologoV2.png')}
            style={{ width: compact ? 40 : 46, height: compact ? 40 : 46, marginLeft: -7, marginRight: -1 }}
            resizeMode="contain"
          />
          <View className="flex-row items-baseline gap-2">
            <Text
              className="text-ink"
              style={{ fontFamily: DISPLAY_FONT, fontWeight: '500', fontSize: 24, lineHeight: 30, paddingBottom: 2 }}
            >
              Tempo
            </Text>
            <Text className="rounded-full bg-ember/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-widest text-ember">
              Premium
            </Text>
          </View>
        </View>
        <MotionPressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close paywall"
          hitSlop={10}
          className={`${compact ? 'h-9 w-9' : 'h-10 w-10'} items-center justify-center rounded-full bg-paper-lift/70`}
          pressScale={0.96}
        >
          <X size={19} color="#867f78" strokeWidth={1.9} />
        </MotionPressable>
      </View>

      <View className={compact ? 'mt-1' : 'mt-2'}>
        <Text
          className="text-ink"
          style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: compact ? 29 : 34, lineHeight: compact ? 33 : 38, paddingBottom: 2 }}
        >
          Train the return.
        </Text>
        <AppText className={`${compact ? 'mt-0.5 text-[11px] leading-4' : 'mt-1 text-xs leading-5'} text-ink-mute`} numberOfLines={2}>
          Premium tracks the patterns your reps create.
        </AppText>
        <TrainingProfile
          escapeRoutes={escapeRoutes}
          trainingFrequency={trainingFrequency}
          compact={compact}
        />
      </View>

      <View className={`${compact ? 'mt-3 gap-2' : 'mt-4 gap-2.5'}`}>
        {PAYWALL_FEATURES.map(feature => (
          <PaywallFeature key={feature.label} compact={compact} {...feature} />
        ))}
      </View>

      <View className={`${planCompact ? 'mt-3 gap-2' : 'mt-5 gap-2.5'}`}>
        <PlanRow
          plan={PLAN_OPTIONS.annual}
          selected={selectedPlan === 'annual'}
          onPress={() => onSelectPlan('annual')}
          compact={planCompact}
        />
        <PlanRow
          plan={PLAN_OPTIONS.monthly}
          selected={selectedPlan === 'monthly'}
          onPress={() => onSelectPlan('monthly')}
          compact={planCompact}
        />
        {!showWeeklyPlan ? (
          <MotionPressable
            onPress={() => setShowWeeklyPlan(true)}
            accessibilityRole="button"
            accessibilityLabel="View all plans"
            className={`${compact ? 'min-h-9 py-1.5' : 'min-h-10 py-2'} flex-row items-center justify-center gap-1 rounded-lg border border-rule bg-paper-lift px-3`}
            pressScale={0.985}
          >
            <Text className="text-[13px] font-bold text-ink-mute">View all plans</Text>
            <ChevronDown size={15} color="#6a635d" strokeWidth={2} />
          </MotionPressable>
        ) : (
          <PlanRow
            plan={PLAN_OPTIONS.weekly}
            selected={selectedPlan === 'weekly'}
            onPress={() => onSelectPlan('weekly')}
            compact={planCompact}
          />
        )}
      </View>
    </View>
  );
}

function TrainingProfile({
  escapeRoutes,
  trainingFrequency,
  compact,
}: {
  escapeRoutes: EscapeRoute[];
  trainingFrequency: '3x' | '5x' | 'daily' | null;
  compact: boolean;
}) {
  const repCount = trainingFrequency ? FREQ_REP_COUNT[trainingFrequency] : FREQ_REP_COUNT['3x'];
  const cadence = trainingFrequency ? FREQ_SHORT_LABEL[trainingFrequency] : FREQ_SHORT_LABEL['3x'];

  return (
    <View className={`${compact ? 'mt-2.5' : 'mt-3.5'}`}>
      <View className={`${compact ? 'px-3 py-2' : 'px-3.5 py-2.5'} flex-row items-center rounded-lg bg-paper-lift/70`}>
        <TrainingProfileCell
          icon={Target}
          label="Pull"
          value={escapeRoutes.length === 0 ? 'Urges' : escapeRoutes.length === 1 ? escapeRoutes[0] : `${escapeRoutes[0]} +${escapeRoutes.length - 1}`}
          color={CLAY}
          compact={compact}
        />
        <View className="mx-3 h-8 w-px bg-rule/80" />
        <TrainingProfileCell
          icon={RotateCcw}
          label="Cadence"
          value={cadence}
          color={SAGE}
          compact={compact}
        />
      </View>
      <View className={`${compact ? 'mt-2' : 'mt-2.5'} flex-row items-center justify-between px-1`}>
        <Text className="text-[10px] font-bold uppercase tracking-widest text-ink-faint" numberOfLines={1}>
          This week's reps
        </Text>
        <View className="flex-row items-center gap-1.5">
          {Array.from({ length: 7 }).map((_, index) => (
            <View
              key={index}
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: index < repCount ? SAGE : '#d1cabf' }}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

function TrainingProfileCell({
  icon: Icon,
  label,
  value,
  color,
  compact,
}: {
  icon: typeof Clock3;
  label: string;
  value: string;
  color: string;
  compact: boolean;
}) {
  return (
    <View className="min-w-0 flex-1 flex-row items-center gap-2">
      <Icon size={compact ? 15 : 16} color={color} strokeWidth={1.9} />
      <View className="min-w-0 flex-1">
        <Text className="text-[10px] font-bold uppercase tracking-wide text-ink-faint" numberOfLines={1}>{label}</Text>
        <Text className="mt-0.5 text-sm font-bold" style={{ color }} numberOfLines={1}>{value}</Text>
      </View>
    </View>
  );
}

function PaywallFeature({
  icon: Icon,
  iconColor,
  label,
  detail,
  compact,
}: {
  icon: typeof Clock3;
  iconColor: string;
  label: string;
  detail: string;
  compact: boolean;
}) {
  return (
    <View className="flex-row items-center gap-3">
      <View
        className={`${compact ? 'h-7 w-7' : 'h-8 w-8'} items-center justify-center rounded-lg`}
        style={{ backgroundColor: `${iconColor}14` }}
      >
        <Icon size={compact ? 15 : 16} color={iconColor} strokeWidth={1.9} />
      </View>
      <View className="min-w-0 flex-1">
        <Text className={`${compact ? 'text-[13px]' : 'text-sm'} font-bold text-ink`}>{label}</Text>
        <AppText className={`${compact ? 'text-[11px] leading-3' : 'text-xs leading-4'} mt-0.5 text-ink-mute`}>{detail}</AppText>
      </View>
    </View>
  );
}

function PlanRow({
  plan,
  selected,
  onPress,
  compact,
}: {
  plan: typeof PLAN_OPTIONS[PaywallPlan];
  selected: boolean;
  onPress: () => void;
  compact: boolean;
}) {
  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`flex-row items-center justify-between rounded-xl border px-4 ${compact ? 'py-2' : 'py-2.5'} ${
        selected ? 'border-ember bg-ember/5' : 'border-rule bg-paper-lift'
      }`}
      pressScale={0.985}
    >
      <View className="min-w-0 flex-1 flex-row items-center gap-3">
        <View
          className={`h-4 w-4 items-center justify-center rounded-full border-2 ${
            selected ? 'border-ember' : 'border-rule'
          }`}
        >
          {selected && <View className="h-2 w-2 rounded-full bg-ember" />}
        </View>
        <View className="min-w-0 flex-1">
          <Text className={`text-sm font-bold ${selected ? 'text-ink' : 'text-ink-mute'}`}>{plan.label}</Text>
          <AppText className="mt-0.5 text-xs leading-4 text-ink-faint">{plan.total} {plan.cadence}</AppText>
        </View>
      </View>
      <View className="ml-3 items-end gap-1">
        <View className="flex-row items-baseline gap-0.5">
          <Text
            className={selected ? 'text-ink' : 'text-ink-mute'}
            style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: compact ? 22 : 24, lineHeight: compact ? 26 : 28, fontVariant: ['tabular-nums'] }}
          >
            {plan.weekly}
          </Text>
          <Text className="text-xs text-ink-faint">/week</Text>
        </View>
        {plan.badge && (
          <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: plan.badgeColor ? `${plan.badgeColor}1F` : '#d1cabf66' }}>
            <Text
              className="text-[10px] font-bold tracking-wide"
              style={{ color: plan.badgeColor ?? '#6a635d' }}
              numberOfLines={1}
            >
              {plan.badge}
            </Text>
          </View>
        )}
      </View>
    </MotionPressable>
  );
}

function FooterLinks() {
  return (
    <View className="mt-4 flex-row items-center justify-center gap-2 pb-1">
      <Text className="text-[11px] font-semibold text-ink-faint">Restore purchases</Text>
      <View className="h-1 w-1 rounded-full bg-rule" />
      <Text className="text-[11px] font-semibold text-ink-faint">Terms</Text>
      <View className="h-1 w-1 rounded-full bg-rule" />
      <Text className="text-[11px] font-semibold text-ink-faint">Privacy</Text>
    </View>
  );
}

function TrustRow() {
  return (
    <View className="mb-2 flex-row items-center justify-center gap-1.5">
      <ShieldCheck size={14} color={SAGE} strokeWidth={2} />
      <Text className="text-[12px] font-bold text-ink-mute">No commitment, cancel anytime</Text>
    </View>
  );
}

function PaywallContinueButton({ onPress }: { onPress: () => void }) {
  return (
    <MotionPressable
      accessibilityRole="button"
      onPress={onPress}
      className="relative min-h-[60px] items-center justify-center rounded-lg bg-ember px-5 py-4"
      pressScale={0.985}
    >
      <Text className="text-center text-[17px] font-bold text-paper">Continue</Text>
      <View className="absolute right-5 h-8 w-8 items-center justify-center">
        <ChevronRight size={23} color="#f7f4f0" strokeWidth={2.7} />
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
