import React, { useEffect, useMemo, useState } from 'react';
import { Image, ImageSourcePropType, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Bell, BookmarkPlus, Check, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, Clock3, HeartCrack, Info, LogOut, Minus, Pause, Plus, RotateCcw, ShieldCheck, Target, TrendingUp, X } from 'lucide-react-native';
import { AppText, Button, IconButton, Screen } from '../components';
import { ESCAPE_ROUTES } from '../shared/constants/session';
import { EscapeRoute, FocusArchetypeLabel } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../shared/lib/fonts';
import { formatPaywallDate, getBillingDate, getReminderDate, PaywallChoice, PaywallPlan, PaywallPlanOption, PAYWALL_PLAN_OPTIONS, PAYWALL_TRIAL } from '../shared/constants/paywall';
import { useReducedMotionPreference } from '../shared/lib/motion';
import { Asset } from 'expo-asset';
import RNSlider from '@react-native-community/slider';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as focusArchetype from '../shared/lib/focusArchetype';

const EMBER = '#a33028';
const RUST = '#c2380a';
const SAGE = '#5c8567';
const CLAY = '#a37a4f';
const PAPER = '#f8f2e6';
const PAPER_LIFT = '#fdf8f0';
const INK = '#1e1714';
const INK_MUTE = '#2e2622';
const RULE = '#ddd4c4';

// Static snapshots of the real app UI (deliberate captures, not live mirrors —
// retake if the underlying screen changes).
const SHOT_TIMER = require('../../assets/onboarding/timer-rep.png');
const SHOT_URGE = require('../../assets/onboarding/urge-sheet.png');
const SHOT_RETURNED = require('../../assets/onboarding/returned.png');
const SHOT_LEVEL = require('../../assets/onboarding/level-progression.png');
const SHOT_ANALYTICS = require('../../assets/onboarding/analytics.png');

