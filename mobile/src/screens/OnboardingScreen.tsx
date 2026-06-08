import React, { useEffect, useRef, useState } from 'react';
import { Animated as RNAnimated, Image, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AlertCircle, ArrowLeft, CheckCircle2, Clock3, Flame, HeartCrack, Lock, LogOut, RotateCcw } from 'lucide-react-native';
import { AppText, Button, IconButton, Screen } from '../components';
import { ESCAPE_ROUTES } from '../shared/constants/session';
import { EscapeRoute } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DISPLAY_FONT_BOLD } from '../shared/lib/fonts';

const EMBER = '#a33028';
const RUST = '#c2380a';
const SAGE = '#5c8567';
const CLAY = '#a37a4f';
const PAPER_OVERLAY = 'rgba(247,244,240,0.82)';

type ConceptBeat = {
  label: string;
  detail: string;
  color: string;
  tintClass: string;
  Icon: typeof Clock3;
  accessibilityLabel: string;
};

const CONCEPT_BEATS: ConceptBeat[] = [
  {
    label: 'Rep starts.',
    detail: 'The clock begins, but the practice is attention.',
    color: EMBER,
    tintClass: 'border-ember/30 bg-ember/10',
    Icon: Clock3,
    accessibilityLabel: 'Rep starts. Tap for the next onboarding demo beat.',
  },
  {
    label: 'Something pulls you.',
    detail: 'A tab, a thought, the phone. Tempo calls it an urge.',
    color: RUST,
    tintClass: 'border-rust/30 bg-rust/10',
    Icon: AlertCircle,
    accessibilityLabel: 'Something pulls you. Tap for the return beat.',
  },
  {
    label: 'You return.',
    detail: 'You notice the pull and come back to the rep.',
    color: SAGE,
    tintClass: 'border-sage/30 bg-sage/10',
    Icon: CheckCircle2,
    accessibilityLabel: 'You return. Tap to reveal your focus data preview.',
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

export function Onboarding({
  onComplete,
}: {
  onComplete: (
    goal: string,
    trainingFrequency: '3x' | '5x' | 'daily',
    defaultRoute?: EscapeRoute,
    paywallChoice?: 'trial' | 'free'
  ) => void;
}) {
  const goals = ['Coding Sprint', 'Exam Prep', 'Writing Push', 'Language Learning', 'General Focus', 'Hard Work'];
  const goalDescriptions: Record<string, string> = {
    'Coding Sprint': 'Longer deep blocks, fewer interruptions expected.',
    'Exam Prep': 'Shorter reps, spaced recall, lower load targets.',
    'Writing Push': 'Steady drafting reps, visible returns, softer reset pressure.',
    'Language Learning': 'Short recall reps, frequent returns, low-friction restart.',
    'General Focus': 'Balanced rep length, simple urge logging, flexible targets.',
    'Hard Work': 'Heavier reps, clearer escape routes, stronger return practice.',
  };

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [goal, setGoal] = useState<string | null>(null);
  const [trainingFrequency, setTrainingFrequency] = useState<'3x' | '5x' | 'daily' | null>(null);
  const [escapeRoute, setEscapeRoute] = useState<EscapeRoute | null>(null);
  const [paywallChoice, setPaywallChoice] = useState<'trial' | 'free' | null>(null);
  const [conceptBeat, setConceptBeat] = useState(0);
  const [conceptComplete, setConceptComplete] = useState(false);

  const descFadeAnim = useRef(new RNAnimated.Value(0)).current;
  const conceptBeatValue = useSharedValue<number>(0);
  const conceptReveal = useSharedValue(0);
  const conceptPulse = useSharedValue(1);

  const next = () => setStep(prev => (prev + 1) as 1 | 2 | 3 | 4 | 5 | 6);
  const back = () => setStep(prev => (prev - 1) as 1 | 2 | 3 | 4 | 5 | 6);

  useEffect(() => {
    if (goal) {
      descFadeAnim.setValue(0);
      RNAnimated.timing(descFadeAnim, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }).start();
    }
  }, [goal, descFadeAnim]);

  useEffect(() => {
    if (step === 5) {
      setConceptBeat(0);
      setConceptComplete(false);
      conceptBeatValue.value = 0;
      conceptReveal.value = 0;
    }
  }, [conceptBeatValue, conceptReveal, step]);

  useEffect(() => {
    conceptPulse.value = withTiming(1.04, {
      duration: 180,
      easing: Easing.out(Easing.cubic),
    }, () => {
      conceptPulse.value = withTiming(1, {
        duration: 220,
        easing: Easing.out(Easing.cubic),
      });
    });
  }, [conceptBeat, conceptPulse]);

  const conceptStageStyle = useAnimatedStyle(() => ({
    opacity: 0.72 + conceptBeatValue.value * 0.14,
    transform: [
      { translateY: (2 - conceptBeatValue.value) * 1.5 },
      { scale: conceptPulse.value },
    ],
  }));

  const analyticsPreviewStyle = useAnimatedStyle(() => ({
    opacity: conceptReveal.value,
    transform: [{ translateY: (1 - conceptReveal.value) * 10 }],
  }));

  const handleConceptPress = () => {
    if (conceptComplete) return;

    if (conceptBeat < CONCEPT_BEATS.length - 1) {
      const nextBeat = conceptBeat + 1;
      setConceptBeat(nextBeat);
      conceptBeatValue.value = withTiming(nextBeat, {
        duration: 240,
        easing: Easing.out(Easing.cubic),
      });
      return;
    }

    setConceptComplete(true);
    conceptReveal.value = withTiming(1, {
      duration: 260,
      easing: Easing.out(Easing.cubic),
    });
  };

  const complete = (choice: 'trial' | 'free') => {
    setPaywallChoice(choice);
    onComplete(
      goal ?? 'General Focus',
      trainingFrequency ?? '3x',
      escapeRoute ?? undefined,
      choice,
    );
  };

  return (
    <Screen scroll={false}>
      <View className="flex-1 justify-between">
        <View>
          {step > 1 && (
            <View className="mb-2">
              <IconButton icon={ArrowLeft} label="Back" onPress={back} />
            </View>
          )}

          {/* Progress bar + step counter — hidden on step 1 (hook screen) */}
          {step > 1 && (
            <>
              <View className="mb-2 flex-row items-center gap-1.5">
                {([1, 2, 3, 4, 5, 6] as const).map(s => (
                  <View
                    key={s}
                    className={`h-1.5 flex-1 rounded-full ${s < step ? 'bg-ember/40' : s === step ? 'bg-ember' : 'bg-rule'}`}
                  />
                ))}
              </View>
              <Text className="mb-8 text-[11px] font-bold uppercase tracking-widest text-ink-faint">
                Step {step} of 6
              </Text>
            </>
          )}

          {/* Step 1 — Hook (TEM-100) */}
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

          {/* Step 2 — Goal picker (TEM-101) */}
          {step === 2 && (
            <View>
              <View className="mb-7 rounded-2xl border border-ember/30 bg-ember/10 p-5">
                <View className="mb-5 h-12 w-12 items-center justify-center rounded-full border-2 border-ember/40 bg-paper">
                  <Flame size={22} color="#c75a2c" />
                </View>
                <Text
                  className="text-ink"
                  style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 26, lineHeight: 32, paddingBottom: 2 }}
                >
                  Train focus like reps.
                </Text>
                <AppText className="mt-3 text-sm leading-6 text-ink-mute">
                  Tempo keeps the next work block small, honest, and easy to log.
                </AppText>
              </View>
              <Text className="mb-4 text-lg font-bold text-ink">What are you training for?</Text>
              <View className="mb-4 flex-row flex-wrap gap-2.5">
                {goals.map(item => (
                  <Pill key={item} value={item} active={goal === item} onPress={setGoal} />
                ))}
              </View>
              <View style={{ minHeight: 36 }}>
                {goal ? (
                  <RNAnimated.View style={{ opacity: descFadeAnim }}>
                    <AppText className="text-sm leading-5 text-ink-mute">{goalDescriptions[goal]}</AppText>
                  </RNAnimated.View>
                ) : (
                  <AppText className="text-sm leading-5 text-ink-faint">Select your focus area</AppText>
                )}
              </View>
            </View>
          )}

          {/* Step 3 — Pain acknowledgment + training frequency (TEM-102) */}
          {step === 3 && (
            <View className="pt-4">
              {/* Empathy beat */}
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

              {/* Divider */}
              <View className="mb-8 h-px bg-rule" />

              {/* Training frequency */}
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

          {/* Step 4 — Escape route (TEM-103) */}
          {step === 4 && (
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
                {ESCAPE_ROUTES.filter(item => item !== 'None').map(item => (
                  <Pill key={item} value={item} active={escapeRoute === item} onPress={setEscapeRoute} />
                ))}
              </View>
            </View>
          )}

          {/* Step 5 — Concept & preview (TEM-104) */}
          {step === 5 && (
            <View className="pb-4">
              <ConceptDemo
                beat={conceptBeat}
                complete={conceptComplete}
                stageStyle={conceptStageStyle}
                onPress={handleConceptPress}
              />
              {conceptComplete && (
                <Text
                  className="mt-4 text-center text-ink"
                  style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 23, lineHeight: 28 }}
                >
                  The return is the rep. That's Tempo.
                </Text>
              )}
              <Animated.View style={analyticsPreviewStyle} pointerEvents={conceptComplete ? 'auto' : 'none'}>
                <AnalyticsTeaser onPress={next} />
              </Animated.View>
            </View>
          )}

          {/* Step 6 — Paywall (TEM-107) */}
          {step === 6 && (
            <PaywallStep />
          )}
        </View>

        {/* CTAs per step */}
        {step === 1 && (
          <Button onPress={next}>Let's go →</Button>
        )}
        {step === 2 && (
          <Button disabled={!goal} onPress={next} className={!goal ? 'opacity-40' : ''}>
            Next
          </Button>
        )}
        {step === 3 && (
          <Button disabled={!trainingFrequency} onPress={next} className={!trainingFrequency ? 'opacity-40' : ''}>
            Next
          </Button>
        )}
        {step === 4 && (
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
        {step === 6 && (
          <View>
            <Button onPress={() => complete('trial')}>Start Free Trial</Button>
            <Button variant="ghost" onPress={() => complete('free')} className="mt-3">
              Continue with limited access
            </Button>
            <Text className="mt-2 text-center text-[11px] leading-4 text-ink-faint">
              Unlimited reps · No analytics · Stamina up to 25 min
            </Text>
          </View>
        )}
      </View>
    </Screen>
  );
}

function PaywallStep() {
  return (
    <View className="pb-2 pt-1">
      <View className="items-center">
        <Text
          className="text-center text-ink"
          style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 34, lineHeight: 40, paddingBottom: 2 }}
        >
          Keep training.
        </Text>
        <AppText className="mt-2 text-center text-[15px] leading-6 text-ink-mute">
          Unlock everything Tempo tracks.
        </AppText>
      </View>

      <AppText className="mx-2 mt-5 text-center text-[13px] leading-5 text-ink-mute">
        Trainers on Tempo log an average return rate of 78% by week 2.
      </AppText>

      <View className="mt-4 rounded-2xl border-2 border-ember bg-paper-lift p-4">
        <View className="mb-2 flex-row items-center justify-between gap-3">
          <Text className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">
            Monthly
          </Text>
          <View className="rounded-full bg-ember px-3 py-1">
            <Text className="text-[10px] font-bold uppercase tracking-wide text-paper">
              Recommended
            </Text>
          </View>
        </View>
        <Text className="mb-3 text-sm font-bold text-ink">
          7-day free trial — cancel anytime
        </Text>
        <View className="flex-row items-end">
          <Text
            className="text-ink"
            style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 34, lineHeight: 38, fontVariant: ['tabular-nums'] }}
          >
            $6.99
          </Text>
          <Text className="mb-1.5 ml-1 text-sm font-bold text-ink-mute">
            / month
          </Text>
        </View>
        <AppText className="mt-1 text-xs leading-4 text-ink-faint">
          Start monthly. Upgrade when Tempo earns the habit.
        </AppText>
      </View>

      <View className="mt-2 flex-row items-center justify-between rounded-xl border border-rule bg-paper-lift px-4 py-3">
        <View>
          <View className="flex-row items-center gap-2">
            <Text className="text-sm font-bold text-ink">Annual</Text>
            <View className="rounded-full bg-sage/15 px-2 py-0.5">
              <Text className="text-[10px] font-bold uppercase tracking-wide text-sage">
                Save 52%
              </Text>
            </View>
          </View>
          <Text className="mt-0.5 text-xs text-ink-faint">Works out to $3.33 / month</Text>
        </View>
        <Text className="text-sm font-bold text-ink-mute">$39.99 / year</Text>
      </View>

      <View className="mt-4 gap-2.5">
        <PaywallFeature text="Full analytics — track your return rate and focus trends" />
        <PaywallFeature text="Stamina 5–9 — longer blocks for deep work and coding sprints" />
        <PaywallFeature text="Scheduled reps — Tempo reminds you when to train" />
      </View>
    </View>
  );
}

