import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, SharedValue, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Bell, Check, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, Clock3, HeartCrack, Info, LogOut, Plus, RotateCcw, ShieldCheck, Target, TrendingUp, X } from 'lucide-react-native';
import { AppText, Button, IconButton, Screen } from '../components';
import { ESCAPE_ROUTES, GUIDED_REP_ENABLED } from '../shared/constants/session';
import { EscapeRoute, FocusArchetypeLabel } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { PremiumAnalyticsPreview } from '../shared/components/PremiumAnalyticsPreview';
import { DraggableSheet } from '../shared/components/DraggableSheet';
import { TempoLogo } from '../shared/components/TempoLogo';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../shared/lib/fonts';
import { formatClock } from '../shared/lib/dateTime';
import { fireHaptic } from '../shared/lib/haptics';
import { formatPaywallDate, getBillingDate, getReminderDate, PaywallChoice, PaywallPlan, PaywallPlanOption, PAYWALL_PLAN_OPTIONS, PAYWALL_TRIAL } from '../shared/constants/paywall';
import { useReducedMotionPreference } from '../shared/lib/motion';
import RNSlider from '@react-native-community/slider';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as focusArchetype from '../shared/lib/focusArchetype';

const PAPER = '#f8f2e6';
const EMBER = '#a33028';
const RUST = '#c2380a';
const SAGE = '#5c8567';
const CLAY = '#a37a4f';
const RULE = '#ddd4c4';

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
  const selScale = useSharedValue(1);
  useEffect(() => {
    if (active) {
      selScale.value = withSequence(
        withSpring(1.04, { damping: 10, stiffness: 300 }),
        withTiming(1, { duration: 220 }),
      );
    }
  }, [active, selScale]);
  const selStyle = useAnimatedStyle(() => ({ transform: [{ scale: selScale.value }] }));
  const box = active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift';
  const text = active ? 'text-ember' : 'text-ink-mute';
  return (
    <Animated.View style={selStyle}>
      <MotionPressable
        onPress={() => onPress(value)}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        className={'rounded-lg border px-3 py-2 ' + box}
      >
        <Text className={'text-sm font-semibold ' + text}>{label ?? value}</Text>
      </MotionPressable>
    </Animated.View>
  );
}

type OnboardingSelectionMode = 'single-select' | 'multi-select';

type OnboardingRowIcon = React.ComponentType<{
  size?: number;
  color?: string;
  strokeWidth?: number;
}>;