// One tap-through screen of the step-5 walkthrough.
type DemoScreen = {
  phase: 'loop' | 'reward';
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

// Single-select row for the Goal screen (mirrors EscapeRouteRow but uses radio circle).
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
    <MotionPressable
      onPress={() => onPress(value)}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      className={`min-h-[52px] flex-row items-center rounded-xl border px-3.5 ${
        active ? 'border-ember bg-ember/10' : 'border-rule bg-paper-lift'
      }`}
      pressScale={0.985}
    >
      <View
        className={`mr-3 h-5 w-5 items-center justify-center rounded-full border-2 ${
          active ? 'border-ember' : 'border-rule'
        }`}
      >
        {active ? <View className="h-2.5 w-2.5 rounded-full bg-ember" /> : null}
      </View>
      <View className="min-w-0 flex-1 py-2">
        <Text className={`text-[15px] font-bold ${active ? 'text-ember' : 'text-ink'}`} numberOfLines={1}>
          {label}
        </Text>
        <Text className="mt-0.5 text-[12px] leading-4 text-ink-mute" numberOfLines={1}>
          {detail}
        </Text>
      </View>
      {active ? <CheckCircle2 size={17} color={EMBER} strokeWidth={2.1} /> : null}
    </MotionPressable>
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

const ARCHETYPE_COACH: Record<FocusArchetypeLabel, string> = {
  'Quick-Slip': 'Phone pulls hardest in the first 6 minutes. Name the urge when it arrives; the return starts the moment you catch it.',
  'Mind-Wanderer': 'Your drift is quiet and internal. When focus softens, check in: fatigue or anxiety usually started it before you noticed.',
  'Steady-Climber': 'Email and task switches feel productive, which makes them the hardest to catch. If you switched mid-rep, that counts.',
  'Scattered-Starter': 'Your pattern is still forming. Name urges as they come; after a few reps your signature drift will show itself.',
};

const PAYWALL_FEATURES = [
  { icon: RotateCcw, iconColor: SAGE, label: 'See your return rate', detail: 'Verify how often urges turn into returns.', primary: true },
  { icon: Target, iconColor: CLAY, label: 'Spot your urge pattern', detail: 'See which escape routes pull you out most.', primary: false },
  { icon: TrendingUp, iconColor: EMBER, label: 'Level up your stamina', detail: 'Each rep deepens your Focus Tank. Track your level as your capacity grows.', primary: false },
];

// Steps: 1=Hook, 2=Goal, 3=Rhythm, 4=EscapeRoutes, 5=ConceptDemo, 6=BaselineReveal, 7=Paywall
export function Onboarding({
  onComplete,
}: {
  onComplete: (
    trainingFrequency: number,
    defaultRoutes?: EscapeRoute[],
    paywallChoice?: PaywallChoice,
    trainingTime?: string,
    focusGoal?: string,
    focusArchetypeLabel?: FocusArchetypeLabel
  ) => void;
}) {
  const { height: windowHeight } = useWindowDimensions();
  const escapeCompact = windowHeight < 780;
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(1);
  const [trainingFrequency, setTrainingFrequency] = useState<number | null>(null);
  const [trainingTime, setTrainingTime] = useState<string | undefined>(undefined);
  const [focusGoal, setFocusGoal] = useState<string | undefined>(undefined);
  const [escapeRoutes, setEscapeRoutes] = useState<EscapeRoute[]>([]);
  const toggleEscapeRoute = (r: EscapeRoute) =>
    setEscapeRoutes(prev => prev.includes(r) ? prev.filter(x => x !== r) : [...prev, r]);
  const [selectedPlan, setSelectedPlan] = useState<PaywallPlan>('annual');
  const [showTrialConfirmation, setShowTrialConfirmation] = useState(false);
  // 0..DEMO_SCREENS.length-1 = a walkthrough screen; === length = the baseline CTA.
  const [demoIndex, setDemoIndex] = useState(0);
  const [isCalculating, setIsCalculating] = useState(false);
  // Shuffle escape routes once on mount for data integrity.
  const shuffledEscapeRoutes = useMemo(
    () => [...ESCAPE_ROUTES].filter(r => r !== 'None' && r !== 'Other').sort(() => Math.random() - 0.5),
    []
  );

  // Warm every walkthrough screenshot up front so advancing through Step 5 never
  // shows a blank or stale frame while the next image decodes.
  useEffect(() => {
    Asset.loadAsync([SHOT_TIMER, SHOT_URGE, SHOT_RETURNED, SHOT_LEVEL, SHOT_ANALYTICS]).catch(() => {});
  }, []);

  const calculatingOpacity = useSharedValue(0);

  // Derive archetype from current inputs (recomputed whenever inputs change).
  const archetypeResult = useMemo(
    () => focusArchetype.compute({ frequency: trainingFrequency, focusGoal, escapeRoutes }),
    [trainingFrequency, focusGoal, escapeRoutes]
  );

  const next = () => setStep(prev => Math.min(prev + 1, 7) as 1 | 2 | 3 | 4 | 5 | 6 | 7);
  const back = () => setStep(prev => Math.max(prev - 1, 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7);

  useEffect(() => {
    if (step === 5) setDemoIndex(0);
  }, [step]);

  useEffect(() => {
    if (step === 7 && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      requestAnimationFrame(() => window.scrollTo(0, 0));
    }
  }, [step]);

  const calculatingOverlayStyle = useAnimatedStyle(() => ({
    opacity: calculatingOpacity.value,
  }));

  const handleConceptPress = () => {
    setDemoIndex(i => Math.min(i + 1, DEMO_SCREENS.length));
  };

  const handleConceptBack = () => {
    setDemoIndex(i => Math.max(0, i - 1));
  };

  const handleBaselineCTA = () => {
    if (isCalculating) return;
    setIsCalculating(true);
    calculatingOpacity.value = withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) });
    setTimeout(() => {
      calculatingOpacity.value = withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) });
      setTimeout(() => {
        setIsCalculating(false);
        next();
      }, 300);
    }, 1500);
  };

  const complete = (choice: PaywallChoice) => {
    onComplete(trainingFrequency ?? 3, escapeRoutes.length > 0 ? escapeRoutes : undefined, choice, trainingTime, focusGoal, archetypeResult.label);
  };

  const handleSelectPlan = (plan: PaywallPlan) => {
    setSelectedPlan(plan);
  };

  const handleViewAllPlans = () => {};

  const handlePaywallContinue = () => {
    setShowTrialConfirmation(true);
  };

  const handleClosePaywall = () => {
    complete('free');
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
    <Screen scroll={false}>
      <View className={step === 7 ? 'flex-1' : 'flex-1 justify-between'}>
        <View style={step === 7 ? { flex: 1, minHeight: 0 } : step === 6 ? { flex: 1 } : undefined}>
          {step > 1 && step < 6 && (
            <View className="mb-2">
              <IconButton icon={ArrowLeft} label="Back" onPress={back} />
            </View>
          )}

          {/* Progress dots — goal through reveal (steps 2–6); absent on hook, paywall, trial-confirm */}
          {step >= 2 && step <= 6 && (
            <View className="mb-8 flex-row items-center gap-1.5">
              {([2, 3, 4, 5, 6] as const).map(s => (
                <View
                  key={s}
                  className={`h-1.5 flex-1 rounded-full ${s < step ? 'bg-ember/40' : s === step ? 'bg-ember' : 'bg-rule'}`}
                />
              ))}
            </View>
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
              <View className="gap-2">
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
              <View className="mb-8">
                <View className="mb-6 h-12 w-12 items-center justify-center rounded-full border border-sage/30 bg-sage/10">
                  <RotateCcw size={24} color={SAGE} strokeWidth={1.9} />
                </View>
                <Text
                  className="text-ink"
                  style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 30, lineHeight: 38, marginBottom: 12 }}
                >
                  {'A muscle grows\non a schedule.'}
                </Text>
                <AppText className="text-base leading-7 text-ink-mute">
                  Pick your training rhythm.
                </AppText>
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
            <View>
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

          {/* Step 5 — Concept walkthrough (one screen per tap) */}
          {step === 5 && (
            <View className="pb-4">
              <ConceptDemo
                index={demoIndex}
                escapeRoutes={escapeRoutes}
                onPress={handleConceptPress}
                onBack={handleConceptBack}
                onBaselineCTA={handleBaselineCTA}
              />
            </View>
          )}

          {/* Step 6 — Focus Baseline reveal */}
          {step === 6 && (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
              <FocusBaselineReveal
                archetypeResult={archetypeResult}
                trainingFrequency={trainingFrequency}
                focusGoal={focusGoal}
                escapeRoutes={escapeRoutes}
              />
            </ScrollView>
          )}

          {/* Step 7 — Paywall (scrollable, CTAs scroll with content) */}
          {step === 7 && !showTrialConfirmation && (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24 }}
              keyboardShouldPersistTaps="handled"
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

        </View>

        {/* CTAs per step */}
        {step === 1 && (
          <Button onPress={next}>Let's go →</Button>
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
        {step === 6 && (
          <Button onPress={next}>Continue →</Button>
        )}
        {/* Step 7 CTAs are now inside the ScrollView above */}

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

// ─── Calculating Overlay ───────────────────────────────────────────────────────

function CalculatingOverlay({
  trainingFrequency,
  escapeRoutes,
}: {
  trainingFrequency: number | null;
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

  const freqLabel = trainingFrequency ? fmtFreq(trainingFrequency) : '3× a week';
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
      <Animated.View style={dotsStyle}>
        <AppText className="text-sm text-ink-mute">Deriving your archetype...</AppText>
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
}: {
  archetypeResult: focusArchetype.ArchetypeResult;
  trainingFrequency: number | null;
  focusGoal: string | undefined;
  escapeRoutes: EscapeRoute[];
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

        {/* Personalized coach note */}
        <View className="mt-3 rounded-xl border border-sage/20 bg-sage/6 px-4 py-3">
          <AppText className="text-[12.5px] leading-[18px] text-ink-mute">
            {ARCHETYPE_COACH[archetypeResult.label]}
          </AppText>
        </View>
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
          </View>
          {/* Tank bar — full at start (untrained) */}
          <View className="items-end gap-1">
            <View className="h-2 w-28 overflow-hidden rounded-full bg-paper">
              <View className="h-full w-full rounded-full bg-ember/25" />
            </View>
            <Text className="text-[10px] text-ink-faint">full · untrained</Text>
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
        onPress={() => setShowCalc(v => !v)}
        accessibilityRole="button"
        accessibilityLabel="How we calculated this"
        className="mb-1 flex-row items-center gap-1.5 self-center"
        pressScale={0.97}
      >
        <Info size={13} color="#867f78" strokeWidth={2} />
        <Text className="text-[12px] font-semibold text-ink-mute">How we calculated this</Text>
        {showCalc ? (
          <ChevronUp size={13} color="#867f78" strokeWidth={2.2} />
        ) : (
          <ChevronDown size={13} color="#867f78" strokeWidth={2.2} />
        )}
      </MotionPressable>

      {showCalc && (
        <View className="mt-3 gap-2.5 rounded-xl border border-rule bg-paper-lift px-5 py-4">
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
    ? `Premium shows every return you train.`
    : `Premium tracks the patterns your reps create.`;

  return (
    <View className={`${compact ? 'flex-1' : ''} pb-1 pt-2`}>
      {/* Header — logo + close */}
      <View className={`${compact ? 'mb-3' : 'mb-4'} flex-row items-center justify-between`}>
        <View className="flex-row items-center">
          <Image
            source={require('../../tempologoV2.png')}
            style={{ width: compact ? 42 : 48, height: compact ? 42 : 48, marginLeft: -7, marginRight: -2 }}
            resizeMode="contain"
          />
          <View className="gap-0.5">
            <Text
              className="text-ink"
              style={{ fontFamily: DISPLAY_FONT, fontWeight: '500', fontSize: compact ? 22 : 26, lineHeight: compact ? 26 : 30, paddingBottom: 1 }}
            >
              Tempo
            </Text>
            <View className="self-start rounded-full bg-ember/12 px-2 py-0.5">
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

      {/* What you unlock — generous gap from trial banner acts as section break */}
      <View className={`${compact ? 'mt-6' : 'mt-7'}`}>
        <Text className={`${compact ? 'mb-3' : 'mb-4'} text-[10px] font-bold uppercase tracking-widest text-ink-faint`}>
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
      <View className={`${planCompact ? 'mt-4 gap-2' : 'mt-5 gap-2.5'}`}>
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
      <View className={`flex-row items-start ${primary ? (compact ? 'gap-3 pb-4' : 'gap-3.5 pb-5') : (compact ? 'gap-3 pb-3' : 'gap-3.5 pb-4')}`}>
        <View
          className={`mt-0.5 items-center justify-center rounded-xl ${
            primary
              ? compact ? 'h-10 w-10' : 'h-11 w-11'
              : compact ? 'h-8 w-8' : 'h-9 w-9'
          }`}
          style={{ backgroundColor: `${iconColor}${primary ? '1c' : '12'}` }}
        >
          <Icon
            size={primary ? (compact ? 18 : 20) : (compact ? 15 : 17)}
            color={iconColor}
            strokeWidth={1.9}
          />
        </View>
        <View className="min-w-0 flex-1">
          <Text
            className="font-bold text-ink"
            style={{ fontSize: primary ? (compact ? 15 : 16) : (compact ? 13.5 : 14.5) }}
          >
            {label}
          </Text>
          <AppText
            className="mt-1 text-ink-mute"
            style={{ fontSize: primary ? (compact ? 12.5 : 13.5) : (compact ? 11.5 : 12.5), lineHeight: primary ? 18 : 16 }}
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
          <AppText className={`${compact ? 'text-xs' : 'text-[13px]'} mt-0.5 leading-4 text-ink-faint`}>{plan.billing}</AppText>
        </View>
      </View>
      <View className="ml-3 items-end gap-1">
        <View className="flex-row items-baseline gap-0.5">
          <Text
            className={selected ? 'text-ink' : 'text-ink-mute'}
            style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: compact ? 22 : 25, lineHeight: compact ? 26 : 29, fontVariant: ['tabular-nums'] }}
          >
            {plan.primaryPrice}
          </Text>
          <Text className="text-xs text-ink-faint">{plan.primaryCadence}</Text>
        </View>
        {plan.badge && (
          <View className="rounded-full px-2 py-0.5 bg-sage/10">
            <Text className="text-[10px] font-bold tracking-wide text-sage" numberOfLines={1}>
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
      <Text className="text-[11px] text-ink-faint">{plan.label.replace(' plan', '')} selected · {plan.finePrint}</Text>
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
  const translateY = useSharedValue(reduceMotion ? 0 : 10);

  useEffect(() => {
    if (reduceMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }

    opacity.value = withDelay(260, withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }));
    translateY.value = withDelay(260, withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }));
  }, [opacity, reduceMotion, translateY]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={style}>
      <MotionPressable
        accessibilityRole="button"
        onPress={onPress}
        className="relative min-h-[60px] items-center justify-center rounded-lg bg-ember px-5 py-4"
        pressScale={0.985}
      >
        <Text className="text-center text-[17px] font-bold text-paper" numberOfLines={1}>{label}</Text>
        <View className="absolute right-5 h-8 w-8 items-center justify-center">
          <ChevronRight size={23} color="#f7f4f0" strokeWidth={2.7} />
        </View>
      </MotionPressable>
    </Animated.View>
  );
}

// ─── Concept Demo ──────────────────────────────────────────────────────────────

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

function WholeShot({
  image,
  maxHeight,
  maxWidth,
  children,
}: {
  image: ImageSourcePropType;
  maxHeight: number;
  maxWidth: number;
  children?: React.ReactNode;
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
        backgroundColor: PAPER,
        shadowColor: INK,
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
          borderColor: RULE,
        }}
      >
        <Image source={image} style={{ width, height }} resizeMode="cover" />
        {children}
      </View>
    </View>
  );
}

function DemoPhoneShell({
  maxHeight,
  maxWidth,
  children,
}: {
  maxHeight: number;
  maxWidth: number;
  children: React.ReactNode;
}) {
  const height = Math.min(maxHeight, Math.round(maxWidth * 1.72));
  const width = Math.min(maxWidth, Math.round(height * 0.58));

  return (
    <View
      style={{
        width,
        height,
        borderRadius: 26,
        backgroundColor: PAPER_LIFT,
        shadowColor: INK,
        shadowOpacity: 0.18,
        shadowRadius: 22,
        shadowOffset: { width: 0, height: 14 },
        elevation: 10,
      }}
    >
      <View
        className="overflow-hidden border border-rule bg-paper"
        style={{ width, height, borderRadius: 26 }}
      >
        {children}
      </View>
    </View>
  );
}

function DemoTimerScreen({
  maxHeight,
  maxWidth,
  onEscape,
}: {
  maxHeight: number;
  maxWidth: number;
  onEscape: () => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <DemoPhoneShell maxHeight={maxHeight} maxWidth={maxWidth}>
      <View className="absolute left-4 top-4 z-10">
        <View className="h-8 w-8 items-center justify-center rounded-full border border-rule bg-paper-lift">
          <SquareIcon />
        </View>
      </View>

      <View className="flex-1 px-4 pb-4 pt-16">
        <View className="flex-1 items-center justify-center">
          <View className="absolute h-[220px] w-[220px] rounded-full bg-ember/10" />
          <View className="items-center">
            <Text
              className="mb-1 text-ink"
              style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], fontSize: 58, lineHeight: 66 }}
            >
              29:40
            </Text>
            <Text className="mb-5 text-[11px] font-bold uppercase tracking-widest text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
              Elapsed 00:20
            </Text>
          </View>
          <View className="min-h-[96px] max-w-[250px] items-center justify-start">
            <Text className="text-center text-xl font-semibold leading-7 text-ink" numberOfLines={2}>
              Focus rep
            </Text>
            <Text className="mt-2 px-4 text-center text-[13px] leading-5 text-ink-mute" numberOfLines={2}>
              One block. One thing. Begin.
            </Text>
          </View>
        </View>

        <View className="pt-4" style={{ paddingBottom: Math.max(0, insets.bottom - 8) }}>
          <View className="mb-3 flex-row items-center gap-2">
            <View className="min-h-10 flex-1 flex-row items-center justify-center gap-1 rounded-lg border border-rule/60 bg-paper">
              <Minus size={12} color={INK_MUTE} />
              <Text className="text-[11px] font-medium tracking-wide text-ink-mute">1 min</Text>
            </View>
            <View className="h-10 w-12 items-center justify-center rounded-xl border border-rule bg-paper-lift">
              <Pause size={18} color={INK} />
            </View>
            <View className="min-h-10 flex-1 flex-row items-center justify-center gap-1 rounded-lg border border-rule/60 bg-paper">
              <Plus size={12} color={INK_MUTE} />
              <Text className="text-[11px] font-medium tracking-wide text-ink-mute">1 min</Text>
            </View>
          </View>
          <View className="rounded-2xl border border-ember/45 bg-ember/10 p-1.5">
            <View className="rounded-xl border border-ember/20 bg-paper-lift p-1">
              <Button variant="danger" onPress={onEscape} className="border-ember bg-ember/10">
                I want to escape →
              </Button>
            </View>
          </View>
          <View className="mt-2 border-t border-rule/40 pt-2">
            <View className="min-h-8 flex-row items-center justify-center gap-1.5">
              <BookmarkPlus size={13} color={INK_MUTE} />
              <Text className="text-[11px] font-medium text-ink-faint">Park a thought</Text>
            </View>
          </View>
        </View>
      </View>
    </DemoPhoneShell>
  );
}

