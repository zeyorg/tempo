import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, SharedValue, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Bell, Check, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, Clock3, Plus, RotateCcw, ShieldCheck, Target, X } from 'lucide-react-native';
import { AppText, Button, IconButton, Screen, TextField } from '../components';
import { ESCAPE_ROUTES, GUIDED_REP_ENABLED } from '../shared/constants/session';
import { EscapeRoute, FocusArchetypeLabel } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { PremiumAnalyticsPreview } from '../shared/components/PremiumAnalyticsPreview';
import { DraggableSheet } from '../shared/components/DraggableSheet';
import { PaywallView, PaywallContinueButton, FooterLinks } from '../shared/components/PaywallView';
import { requestNotificationPermission } from '../shared/lib/notifications';
import { TempoLogo } from '../shared/components/TempoLogo';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD, TYPE_STYLES } from '../shared/lib/fonts';
import { formatClock } from '../shared/lib/dateTime';
import { fireHaptic } from '../shared/lib/haptics';
import { ONBOARDING_STEP_IDS } from '../shared/constants/posthog';
import { durationBucket, track } from '../shared/lib/posthog';
import { formatPaywallDate, getBillingDate, getPaywallPresentationCopy, getPlanFinePrint, getPlanPriceLabel, getReminderDate, PaywallChoice, PaywallPlan, PaywallPlanOption, PAYWALL_LIVE, PAYWALL_PLAN_OPTIONS, PAYWALL_TRIAL } from '../shared/constants/paywall';
import { motion, useReducedMotionPreference } from '../shared/lib/motion';
import { getRevenueCatStatusCopy, type RevenueCatOperationState, type RevenueCatPlanDetails, type RevenueCatResult } from '../modules/revenueCat';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as focusArchetype from '../shared/lib/focusArchetype';
import { COLORS } from '../shared/lib/colors';
import { formatReminderTime } from '../shared/lib/trainingSchedule';