function OnboardingSelectionRow({
  label,
  detail,
  active,
  selectionMode,
  Icon,
  onPress,
  iconActiveColor = EMBER,
  iconInactiveColor = '#867f78',
}: {
  label: string;
  detail?: string;
  active: boolean;
  selectionMode: OnboardingSelectionMode;
  Icon: OnboardingRowIcon;
  onPress: () => void;
  iconActiveColor?: string;
  iconInactiveColor?: string;
}) {
  const indicatorBox = selectionMode === 'single-select' ? 'rounded-full border-2' : 'rounded-md border';
  const inactiveIndicator = selectionMode === 'single-select' ? 'border-rule bg-paper' : 'border-rule bg-paper';
  const activeIndicator = selectionMode === 'single-select' ? 'border-ember bg-paper' : 'border-ember bg-ember';

  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      className={`min-h-[68px] flex-row items-center rounded-[14px] border px-4 py-3 ${
        active ? 'border-ember bg-ember/10' : 'border-rule bg-paper-lift'
      }`}
      pressScale={0.985}
    >
      <View
        className={`mr-3 h-9 w-9 items-center justify-center rounded-xl border ${
          active ? 'border-ember/30 bg-ember/10' : 'border-rule/80 bg-paper'
        }`}
      >
        <Icon size={18} color={active ? iconActiveColor : iconInactiveColor} strokeWidth={2} />
      </View>
      <View className="min-w-0 flex-1">
        <Text className={`text-[18px] font-bold leading-[22px] ${active ? 'text-ember' : 'text-ink'}`} numberOfLines={detail ? 1 : 2}>
          {label}
        </Text>
        {detail ? (
          <Text className="mt-1 text-[12px] leading-4 text-ink-mute" numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
      <View className={`ml-3 h-6 w-6 items-center justify-center ${indicatorBox} ${active ? activeIndicator : inactiveIndicator}`}>
        {active && selectionMode === 'single-select' ? <View className="h-2.5 w-2.5 rounded-full bg-ember" /> : null}
        {active && selectionMode === 'multi-select' ? <Check size={13} color="#fff" strokeWidth={2.8} /> : null}
      </View>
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
    <OnboardingSelectionRow
      label={value}
      active={active}
      selectionMode="multi-select"
      Icon={LogOut}
      onPress={() => onPress(value)}
    />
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
    <OnboardingSelectionRow
      label="Other"
      active={active}
      selectionMode="multi-select"
      Icon={Plus}
      onPress={() => onPress('Other')}
      iconInactiveColor="#a09890"
    />
  );
}

function GoalOptionRow({
  value,
  label,
  detail,
  active,
  onPress,
}: {
  value: string;
  label: string;
  detail: string;
  active: boolean;
  onPress: (value: string) => void;
}) {
  return (
    <OnboardingSelectionRow
      label={label}
      detail={detail}
      active={active}
      selectionMode="single-select"
      Icon={Target}
      onPress={() => onPress(value)}
      iconInactiveColor={CLAY}
    />
  );
}

function fmtFreq(days: number): string {
  return days === 7 ? 'daily' : `${days}× a week`;
}

function fmtFreqShort(days: number): string {
  return days === 7 ? 'Daily' : `${days}×/wk`;
}


const GOAL_OPTIONS = [
  { value: 'deep_work', label: 'Deep work', detail: 'Long stretches on a single task' },
  { value: 'study', label: 'Studying', detail: 'Reading, memorizing, problem-solving' },
  { value: 'less_phone', label: 'Less doomscrolling', detail: 'Break the phone-reaching habit' },
  { value: 'build_habit', label: 'Build a habit', detail: 'Make focus training automatic' },
] as const;


const PAYWALL_FEATURES = [
  { icon: RotateCcw, iconColor: SAGE, label: "See if you're improving", detail: 'Track return rate, urges, and consistency over time.', primary: true },
  { icon: Target, iconColor: CLAY, label: 'Find when you escape', detail: 'Spot your hardest hours and strongest return windows.', primary: false },
  { icon: Clock3, iconColor: EMBER, label: 'Train at the right time', detail: 'Find the windows where focus comes back fastest.', primary: false },
];

// TEM-156: dismissal recovery is an experiment variant, not baseline paywall behavior.
// Set this to 'control' to restore the original close-X → free access path.
const PAYWALL_DISMISSAL_RECOVERY_EXPERIMENT: 'control' | 'exit_drawer' = 'exit_drawer';

type PaywallAnalyticsEventName =
  | 'paywall_viewed'
  | 'paywall_close_tapped'
  | 'paywall_plan_selected'
  | 'paywall_view_all_plans_tapped'
  | 'paywall_continue_tapped'
  | 'paywall_exit_drawer_shown'
  | 'paywall_exit_drawer_dismissed_to_free'
  | 'paywall_exit_drawer_returned_to_paywall'
  | 'paywall_exit_drawer_plan_selected'
  | 'paywall_exit_drawer_continue_tapped';

type PaywallAnalyticsPayload = {
  name: PaywallAnalyticsEventName;
  timestamp: number;
  details?: Record<string, string | number | boolean | null | undefined>;
};

function trackPaywallEvent(name: PaywallAnalyticsEventName, details?: PaywallAnalyticsPayload['details']) {
  const payload: PaywallAnalyticsPayload = { name, timestamp: Date.now(), details };

  if (typeof window !== 'undefined') {
    const target = window as Window & typeof globalThis & { __tempoPaywallEvents?: PaywallAnalyticsPayload[] };
    target.__tempoPaywallEvents = [...(target.__tempoPaywallEvents ?? []), payload];
    target.dispatchEvent?.(new CustomEvent('tempo:paywall', { detail: payload }));
  }

  console.info('[tempo.paywall]', payload);
}

// Steps: 1=Hook, 2=Goal, 3=Rhythm, 4=EscapeRoutes, 5=GuidedRep, 6=BaselineReveal, 7=Paywall
// Step 5 (guided rep) is gated by GUIDED_REP_ENABLED — when off, step 4 skips to step 6.
export function Onboarding({
  onComplete,
}: {
  onComplete: (
    trainingFrequency: number,
    defaultRoutes?: EscapeRoute[],
    paywallChoice?: PaywallChoice,
    trainingTime?: string,
    focusGoal?: string,
    focusArchetypeLabel?: FocusArchetypeLabel,
    hasCompletedWarmup?: boolean
  ) => void;
}) {
  const { height: windowHeight } = useWindowDimensions();
  const escapeCompact = windowHeight < 780;
  const welcomeCompact = windowHeight < 740;
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(1);
  const [trainingFrequency, setTrainingFrequency] = useState<number | null>(null);
  const [trainingTime, setTrainingTime] = useState<string | undefined>(undefined);
  const [focusGoal, setFocusGoal] = useState<string | undefined>(undefined);
  const [escapeRoutes, setEscapeRoutes] = useState<EscapeRoute[]>([]);
  const toggleEscapeRoute = (r: EscapeRoute) =>
    setEscapeRoutes(prev => prev.includes(r) ? prev.filter(x => x !== r) : [...prev, r]);
  const [selectedPlan, setSelectedPlan] = useState<PaywallPlan>('annual');
  const [showTrialConfirmation, setShowTrialConfirmation] = useState(false);
  const [showExitDrawer, setShowExitDrawer] = useState(false);
  const hasTrackedPaywallView = useRef(false);
  // Set true once the guided rep (step 5) finishes; persisted as hasCompletedWarmup.
  const [warmupCompleted, setWarmupCompleted] = useState(false);
  const [isCalculating, setIsCalculating] = useState(false);
  // Shuffle escape routes once on mount for data integrity.
  const shuffledEscapeRoutes = useMemo(
    () => [...ESCAPE_ROUTES].filter(r => r !== 'None' && r !== 'Other').sort(() => Math.random() - 0.5),
    []
  );

  // Progress dots cover the value/reveal screens. The guided rep gets its own dot
  // only when enabled; when off, step 4 routes straight to the reveal (one fewer dot).
  const progressSteps = GUIDED_REP_ENABLED ? ([2, 3, 4, 5, 6] as const) : ([2, 3, 4, 6] as const);

  // Light entrance on the value screens (2-4) so the flow feels alive, not just the
  // welcome. Immersive/result steps (1,5,6,7) own their own motion. ponytail: one shared
  // driver re-fired on step change beats wrapping every screen.
  const reduceMotion = useReducedMotionPreference();
  const stepEnter = useSharedValue(1);
  const stepEnterStyle = useAnimatedStyle(() => ({
    opacity: stepEnter.value,
    transform: [{ translateY: (1 - stepEnter.value) * 10 }],
  }));
  useEffect(() => {
    if (reduceMotion || step < 2 || step > 4) {
      stepEnter.value = 1;
      return;
    }
    stepEnter.value = 0;
    stepEnter.value = withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) });
  }, [step, reduceMotion, stepEnter]);

  const calculatingOpacity = useSharedValue(0);
  const baselineScrollRef = useRef<ScrollView>(null);

  // Derive archetype from current inputs (recomputed whenever inputs change).
  const archetypeResult = useMemo(
    () => focusArchetype.compute({ frequency: trainingFrequency, focusGoal, escapeRoutes }),
    [trainingFrequency, focusGoal, escapeRoutes]
  );

  const next = () => setStep(prev => {
    // Skip the guided rep when the flag is off: escape routes (4) → reveal (6).
    if (prev === 4 && !GUIDED_REP_ENABLED) return 6;
    return Math.min(prev + 1, 7) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
  });
  const back = () => setStep(prev => {
    if (prev === 6 && !GUIDED_REP_ENABLED) return 4;
    return Math.max(prev - 1, 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
  });

  useEffect(() => {
    if (step === 7 && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      requestAnimationFrame(() => window.scrollTo(0, 0));
    }
  }, [step]);

  useEffect(() => {
    if (step !== 7 || hasTrackedPaywallView.current) return;
    hasTrackedPaywallView.current = true;
    trackPaywallEvent('paywall_viewed', { experimentVariant: PAYWALL_DISMISSAL_RECOVERY_EXPERIMENT });
  }, [step]);

  const calculatingOverlayStyle = useAnimatedStyle(() => ({
    opacity: calculatingOpacity.value,
  }));

  const handleBaselineCTA = () => {
    if (isCalculating) return;
    setIsCalculating(true);
    calculatingOpacity.value = withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) });
    setTimeout(() => {
      // Advance to the reveal *under* the still-opaque overlay, then fade the overlay out so it
      // uncovers the archetype. Fading first would briefly re-expose the "You came back" screen.
      next();
      calculatingOpacity.value = withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) });
      setTimeout(() => setIsCalculating(false), 300);
    }, 1500);
  };

  // Guided rep resolved → record the warm-up, then run the calculating beat → reveal.
  const handleGuidedRepComplete = () => {
    setWarmupCompleted(true);
    handleBaselineCTA();
  };

  const complete = (choice: PaywallChoice) => {
    onComplete(trainingFrequency ?? 3, escapeRoutes.length > 0 ? escapeRoutes : undefined, choice, trainingTime, focusGoal, archetypeResult.label, warmupCompleted || undefined);
  };

  const handleSelectPlan = (plan: PaywallPlan) => {
    trackPaywallEvent('paywall_plan_selected', { plan, experimentVariant: PAYWALL_DISMISSAL_RECOVERY_EXPERIMENT });
    setSelectedPlan(plan);
  };

  const handleViewAllPlans = () => {
    trackPaywallEvent('paywall_view_all_plans_tapped', { experimentVariant: PAYWALL_DISMISSAL_RECOVERY_EXPERIMENT });
  };

  const handlePaywallContinue = () => {
    trackPaywallEvent('paywall_continue_tapped', { plan: selectedPlan, experimentVariant: PAYWALL_DISMISSAL_RECOVERY_EXPERIMENT });
    setShowTrialConfirmation(true);
  };

  const handleClosePaywall = () => {
    trackPaywallEvent('paywall_close_tapped', { experimentVariant: PAYWALL_DISMISSAL_RECOVERY_EXPERIMENT });
    if (PAYWALL_DISMISSAL_RECOVERY_EXPERIMENT === 'exit_drawer') {
      setShowExitDrawer(true);
      trackPaywallEvent('paywall_exit_drawer_shown', { selectedPlan });
      return;
    }
    complete('free');
  };

  const handleExitDrawerFree = () => {
    trackPaywallEvent('paywall_exit_drawer_dismissed_to_free', { selectedPlan });
    setShowExitDrawer(false);
    complete('free');
  };

  const handleExitDrawerReturnToPlans = () => {
    trackPaywallEvent('paywall_exit_drawer_returned_to_paywall', { selectedPlan });
    setShowExitDrawer(false);
  };

  const handleExitDrawerWeekly = () => {
    trackPaywallEvent('paywall_exit_drawer_plan_selected', { plan: 'weekly' });
    trackPaywallEvent('paywall_exit_drawer_continue_tapped', { plan: 'weekly' });
    setSelectedPlan('weekly');
    setShowExitDrawer(false);
    setShowTrialConfirmation(true);
  };

  const handleDismissTrialConfirmation = () => {
    complete('free');
  };

  const handleBackFromTrialConfirmation = () => {
    setShowTrialConfirmation(false);
  };

  const handleAcceptTrialConfirmation = () => {
    complete(selectedPlan);
  };

  return (
    <View style={{ flex: 1 }}>
      {step === 1 && (
        <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
          <WelcomeAtmosphere compact={welcomeCompact} />
        </View>
      )}
    <Screen scroll={false} className={step === 1 ? 'bg-transparent' : ''}>
      <View className={step === 7 ? 'flex-1' : 'flex-1 justify-between'}>
        <Animated.View
          style={[
            step === 7 ? { flex: 1, minHeight: 0 } : step === 6 || step === 5 || step === 4 || step === 1 ? { flex: 1, minHeight: 0 } : undefined,
            step >= 2 && step <= 4 ? stepEnterStyle : undefined,
          ]}
        >
          {/* Back on the value screens only; the guided rep (5) is immersive, no chrome */}
          {step > 1 && step <= 4 && (
            <View className="mb-2">
              <IconButton icon={ArrowLeft} label="Back" onPress={back} />
            </View>
          )}

          {/* Progress dots — value screens + reveal; absent on hook, immersive guided rep, paywall */}
          {step >= 2 && step <= 6 && step !== 5 && (
            <View testID="progress-dots" className="mb-8 flex-row items-center gap-1.5">
              {progressSteps.map(s => (
                <View
                  key={s}
                  className={`h-1.5 flex-1 rounded-full ${s < step ? 'bg-ember/40' : s === step ? 'bg-ember' : 'bg-rule'}`}
                />
              ))}
            </View>
          )}

          {/* Step 1 — Hook (breathing ring hero; the ring reappears in the guided rep) */}
          {step === 1 && <WelcomeHero reduceMotion={reduceMotion} />}

          {/* Step 2 — Goal ("Why are you training focus?") */}
          {step === 2 && (
            <View className="pt-4">
              <View className="mb-8">
                <View className="mb-6 h-12 w-12 items-center justify-center rounded-full border border-ember/30 bg-ember/10">
                  <Target size={24} color={EMBER} strokeWidth={1.9} />
                </View>
                <Text
                  className="text-ink"
                  style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 30, lineHeight: 38, marginBottom: 12 }}
                >
                  {'Why are you\ntraining focus?'}
                </Text>
                <AppText className="text-base leading-7 text-ink-mute">
                  One answer frames everything that follows.
                </AppText>
              </View>
              <View className="gap-3">
                {GOAL_OPTIONS.map(({ value, label, detail }) => (
                  <GoalOptionRow
                    key={value}
                    value={value}
                    label={label}
                    detail={detail}
                    active={focusGoal === value}
                    onPress={setFocusGoal}
                  />
                ))}
              </View>
            </View>
          )}

          {/* Step 3 — Rhythm (cadence + training time) */}
          {step === 3 && (
            <View className="pt-4">
              <View className="mb-6 flex-row items-start gap-3.5">
                <View className="mt-1 h-[52px] w-[52px] items-center justify-center rounded-full border border-sage/30 bg-sage/10">
                  <RotateCcw size={26} color={SAGE} strokeWidth={1.9} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text
                    className="text-ink"
                    style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 28, lineHeight: 34, marginBottom: 8 }}
                  >
                    {'A muscle grows\non a schedule.'}
                  </Text>
                  <AppText className="text-[15px] leading-6 text-ink-mute">
                    Pick your training rhythm.
                  </AppText>
                </View>
              </View>

              <Text className="mb-1.5 text-base font-bold text-ink">How often will you train?</Text>
              <AppText className="mb-4 text-sm leading-6 text-ink-mute">
                We'll use this to set your rep targets.
              </AppText>
              <FrequencySlider value={trainingFrequency} onChange={setTrainingFrequency} />

              <View className="mt-8 mb-6 h-px bg-rule" />

              <Text className="mb-1.5 text-base font-bold text-ink">When do you usually start?</Text>
              <AppText className="mb-4 text-sm leading-6 text-ink-mute">
                For your training reminder. Optional.
              </AppText>
              <TrainingTimeSlider value={trainingTime} onChange={setTrainingTime} />
            </View>
          )}

          {/* Step 4 — Escape routes (with "minute 7" intro above the header) */}
          {step === 4 && (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12 }}>
              <View className={`${escapeCompact ? 'mb-2 px-3 py-2' : 'mb-3 px-4 py-3'} rounded-xl border border-rust/30 bg-rust/10`}>
                <View className={`${escapeCompact ? 'mb-2' : 'mb-3'} flex-row items-center gap-3`}>
                  <View className={`${escapeCompact ? 'h-8 w-8' : 'h-10 w-10'} items-center justify-center rounded-full border border-rust/30 bg-paper`}>
                    <HeartCrack size={escapeCompact ? 16 : 18} color="#c2380a" strokeWidth={1.9} />
                  </View>
                  <AppText className={`${escapeCompact ? 'text-[13px] leading-5' : 'text-sm leading-5'} flex-1 text-ink-mute`}>
                    Around minute 7, something pulls you.
                  </AppText>
                </View>
                <View className="flex-row items-center gap-3">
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
              </View>
              <View className="mb-2 flex-row items-baseline justify-between">
                <Text className="text-[15px] font-bold text-ink">Your escape routes</Text>
                <Text className="text-[11px] font-semibold text-ink-faint">Select all that apply</Text>
              </View>
              <View className="mb-2 gap-3">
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
            </ScrollView>
          )}

          {/* Step 5 — Guided rep (full-screen, immersive; scripted urge → return) */}
          {step === 5 && (
            <GuidedRep
              escapeRoutes={escapeRoutes}
              onComplete={handleGuidedRepComplete}
            />
          )}

          {/* Step 6 — Focus Baseline reveal */}
          {step === 6 && (
            <ScrollView
              ref={baselineScrollRef}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 104 }}
            >
              <FocusBaselineReveal
                archetypeResult={archetypeResult}
                trainingFrequency={trainingFrequency}
                focusGoal={focusGoal}
                escapeRoutes={escapeRoutes}
                onDisclosureExpand={() => baselineScrollRef.current?.scrollToEnd({ animated: !reduceMotion })}
              />
            </ScrollView>
          )}

          {/* Step 7 — Paywall (scrollable, CTAs scroll with content) */}
          {step === 7 && !showTrialConfirmation && (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24 }}
              keyboardShouldPersistTaps="handled"
              style={{ marginTop: -16 }} // ponytail: trim Screen's pt-8 for the paywall without touching the shared Screen
            >
              <PaywallStep
                trainingFrequency={trainingFrequency}
                escapeRoutes={escapeRoutes}
                archetypeLabel={archetypeResult.label}
                selectedPlan={selectedPlan}
                onSelectPlan={handleSelectPlan}
                onViewAllPlans={handleViewAllPlans}
                onClose={handleClosePaywall}
              />
              <View className="mt-3">
                <TrustRow selectedPlan={selectedPlan} />
                <PaywallContinueButton label="Start 7-day free trial" onPress={handlePaywallContinue} />
                <Text className="mt-2 text-center text-[11px] leading-4 text-ink-faint">
                  {PAYWALL_PLAN_OPTIONS[selectedPlan].finePrint}. Subscriptions are not live yet.
                </Text>
                <FooterLinks />
              </View>
            </ScrollView>
          )}
          {step === 7 && showTrialConfirmation && (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24 }}
            >
              <TrialConfirmationStep
                selectedPlan={selectedPlan}
                onBack={handleBackFromTrialConfirmation}
                onClose={handleDismissTrialConfirmation}
              />
              <View className="mt-4">
                <PaywallContinueButton label="Start trial" onPress={handleAcceptTrialConfirmation} />
                <Text className="mt-2 text-center text-[11px] leading-4 text-ink-faint">
                  {PAYWALL_PLAN_OPTIONS[selectedPlan].finePrint}. Subscriptions are not live yet.
                </Text>
                <FooterLinks />
              </View>
            </ScrollView>
          )}

        </Animated.View>

        {/* CTAs per step */}
        {step === 1 && (
          // Shared prominent CTA — same ember button + ChevronRight as the paywall, so the
          // welcome's first impression matches the close.
          <PaywallContinueButton label="Let's go" onPress={next} />
        )}
        {step === 2 && (
          <View>
            <Button disabled={!focusGoal} onPress={next} className={!focusGoal ? 'opacity-40' : ''}>
              Next
            </Button>
            <Button variant="ghost" onPress={next} className="mt-3">
              Skip for now
            </Button>
          </View>
        )}
        {step === 3 && (
          <Button disabled={!trainingFrequency} onPress={next} className={!trainingFrequency ? 'opacity-40' : ''}>
            Next
          </Button>
        )}
        {step === 4 && (
          <View>
            <Button disabled={escapeRoutes.length === 0} onPress={next}>
              Continue →
            </Button>
            <Button variant="ghost" onPress={next} className="mt-4">
              Skip for now
            </Button>
          </View>
        )}
        {step === 6 && (
          <Button onPress={next}>Continue →</Button>
        )}
        {/* Step 7 CTAs are now inside the ScrollView above */}

        {/* Calculating overlay — absolute fill, renders above step content */}
        {isCalculating && (
          <Animated.View
            style={[StyleSheet.absoluteFillObject, { zIndex: 50, backgroundColor: PAPER }, calculatingOverlayStyle]}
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
    {step === 7 && showExitDrawer && (
      <PaywallExitDrawer
        selectedPlan={selectedPlan}
        onContinueFree={handleExitDrawerFree}
        onReturnToPlans={handleExitDrawerReturnToPlans}
        onChooseWeekly={PAYWALL_PLAN_OPTIONS.weekly ? handleExitDrawerWeekly : undefined}
      />
    )}
    </View>
  );
}