function SquareIcon() {
  return <View className="h-2.5 w-2.5 rounded-[3px] border border-ink-mute" />;
}

function DemoUrgeSurfScreen({
  maxHeight,
  maxWidth,
  primaryRoute,
  mutedRoutes,
  routeLogged,
  showReturnNudge,
  onLogRoute,
  onReturn,
}: {
  maxHeight: number;
  maxWidth: number;
  primaryRoute: EscapeRoute;
  mutedRoutes: EscapeRoute[];
  routeLogged: boolean;
  showReturnNudge: boolean;
  onLogRoute: () => void;
  onReturn: () => void;
}) {
  return (
    <DemoPhoneShell maxHeight={maxHeight} maxWidth={maxWidth}>
      <View className="flex-1 px-4 pb-4 pt-6">
        <View className="flex-1 items-center justify-center py-2" style={{ minHeight: 188, maxHeight: 250 }}>
          <Text className="mb-3 text-[12px] font-bold uppercase tracking-[3px] text-clay">
            Urge surf
          </Text>
          <View className="h-[142px] w-[142px] items-center justify-center rounded-full bg-clay/10">
            <Text
              className={showReturnNudge ? 'text-sage' : 'text-ink'}
              style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], fontSize: 52, lineHeight: 60 }}
            >
              30s
            </Text>
          </View>
          <Text className="mt-3 text-[12px] font-bold uppercase tracking-[2.4px] text-ink-mute">
            Breathe in
          </Text>
          <Text className="mt-2 max-w-[230px] text-center text-[14px] leading-5 text-ink-mute">
            Notice it. Don't fight it.
          </Text>
        </View>

        <View className="mt-1">
          <Text className="mb-2 text-center text-[11px] font-bold uppercase tracking-widest text-ink-faint">
            Name the urge
          </Text>
          <View className="mb-2.5 rounded-2xl border border-clay/30 bg-clay/10 p-1">
            <View className="flex-row flex-wrap justify-center gap-1.5 rounded-xl border border-clay/15 bg-paper-lift/70 p-1.5">
              {[primaryRoute, ...mutedRoutes].map(route => {
                const active = route === primaryRoute && routeLogged;
                return (
                  <MotionPressable
                    key={route}
                    onPress={route === primaryRoute ? onLogRoute : undefined}
                    accessibilityRole={route === primaryRoute ? 'button' : undefined}
                    accessibilityState={route === primaryRoute ? { selected: routeLogged } : undefined}
                    className={
                      'rounded-lg border px-2.5 py-1.5 ' +
                      (route === primaryRoute
                        ? active
                          ? 'border-clay bg-clay/15'
                          : 'border-clay/70 bg-paper-lift'
                        : 'border-rule bg-paper/60 opacity-60')
                    }
                  >
                    <Text
                      className={
                        'text-sm font-semibold ' +
                        (route === primaryRoute ? 'text-clay' : 'text-ink-faint')
                      }
                    >
                      {route}
                    </Text>
                  </MotionPressable>
                );
              })}
            </View>
          </View>
          {showReturnNudge ? (
            <View className="rounded-2xl border border-sage/35 bg-sage/10 p-1">
              <Button variant="teal" onPress={onReturn}>
                Return to task
              </Button>
            </View>
          ) : (
            <View className="min-h-12 items-center justify-center rounded-xl border border-rule bg-paper-lift px-4">
              <Text className="text-sm font-medium text-ink-mute">Surf the urge first.</Text>
            </View>
          )}
        </View>
      </View>
    </DemoPhoneShell>
  );
}