const PAPER = '#f8f2e6';
const EMBER = '#a33028';
const RUST = '#c2380a';
const SAGE = '#5c8567';
const CLAY = '#a37a4f';
const RULE = '#ddd4c4';
const ONBOARDING_HEADING_FONT = DISPLAY_FONT_BOLD;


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
  iconInactiveColor = COLORS.inkSoft,
  testID,
}: {
  label: string;
  detail?: string;
  active: boolean;
  selectionMode: OnboardingSelectionMode;
  Icon?: OnboardingRowIcon;
  onPress: () => void;
  iconActiveColor?: string;
  iconInactiveColor?: string;
  testID?: string;
}) {
  const isOther = selectionMode === 'multi-select' && label === 'Other';

  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      testID={testID}
      className={`flex-row items-center border-b border-rule px-1 py-3 ${detail ? 'min-h-[76px]' : 'min-h-[58px]'}`}
    >
      {isOther && Icon ? (
        <View className="mr-3 h-7 w-7 items-center justify-center rounded-full border border-ink-soft">
          <Icon size={17} color={active ? iconActiveColor : iconInactiveColor} strokeWidth={1.8} />
        </View>
      ) : null}
      <View className="min-w-0 flex-1">
        <Text className="text-base font-semibold leading-5 text-ink" numberOfLines={detail ? 2 : 1}>
          {label}
        </Text>
        {detail ? (
          <Text className="mt-1 text-sm leading-5 text-ink-mute" numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      <View
        className={`ml-4 h-6 w-6 items-center justify-center border-2 ${selectionMode === 'single-select' ? 'rounded-full' : 'rounded-[5px]'} ${active && selectionMode === 'multi-select' ? 'bg-ember' : ''}`}
        style={{ borderColor: active ? EMBER : '#6a625e' }}
      >
        {active && selectionMode === 'single-select' ? <View className="h-3 w-3 rounded-full bg-ember" /> : null}
        {active && selectionMode === 'multi-select' ? <Check size={14} color="#fff" strokeWidth={2.8} /> : null}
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
      onPress={() => onPress(value)}
      testID={`onboarding-route-${value.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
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
      iconInactiveColor={COLORS.inkSoft}
      testID="onboarding-route-other"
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
      onPress={() => onPress(value)}
      testID={`onboarding-goal-${value}`}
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

  if (__DEV__) console.info('[tempo.paywall]', payload);
}

function OnboardingStepEnter({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const reduceMotion = useReducedMotionPreference();
  const progress = useSharedValue(enabled ? 0 : 1);
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 8 }],
  }));

  useEffect(() => {
    if (!enabled || reduceMotion) {
      progress.value = 1;
    } else {
      progress.value = withTiming(1, { duration: 280, easing: motion.easing.out });
    }
  }, [enabled, reduceMotion]);

  return <Animated.View style={[{ flex: 1, minHeight: 0 }, animatedStyle]}>{children}</Animated.View>;
}

// Steps: 1=Hook, 2=Goal, 3=Rhythm, 4=EscapeRoutes, 5=GuidedRep, 6=BaselineReveal, 7=Paywall
// Step 5 (guided rep) is gated by GUIDED_REP_ENABLED — when off, step 4 skips to step 6.
export function Onboarding({
  onComplete,
  onUpgrade,
  onRestorePurchases,
  revenueCatPlanDetails,
  hasPremiumEntitlement,
}: {
  onComplete: (
    trainingFrequency: number,
    defaultRoutes?: EscapeRoute[],
    paywallChoice?: PaywallChoice,
    trainingTime?: string | null,
    focusGoal?: string,
    focusArchetypeLabel?: FocusArchetypeLabel,
    hasCompletedWarmup?: boolean,
    // F-102: the custom label typed for "Other", so it can be stored into
    // preferences.customDefaultEscapeRoute the same way Settings does.
    customOtherRouteLabel?: string
  ) => void;
  onUpgrade?: (plan: PaywallPlan) => Promise<RevenueCatResult | void>;
  onRestorePurchases?: () => Promise<RevenueCatResult>;
  revenueCatPlanDetails?: RevenueCatPlanDetails | null;
  hasPremiumEntitlement: boolean;
}) {
  const { height: windowHeight } = useWindowDimensions();
  const welcomeCompact = windowHeight < 740;
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(1);
  const [trainingFrequency, setTrainingFrequency] = useState<number | null>(3);
  const [trainingTimeChoice, setTrainingTimeChoice] = useState<string | null | undefined>(undefined);
  const [showTrainingTimePicker, setShowTrainingTimePicker] = useState(false);
  const [focusGoal, setFocusGoal] = useState<string | undefined>(undefined);
  const [escapeRoutes, setEscapeRoutes] = useState<EscapeRoute[]>([]);
  const toggleEscapeRoute = (r: EscapeRoute) =>
    setEscapeRoutes(prev => prev.includes(r) ? prev.filter(x => x !== r) : [...prev, r]);
  // F-102: collects a short custom label when "Other" is selected, so the
  // guided rep (and later, Settings/RateSession/Dashboard) can show a real
  // name instead of the literal word "Other".
  const [otherRouteText, setOtherRouteText] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<PaywallPlan>('annual');
  const selectedPlanOffer = revenueCatPlanDetails?.[selectedPlan];
  const paywallCopy = getPaywallPresentationCopy(
    PAYWALL_LIVE,
    PAYWALL_TRIAL.trialDays,
    selectedPlanOffer?.trialEligible,
    revenueCatPlanDetails?.weekly?.trialEligible,
  );
  const canPurchaseSelectedPlan = PAYWALL_LIVE || Boolean(selectedPlanOffer?.localizedPrice);
  const canRetrySelectedPrice = !PAYWALL_LIVE && revenueCatPlanDetails !== undefined && !selectedPlanOffer?.localizedPrice;
  const [showTrialConfirmation, setShowTrialConfirmation] = useState(false);
  const [billingStatus, setBillingStatus] = useState<RevenueCatOperationState>(null);
  const billingActionInProgressRef = useRef(false);
  const pendingPurchasePlanRef = useRef<PaywallPlan | null>(null);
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

  const reduceMotion = useReducedMotionPreference();

  const calculatingOpacity = useSharedValue(0);
  const baselineScrollRef = useRef<ScrollView>(null);

  // Derive archetype from current inputs (recomputed whenever inputs change).
  const archetypeResult = useMemo(
    () => focusArchetype.compute({ frequency: trainingFrequency, focusGoal, escapeRoutes }),
    [trainingFrequency, focusGoal, escapeRoutes]
  );

  useEffect(() => {
    track('onboarding_started');
  }, []);
  useEffect(() => {
    const stepId = ONBOARDING_STEP_IDS[step - 1];
    if (stepId) track('onboarding_step_viewed', { step_id: stepId });
  }, [step]);

  const next = () => {
    const stepId = ONBOARDING_STEP_IDS[step - 1];
    if (stepId) track('onboarding_step_completed', { step_id: stepId });
    setStep(prev => {
      // Skip the guided rep when the flag is off: escape routes (4) → reveal (6).
      if (prev === 4 && !GUIDED_REP_ENABLED) return 6;
      return Math.min(prev + 1, 7) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
    });
  };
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
    track('paywall_viewed', { surface: 'onboarding' });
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
    const stepId = ONBOARDING_STEP_IDS[step - 1];
    if (stepId) track('onboarding_step_completed', { step_id: stepId });
    if (step === 7 && choice === 'free') {
      track('paywall_dismissed', { surface: 'onboarding', plan: selectedPlan });
    }
    track('onboarding_completed');
    onComplete(
      trainingFrequency ?? 3,
      escapeRoutes.length > 0 ? escapeRoutes : undefined,
      choice,
      trainingTimeChoice,
      focusGoal,
      archetypeResult.label,
      warmupCompleted || undefined,
      escapeRoutes.includes('Other') ? (otherRouteText.trim() || undefined) : undefined,
    );
  };

  useEffect(() => {
    const approvedPlan = pendingPurchasePlanRef.current;
    if (billingStatus?.status !== 'pending' || !hasPremiumEntitlement || !approvedPlan) return;
    pendingPurchasePlanRef.current = null;
    complete(approvedPlan);
  }, [billingStatus?.status, complete, hasPremiumEntitlement]);

  const handleSelectPlan = (plan: PaywallPlan) => {
    trackPaywallEvent('paywall_plan_selected', { plan, experimentVariant: PAYWALL_DISMISSAL_RECOVERY_EXPERIMENT });
    track('paywall_plan_selected', { surface: 'onboarding', plan });
    setSelectedPlan(plan);
  };

  const handleViewAllPlans = () => {
    trackPaywallEvent('paywall_view_all_plans_tapped', { experimentVariant: PAYWALL_DISMISSAL_RECOVERY_EXPERIMENT });
  };

  const handlePaywallContinue = () => {
    trackPaywallEvent('paywall_continue_tapped', { plan: selectedPlan, experimentVariant: PAYWALL_DISMISSAL_RECOVERY_EXPERIMENT });
    track('paywall_continue', { surface: 'onboarding', plan: selectedPlan });
    if (canRetrySelectedPrice) {
      void handleAcceptTrialConfirmation();
      return;
    }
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
    track('paywall_plan_selected', { surface: 'onboarding', plan: 'weekly' });
    track('paywall_continue', { surface: 'onboarding', plan: 'weekly' });
    setSelectedPlan('weekly');
    setShowExitDrawer(false);
    setShowTrialConfirmation(true);
  };

  const handleDismissTrialConfirmation = () => {
    pendingPurchasePlanRef.current = null;
    complete('free');
  };

  const handleBackFromTrialConfirmation = () => {
    setShowTrialConfirmation(false);
  };

  const handleAcceptTrialConfirmation = async () => {
    if (PAYWALL_LIVE) {
      complete(selectedPlan);
      return;
    }
    if (billingActionInProgressRef.current) return;
    if (!onUpgrade) {
      setBillingStatus({ status: 'error', message: 'Purchases are unavailable right now. Please try again later.' });
      return;
    }
    billingActionInProgressRef.current = true;
    setBillingStatus({ status: canRetrySelectedPrice ? 'refreshing_prices' : 'purchasing' });
    try {
      const result = await onUpgrade(selectedPlan);
      if (!result) {
        setBillingStatus({ status: 'error', message: 'We could not confirm the purchase. Please try again.' });
        return;
      }
      pendingPurchasePlanRef.current = result.status === 'pending' ? selectedPlan : null;
      setBillingStatus(result);
      if (result.status === 'purchased') complete(selectedPlan);
    } catch {
      setBillingStatus({ status: 'error', message: 'We could not complete that purchase. Please try again.' });
    } finally {
      billingActionInProgressRef.current = false;
    }
  };

  const handleRestorePurchases = async () => {
    if (!onRestorePurchases || billingActionInProgressRef.current) return;
    billingActionInProgressRef.current = true;
    setBillingStatus({ status: 'restoring' });
    try {
      const result = await onRestorePurchases();
      setBillingStatus(result);
      if (result.status === 'restored') complete('free');
    } catch {
      setBillingStatus({ status: 'error', message: 'We could not restore purchases. Please try again.' });
    } finally {
      billingActionInProgressRef.current = false;
    }
  };

  return (
    <View style={{ flex: 1 }}>
      {step === 1 && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <WelcomeAtmosphere compact={welcomeCompact} />
        </View>
      )}
    <Screen scroll={false} contentPaddingBottom={step === 7 && !showTrialConfirmation ? 0 : 32} className={step === 1 ? 'bg-transparent' : ''}>
      <View className={step === 7 ? 'flex-1' : 'flex-1 justify-between'}>
        <OnboardingStepEnter key={step} enabled={step >= 2 && step <= 4}>
          {/* Back on the value screens and the reveal (6); the guided rep (5)
              is immersive, no chrome. back()'s own step-6 special case
              already routes correctly (to 4 with the guided rep disabled, to
              5 by falling through otherwise) -- this render gate was simply
              never extended to let users reach it (F-105). */}
          {((step > 1 && step <= 4) || step === 6) && (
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
            <ScrollView testID="onboarding-step-goal" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
              <View className="mb-7">
                <Text
                  className="text-ink"
                  style={{ fontFamily: ONBOARDING_HEADING_FONT, fontWeight: '700', fontSize: 34, lineHeight: 40, marginBottom: 12 }}
                >
                  {'Why are you\ntraining focus?'}
                </Text>
                <AppText className="text-base leading-6 text-ink-mute">
                  Choose the main reason you want to train focus.
                </AppText>
              </View>
              <View>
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
            </ScrollView>
          )}

          {/* Step 3 — Rhythm (cadence + training time) */}
          {step === 3 && (
            <ScrollView testID="onboarding-step-rhythm" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
              <View className="mb-8">
                <Text
                  className="text-ink"
                  style={{ fontFamily: ONBOARDING_HEADING_FONT, fontWeight: '700', fontSize: 34, lineHeight: 40 }}
                >
                  {'A muscle grows\non a schedule.'}
                </Text>
                <AppText className="mt-2 text-base leading-6 text-ink-mute">
                  Pick your training rhythm.
                </AppText>
              </View>

              <Text className="mb-1 text-base font-bold text-ink">How often will you train?</Text>
              <AppText className="mb-4 text-sm leading-5 text-ink-mute">
                We'll use this to set your rep targets.
              </AppText>
              <FrequencyPicker value={trainingFrequency} onChange={setTrainingFrequency} />

              <View className="mt-14">
                <Text className="text-base font-bold text-ink">When do you usually start?</Text>
                <AppText className="mt-1 text-sm leading-5 text-ink-mute">
                  For your training reminder. Optional.
                </AppText>
                <TrainingTimeRow value={trainingTimeChoice} onPress={() => setShowTrainingTimePicker(true)} />
              </View>
            </ScrollView>
          )}

          {/* Step 4 — Escape routes */}
          {step === 4 && (
            <ScrollView testID="onboarding-step-routes" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12 }}>
              <View className="mb-5">
                <Text
                  className="text-ink"
                  style={{ fontFamily: ONBOARDING_HEADING_FONT, fontWeight: '700', fontSize: 34, lineHeight: 40 }}
                >
                  What pulls you out?
                </Text>
                <AppText className="mt-2 text-base leading-6 text-ink-mute">
                  Tempo will pre-fill your urge sheet.
                </AppText>
              </View>
              <View>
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
                {escapeRoutes.includes('Other') && (
                  <TextField
                    value={otherRouteText}
                    onChangeText={setOtherRouteText}
                    placeholder="What is it? (e.g. Discord, a game)"
                    accessibilityLabel="Name your other escape route"
                    maxLength={40}
                  />
                )}
              </View>
            </ScrollView>
          )}

          {/* Step 5 — Guided rep (full-screen, immersive; scripted urge → return) */}
          {step === 5 && (
            <GuidedRep
              escapeRoutes={escapeRoutes}
              otherRouteLabel={otherRouteText}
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
            // ponytail: negate Screen's px-6 pt-8 so PaywallView owns its own padding
            <View style={{ flex: 1, marginHorizontal: -24, marginTop: -32 }}>
              <PaywallView
                includeBottomInset
                archetypeLabel={archetypeResult.label}
                selectedPlan={selectedPlan}
                onSelectPlan={handleSelectPlan}
                onContinue={handlePaywallContinue}
                onClose={handleClosePaywall}
                onViewAllPlans={handleViewAllPlans}
                onRestorePurchases={onRestorePurchases ? handleRestorePurchases : undefined}
                billingStatus={billingStatus}
                revenueCatPlanDetails={revenueCatPlanDetails}
              />
            </View>
          )}
          {step === 7 && showTrialConfirmation && (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24 }}
            >
              <TrialConfirmationStep
                selectedPlan={selectedPlan}
                revenueCatPlanDetails={revenueCatPlanDetails}
                onBack={handleBackFromTrialConfirmation}
                onClose={handleDismissTrialConfirmation}
              />
              <View className="mt-4">
                <PaywallContinueButton
                  label={billingStatus?.status === 'refreshing_prices' ? 'Checking price…' : billingStatus?.status === 'purchasing'
                    ? 'Starting purchase…'
                    : billingStatus?.status === 'pending' ? 'Awaiting approval…' : canRetrySelectedPrice ? 'Retry price' : paywallCopy.confirmationCtaLabel}
                  disabled={(!canPurchaseSelectedPlan && !canRetrySelectedPrice) || billingStatus?.status === 'purchasing' || billingStatus?.status === 'refreshing_prices' || billingStatus?.status === 'restoring' || billingStatus?.status === 'pending'}
                  busy={billingStatus?.status === 'purchasing' || billingStatus?.status === 'refreshing_prices' || billingStatus?.status === 'restoring'}
                  onPress={handleAcceptTrialConfirmation}
                />
                <Text className="mt-2 text-center text-xs leading-4 text-ink-faint">
                  {getPlanFinePrint(selectedPlan, selectedPlanOffer?.localizedPrice, selectedPlanOffer?.trialEligible)}.
                </Text>
                {billingStatus && (
                  <Text accessibilityLiveRegion="polite" className="mt-2 text-center text-xs leading-4 text-ink-mute">
                    {getRevenueCatStatusCopy(billingStatus.status, billingStatus.message)}
                  </Text>
                )}
                <FooterLinks onRestorePurchases={onRestorePurchases ? handleRestorePurchases : undefined} billingStatus={billingStatus} />
              </View>
            </ScrollView>
          )}

        </OnboardingStepEnter>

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
          <View style={{ marginTop: 12 }}>
            <Button onPress={next}>Continue →</Button>
          </View>
        )}
        {/* Step 7 CTAs are now inside the ScrollView above */}

        {/* Calculating overlay — absolute fill, renders above step content */}
        {isCalculating && (
          <Animated.View
            style={[StyleSheet.absoluteFill, { zIndex: 50, backgroundColor: PAPER }, calculatingOverlayStyle]}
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
    {step === 3 && (
      <TrainingTimePickerSheet
        visible={showTrainingTimePicker}
        value={trainingTimeChoice}
        onCancel={() => setShowTrainingTimePicker(false)}
        onSave={nextValue => {
          setTrainingTimeChoice(nextValue);
          setShowTrainingTimePicker(false);
        }}
      />
    )}
    {step === 7 && showExitDrawer && (
      <PaywallExitDrawer
        selectedPlan={selectedPlan}
        revenueCatPlanDetails={revenueCatPlanDetails}
        onContinueFree={handleExitDrawerFree}
        onReturnToPlans={handleExitDrawerReturnToPlans}
        onChooseWeekly={PAYWALL_LIVE || revenueCatPlanDetails?.weekly?.localizedPrice ? handleExitDrawerWeekly : undefined}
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
        style={{ fontFamily: ONBOARDING_HEADING_FONT, fontWeight: '700', ...TYPE_STYLES.body24Loose }}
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

  const goalLabel = GOAL_OPTIONS.find(g => g.value === focusGoal)?.label ?? null;

  return (
    <View>
      {/* Archetype reveal — hero moment */}
      <View className="mb-3">
        <Text className="mb-2 text-sm text-ink-mute">
          Your focus archetype
        </Text>
        <Text
          className="text-ink"
          style={{ fontFamily: ONBOARDING_HEADING_FONT, fontWeight: '700', fontSize: 30, lineHeight: 36 }}
        >
          The {archetypeResult.label}
        </Text>
        <AppText className="mt-2 text-sm leading-5 text-ink-mute">
          {archetypeResult.blurb}
        </AppText>

        {/* Escape route chips */}
        {escapeRoutes.length > 0 && (
          <View className="mt-3 flex-row flex-wrap gap-1.5">
            {escapeRoutes.map(route => (
              <View key={route} className="rounded-md border border-rule bg-paper-lift px-2.5 py-1">
                <Text className="text-xs font-semibold text-ink-mute">{route}</Text>
              </View>
            ))}
          </View>
        )}

      </View>

      {/* Training target */}
      <View className="mb-3 rounded-xl border border-ember/20 bg-ember/6 px-4 py-3">
        <Text className="text-sm font-semibold text-ink">Your training target</Text>
        <Text className="mt-1 text-xl font-bold text-ink">{freqDisplay}</Text>
        <AppText className="mt-1 text-sm leading-5 text-ink-mute">
          Every return is a chance to practice focus.
        </AppText>
      </View>

      {/* Training profile — zero-state chrome */}
      <View className="mb-2 rounded-xl border border-rule bg-paper-lift">
        <View className="border-b border-rule px-4 py-2">
          <Text className="text-sm font-semibold text-ink">
            Your training profile
          </Text>
        </View>

        {/* Focus Tank row */}
        <View className="flex-row items-center justify-between gap-4 border-b border-rule px-4 py-2">
          <View className="min-w-0 flex-1">
            <Text className="text-sm font-semibold text-ink-mute">Focus Tank</Text>
            <Text className="mt-0.5 text-base font-bold text-ink">Level 1</Text>
            <AppText className="mt-0.5 text-sm leading-5 text-ink-mute">
              Your daily focus budget. Reps spend it, rest refills it.
            </AppText>
          </View>

        </View>

        {/* Return loop row */}
        <View className="flex-row items-center justify-between gap-4 border-b border-rule px-4 py-2">
          <View className="min-w-0 flex-1">
            <Text className="text-sm font-semibold text-ink-mute">Return loop</Text>
            <Text className="mt-0.5 text-base font-bold text-ink">0 returns</Text>
          </View>
          <AppText className="max-w-[120px] text-right text-sm leading-5 text-ink-mute">
            First comeback lands here.
          </AppText>
        </View>

        {/* How reps end — vocabulary */}
        <View className="px-4 py-2">
          <Text className="mb-2 text-sm font-semibold text-ink">
            How reps end
          </Text>
          <View className="gap-2">
            <RepEndRow color={SAGE} textColor="#3e684b" label="Clean" detail="You held focus the whole rep." empty />
            <RepEndRow color={EMBER} textColor={EMBER} label="Returned" detail="You felt the pull and came back." empty />
            <RepEndRow color={RUST} textColor="#a22e09" label="Escaped" detail="You left and didn't return." empty />
          </View>
        </View>
      </View>

      {/* Footer note */}
      <AppText className="mb-2 text-center text-sm leading-5 text-ink-mute">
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
        className="mb-4 min-h-12 flex-row items-center justify-between rounded-xl border border-rule bg-paper-lift px-4"
      >
        <Text className="text-sm font-semibold text-ink-mute">How we calculated this</Text>
        {showCalc ? (
          <ChevronUp size={14} color={COLORS.inkSoft} strokeWidth={2.2} />
        ) : (
          <ChevronDown size={14} color={COLORS.inkSoft} strokeWidth={2.2} />
        )}
      </MotionPressable>

      {showCalc && (
        <View className="mb-8 gap-3 rounded-xl border border-rule bg-paper-lift px-5 py-4">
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
  textColor,
  label,
  detail,
  empty,
}: {
  color: string;
  textColor: string;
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
          className="text-sm font-bold"
          style={{ color: textColor, minWidth: 58, textAlign: 'center' }}
        >
          {label}
        </Text>
      </View>
      <AppText
        className="min-w-0 flex-1 pt-0.5 text-sm leading-5 text-ink-mute"
      >
        {detail}
      </AppText>
    </View>
  );
}

function CalcRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-start gap-2">
      <Text className="w-24 text-sm font-bold text-ink-mute">{label}</Text>
      <AppText className="min-w-0 flex-1 text-sm leading-5 text-ink-mute">{value}</AppText>
    </View>
  );
}

// ─── Paywall Exit Drawer ───────────────────────────────────────────────────────

function PaywallExitDrawer({
  selectedPlan,
  revenueCatPlanDetails,
  onContinueFree,
  onReturnToPlans,
  onChooseWeekly,
}: {
  selectedPlan: PaywallPlan;
  revenueCatPlanDetails?: RevenueCatPlanDetails | null;
  onContinueFree: () => void;
  onReturnToPlans: () => void;
  onChooseWeekly?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 760;
  const weeklyPlan = PAYWALL_PLAN_OPTIONS.weekly;
  const weeklyOffer = revenueCatPlanDetails?.weekly;
  const selectedOffer = revenueCatPlanDetails?.[selectedPlan];
  const copy = getPaywallPresentationCopy(
    PAYWALL_LIVE,
    PAYWALL_TRIAL.trialDays,
    selectedOffer?.trialEligible,
    weeklyOffer?.trialEligible,
  );
  const weeklyBilling = PAYWALL_LIVE
    ? weeklyPlan.billing
    : weeklyOffer?.localizedPrice ? getPlanPriceLabel('weekly', weeklyOffer.localizedPrice) : 'App Store price unavailable';

  return (
    <DraggableSheet
      visible
      onClose={onReturnToPlans}
      zIndex={40}
      backdropColor="rgba(27, 22, 18, 0.28)"
      sheetClassName="rounded-t-[28px] border-t border-rule bg-paper px-6 pt-1 shadow-sm"
      sheetStyle={{ paddingBottom: Math.max(insets.bottom, 14) }}
      accessibilityLabel="Back to plans"
    >
      <View className={`${compact ? 'gap-3' : 'gap-4'} pb-4`}>
        <View className="flex-row items-start justify-between gap-3">
          <View className="min-w-0 flex-1">
            <Text className="text-xs font-bold uppercase tracking-widest text-sage">Premium is optional</Text>
            <Text
              className="mt-1 text-ink"
              style={{ fontFamily: ONBOARDING_HEADING_FONT, fontWeight: '700', ...(compact ? TYPE_STYLES.body24 : TYPE_STYLES.body30) }}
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
          >
            <X size={18} color={COLORS.inkSoft} strokeWidth={2} />
          </MotionPressable>
        </View>

        <AppText className={`${compact ? 'text-sm leading-5' : 'text-sm leading-6'} text-ink-mute`}>
          {copy.exitDescription}
        </AppText>

        {onChooseWeekly && weeklyPlan ? (
          <MotionPressable
            onPress={onChooseWeekly}
            accessibilityRole="button"
            accessibilityLabel={`${copy.exitCtaLabel} with ${weeklyPlan.label}`}
            className="rounded-2xl border border-sage/35 bg-sage/10 px-4 py-4"
          >
            <View className="flex-row items-center justify-between gap-3">
              <View className="min-w-0 flex-1">
                <Text className="text-base font-bold text-ink">{copy.weeklyPlanTitle}</Text>
                <Text className="mt-0.5 text-xs leading-4 text-ink-mute">
                  {copy.weeklyPlanDetail(weeklyBilling)}
                </Text>
              </View>
              <View className="items-end">
                <Text className="text-xl text-sage" style={{ fontFamily: DISPLAY_FONT_BOLD, fontVariant: ['tabular-nums'] }}>
                  {PAYWALL_LIVE ? 'Free' : weeklyOffer?.localizedPrice ?? '—'}
                </Text>
                {!PAYWALL_LIVE && <Text className="-mt-1 text-xs text-ink-faint">{weeklyPlan.primaryCadence}</Text>}
              </View>
            </View>
          </MotionPressable>
        ) : null}

        <View className="gap-3">
          {onChooseWeekly && weeklyPlan ? (
            <MotionPressable
              onPress={onChooseWeekly}
              accessibilityRole="button"
              accessibilityLabel={copy.exitCtaLabel}
              className="min-h-[52px] items-center justify-center rounded-xl bg-ember px-4 py-3"
            >
              <Text className="text-base font-bold text-paper">{copy.exitCtaLabel}</Text>
            </MotionPressable>
          ) : null}
          <MotionPressable
            onPress={onReturnToPlans}
            accessibilityRole="button"
            accessibilityLabel="See annual and monthly plans"
            className="min-h-[48px] items-center justify-center rounded-xl border border-rule bg-paper-lift px-4 py-3"
          >
            <Text className="text-sm font-bold text-ink-mute">See annual and monthly plans</Text>
          </MotionPressable>
          <MotionPressable
            onPress={onContinueFree}
            accessibilityRole="button"
            accessibilityLabel="Continue with free access"
            className="min-h-[48px] items-center justify-center px-4 py-1"
          >
            <Text className="text-sm font-bold text-ink-mute">Continue with free access</Text>
          </MotionPressable>
        </View>

        <Text className="text-center text-xs leading-4 text-ink-faint">
          {onChooseWeekly ? copy.exitFootnote : 'Continue with free access, or review the available plans.'}
        </Text>
      </View>
    </DraggableSheet>
  );
}

function TrialConfirmationStep({
  selectedPlan,
  revenueCatPlanDetails,
  onBack,
  onClose,
}: {
  selectedPlan: PaywallPlan;
  revenueCatPlanDetails?: RevenueCatPlanDetails | null;
  onBack: () => void;
  onClose: () => void;
}) {
  const { height } = useWindowDimensions();
  const compact = height < 760;
  const plan = PAYWALL_PLAN_OPTIONS[selectedPlan];
  const selectedOffer = revenueCatPlanDetails?.[selectedPlan];
  const trialEligible = selectedOffer?.trialEligible === true;
  const priceLabel = selectedOffer?.localizedPrice
    ? getPlanPriceLabel(selectedPlan, selectedOffer.localizedPrice)
    : 'App Store price unavailable';
  const noChargeToday = PAYWALL_LIVE || trialEligible;
  const billingDate = formatPaywallDate(getBillingDate());
  const copy = getPaywallPresentationCopy(
    PAYWALL_LIVE,
    PAYWALL_TRIAL.trialDays,
    trialEligible,
    revenueCatPlanDetails?.weekly?.trialEligible,
  );

  // While PAYWALL_LIVE is true there is no trial clock and no billing date, so
  // the countdown timeline would name a charge that never arrives. Show what
  // actually happens instead.
  const reminderDate = formatPaywallDate(getReminderDate());
  const reminderBeat = {
    icon: Bell,
    label: `Day ${PAYWALL_TRIAL.reminderDay}`,
    title: 'Reminder',
    detail: `Tempo reminds you on ${reminderDate}, ${PAYWALL_TRIAL.reminderTiming}.`,
    color: CLAY,
  };
  const [reminderAllowed, setReminderAllowed] = useState(false);
  // Asked when the trial sheet opens. The reminder row shows only if iOS allows notifications.
  useEffect(() => {
    if (!trialEligible || PAYWALL_LIVE) return;
    let active = true;
    void requestNotificationPermission().then(granted => {
      if (active) setReminderAllowed(granted);
    });
    return () => {
      active = false;
    };
  }, [trialEligible]);
  const betaBeats = [
    {
      icon: Check,
      label: 'Today',
      title: 'Everything unlocks',
      detail: 'Full Premium access, free while Tempo is in beta.',
      color: SAGE,
    },
    {
      icon: Bell,
      label: 'No card',
      title: 'Nothing to pay',
      detail: 'Billing is not switched on, so you are never charged.',
      color: CLAY,
    },
  ];

  const trialBeats = [
    {
      icon: Check,
      label: 'Today',
      title: 'Start training',
      detail: PAYWALL_TRIAL.accessLabel,
      color: SAGE,
    },
    ...(reminderAllowed ? [reminderBeat] : []),
    {
      icon: Clock3,
      label: `Day ${PAYWALL_TRIAL.trialDays}`,
      title: 'Billing',
      detail: `On ${billingDate}, ${plan.label.toLowerCase()} renews automatically at ${priceLabel}. Cancel anytime in Apple settings.`,
      color: EMBER,
    },
  ];

  const purchaseBeats = [
    {
      icon: Check,
      label: 'Now',
      title: 'Premium starts',
      detail: 'Premium begins after the App Store confirms your purchase.',
      color: SAGE,
    },
    {
      icon: Clock3,
      label: 'Today',
      title: 'Billing',
      detail: `Your ${plan.label.toLowerCase()} is billed today at ${priceLabel}. It renews automatically. Cancel anytime in Apple settings.`,
      color: EMBER,
    },
  ];

  const beats = PAYWALL_LIVE ? betaBeats : trialEligible ? trialBeats : purchaseBeats;

  return (
    <View className={`${compact ? 'pt-1' : 'pt-2'}`}>
      <View className={`${compact ? 'mb-3' : 'mb-5'} flex-row items-center justify-between`}>
        <IconButton icon={ArrowLeft} label="Back to plans" onPress={onBack} />
        <MotionPressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={copy.confirmationCloseLabel}
          hitSlop={10}
          className={`${compact ? 'h-9 w-9' : 'h-10 w-10'} items-center justify-center rounded-full bg-paper-lift/70`}
        >
          <X size={19} color={COLORS.inkSoft} strokeWidth={1.9} />
        </MotionPressable>
      </View>

      <Text
        className="text-ink"
        style={{ fontFamily: ONBOARDING_HEADING_FONT, fontWeight: '700', ...(compact ? TYPE_STYLES.body30 : TYPE_STYLES.display32), paddingBottom: 2 }}
      >
        {copy.confirmationTitle}
      </Text>
      <AppText className={`${compact ? 'mt-1 text-xs leading-4' : 'mt-2 text-sm leading-5'} text-ink-mute`}>
        {copy.confirmationSubhead}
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

      <View className={`${compact ? 'mt-4 px-3 py-3' : 'mt-5 px-4 py-4'} rounded-lg ${noChargeToday ? 'bg-sage/10' : 'bg-paper-lift'}`}>
        <View className="flex-row items-center gap-2">
          <ShieldCheck size={16} color={noChargeToday ? SAGE : EMBER} strokeWidth={2} />
          <Text className={`text-sm font-bold ${noChargeToday ? 'text-sage' : 'text-ember'}`}>
            {noChargeToday ? 'No charge today' : 'Billed today'}
          </Text>
        </View>
        <AppText className="mt-1.5 text-xs leading-4 text-ink-mute">
          {getPlanFinePrint(plan.id, selectedOffer?.localizedPrice, trialEligible)}.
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
        <Text className={`${compact ? 'text-base leading-5' : 'text-base leading-6'} text-ink`}>
          <Text className="font-bold">{beat.label}:</Text> <Text className="font-semibold">{beat.title}</Text>
        </Text>
        <AppText className={`${compact ? 'text-xs leading-4' : 'text-sm leading-[18px]'} mt-0.5 text-ink-mute`}>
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
      <View className={`${compact ? 'px-3 py-2' : 'px-4 py-3'} rounded-lg bg-paper-lift/70`}>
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
        <Text className="text-xs font-bold uppercase tracking-widest text-ink-faint" numberOfLines={1}>
          This week's reps
        </Text>
        <View className="flex-row items-center gap-1.5">
          {Array.from({ length: 7 }).map((_, index) => (
            <View
              key={index}
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: index < repCount ? SAGE : COLORS.ruleSoft }}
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
        <Text className="text-xs font-bold uppercase tracking-wide text-ink-faint" numberOfLines={1}>{label}</Text>
        <Text className="mt-0.5 text-sm font-bold" style={{ color }} numberOfLines={1}>{value}</Text>
      </View>
    </View>
  );
}


// ─── Rhythm Screen Controls ───────────────────────────────────────────────────

function FrequencyPicker({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (value: number) => void;
}) {
  const { width } = useWindowDimensions();
  const days = value ?? 3;
  const label = days === 7 ? 'Daily' : `${days}× / week`;
  const optionGapClass = width < 360 ? 'gap-[3px]' : 'gap-2';

  return (
    <View>
      <View className="mb-3 flex-row items-center">
        <Text className="flex-1 text-sm text-ink-mute">1× / week</Text>
        <Text className="flex-1 text-center text-base font-bold text-ink">{label}</Text>
        <Text className="flex-1 text-right text-sm text-ink-mute">Daily</Text>
      </View>
      <View className={`flex-row ${optionGapClass}`}>
        {[1, 2, 3, 4, 5, 6, 7].map(day => {
          const selected = days === day;
          const optionLabel = `${day}× / week`;
          return (
            <MotionPressable
              key={day}
              testID={`frequency-option-${day}`}
              onPress={() => onChange(day)}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={optionLabel}
              accessibilityState={{ selected }}
              className={`min-h-11 flex-1 items-center justify-center rounded-[10px] ${selected ? 'bg-ember' : 'bg-paper-lift'}`}
            >
              <Text className={`text-base font-medium ${selected ? 'text-paper' : 'text-ink'}`}>{day}</Text>
            </MotionPressable>
          );
        })}
      </View>
    </View>
  );
}

function TrainingTimeRow({ value, onPress }: { value: string | null | undefined; onPress: () => void }) {
  return (
    <MotionPressable
      testID="onboarding-reminder-row"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value === null ? 'No morning training reminder' : `Training reminder ${formatTrainingTime(value)}`}
      accessibilityHint="Choose an optional time for your training reminder."
      className="mt-4 min-h-[52px] flex-row items-center justify-between rounded-xl bg-paper-lift px-4"
    >
      <Text className="text-base text-ink">{value === null ? 'No morning training reminder' : formatTrainingTime(value)}</Text>
      <ChevronRight size={20} color={COLORS.inkSoft} strokeWidth={2} />
    </MotionPressable>
  );
}

function parseTrainingTime(value?: string): Date {
  const date = new Date();
  const match = value?.match(/^([0-9]{1,2}):([0-9]{2})$/);
  const hours = match ? Number(match[1]) : 9;
  const minutes = match ? Number(match[2]) : 0;
  if (hours > 23 || minutes > 59) {
    date.setHours(9, 0, 0, 0);
  } else {
    date.setHours(hours, minutes, 0, 0);
  }
  return date;
}

function serializeTrainingTime(date: Date): string {
  return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
}

function isValidTrainingTime(value: string): boolean {
  const match = value.match(/^([0-9]{2}):([0-9]{2})$/);
  if (!match) return false;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours <= 23 && minutes <= 59 && minutes % 15 === 0;
}

function formatTrainingTime(value?: string): string {
  if (!value) return formatReminderTime();
  const [hours, minutes] = value.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || hours > 23 || minutes > 59) return 'Not set';
  const hour = hours % 12 || 12;
  const meridiem = hours >= 12 ? 'PM' : 'AM';
  return `${hour}:${minutes.toString().padStart(2, '0')} ${meridiem}`;
}

function TrainingTimePickerSheet({
  visible,
  value,
  onCancel,
  onSave,
}: {
  visible: boolean;
  value: string | null | undefined;
  onCancel: () => void;
  onSave: (value: string | null) => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 760;
  const [draftTime, setDraftTime] = useState(() => parseTrainingTime(value ?? undefined));
  const [webDraftTime, setWebDraftTime] = useState(() => serializeTrainingTime(parseTrainingTime(value ?? undefined)));
  const [noReminder, setNoReminder] = useState(value === null);

  useEffect(() => {
    if (!visible) return;
    setDraftTime(parseTrainingTime(value ?? undefined));
    setWebDraftTime(serializeTrainingTime(parseTrainingTime(value ?? undefined)));
    setNoReminder(value === null);
  }, [visible, value]);

  return (
    <DraggableSheet
      visible={visible}
      onClose={onCancel}
      accessibilityLabel="Dismiss reminder picker"
      backdropColor="rgba(30, 23, 20, 0.46)"
      sheetClassName="rounded-t-[24px] border-t border-rule bg-paper-lift px-5 pt-1"
      sheetStyle={{ paddingBottom: Math.max(insets.bottom, 14) }}
      grip={(
        <View className="flex-row items-center justify-between border-b border-rule px-1 pb-3 pt-2">
          <MotionPressable
            testID="reminder-picker-cancel"
            onPress={onCancel}
            accessibilityRole="button"
            hitSlop={8}
            className="min-h-11 w-14 justify-center"
          >
            <Text className="text-base text-ember">Cancel</Text>
          </MotionPressable>
          <Text className="min-w-0 flex-1 text-center text-base font-semibold text-ink">
            When do you usually start?
          </Text>
          <MotionPressable
            testID="reminder-picker-save"
            onPress={() => onSave(noReminder ? null : Platform.OS === 'web' ? webDraftTime : serializeTrainingTime(draftTime))}
            accessibilityRole="button"
            disabled={!noReminder && Platform.OS === 'web' && !isValidTrainingTime(webDraftTime)}
            hitSlop={8}
            className="min-h-11 w-14 items-end justify-center"
          >
            <Text className={`text-base font-semibold ${!noReminder && Platform.OS === 'web' && !isValidTrainingTime(webDraftTime) ? 'text-ink-faint' : 'text-ember'}`}>Save</Text>
          </MotionPressable>
        </View>
      )}
    >
      <View testID="reminder-picker-sheet" className="px-1">
        <MotionPressable
          testID="reminder-picker-no-reminder"
          onPress={() => setNoReminder(selected => !selected)}
          accessibilityRole="button"
          accessibilityLabel="No morning training reminder"
          accessibilityState={{ selected: noReminder }}
          className="mt-4 min-h-12 flex-row items-center justify-between rounded-xl bg-paper px-4"
        >
          <Text className="text-base text-ink">No morning training reminder</Text>
          <View
            className={`h-6 w-6 items-center justify-center rounded-full border-2 ${noReminder ? 'bg-ember' : 'bg-transparent'}`}
            style={{ borderColor: noReminder ? EMBER : '#6a625e' }}
          >
            {noReminder ? <Check size={14} color="#fff" strokeWidth={2.8} /> : null}
          </View>
        </MotionPressable>
        <Text className="mt-2 text-xs leading-5 text-ink-mute">Other nudges are unaffected.</Text>
        <View className="my-3 h-px bg-rule" />
        {Platform.OS === 'web' ? (
          <View className="items-center py-4">
            <Text className="text-sm font-semibold text-ink">Choose a time</Text>
            <TextField
              value={webDraftTime}
              onChangeText={nextTime => {
                setWebDraftTime(nextTime);
                setNoReminder(false);
              }}
              placeholder="09:00"
              keyboardType="default"
              accessibilityLabel="Training reminder time"
              maxLength={5}
              className="mt-2 w-36 text-center"
            />
            <Text className="mt-2 text-xs text-ink-mute">24-hour time, in 15-minute steps.</Text>
          </View>
        ) : (
          <DateTimePicker
            value={draftTime}
            mode="time"
            display="spinner"
            minuteInterval={15}
            onChange={(_, nextTime) => {
              if (!nextTime) return;
              setDraftTime(nextTime);
              setNoReminder(false);
            }}
            style={{ height: compact ? 144 : 154, alignSelf: 'stretch' }}
          />
        )}
      </View>
    </DraggableSheet>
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
  otherRouteLabel,
  onComplete,
}: {
  escapeRoutes: EscapeRoute[];
  /** F-102: custom text typed for "Other" in the escape-routes step, substituted below instead of the literal word. */
  otherRouteLabel?: string;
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
  // F-102: "Other" is never itself a real name -- substitute the custom label
  // collected in the escape-routes step, falling back to the literal word
  // only if the user left it blank.
  const rawPrimaryRoute = escapeRoutes[0] ?? 'your phone';
  const primaryRoute = rawPrimaryRoute === 'Other' ? (otherRouteLabel?.trim() || 'Other') : rawPrimaryRoute;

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
  const startRep = React.useCallback(() => {
    setPhase('running');
    const planned_duration_bucket = durationBucket(GUIDED_REP_TARGET);
    if (planned_duration_bucket) {
      track('rep_started', { source: 'onboarding_sample', planned_duration_bucket });
    }
  }, []);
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
    if (phase !== 'returned') return;
    if (reduceMotion) {
      // The preference resolves asynchronously, so explicitly sync both gates to the final state.
      ctaReveal.value = 1;
      setCtaReady(true);
      return;
    }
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
      repDim.value = 0.75;
      banner.value = 1;
      flash.value = 0.08; // gentle persistent tint, no flash motion
      return;
    }
    // The rep takes the hit: one decisive scale punch, not a jitter.
    ringJolt.value = withSequence(
      withTiming(0.94, { duration: 90, easing: easeOut }),
      withTiming(1.0, { duration: 260, easing: easeOut }),
    );
    repDim.value = withTiming(0.75, { duration: 340, easing: easeOut });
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
          <Text className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-mute">Warm-up</Text>
          <Text
            className="text-center text-ink"
            style={{ fontFamily: ONBOARDING_HEADING_FONT, fontWeight: '700', ...TYPE_STYLES.display32, paddingBottom: 2 }}
          >
            {"Let's do your first\nrep together."}
          </Text>
          <AppText className="mt-3 max-w-[300px] text-center text-base leading-6 text-ink-mute">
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
                  style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], ...TYPE_STYLES.display80, paddingBottom: 6, fontWeight: '300', color: COLORS.ink }}
                  numberOfLines={1}
                >
                  {formatClock(Math.max(0, remaining))}
                </Text>
              </Animated.View>
            </View>
            <View style={{ minHeight: 96, maxWidth: 320, alignItems: 'center', justifyContent: 'flex-start', marginTop: 12 }}>
              <Text className="mt-3 text-center text-sm font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                Rep time
              </Text>
              <Text className="mt-2 text-center text-2xl font-medium leading-7 text-ink" numberOfLines={2}>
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
              <Text className="text-center text-2xl font-semibold text-ink">An urge hit</Text>
              <Text className="mt-2 max-w-[300px] text-center text-sm leading-5 text-ink-mute">
                {primaryRoute} is pulling you away from your rep.
              </Text>
            </Animated.View>

            {/* The calm rep, now dimmed and jolted: it destabilizes but does not vanish. */}
            <Animated.View
              testID="guided-urge-timer"
              style={[ringJoltStyle, repDimStyle, { width: 300, height: 300, alignItems: 'center', justifyContent: 'center' }]}
            >
              <GuidedProgressRing elapsed={elapsed} targetSeconds={GUIDED_REP_TARGET} haloPhase={haloPhase} />
              <Text
                style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], ...TYPE_STYLES.display80, paddingBottom: 6, fontWeight: '300', color: COLORS.ink }}
                numberOfLines={1}
              >
                {formatClock(Math.max(0, remaining))}
              </Text>
            </Animated.View>
          </View>

          {/* The filled action makes the tutorial's next step clear. */}
          <View style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
            <Text className="mb-3 text-center text-sm leading-6 text-ink-mute">
              When you feel the pull, tap below.
            </Text>
            <Animated.View style={escapePulseStyle}>
              <MotionPressable
                onPress={startSurf}
                accessibilityRole="button"
                accessibilityLabel="I want to escape. Start an urge surf"
                className="min-h-[56px] w-full items-center justify-center rounded-2xl bg-ember px-4 py-3"
              >
                <Text className="text-center text-base font-bold text-paper">I want to escape</Text>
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
                  style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], ...TYPE_STYLES.display80Tight, fontWeight: '300', color: surfReady ? '#5c8567' : COLORS.ink }}
                >
                  {surfLeft}s
                </Text>
              </Animated.View>
            </View>

            <Animated.Text
              style={[breathLabelStyle, { marginTop: 16, fontSize: 16, letterSpacing: 3, color: COLORS.inkSoft }]}
              className="font-bold uppercase"
            >
              {surfReady ? 'Come back' : breathPhase === 'in' ? 'Breathe in' : 'Breathe out'}
            </Animated.Text>
            <Text style={{ maxWidth: 290, marginTop: 12, textAlign: 'center', fontSize: 16, lineHeight: 23, color: COLORS.inkSoft, minHeight: 72 }}>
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
            <Text className="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-ink-mute">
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
        <Animated.View testID="guided-return-ack" style={[enterStyle, { flex: 1, paddingHorizontal: 12 }]}>
          <View className="flex-1 items-center justify-center">
            <View className="mb-6 h-20 w-20 items-center justify-center rounded-full bg-sage/15">
              <RotateCcw size={38} color={SAGE} strokeWidth={1.9} />
            </View>
            <Text
              className="text-center text-ink"
              style={{ fontFamily: ONBOARDING_HEADING_FONT, fontWeight: '700', fontSize: 34, lineHeight: 40 }}
            >
              You came back.
            </Text>
            <AppText className="mt-3 max-w-[300px] text-center text-base leading-6 text-ink-mute">
              That's the loop. We'll count the real one when you start training.
            </AppText>
          </View>
          <Animated.View
            style={[ctaRevealStyle, { width: '100%', maxWidth: 320, alignSelf: 'center' }]}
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
      style={StyleSheet.absoluteFill}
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
            style={{ fontFamily: ONBOARDING_HEADING_FONT, fontWeight: '700', ...(compact ? TYPE_STYLES.body30 : TYPE_STYLES.display32) }}
          >
            {'Focus is a muscle.\nTrain it like one.'}
          </Text>
        </Animated.View>
        <Animated.View style={subStyle} className="items-center">
          <AppText className="mt-4 text-center text-base leading-[21px] text-ink-mute">
            {'Tempo counts the comeback,\nnot the clock.'}
          </AppText>
        </Animated.View>
      </View>
    </View>
  );
}