// ─── Calculating Overlay ───────────────────────────────────────────────────────

function CalculatingOverlay({
  trainingFrequency,
  escapeRoutes,
}: {
  trainingFrequency: number | null;
  escapeRoutes: EscapeRoute[];
}) {
  const reduceMotion = useReducedMotionPreference();
  const item1Opacity = useSharedValue(reduceMotion ? 1 : 0);
  const item1Y = useSharedValue(reduceMotion ? 0 : 8);
  const item2Opacity = useSharedValue(reduceMotion ? 1 : 0);
  const item2Y = useSharedValue(reduceMotion ? 0 : 8);
  const dotsOpacity = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      item1Opacity.value = 1;
      item1Y.value = 0;
      item2Opacity.value = 1;
      item2Y.value = 0;
      dotsOpacity.value = 1;
      return;
    }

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
  }, [reduceMotion, item1Opacity, item1Y, item2Opacity, item2Y, dotsOpacity]);

  const item1Style = useAnimatedStyle(() => ({ opacity: item1Opacity.value, transform: [{ translateY: item1Y.value }] }));
  const item2Style = useAnimatedStyle(() => ({ opacity: item2Opacity.value, transform: [{ translateY: item2Y.value }] }));
  const dotsStyle = useAnimatedStyle(() => ({ opacity: dotsOpacity.value }));

  const freqLabel = trainingFrequency ? fmtFreq(trainingFrequency) : '3× a week';
  const routeLabel = escapeRoutes.length === 0
    ? 'Your profile'
    : escapeRoutes.length === 1
    ? escapeRoutes[0]
    : `${escapeRoutes[0]} +${escapeRoutes.length - 1}`;

  return (
    <View className="flex-1 items-center justify-center gap-4 px-8" style={{ backgroundColor: PAPER }}>
      <Text
        className="mb-4 text-center text-ink"
        style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 24, lineHeight: 30 }}
      >
        Building your Focus Baseline...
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
      <Animated.View style={dotsStyle} className="mt-1 rounded-full border border-ember/15 bg-ember/10 px-4 py-2">
        <AppText className="text-sm font-semibold text-ink-mute">Deriving your archetype...</AppText>
      </Animated.View>
    </View>
  );
}

// ─── Focus Baseline Reveal (Step 6) ───────────────────────────────────────────

function FocusBaselineReveal({
  archetypeResult,
  trainingFrequency,
  focusGoal,
  escapeRoutes,
  onDisclosureExpand,
}: {
  archetypeResult: focusArchetype.ArchetypeResult;
  trainingFrequency: number | null;
  focusGoal: string | undefined;
  escapeRoutes: EscapeRoute[];
  onDisclosureExpand?: () => void;
}) {
  const [showCalc, setShowCalc] = useState(false);
  const freq = trainingFrequency ?? 3;
  const freqDisplay = fmtFreq(freq);
  const returns = archetypeResult.projectedReturns;
  const goalLabel = GOAL_OPTIONS.find(g => g.value === focusGoal)?.label ?? null;

  return (
    <View className="pt-4">
      {/* Archetype reveal — hero moment */}
      <View className="mb-6">
        <Text className="mb-2 text-[11px] font-bold uppercase tracking-widest text-ink-faint">
          Your focus archetype
        </Text>
        <Text
          className="text-ink"
          style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 38, lineHeight: 44 }}
        >
          The {archetypeResult.label}
        </Text>
        <AppText className="mt-3 text-[14px] leading-[21px] text-ink-mute">
          {archetypeResult.blurb}
        </AppText>

        {/* Escape route chips */}
        {escapeRoutes.length > 0 && (
          <View className="mt-3 flex-row flex-wrap gap-1.5">
            {escapeRoutes.map(route => (
              <View key={route} className="rounded-md border border-rule bg-paper-lift px-2.5 py-1">
                <Text className="text-[11px] font-semibold text-ink-mute">{route}</Text>
              </View>
            ))}
          </View>
        )}

      </View>

      {/* Projection — stat + descriptor */}
      <View className="mb-6 rounded-2xl border border-ember/20 bg-ember/6 px-5 py-4">
        <View className="mb-1 flex-row items-end gap-2">
          <Text
            className="text-ember"
            style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 40, lineHeight: 44, fontVariant: ['tabular-nums'] }}
          >
            ~{returns}
          </Text>
          <Text className="mb-1 text-[15px] font-semibold text-ember/80">returns</Text>
        </View>
        <Text className="text-[13px] font-semibold leading-5 text-ink">
          possible in your first month training {freqDisplay}.
        </Text>
        <AppText className="mt-1.5 text-[12px] leading-4 text-ink-faint">
          A target, not a promise. You earn each one.
        </AppText>
        <AppText className="mt-1 text-[11px] leading-[15px] text-ink-faint">
          Roughly {Math.round(returns / 4)} per week on your schedule.
        </AppText>
      </View>

      {/* Training profile — zero-state chrome */}
      <View className="mb-5 rounded-2xl border border-rule bg-paper-lift">
        <View className="border-b border-rule px-5 py-3">
          <Text className="text-[11px] font-bold uppercase tracking-widest text-ink-faint">
            Your training profile
          </Text>
        </View>

        {/* Focus Tank row */}
        <View className="flex-row items-center gap-3.5 border-b border-rule px-5 py-4">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-ember/10">
            <Target size={19} color={EMBER} strokeWidth={1.9} />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">Focus Tank</Text>
            <Text className="mt-0.5 text-[15px] font-bold text-ink">Level 1</Text>
            <AppText className="mt-0.5 text-[11px] leading-[15px] text-ink-mute">
              Your daily focus budget. Reps spend it, rest refills it.
            </AppText>
          </View>
          {/* Tank bar — full at the start of each day */}
          <View className="items-end gap-1">
            <View className="h-2 w-24 overflow-hidden rounded-full bg-paper">
              <View className="h-full w-full rounded-full bg-ember/25" />
            </View>
            <Text className="text-[10px] text-ink-mute">full to start</Text>
          </View>
        </View>

        {/* Return loop row */}
        <View className="flex-row items-center gap-3.5 border-b border-rule px-5 py-4">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-sage/10">
            <RotateCcw size={19} color={SAGE} strokeWidth={1.9} />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">Return loop</Text>
            <Text className="mt-0.5 text-[15px] font-bold text-ink">0 returns</Text>
          </View>
          <AppText className="max-w-[100px] text-right text-[12px] leading-[17px] text-ink-mute">
            First comeback lands here.
          </AppText>
        </View>

        {/* How reps end — vocabulary */}
        <View className="px-5 py-4">
          <Text className="mb-3 text-[11px] font-bold uppercase tracking-wide text-ink-faint">
            How reps end
          </Text>
          <View className="gap-3">
            <RepEndRow color={SAGE} label="Clean" detail="You held focus the whole rep." empty />
            <RepEndRow color={EMBER} label="Returned" detail="You felt the pull and came back." empty />
            <RepEndRow color={RUST} label="Escaped" detail="You left and didn't return." empty />
          </View>
        </View>
      </View>

      {/* Footer note */}
      <AppText className="mb-5 text-center text-[12px] leading-[17px] text-ink-faint">
        This fills in as you train.
      </AppText>

      {/* "How we calculated this" collapsible */}
      <MotionPressable
        onPress={() => {
          setShowCalc(prev => {
            const nextValue = !prev;
            if (nextValue) {
              requestAnimationFrame(() => requestAnimationFrame(() => onDisclosureExpand?.()));
            }
            return nextValue;
          });
        }}
        accessibilityRole="button"
        accessibilityLabel="How we calculated this"
        accessibilityState={{ expanded: showCalc }}
        className="mb-4 min-h-12 flex-row items-center gap-2 self-center rounded-xl border border-rule bg-paper-lift px-4"
        pressScale={0.97}
      >
        <Info size={14} color="#867f78" strokeWidth={2} />
        <Text className="text-[13px] font-semibold text-ink-mute">How we calculated this</Text>
        {showCalc ? (
          <ChevronUp size={14} color="#867f78" strokeWidth={2.2} />
        ) : (
          <ChevronDown size={14} color="#867f78" strokeWidth={2.2} />
        )}
      </MotionPressable>

      {showCalc && (
        <View className="mb-8 gap-2.5 rounded-xl border border-rule bg-paper-lift px-5 py-4">
          <CalcRow label="Frequency" value={freqDisplay} />
          <CalcRow label="Goal" value={goalLabel ?? 'Not set'} />
          <CalcRow
            label="Escape routes"
            value={escapeRoutes.length === 0 ? 'None selected' : escapeRoutes.join(', ')}
          />
        </View>
      )}
    </View>
  );
}