function ReturnCelebration({
  maxHeight,
  maxWidth,
  onPress,
}: {
  maxHeight: number;
  maxWidth: number;
  onPress: () => void;
}) {
  return (
    <DemoPhoneShell maxHeight={maxHeight} maxWidth={maxWidth}>
      <MotionPressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Continue after returning to the rep"
        className="flex-1 items-center justify-center px-6"
        pressScale={0.985}
      >
        <View className="mb-5 h-20 w-20 items-center justify-center rounded-full bg-sage">
          <Check size={38} color={PAPER} strokeWidth={2.6} />
        </View>
        <Text
          className="text-center text-ember"
          style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 31, lineHeight: 38 }}
        >
          That's a return.
        </Text>
        <AppText className="mt-3 text-center text-sm leading-5 text-ink-mute">
          You felt the pull and came back to the rep.
        </AppText>
        <View className="mt-6 rounded-full border border-sage/25 bg-sage/10 px-4 py-2">
          <Text className="text-[11px] font-bold uppercase tracking-widest text-sage">Tap to continue</Text>
        </View>
      </MotionPressable>
    </DemoPhoneShell>
  );
}

function DemoProgressDots({ index }: { index: number }) {
  return (
    <View className="mt-4 flex-row items-center justify-center gap-2">
      {DEMO_SCREENS.map((item, i) => (
        <View
          key={item.tag}
          className="rounded-full"
          style={{
            width: i === index ? 18 : 7,
            height: 7,
            backgroundColor: i <= index ? item.color : RULE,
          }}
        />
      ))}
    </View>
  );
}