function PaywallFeature({ text }: { text: string }) {
  return (
    <View className="flex-row gap-2.5">
      <View className="mt-0.5 h-5 w-5 items-center justify-center rounded-full bg-sage/15">
        <CheckCircle2 size={14} color={SAGE} strokeWidth={2.2} />
      </View>
      <AppText className="flex-1 text-[13px] leading-5 text-ink-mute">
        {text}
      </AppText>
    </View>
  );
}

function ConceptDemo({
  beat,
  complete,
  stageStyle,
  onPress,
}: {
  beat: number;
  complete: boolean;
  stageStyle: React.ComponentProps<typeof Animated.View>['style'];
  onPress: () => void;
}) {
  const activeBeat = CONCEPT_BEATS[beat];
  const ActiveIcon = activeBeat.Icon;

  return (
    <View>
      <Text
        className="text-ink"
        style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 30, lineHeight: 36, paddingBottom: 2 }}
      >
        Try the loop once.
      </Text>
      <AppText className="mt-1.5 text-sm leading-5 text-ink-mute">
        Tap through the moment Tempo is built to train.
      </AppText>

      <MotionPressable
        onPress={onPress}
        disabled={complete}
        accessibilityRole="button"
        accessibilityLabel={activeBeat.accessibilityLabel}
        accessibilityState={{ disabled: complete }}
        className={`${complete ? 'mt-4 p-4' : 'mt-6 p-5'} rounded-2xl border ${activeBeat.tintClass}`}
        pressScale={0.985}
      >
        <Animated.View style={stageStyle}>
          <View className={`${complete ? 'mb-3' : 'mb-5'} flex-row items-center justify-between`}>
            <View className="flex-row gap-2">
              {CONCEPT_BEATS.map((item, index) => (
                <View
                  key={item.label}
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: index <= beat ? item.color : '#ddd4c4' }}
                />
              ))}
            </View>
            <Text className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">
              Tap {complete ? 'done' : `${Math.min(beat + 1, 3)}/3`}
            </Text>
          </View>

          <View className="items-center">
            <View
              className={`${complete ? 'h-20 w-20' : 'h-28 w-28'} items-center justify-center rounded-full border`}
              style={{ borderColor: activeBeat.color, backgroundColor: '#fdf8f0' }}
            >
              <View
                className={`${complete ? 'h-14 w-14' : 'h-20 w-20'} items-center justify-center rounded-full`}
                style={{ backgroundColor: `${activeBeat.color}1f` }}
              >
                <ActiveIcon size={complete ? 26 : 34} color={activeBeat.color} strokeWidth={1.9} />
              </View>
            </View>

            {beat === 1 && (
              <View className="absolute right-12 top-14 h-5 w-5 rounded-full border-2 border-paper-lift bg-rust" />
            )}
            {beat === 2 && (
              <View className={`absolute ${complete ? 'right-20 top-12' : 'right-10 top-12'} rounded-full border border-sage/40 bg-paper-lift px-2.5 py-1`}>
                <Text className="text-[11px] font-bold text-sage">Returned</Text>
              </View>
            )}

            <Text className={`${complete ? 'mt-3 text-xl' : 'mt-5 text-2xl'} text-center font-bold text-ink`}>{activeBeat.label}</Text>
            <AppText className={`${complete ? 'mt-1' : 'mt-2'} text-center text-sm leading-5 text-ink-mute`}>
              {activeBeat.detail}
            </AppText>
          </View>
        </Animated.View>
      </MotionPressable>
    </View>
  );
}

function AnalyticsTeaser({ onPress }: { onPress: () => void }) {
  return (
    <View className="mt-4">
      <MotionPressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Your focus data preview is locked. Start free trial."
        className="h-32 min-h-[44px] overflow-hidden rounded-2xl border border-rule bg-paper-lift p-3"
        pressScale={0.985}
      >
        <View style={{ opacity: 0.15 }}>
          <FakeHeroSummary />
        </View>
        <View
          className="absolute inset-0 items-center justify-center px-6"
          style={{ backgroundColor: PAPER_OVERLAY }}
        >
          <View className="mb-2 h-9 w-9 items-center justify-center rounded-full border border-rule bg-paper-lift">
            <Lock size={18} color={EMBER} strokeWidth={1.9} />
          </View>
          <Text className="text-center text-base font-bold text-ink">
            Your focus data, waiting for you.
          </Text>
          <Text className="mt-2 text-center text-sm font-bold text-ember">
            Start free trial →
          </Text>
        </View>
      </MotionPressable>
      <AppText className="mt-2 text-center text-xs leading-4 text-ink-mute">
        Trainers complete an average of 4 reps in their first week.
      </AppText>
    </View>
  );
}

function FakeHeroSummary() {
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
          87%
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