function RepEndRow({
  color,
  label,
  detail,
  empty,
}: {
  color: string;
  label: string;
  detail: string;
  empty?: boolean;
}) {
  return (
    <View className="flex-row items-start gap-3">
      <View
        className="mt-0.5 rounded-md px-2 py-0.5"
        style={{ backgroundColor: `${color}${empty ? '18' : '22'}` }}
      >
        <Text
          className="text-[11px] font-bold"
          style={{ color, opacity: empty ? 0.55 : 1, minWidth: 58, textAlign: 'center' }}
        >
          {label}
        </Text>
      </View>
      <AppText
        className="min-w-0 flex-1 pt-0.5 text-[12.5px] leading-[18px]"
        style={{ color: '#6a635d', opacity: empty ? 0.7 : 1 }}
      >
        {detail}
      </AppText>
    </View>
  );
}

function CalcRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-start gap-2">
      <Text className="w-24 text-[12px] font-bold text-ink-faint">{label}</Text>
      <AppText className="min-w-0 flex-1 text-[12px] leading-4 text-ink-mute">{value}</AppText>
    </View>
  );
}

// ─── Paywall Step ──────────────────────────────────────────────────────────────

function PaywallStep({
  trainingFrequency,
  escapeRoutes,
  archetypeLabel,
  selectedPlan,
  onSelectPlan,
  onViewAllPlans,
  onClose,
}: {
  trainingFrequency: number | null;
  escapeRoutes: EscapeRoute[];
  archetypeLabel: FocusArchetypeLabel | null;
  selectedPlan: PaywallPlan;
  onSelectPlan: (plan: PaywallPlan) => void;
  onViewAllPlans: () => void;
  onClose: () => void;
}) {
  const [showWeeklyPlan, setShowWeeklyPlan] = useState(false);
  const { height } = useWindowDimensions();
  const reduceMotion = useReducedMotionPreference();
  const compact = height < 820;
  const showAllPlans = showWeeklyPlan || selectedPlan === 'weekly';
  const planCompact = compact;
  const visiblePlans: PaywallPlan[] = showAllPlans ? ['annual', 'monthly', 'weekly'] : ['annual', 'monthly'];

  const revealWeeklyPlan = () => {
    setShowWeeklyPlan(true);
    onViewAllPlans();
  };

  const headlineMain = archetypeLabel ? `You're a ${archetypeLabel}.` : `Train the return.`;
  const headlineSub = archetypeLabel
    ? `Premium reveals when you escape, when you return, and when you focus best.`
    : `Premium shows what breaks your focus and what brings you back.`;

  return (
    <View className={`${compact ? 'flex-1' : ''} pb-1`}>
      {/* Header — logo + close */}
      <View className={`${compact ? 'mb-3' : 'mb-4'} flex-row items-center justify-between`}>
        <View className="flex-row items-center">
          <View
            className="items-center justify-center"
            style={{ width: compact ? 64 : 76, height: compact ? 64 : 76, marginLeft: -7, marginRight: -2 }}
          >
            <TempoLogo size={compact ? 34 : 40} />
          </View>
          <View className="flex-row items-baseline gap-2">
            <Text
              className="text-ink"
              style={{ fontFamily: DISPLAY_FONT, fontWeight: '500', fontSize: compact ? 22 : 26, lineHeight: compact ? 26 : 30, paddingBottom: 1 }}
            >
              Tempo
            </Text>
            {/* Outline tag, baseline-aligned to the wordmark — supports the mark instead of competing with the red logo */}
            <View className="rounded-full border border-ember/70 px-2 py-0.5">
              <Text className="text-[10px] font-bold uppercase tracking-widest text-ember">Premium</Text>
            </View>
          </View>
        </View>
        <MotionPressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close paywall"
          hitSlop={12}
          className={`${compact ? 'h-9 w-9' : 'h-10 w-10'} items-center justify-center rounded-full bg-paper-lift`}
          pressScale={0.96}
        >
          <X size={18} color="#867f78" strokeWidth={2} />
        </MotionPressable>
      </View>

      {/* Headline + trial badge */}
      <View className={compact ? 'mb-3' : 'mb-4'}>
        <Text
          className="text-ink"
          style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: compact ? 24 : 30, lineHeight: compact ? 29 : 36, paddingBottom: 2 }}
        >
          {headlineMain}
        </Text>
        <Text
          className="mt-1 text-ink-mute"
          style={{ fontSize: compact ? 15 : 16, lineHeight: compact ? 21 : 23 }}
        >
          {headlineSub}
        </Text>
        {/* Trial banner */}
        <View className={`${compact ? 'mt-2.5' : 'mt-3'} flex-row items-center gap-2 rounded-xl border border-sage/25 bg-sage/8 px-4 py-2.5`}>
          <ShieldCheck size={15} color={SAGE} strokeWidth={2} />
          <Text className="text-[13px] font-bold text-sage">7-day free trial</Text>
          <Text className="ml-auto text-[12px] font-semibold text-ink-mute">No charge today</Text>
        </View>
      </View>

      <View className={compact ? 'mb-4' : 'mb-5'}>
        <PremiumAnalyticsPreview compact />
      </View>

      {/* What you unlock — compact so the decision stays close to the preview */}
      <View>
        <Text className={`${compact ? 'mb-2.5' : 'mb-3'} text-[10px] font-bold uppercase tracking-widest text-ink-faint`}>
          What you unlock
        </Text>
        <View className={compact ? 'gap-0' : 'gap-0'}>
          {PAYWALL_FEATURES.map((feature, index) => (
            <PaywallFeature
              key={feature.label}
              compact={compact}
              showDivider={index === 0}
              {...feature}
            />
          ))}
        </View>
      </View>

      {/* Plan selection */}
      <View className={`${planCompact ? 'mt-2.5 gap-2' : 'mt-3.5 gap-2.5'}`}>
        {visiblePlans.map((planId, index) => (
          <PaywallEntrance key={planId} index={index} reduceMotion={reduceMotion}>
            <PlanRow
              plan={PAYWALL_PLAN_OPTIONS[planId]}
              selected={selectedPlan === planId}
              onPress={() => onSelectPlan(planId)}
              compact={planCompact}
            />
          </PaywallEntrance>
        ))}
        {!showAllPlans ? (
          <MotionPressable
            onPress={revealWeeklyPlan}
            accessibilityRole="button"
            accessibilityLabel="View all plans"
            className={`${compact ? 'min-h-10 py-2' : 'min-h-11 py-2.5'} flex-row items-center justify-center gap-1.5 rounded-xl border border-rule bg-paper-lift px-3`}
            pressScale={0.985}
          >
            <Text className={`${compact ? 'text-[13px]' : 'text-sm'} font-bold text-ink-mute`}>View all plans</Text>
            <ChevronDown size={14} color="#6a635d" strokeWidth={2.2} />
          </MotionPressable>
        ) : null}
      </View>
    </View>
  );
}

function PaywallExitDrawer({
  selectedPlan,
  onContinueFree,
  onReturnToPlans,
  onChooseWeekly,
}: {
  selectedPlan: PaywallPlan;
  onContinueFree: () => void;
  onReturnToPlans: () => void;
  onChooseWeekly?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 760;
  const weeklyPlan = PAYWALL_PLAN_OPTIONS.weekly;

  return (
    <DraggableSheet
      visible
      onClose={onReturnToPlans}
      zIndex={40}
      backdropColor="rgba(27, 22, 18, 0.28)"
      sheetClassName="rounded-t-[28px] border-t border-rule bg-paper px-6 pt-1 shadow-sm"
      sheetStyle={{ paddingBottom: Math.max(insets.bottom, 14) }}
      accessibilityLabel="Continue with free access"
    >
      <View className={`${compact ? 'gap-3' : 'gap-4'} pb-4`}>
        <View className="flex-row items-start justify-between gap-3">
          <View className="min-w-0 flex-1">
            <Text className="text-[11px] font-bold uppercase tracking-widest text-sage">Premium is optional</Text>
            <Text
              className="mt-1 text-ink"
              style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: compact ? 23 : 26, lineHeight: compact ? 28 : 31 }}
            >
              Want a smaller first step?
            </Text>
          </View>
          <MotionPressable
            onPress={onReturnToPlans}
            accessibilityRole="button"
            accessibilityLabel="Back to plans"
            hitSlop={10}
            className="h-9 w-9 items-center justify-center rounded-full bg-paper-lift"
            pressScale={0.96}
          >
            <X size={18} color="#867f78" strokeWidth={2} />
          </MotionPressable>
        </View>

        <AppText className={`${compact ? 'text-[13px] leading-5' : 'text-sm leading-6'} text-ink-mute`}>
          You can keep training for free. If the annual plan felt like too much, start with the weekly trial instead.
        </AppText>

        {onChooseWeekly && weeklyPlan ? (
          <MotionPressable
            onPress={onChooseWeekly}
            accessibilityRole="button"
            accessibilityLabel={`Start trial with ${weeklyPlan.label}`}
            className="rounded-2xl border border-sage/35 bg-sage/10 px-4 py-3.5"
            pressScale={0.985}
          >
            <View className="flex-row items-center justify-between gap-3">
              <View className="min-w-0 flex-1">
                <Text className="text-[15px] font-bold text-ink">Weekly trial</Text>
                <Text className="mt-0.5 text-[12px] leading-4 text-ink-mute">
                  7 days free, then {weeklyPlan.billing}. Cancel anytime.
                </Text>
              </View>
              <View className="items-end">
                <Text className="text-[21px] text-sage" style={{ fontFamily: DISPLAY_FONT_BOLD, fontVariant: ['tabular-nums'] }}>
                  {weeklyPlan.primaryPrice}
                </Text>
                <Text className="-mt-1 text-[11px] text-ink-faint">{weeklyPlan.primaryCadence}</Text>
              </View>
            </View>
          </MotionPressable>
        ) : null}

        <View className="gap-2.5">
          {onChooseWeekly && weeklyPlan ? (
            <MotionPressable
              onPress={onChooseWeekly}
              accessibilityRole="button"
              accessibilityLabel="Start 7-day trial"
              className="min-h-[52px] items-center justify-center rounded-xl bg-ember px-4 py-3"
              pressScale={0.985}
            >
              <Text className="text-[16px] font-bold text-paper">Start 7-day trial</Text>
            </MotionPressable>
          ) : null}
          <MotionPressable
            onPress={onContinueFree}
            accessibilityRole="button"
            accessibilityLabel="Continue with free access"
            className="min-h-[48px] items-center justify-center rounded-xl border border-rule bg-paper-lift px-4 py-3"
            pressScale={0.985}
          >
            <Text className="text-[14px] font-bold text-ink-mute">Continue with free access</Text>
          </MotionPressable>
          <MotionPressable
            onPress={onReturnToPlans}
            accessibilityRole="button"
            accessibilityLabel="See annual and monthly plans"
            className="items-center justify-center px-4 py-1"
            pressScale={0.985}
          >
            <Text className="text-[13px] font-bold text-ink-faint">See annual and monthly plans</Text>
          </MotionPressable>
        </View>

        <Text className="text-center text-[11px] leading-4 text-ink-faint">
          7-day trial applies before billing starts. No charge today.
        </Text>
      </View>
    </DraggableSheet>
  );
}