function ConceptDemo({
  index,
  escapeRoutes,
  onPress,
  onBack,
  onBaselineCTA,
}: {
  index: number;
  escapeRoutes: EscapeRoute[];
  onPress: () => void;
  onBack: () => void;
  onBaselineCTA: () => void;
}) {
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const total = DEMO_SCREENS.length;
  const isCTA = index >= total;
  const screen = isCTA ? null : DEMO_SCREENS[index];
  const canGoBack = index > 0;
  const primaryRoute = escapeRoutes[0] ?? 'Phone';
  const mutedRoutes = useMemo(
    () => ESCAPE_ROUTES
      .filter(route => route !== 'None' && route !== 'Other' && route !== primaryRoute)
      .slice(0, 2),
    [primaryRoute]
  );
  const [routeLogged, setRouteLogged] = useState(false);
  const [showReturnNudge, setShowReturnNudge] = useState(false);

  const shotMaxH = Math.min(500, Math.max(350, windowHeight - 342));
  const shotMaxW = windowWidth - 72;
  const centeredDemoStageHeight = shotMaxH + 92;

  const fade = useSharedValue(0);
  const slideY = useSharedValue(16);
  const captionT = useSharedValue(0);

  useEffect(() => {
    fade.value = 0;
    slideY.value = 16;
    captionT.value = 0;
    setRouteLogged(false);
    setShowReturnNudge(false);
    fade.value = withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) });
    slideY.value = withSpring(0, { damping: 18, stiffness: 170, mass: 0.7 });
    captionT.value = withDelay(90, withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) }));
  }, [index, fade, slideY, captionT]);

  useEffect(() => {
    if (index !== 1) return;
    const nudge = setTimeout(() => setShowReturnNudge(true), 1200);
    return () => clearTimeout(nudge);
  }, [index]);

  const stageStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: slideY.value }],
  }));
  const captionStyle = useAnimatedStyle(() => ({
    opacity: captionT.value,
    transform: [{ translateY: (1 - captionT.value) * 8 }],
  }));

  const accent = isCTA ? EMBER : screen!.color;
  const kickerTag = isCTA ? 'Your baseline' : `${screen!.tag} · ${index + 1} of ${total}`;

  return (
    <View>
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
        {isCTA ? (
          <BaselineCTA onPress={onBaselineCTA} />
        ) : index === 0 ? (
          <View>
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
              <DemoTimerScreen
                maxHeight={shotMaxH}
                maxWidth={shotMaxW}
                onEscape={onPress}
              />
            </View>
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
            <DemoProgressDots index={index} />
          </View>
        ) : index === 1 ? (
          <View style={{ minHeight: centeredDemoStageHeight, alignItems: 'center', justifyContent: 'center' }}>
            <DemoUrgeSurfScreen
              maxHeight={shotMaxH}
              maxWidth={shotMaxW}
              primaryRoute={primaryRoute}
              mutedRoutes={mutedRoutes}
              routeLogged={routeLogged}
              showReturnNudge={showReturnNudge}
              onLogRoute={() => {
                setRouteLogged(true);
                setShowReturnNudge(true);
              }}
              onReturn={onPress}
            />
            <Animated.View style={[captionStyle, { marginTop: 16, paddingHorizontal: 6 }]}>
              <Text
                className="text-center text-ink"
                style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 25, lineHeight: 30 }}
              >
                {screen!.label}
              </Text>
              <AppText className="mx-auto mt-1.5 max-w-[300px] text-center text-[13.5px] leading-5 text-ink-mute">
                Surf it for a breath, name the urge, then return to the rep.
              </AppText>
            </Animated.View>
            <DemoProgressDots index={index} />
          </View>
        ) : index === 2 ? (
          <View style={{ minHeight: centeredDemoStageHeight, alignItems: 'center', justifyContent: 'center' }}>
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
              <ReturnCelebration maxHeight={shotMaxH} maxWidth={shotMaxW} onPress={onPress} />
            </View>
            <DemoProgressDots index={index} />
          </View>
        ) : (
          <MotionPressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={screen!.accessibilityLabel}
            pressScale={0.99}
          >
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

            <DemoProgressDots index={index} />
            <Text className="mt-2.5 text-center text-[11px] font-bold uppercase tracking-widest text-ink-faint">
              Tap to continue
            </Text>
          </MotionPressable>
        )}
      </Animated.View>
    </View>
  );
}

// ─── Baseline CTA (replaces AnalyticsTeaser at end of walkthrough) ─────────────

function BaselineCTA({ onPress }: { onPress: () => void }) {
  return (
    <View className="mt-1 rounded-2xl border border-ember/30 bg-ember/8 p-5">
      <View className="mb-4 h-11 w-11 items-center justify-center rounded-xl bg-ember/15">
        <Target size={22} color={EMBER} strokeWidth={1.9} />
      </View>
      <Text
        className="text-ink"
        style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 24, lineHeight: 30, marginBottom: 8 }}
      >
        {'Your Focus Baseline\nis ready.'}
      </Text>
      <AppText className="mb-5 text-sm leading-5 text-ink-mute">
        Built from your cadence, goal, and escape routes. One number you never typed — derived, not guessed.
      </AppText>
      <MotionPressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="See your Focus Baseline"
        className="flex-row items-center justify-center gap-2 rounded-xl bg-ember px-4 py-3.5"
        pressScale={0.985}
      >
        <Text className="text-[15px] font-bold text-paper">See your baseline</Text>
        <ChevronRight size={18} color={PAPER} strokeWidth={2.5} />
      </MotionPressable>
    </View>
  );
}