function TrialConfirmationStep({
  selectedPlan,
  onBack,
  onClose,
}: {
  selectedPlan: PaywallPlan;
  onBack: () => void;
  onClose: () => void;
}) {
  const { height } = useWindowDimensions();
  const compact = height < 760;
  const plan = PAYWALL_PLAN_OPTIONS[selectedPlan];
  const reminderDate = formatPaywallDate(getReminderDate());
  const billingDate = formatPaywallDate(getBillingDate());

  const beats = [
    {
      icon: Check,
      label: 'Today',
      title: 'Start training',
      detail: PAYWALL_TRIAL.accessLabel,
      color: SAGE,
    },
    {
      icon: Bell,
      label: `Day ${PAYWALL_TRIAL.reminderDay}`,
      title: 'Reminder',
      detail: `Tempo reminds you on ${reminderDate}, ${PAYWALL_TRIAL.reminderTiming}.`,
      color: CLAY,
    },
    {
      icon: Clock3,
      label: `Day ${PAYWALL_TRIAL.trialDays}`,
      title: 'Billing',
      detail: `On ${billingDate}, ${plan.label.toLowerCase()} renews at ${plan.billing}.`,
      color: EMBER,
    },
  ] as const;

  return (
    <View className={`${compact ? 'pt-1' : 'pt-2'}`}>
      <View className={`${compact ? 'mb-3' : 'mb-5'} flex-row items-center justify-between`}>
        <IconButton icon={ArrowLeft} label="Back to plans" onPress={onBack} />
        <MotionPressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close trial confirmation"
          hitSlop={10}
          className={`${compact ? 'h-9 w-9' : 'h-10 w-10'} items-center justify-center rounded-full bg-paper-lift/70`}
          pressScale={0.96}
        >
          <X size={19} color="#867f78" strokeWidth={1.9} />
        </MotionPressable>
      </View>

      <Text
        className="text-ink"
        style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: compact ? 29 : 34, lineHeight: compact ? 33 : 38, paddingBottom: 2 }}
      >
        How your trial works.
      </Text>
      <AppText className={`${compact ? 'mt-1 text-[12px] leading-4' : 'mt-2 text-sm leading-5'} text-ink-mute`}>
        Review the trial, reminder, and billing details before the final tap.
      </AppText>

      <View className={`${compact ? 'mt-5' : 'mt-7'} rounded-xl border border-rule bg-paper-lift px-4 ${compact ? 'py-4' : 'py-5'}`}>
        {beats.map((beat, index) => (
          <TrialTimelineBeat
            key={beat.label}
            beat={beat}
            isLast={index === beats.length - 1}
            compact={compact}
          />
        ))}
      </View>

      <View className={`${compact ? 'mt-4 px-3 py-3' : 'mt-5 px-4 py-3.5'} rounded-lg bg-sage/10`}>
        <View className="flex-row items-center gap-2">
          <ShieldCheck size={16} color={SAGE} strokeWidth={2} />
          <Text className="text-[13px] font-bold text-sage">No charge today</Text>
        </View>
        <AppText className="mt-1.5 text-[12px] leading-4 text-ink-mute">
          {plan.finePrint}. Purchase wiring is not live yet, so this records your intended plan for onboarding.
        </AppText>
      </View>
    </View>
  );
}

function TrialTimelineBeat({
  beat,
  isLast,
  compact,
}: {
  beat: {
    icon: typeof Check;
    label: string;
    title: string;
    detail: string;
    color: string;
  };
  isLast: boolean;
  compact: boolean;
}) {
  const Icon = beat.icon;

  return (
    <View className="flex-row">
      <View className="items-center">
        <View className={`${compact ? 'h-8 w-8' : 'h-9 w-9'} items-center justify-center rounded-full`} style={{ backgroundColor: `${beat.color}1F` }}>
          <Icon size={compact ? 15 : 17} color={beat.color} strokeWidth={2.2} />
        </View>
        {!isLast ? <View className={`${compact ? 'h-9' : 'h-11'} w-px bg-rule`} /> : null}
      </View>
      <View className={`${isLast ? '' : compact ? 'pb-3' : 'pb-4'} min-w-0 flex-1 pl-3`}>
        <Text className={`${compact ? 'text-[15px] leading-5' : 'text-[16px] leading-6'} text-ink`}>
          <Text className="font-bold">{beat.label}:</Text> <Text className="font-semibold">{beat.title}</Text>
        </Text>
        <AppText className={`${compact ? 'text-[12px] leading-4' : 'text-[13px] leading-[18px]'} mt-0.5 text-ink-mute`}>
          {beat.detail}
        </AppText>
      </View>
    </View>
  );
}

function TrainingProfile({
  escapeRoutes,
  trainingFrequency,
  archetypeLabel,
  compact,
  showArchetype = true,
}: {
  escapeRoutes: EscapeRoute[];
  trainingFrequency: number | null;
  archetypeLabel: FocusArchetypeLabel | null;
  compact: boolean;
  showArchetype?: boolean;
}) {
  const repCount = trainingFrequency ?? 3;
  const cadence = fmtFreqShort(repCount);

  return (
    <View className={`${compact ? 'mt-2.5' : 'mt-3.5'}`}>
      <View className={`${compact ? 'px-3 py-2' : 'px-3.5 py-2.5'} rounded-lg bg-paper-lift/70`}>
        {showArchetype && archetypeLabel && (
          <>
            <TrainingProfileCell
              icon={Target}
              label="Archetype"
              value={`The ${archetypeLabel}`}
              color={EMBER}
              compact={compact}
            />
            <View className="my-2 h-px bg-rule/60" />
          </>
        )}
        <View className="flex-row items-center">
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
      </View>
      <View className={`${compact ? 'mt-2' : 'mt-3'} flex-row items-center justify-between px-1`}>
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
      <Icon size={compact ? 15 : 17} color={color} strokeWidth={1.9} />
      <View className="min-w-0 flex-1">
        <Text className="text-[10px] font-bold uppercase tracking-wide text-ink-faint" numberOfLines={1}>{label}</Text>
        <Text className={`${compact ? 'text-sm' : 'text-[14.5px]'} mt-0.5 font-bold`} style={{ color }} numberOfLines={1}>{value}</Text>
      </View>
    </View>
  );
}

function PaywallEntrance({
  children,
  index,
  reduceMotion,
}: {
  children: React.ReactNode;
  index: number;
  reduceMotion: boolean;
}) {
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  const translateY = useSharedValue(reduceMotion ? 0 : 16);

  useEffect(() => {
    if (reduceMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }

    const delay = index * 80;
    opacity.value = withDelay(delay, withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }));
    translateY.value = withDelay(delay, withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }));
  }, [index, opacity, reduceMotion, translateY]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}

function PaywallFeature({
  icon: Icon,
  iconColor,
  label,
  detail,
  compact,
  primary = false,
  showDivider = false,
}: {
  icon: typeof Clock3;
  iconColor: string;
  label: string;
  detail: string;
  compact: boolean;
  primary?: boolean;
  showDivider?: boolean;
}) {
  return (
    <View>
      <View className={`flex-row items-start ${primary ? (compact ? 'gap-3 pb-3' : 'gap-3.5 pb-4') : (compact ? 'gap-3 pb-2.5' : 'gap-3.5 pb-3.5')}`}>
        <View
          className={`mt-0.5 items-center justify-center rounded-xl ${
            primary
              ? compact ? 'h-9 w-9' : 'h-10 w-10'
              : compact ? 'h-8 w-8' : 'h-9 w-9'
          }`}
          style={{ backgroundColor: `${iconColor}${primary ? '1c' : '12'}` }}
        >
          <Icon
            size={primary ? (compact ? 16 : 18) : (compact ? 15 : 17)}
            color={iconColor}
            strokeWidth={1.9}
          />
        </View>
        <View className="min-w-0 flex-1">
          <Text
            className="font-bold text-ink"
            style={{ fontSize: primary ? (compact ? 14.5 : 15.5) : (compact ? 13.5 : 14.5) }}
          >
            {label}
          </Text>
          <AppText
            className="mt-1 text-ink-mute"
            style={{ fontSize: primary ? (compact ? 12 : 13) : (compact ? 11.5 : 12.5), lineHeight: primary ? 17 : 16 }}
          >
            {detail}
          </AppText>
        </View>
      </View>
      {showDivider && <View className="mb-4 h-px bg-rule/50" />}
    </View>
  );
}

function PlanRow({
  plan,
  selected,
  onPress,
  compact,
}: {
  plan: PaywallPlanOption;
  selected: boolean;
  onPress: () => void;
  compact: boolean;
}) {
  return (
    <View style={plan.badge ? { marginTop: 10, overflow: 'visible' } : undefined}>
      <MotionPressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        className={`flex-row items-center justify-between rounded-xl border px-4 ${compact ? 'py-3' : 'py-3.5'} ${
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
            <Text className={`${compact ? 'text-sm' : 'text-[14.5px]'} font-bold ${selected ? 'text-ink' : 'text-ink-mute'}`}>{plan.label}</Text>
            <AppText className={`${compact ? 'text-xs' : 'text-[13px]'} mt-0.5 leading-4 text-ink-mute`}>{plan.billing}</AppText>
          </View>
        </View>
        <View className="ml-3 items-end">
          <View className="flex-row items-baseline gap-0.5">
            <Text
              className={selected ? 'text-ink' : 'text-ink-mute'}
              style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: compact ? 22 : 25, lineHeight: compact ? 26 : 29, fontVariant: ['tabular-nums'] }}
            >
              {plan.primaryPrice}
            </Text>
            <Text className="text-xs text-ink-faint">{plan.primaryCadence}</Text>
          </View>
        </View>
      </MotionPressable>
      {plan.badge && (
        <View style={{ position: 'absolute', top: 0, right: 26, zIndex: 1, transform: [{ translateY: -7 }] }}>
          <View className="rounded-full border border-sage/60 bg-paper px-2.5 py-0.5">
            <Text className="text-[10px] font-medium tracking-wide text-sage" numberOfLines={1}>
              {plan.badge}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

function FooterLinks() {
  return (
    <View className="mt-1 flex-row items-center justify-center gap-2">
      <Text className="text-[10px] font-semibold text-ink-faint">Restore purchases</Text>
      <View className="h-1 w-1 rounded-full bg-rule" />
      <Text className="text-[10px] font-semibold text-ink-faint">Terms</Text>
      <View className="h-1 w-1 rounded-full bg-rule" />
      <Text className="text-[10px] font-semibold text-ink-faint">Privacy</Text>
    </View>
  );
}

function TrustRow({ selectedPlan }: { selectedPlan: PaywallPlan }) {
  const plan = PAYWALL_PLAN_OPTIONS[selectedPlan];

  return (
    <View className="mb-2 items-center gap-1">
      <View className="flex-row items-center justify-center gap-1.5">
        <ShieldCheck size={14} color={SAGE} strokeWidth={2} />
        <Text className="text-[12px] font-bold text-ink-mute">No commitment · cancel anytime</Text>
      </View>
      <Text className="text-[11px] text-ink-faint">{plan.label.replace(' plan', '')} selected</Text>
    </View>
  );
}

// ─── Rhythm Screen Controls ───────────────────────────────────────────────────

function FrequencySlider({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (v: number) => void;
}) {
  const days = value ?? 3;
  const label = days === 7 ? 'Daily' : `${days}× / week`;
  return (
    <View>
      <View className="mb-2 flex-row items-center justify-between">
        <Text className="text-[13px] text-ink-mute">1× / week</Text>
        <Text className="text-[17px] font-bold text-ember">{label}</Text>
        <Text className="text-[13px] text-ink-mute">Daily</Text>
      </View>
      <RNSlider
        minimumValue={1}
        maximumValue={7}
        step={1}
        value={days}
        onValueChange={(v) => onChange(Math.round(v))}
        minimumTrackTintColor={EMBER}
        maximumTrackTintColor={RULE}
        thumbTintColor={EMBER}
        style={{ marginHorizontal: -8 }}
      />
      <View className="mt-1 flex-row justify-between px-1">
        {[1, 2, 3, 4, 5, 6, 7].map(d => (
          <Text
            key={d}
            className="text-[10px]"
            style={{ color: days === d ? EMBER : '#b8a898', fontWeight: days === d ? '700' : '400' }}
          >
            {d}
          </Text>
        ))}
      </View>
    </View>
  );
}

function TrainingTimeSlider({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (v: string) => void;
}) {
  const date = new Date();
  if (value) {
    const [h, m] = value.split(':').map(Number);
    date.setHours(h, m, 0, 0);
  } else {
    date.setHours(9, 0, 0, 0);
  }
  return (
    <DateTimePicker
      value={date}
      mode="time"
      display="spinner"
      minuteInterval={15}
      onChange={(_, d) => {
        if (!d) return;
        const h = d.getHours().toString().padStart(2, '0');
        const m = d.getMinutes().toString().padStart(2, '0');
        onChange(`${h}:${m}`);
      }}
    />
  );
}

function PaywallContinueButton({ label = 'Continue', onPress }: { label?: string; onPress: () => void }) {
  const reduceMotion = useReducedMotionPreference();
  const opacity = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    opacity.value = withDelay(260, withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }));
  }, [opacity, reduceMotion]);

  const entranceStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  // ponytail: AnimatedPressable (Animated.createAnimatedComponent) doesn't forward NativeWind className on web —
  // use a plain View wrapper for bg/shape, MotionPressable for press feel, inline styles for layout
  return (
    <Animated.View style={[{ borderRadius: 8, backgroundColor: '#a33028', overflow: 'hidden', minHeight: 60 }, entranceStyle]}>
      <MotionPressable
        accessibilityRole="button"
        onPress={onPress}
        pressScale={0.985}
        style={{ flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 16 }}
      >
        <Text className="text-center text-[17px] font-bold text-paper" numberOfLines={1}>{label}</Text>
        <View style={{ position: 'absolute', right: 20, height: 32, width: 32, alignItems: 'center', justifyContent: 'center' }}>
          <ChevronRight size={23} color="#f7f4f0" strokeWidth={2.7} />
        </View>
      </MotionPressable>
    </Animated.View>
  );
}


// ─── Guided Rep (Step 5) ───────────────────────────────────────────────────────
//
// ponytail: this is a deliberate *visual copy* of TimerScreen.tsx — the progress
// ring + breathing halo + tabular-nums countdown, and the inline urge surf
// (TimerScreen state === 'urge': breathing orb + escape route + countdown copy).
// It is stripped to pure presentation, driven by LOCAL STATE ONLY: no SessionData,
// no saveSession, no Live Activity, no getTodaySummary, and no 'complete'/'return'
// haptics. Only 'urge' (on the scripted urge) and 'surfComplete' (on return) fire,
// matching the real loop. If the real timer is restyled, mirror it here — a quick
// side-by-side at 375×812 catches drift.

const GUIDED_REP_TARGET = 30;            // rep countdown length (s); the clock is a prop, not a gate
const GUIDED_URGE_AT_ELAPSED = 4;        // urge interrupts a few seconds in (no "wait it out")
const GUIDED_SURF_SECONDS = 15;          // breathing surf countdown length (s)
const GUIDED_SURF_MIN_DWELL = 4;         // "I'm back" stays locked for one breath so the surf is felt, not skipped

// Tutorial reframe (TEM-167): the rep is user-driven, taught by doing not watching. The
// user starts the rep, taps "I want to escape" when the urge interrupts, taps "I'm back"
// to return, then taps "Continue". Nothing advances on a timer except the urge arriving;
// there is no auto-resolve and no auto-advance, so the user performs the real loop.
type GuidedPhase = 'intro' | 'running' | 'urge' | 'surf' | 'returned';

const GuidedAnimatedCircle = Animated.createAnimatedComponent(Circle);

function GuidedRep({
  escapeRoutes,
  onComplete,
}: {
  escapeRoutes: EscapeRoute[];
  onComplete: () => void;
}) {
  const reduceMotion = useReducedMotionPreference();
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<GuidedPhase>('intro');
  const [elapsed, setElapsed] = useState(0);
  const [surfLeft, setSurfLeft] = useState(GUIDED_SURF_SECONDS);
  const [breathPhase, setBreathPhase] = useState<'in' | 'out'>('in');
  const resolvedRef = useRef(false);

  // The user's top escape route names the scripted urge; "your phone" if none.
  const primaryRoute = escapeRoutes[0] ?? 'your phone';

  // Shared values — same drivers as the real timer.
  const haloPhase = useSharedValue(0);
  const pulse = useSharedValue(1);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const urgeBreath = useSharedValue(1);
  const urgeBreathStyle = useAnimatedStyle(() => ({ transform: [{ scale: urgeBreath.value }] }));
  const breathLabelOpacity = useSharedValue(1);
  const breathLabelStyle = useAnimatedStyle(() => ({ opacity: breathLabelOpacity.value }));
  const enter = useSharedValue(0);
  const enterStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: (1 - enter.value) * 8 }],
  }));

  // Urge interruption: the calm rep takes a hit (dim + a single scale jolt), a warning
  // flash floods the screen, and a banner drops in. A jolt reads as impact; a shake read as a bug.
  const repDim = useSharedValue(1);
  const repDimStyle = useAnimatedStyle(() => ({ opacity: repDim.value }));
  const ringJolt = useSharedValue(1);
  const ringJoltStyle = useAnimatedStyle(() => ({ transform: [{ scale: ringJolt.value }] }));
  const flash = useSharedValue(0);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));
  const banner = useSharedValue(0);
  const bannerStyle = useAnimatedStyle(() => ({
    opacity: banner.value,
    transform: [{ translateY: (1 - banner.value) * -12 }],
  }));
  // Pulses that say "tap me" without a popup: escape button (urge) and "I'm back" (surf ready).
  const escapePulse = useSharedValue(1);
  const escapePulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: escapePulse.value }] }));
  const backPulse = useSharedValue(1);
  const backPulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: backPulse.value }] }));

  const resolve = React.useCallback(() => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    fireHaptic('surfComplete'); // explicitly NOT 'complete'/'return'
    urgeBreath.value = withTiming(1, { duration: 300 });
    setPhase('returned');
  }, [urgeBreath]);

  // User starts the rep (fixes the old "it just jumps in"); user taps escape to enter the surf.
  const startRep = React.useCallback(() => setPhase('running'), []);
  const startSurf = React.useCallback(() => setPhase('surf'), []);

  // Entrance fade for the two static beats (intro + ack).
  useEffect(() => {
    if (reduceMotion) {
      enter.value = 1;
      return;
    }
    enter.value = 0;
    enter.value = withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) });
  }, [phase, reduceMotion, enter]);

  // Hold the "You came back" Continue button back ~1.3s so the takeaway gets read, not skipped.
  // ctaReady also gates the tap so an invisible button can't be clicked through on web.
  const [ctaReady, setCtaReady] = useState(reduceMotion);
  const ctaReveal = useSharedValue(reduceMotion ? 1 : 0);
  const ctaRevealStyle = useAnimatedStyle(() => ({
    opacity: ctaReveal.value,
    transform: [{ translateY: (1 - ctaReveal.value) * 8 }],
  }));
  useEffect(() => {
    if (phase !== 'returned' || reduceMotion) return;
    ctaReveal.value = withDelay(1300, withTiming(1, { duration: 400, easing: Easing.out(Easing.cubic) }));
    const id = setTimeout(() => setCtaReady(true), 1300);
    return () => clearTimeout(id);
  }, [phase, reduceMotion, ctaReveal]);

  // Halo breathes while the rep runs; static under reduced motion.
  useEffect(() => {
    if (phase === 'running' && !reduceMotion) {
      haloPhase.value = withRepeat(
        withTiming(1, { duration: 4000, easing: Easing.inOut(Easing.quad) }),
        -1,
        true,
      );
    } else {
      haloPhase.value = withTiming(0, { duration: 400 });
    }
  }, [phase, reduceMotion, haloPhase]);

  // Rep clock.
  useEffect(() => {
    if (phase !== 'running') return;
    const id = setInterval(() => setElapsed(v => v + 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  // The urge interrupts a few seconds in. This is the one beat that is not a tap: urges
  // arrive on their own. The user's job is to react (tap escape).
  useEffect(() => {
    if (phase === 'running' && elapsed >= GUIDED_URGE_AT_ELAPSED) {
      fireHaptic('urge');
      setPhase('urge');
    }
  }, [phase, elapsed]);

  // Urge interruption choreography, staggered so the beat lands as "oh — that's the urge —
  // I press this": the rep takes the hit (jolt + dim), the screen flashes a warning that settles
  // to a faint tint, then the banner drops, then the escape button pulses. A strong custom
  // ease-out gives it punch; all movement degrades to a static tint under reduced motion.
  useEffect(() => {
    if (phase !== 'urge') return;
    const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
    if (reduceMotion) {
      repDim.value = 0.4;
      banner.value = 1;
      flash.value = 0.08; // gentle persistent tint, no flash motion
      return;
    }
    // The rep takes the hit: one decisive scale punch, not a jitter.
    ringJolt.value = withSequence(
      withTiming(0.94, { duration: 90, easing: easeOut }),
      withTiming(1.0, { duration: 260, easing: easeOut }),
    );
    repDim.value = withTiming(0.4, { duration: 340, easing: easeOut });
    // The urge floods in, then settles to a faint tint that stays for the beat.
    flash.value = withSequence(
      withTiming(0.22, { duration: 140, easing: easeOut }),
      withTiming(0.08, { duration: 420, easing: easeOut }),
    );
    banner.value = withDelay(140, withTiming(1, { duration: 320, easing: easeOut }));
    escapePulse.value = withDelay(
      480,
      withRepeat(
        withSequence(
          withTiming(1.05, { duration: 640, easing: Easing.inOut(Easing.quad) }),
          withTiming(1.0, { duration: 640, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
        false,
      ),
    );
  }, [phase, reduceMotion, repDim, ringJolt, flash, banner, escapePulse]);

  // Surf: countdown + breathing orb + breath-label cadence. No auto-resolve: the user must
  // tap "I'm back" to close the loop (that tap is the whole lesson).
  useEffect(() => {
    if (phase !== 'surf') return;
    setSurfLeft(GUIDED_SURF_SECONDS);
    setBreathPhase('in');
    if (!reduceMotion) {
      urgeBreath.value = withRepeat(
        withSequence(
          withTiming(1.18, { duration: 4000, easing: Easing.inOut(Easing.cubic) }),
          withTiming(1.0, { duration: 4000, easing: Easing.inOut(Easing.cubic) }),
        ),
        -1,
        false,
      );
    }
    const tick = setInterval(() => setSurfLeft(v => Math.max(0, v - 1)), 1000);
    const breathId = setInterval(() => {
      if (!reduceMotion) {
        breathLabelOpacity.value = withSequence(
          withTiming(0, { duration: 150 }),
          withTiming(1, { duration: 150 }),
        );
      }
      setBreathPhase(p => (p === 'in' ? 'out' : 'in'));
    }, 4000);
    return () => {
      clearInterval(tick);
      clearInterval(breathId);
    };
  }, [phase, reduceMotion, urgeBreath, breathLabelOpacity]);

  // Gate the return: locked for one breath so the surf is felt, not instantly skipped.
  const canReturn = surfLeft <= GUIDED_SURF_SECONDS - GUIDED_SURF_MIN_DWELL;

  // Once the return is unlocked (one breath in), gently pulse "I'm back" so the user knows to act.
  useEffect(() => {
    if (phase !== 'surf' || !canReturn || reduceMotion) return;
    backPulse.value = withRepeat(
      withSequence(
        withTiming(1.035, { duration: 700, easing: Easing.inOut(Easing.quad) }),
        withTiming(1.0, { duration: 700, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    );
    return () => {
      backPulse.value = withTiming(1, { duration: 200 });
    };
  }, [phase, canReturn, reduceMotion, backPulse]);

  // No auto-advance from the ack: the user taps "Continue" so the takeaway can land.

  const remaining = GUIDED_REP_TARGET - elapsed;
  const surfReady = surfLeft === 0;

  return (
    <View style={{ flex: 1 }}>
      {phase === 'intro' && (
        <Animated.View style={[enterStyle, { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }]}>
          <Text className="mb-3 text-[12px] font-semibold uppercase tracking-wide text-ink-mute">Warm-up</Text>
          <Text
            className="text-center text-ink"
            style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 34, lineHeight: 40, paddingBottom: 2 }}
          >
            {"Let's do your first\nrep together."}
          </Text>
          <AppText className="mt-3 max-w-[300px] text-center text-[15px] leading-6 text-ink-mute">
            Takes about 20 seconds. We'll throw one distraction at you so you can practice coming back.
          </AppText>
          <View style={{ width: '100%', maxWidth: 320, marginTop: 28 }}>
            <Button onPress={startRep}>Start my first rep</Button>
          </View>
        </Animated.View>
      )}

      {phase === 'running' && (
        <View style={{ flex: 1 }}>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 300, height: 300, alignItems: 'center', justifyContent: 'center' }}>
              <GuidedProgressRing elapsed={elapsed} targetSeconds={GUIDED_REP_TARGET} haloPhase={haloPhase} />
              <Animated.View style={pulseStyle}>
                <Text
                  style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], lineHeight: 96, paddingBottom: 6, fontSize: 80, fontWeight: '300', color: '#2a2521' }}
                  numberOfLines={1}
                >
                  {formatClock(Math.max(0, remaining))}
                </Text>
              </Animated.View>
            </View>
            <View style={{ minHeight: 96, maxWidth: 320, alignItems: 'center', justifyContent: 'flex-start', marginTop: 12 }}>
              <Text className="mt-3 text-center text-[13px] font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                Rep time
              </Text>
              <Text className="mt-2 text-center text-[22px] font-medium leading-7 text-ink" numberOfLines={2}>
                You're in a rep
              </Text>
              <Text className="mt-2 px-4 text-center text-sm leading-6 text-ink-mute" numberOfLines={2}>
                Focus on one thing. We'll interrupt you in a moment.
              </Text>
            </View>
          </View>
        </View>
      )}

      {phase === 'urge' && (
        <View style={{ flex: 1 }}>
          {/* Warning flash: the urge flooding the WHOLE screen. It must bleed past Screen's padding
              and the safe areas, otherwise it's a sharp-cornered rectangle floating in the paper and
              reads as a glitch. Generous negative insets cover any device; pointerEvents none, so the
              overflow is harmless. */}
          <Animated.View
            pointerEvents="none"
            style={[flashStyle, { position: 'absolute', top: -400, left: -120, right: -120, bottom: -400, backgroundColor: EMBER }]}
          />
          {/* Banner + dimmed rep grouped and centered so they read as one beat — no orphaned text
              up top, no dead gap. The copy names what's happening: a distraction pulling you off. */}
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
            <Animated.View style={[bannerStyle, { alignItems: 'center', marginBottom: 26 }]}>
              <View className="flex-row items-center justify-center gap-2">
                <HeartCrack size={18} color={EMBER} strokeWidth={2.2} />
                <Text className="text-[12px] font-semibold uppercase tracking-wide text-ember">An urge hit</Text>
              </View>
              <Text className="mt-2 max-w-[300px] text-center text-[20px] font-semibold leading-7 text-ink">
                A distraction is pulling you off your rep.
              </Text>
              <Text className="mt-1.5 text-center text-[14px] leading-5 text-ink-mute">
                Right now it's {primaryRoute}.
              </Text>
            </Animated.View>

            {/* The calm rep, now dimmed and jolted: it destabilizes but does not vanish. */}
            <Animated.View
              style={[ringJoltStyle, repDimStyle, { width: 300, height: 300, alignItems: 'center', justifyContent: 'center' }]}
            >
              <GuidedProgressRing elapsed={elapsed} targetSeconds={GUIDED_REP_TARGET} haloPhase={haloPhase} />
              <Text
                style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], lineHeight: 96, paddingBottom: 6, fontSize: 80, fontWeight: '300', color: '#2a2521' }}
                numberOfLines={1}
              >
                {formatClock(Math.max(0, remaining))}
              </Text>
            </Animated.View>
          </View>

          {/* The teachable move: recognize the pull, choose to surf it. In the tutorial this is the
              focal point, so the button is filled and arrowed, not the subtle ghost of the live timer. */}
          <View style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
            <Text className="mb-2 text-center text-sm leading-6 text-ink-mute">
              Press this when you feel the pull.
            </Text>
            <View className="mb-1 items-center">
              <ChevronDown size={22} color={EMBER} strokeWidth={2.6} />
            </View>
            <Animated.View style={escapePulseStyle}>
              <MotionPressable
                onPress={startSurf}
                accessibilityRole="button"
                accessibilityLabel="I want to escape. Start an urge surf"
                className="min-h-[56px] w-full items-center justify-center rounded-2xl bg-ember px-4 py-3"
                pressScale={0.97}
              >
                <Text className="text-center text-[15px] font-bold text-paper">I want to escape</Text>
              </MotionPressable>
            </Animated.View>
          </View>
        </View>
      )}

      {phase === 'surf' && (
        <View style={{ flex: 1 }}>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text
              style={{ fontSize: 14, letterSpacing: 3.5, marginBottom: 16, color: surfReady ? '#5c8567' : '#a37a4f' }}
              className="font-bold uppercase"
            >
              {surfReady ? 'Return moment' : 'Urge surf'}
            </Text>

            {/* Fixed container reserves space for the orb's 1.18 scale (220 → ~260) */}
            <View style={{ width: 264, height: 264, alignItems: 'center', justifyContent: 'center' }}>
              <Animated.View
                style={[
                  urgeBreathStyle,
                  { width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(163, 122, 79, 0.12)', alignItems: 'center', justifyContent: 'center' },
                ]}
              >
                <Text
                  style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], fontSize: 72, fontWeight: '300', lineHeight: 80, color: surfReady ? '#5c8567' : '#2a2521' }}
                >
                  {surfLeft}s
                </Text>
              </Animated.View>
            </View>

            <Animated.Text
              style={[breathLabelStyle, { marginTop: 16, fontSize: 15, letterSpacing: 3, color: '#6a635d' }]}
              className="font-bold uppercase"
            >
              {surfReady ? 'Come back' : breathPhase === 'in' ? 'Breathe in' : 'Breathe out'}
            </Animated.Text>
            <Text style={{ maxWidth: 290, marginTop: 12, textAlign: 'center', fontSize: 15, lineHeight: 23, color: '#6a635d', minHeight: 72 }}>
              {surfLeft > 10
                ? 'Urge surf: breathe with the circle and ride it out.'
                : surfLeft > 4
                  ? "Urges peak and pass. You're through the hard part."
                  : surfLeft > 0
                    ? 'Almost gone. Let it break.'
                    : "Tap I'm back to return to your rep."}
            </Text>
          </View>

          <View style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
            <Text className="mb-2 text-center text-[12px] font-semibold uppercase tracking-wide text-ink-mute">
              Your pull
            </Text>
            <View className="mb-4 flex-row justify-center">
              <View className="rounded-lg border border-clay bg-clay/15 px-4 py-2">
                <Text className="text-sm font-semibold text-clay">{primaryRoute}</Text>
              </View>
            </View>
            <Animated.View style={backPulseStyle}>
              <Button
                variant="teal"
                disabled={!canReturn}
                onPress={resolve}
                className={!canReturn ? 'opacity-40' : ''}
              >
                {canReturn ? "I'm back" : 'Breathe first'}
              </Button>
            </Animated.View>
          </View>
        </View>
      )}

      {phase === 'returned' && (
        <Animated.View style={[enterStyle, { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }]}>
          <View className="mb-5 h-16 w-16 items-center justify-center rounded-full bg-sage/15">
            <Check size={30} color={SAGE} strokeWidth={2.4} />
          </View>
          <Text
            className="text-center text-ink"
            style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 26, lineHeight: 32 }}
          >
            You came back.
          </Text>
          <AppText className="mt-3 max-w-[300px] text-center text-[14px] leading-5 text-ink-mute">
            That's the loop. We'll count the real one when you start training.
          </AppText>
          {/* Leveling hook: ties the rep just done to the payoff. The next screen's Focus Tank pays it off. */}
          <View className="mt-5 max-w-[320px] flex-row items-start gap-2.5 rounded-2xl border border-rule bg-paper-lift px-4 py-3">
            <TrendingUp size={18} color={EMBER} strokeWidth={2} />
            <AppText className="min-w-0 flex-1 text-[13px] leading-[19px] text-ink-mute">
              Every rep you finish, or come back to, levels you up. Higher levels unlock longer reps.
            </AppText>
          </View>
          <Animated.View
            style={[ctaRevealStyle, { width: '100%', maxWidth: 320, marginTop: 28 }]}
            pointerEvents={ctaReady ? 'auto' : 'none'}
          >
            <Button onPress={onComplete}>Continue</Button>
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

// Faithful copy of TimerScreen's TimerProgressRing (focus accent only). Halo inner
// edge stays pinned to the track's outer edge while it breathes outward.
function GuidedProgressRing({
  elapsed,
  targetSeconds,
  haloPhase,
}: {
  elapsed: number;
  targetSeconds: number;
  haloPhase: SharedValue<number>;
}) {
  const size = 300;
  const stroke = 9;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = targetSeconds > 0 ? Math.min(1, Math.max(0, elapsed / targetSeconds)) : 0;
  const accent = '#a33028';
  const track = 'rgba(163,48,40,0.14)';
  const showStartMarker = progress < 0.015;

  const ripplePad = 24;
  const svgSize = size + ripplePad * 2;
  const cx = svgSize / 2;
  const cy = svgSize / 2;
  const trackOuterEdge = radius + stroke / 2;

  const haloProps = useAnimatedProps(() => {
    const sw = 3 + haloPhase.value * 8;
    const outerEdge = trackOuterEdge + haloPhase.value * 11;
    return {
      r: outerEdge - sw / 2,
      strokeWidth: sw,
      opacity: haloPhase.value * 0.08,
    };
  });

  return (
    <View
      testID="guided-progress-ring"
      pointerEvents="none"
      style={{ position: 'absolute', width: svgSize, height: svgSize, top: -ripplePad, left: -ripplePad }}
    >
      <Svg width={svgSize} height={svgSize} viewBox={`0 0 ${svgSize} ${svgSize}`}>
        <GuidedAnimatedCircle cx={cx} cy={cy} stroke={accent} fill="none" animatedProps={haloProps} />
        <Circle cx={cx} cy={cy} r={radius} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={cx}
          cy={cy}
          r={radius}
          stroke={accent}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - progress)}
          opacity={0.94}
          rotation="-90"
          originX={cx}
          originY={cy}
        />
        {showStartMarker && (
          <Circle cx={cx} cy={cy - radius} r={stroke * 0.46} fill={accent} opacity={0.72} />
        )}
      </Svg>
    </View>
  );
}

function WelcomeAtmosphere({ compact }: { compact: boolean }) {
  const viewBoxHeight = compact ? 610 : 700;

  return (
    <Svg
      pointerEvents="none"
      width="100%"
      height="100%"
      viewBox={`0 0 375 ${viewBoxHeight}`}
      preserveAspectRatio="none"
      style={StyleSheet.absoluteFillObject}
    >
      <Defs>
        <RadialGradient id="welcomeTopRight" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor={RUST} stopOpacity={0.5} />
          <Stop offset="44%" stopColor={RUST} stopOpacity={0.25} />
          <Stop offset="100%" stopColor={RUST} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="welcomeLeft" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor={EMBER} stopOpacity={0.36} />
          <Stop offset="52%" stopColor={EMBER} stopOpacity={0.17} />
          <Stop offset="100%" stopColor={EMBER} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="welcomeBottomRight" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor={RUST} stopOpacity={0.44} />
          <Stop offset="48%" stopColor={RUST} stopOpacity={0.2} />
          <Stop offset="100%" stopColor={RUST} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="welcomeWarmPaper" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor={CLAY} stopOpacity={0.18} />
          <Stop offset="54%" stopColor={CLAY} stopOpacity={0.09} />
          <Stop offset="100%" stopColor={CLAY} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="375" height={viewBoxHeight} fill={PAPER} />
      <Ellipse cx="326" cy="-26" rx="200" ry="170" fill="url(#welcomeTopRight)" />
      <Ellipse cx="-34" cy={compact ? 226 : 274} rx="160" ry="220" fill="url(#welcomeLeft)" />
      <Ellipse cx="368" cy={compact ? 548 : 632} rx="165" ry="205" fill="url(#welcomeBottomRight)" />
      <Ellipse cx="-24" cy={compact ? 424 : 508} rx="190" ry="225" fill="url(#welcomeWarmPaper)" />
      <Ellipse cx="382" cy={compact ? 262 : 326} rx="128" ry="176" fill="url(#welcomeWarmPaper)" />
    </Svg>
  );
}

// Welcome hero ring: same ember mark as the timer/guided rep so the welcome previews the
// product. The arc draws on once, then a faint halo breathes forever. Layered low-opacity
// fills fake the ambient glow (gradients flash during RN streaming/diffs).
function WelcomeRing({ reduceMotion, size }: { reduceMotion: boolean; size: number }) {
  const stroke = 8;
  // The glow is contained INSIDE the svg box (in-flow, footprint = svgSize). An earlier
  // version let the glowing svg overflow absolutely, which react-native-web counted into the
  // ancestor height and pushed the CTA off-screen. Keeping it in-flow makes layout predictable.
  const glowPad = 30;
  const svgSize = size + glowPad * 2;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const target = 0.32; // a partial ring reads as "in progress", not full/empty
  const progress = useSharedValue(reduceMotion ? target : 0);
  const halo = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = target;
      return;
    }
    progress.value = withDelay(450, withTiming(target, { duration: 1100, easing: Easing.out(Easing.cubic) }));
    halo.value = withDelay(
      1500,
      withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.quad) }), -1, true),
    );
  }, [reduceMotion, progress, halo]);

  const cx = svgSize / 2;
  const cy = svgSize / 2;
  const trackOuterEdge = radius + stroke / 2;

  const arcProps = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - progress.value) }));
  const haloProps = useAnimatedProps(() => {
    const sw = 3 + halo.value * 7;
    const outerEdge = trackOuterEdge + halo.value * 9;
    return { r: outerEdge - sw / 2, strokeWidth: sw, opacity: halo.value * 0.09 };
  });

  return (
    <View pointerEvents="none" style={{ width: svgSize, height: svgSize }}>
      <Svg width={svgSize} height={svgSize} viewBox={`0 0 ${svgSize} ${svgSize}`}>
        <Circle cx={cx} cy={cy} r={radius + 26} fill={EMBER} opacity={0.025} />
        <Circle cx={cx} cy={cy} r={radius + 16} fill={EMBER} opacity={0.035} />
        <Circle cx={cx} cy={cy} r={radius + 7} fill={EMBER} opacity={0.045} />
        <GuidedAnimatedCircle cx={cx} cy={cy} stroke={EMBER} fill="none" animatedProps={haloProps} />
        <Circle cx={cx} cy={cy} r={radius} stroke="rgba(163,48,40,0.14)" strokeWidth={stroke} fill="none" />
        <GuidedAnimatedCircle
          cx={cx}
          cy={cy}
          r={radius}
          stroke={EMBER}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={arcProps}
          opacity={0.94}
          rotation="-90"
          originX={cx}
          originY={cy}
        />
      </Svg>
    </View>
  );
}

// Step 1 welcome. Logo+wordmark lockup (matches the paywall lockup), breathing ring filling
// the center, headline + subcopy below. Staged entrance; static under reduced motion.
function WelcomeHero({ reduceMotion }: { reduceMotion: boolean }) {
  const { height } = useWindowDimensions();
  const compact = height < 740;
  const ringSize = compact ? 164 : 206;
  const ringBox = ringSize + 60; // WelcomeRing's svg footprint (glowPad 30 each side)

  const brand = useSharedValue(0);
  const headline = useSharedValue(0);
  const sub = useSharedValue(0);
  const brandStyle = useAnimatedStyle(() => ({
    opacity: brand.value,
    transform: [{ translateY: (1 - brand.value) * 10 }],
  }));
  const headlineStyle = useAnimatedStyle(() => ({
    opacity: headline.value,
    transform: [{ translateY: (1 - headline.value) * 12 }],
  }));
  const subStyle = useAnimatedStyle(() => ({ opacity: sub.value }));

  useEffect(() => {
    if (reduceMotion) {
      brand.value = 1;
      headline.value = 1;
      sub.value = 1;
      return;
    }
    const ease = Easing.out(Easing.cubic);
    brand.value = withDelay(100, withTiming(1, { duration: 500, easing: ease }));
    headline.value = withDelay(750, withTiming(1, { duration: 600, easing: ease }));
    sub.value = withDelay(1050, withTiming(1, { duration: 600, easing: ease }));
  }, [reduceMotion, brand, headline, sub]);

  // Variant B: the logo lives INSIDE the ring (one brand unit, no second floating circle),
  // captioned by the wordmark, then the headline. Content-sized + top-anchored — NOT flex:1,
  // which would grow into Expo web's unbounded app root and push the CTA off short screens.
  return (
    // flex:1 + center so the hero sits in the optical middle and the slack is shared top/bottom,
    // not dumped above the CTA. ponytail: the CTA is a sibling pinned by the parent; centering here
    // does not push it off. (Known web-harness quirk at 667px viewport only — correct on device.)
    <View className="flex-1 items-center justify-center">
      {/* Explicit-size box so the logo centers over the ring on web (an abspos child without
          insets is not a flex item, so it would otherwise anchor top-left). Ring fills via an
          inset-0 overlay; the logo is the in-flow flex child the box centers. */}
      <Animated.View style={[brandStyle, { width: ringBox, height: ringBox, alignItems: 'center', justifyContent: 'center' }]}>
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <WelcomeRing reduceMotion={reduceMotion} size={ringSize} />
        </View>
        <TempoLogo size={compact ? 62 : 78} />
      </Animated.View>

      <View className="items-center px-2" style={{ marginTop: compact ? 28 : 42 }}>
        <Animated.View style={headlineStyle} className="items-center">
          <Text
            className="text-center text-ink"
            style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: compact ? 28 : 34, lineHeight: compact ? 34 : 41 }}
          >
            {'Focus is a muscle.\nTrain it like one.'}
          </Text>
        </Animated.View>
        <Animated.View style={subStyle} className="items-center">
          <AppText className="mt-4 text-center text-[15px] leading-[21px] text-ink-mute">
            {'Tempo counts the comeback,\nnot the clock.'}
          </AppText>
        </Animated.View>
      </View>
    </View>
  );
}
