import React, { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AlertCircle, ArrowLeft, Bell, CheckCircle2, Clock3, Flame, HeartCrack, LogOut, RotateCcw } from 'lucide-react-native';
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
    trainingFrequency: '3x' | '5x' | 'daily',
    defaultRoute?: EscapeRoute,
    paywallChoice?: 'trial' | 'free'
  ) => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [trainingFrequency, setTrainingFrequency] = useState<'3x' | '5x' | 'daily' | null>(null);
  const [escapeRoute, setEscapeRoute] = useState<EscapeRoute | null>(null);
  const [paywallChoice, setPaywallChoice] = useState<'trial' | 'free' | null>(null);
  const [conceptBeat, setConceptBeat] = useState(0);
  const [conceptComplete, setConceptComplete] = useState(false);

  const conceptBeatValue = useSharedValue<number>(0);
  const conceptReveal = useSharedValue(0);
  const conceptPulse = useSharedValue(1);

  const next = () => setStep(prev => (prev + 1) as 1 | 2 | 3 | 4 | 5);
  const back = () => setStep(prev => (prev - 1) as 1 | 2 | 3 | 4 | 5);

  useEffect(() => {
    if (step === 4) {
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

          {/* Step 2 — Pain acknowledgment + training frequency (TEM-102) */}
          {step === 2 && (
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

          {/* Step 3 — Escape route (TEM-103) */}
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
                {ESCAPE_ROUTES.filter(item => item !== 'None').map(item => (
                  <Pill key={item} value={item} active={escapeRoute === item} onPress={setEscapeRoute} />
                ))}
              </View>
            </View>
          )}

          {/* Step 4 — Concept & preview (TEM-104) */}
          {step === 4 && (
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

          {/* Step 5 — Paywall (TEM-107) */}
          {step === 5 && (
            <PaywallStep trainingFrequency={trainingFrequency} />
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
            <Button onPress={() => complete('trial')} className="py-5">Start my free week</Button>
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
      </View>
    </Screen>
  );
}

const FREQ_LABEL: Record<'3x' | '5x' | 'daily', string> = {
  '3x': '3× a week',
  '5x': '5× a week',
  'daily': 'daily',
};

function PaywallStep({
  trainingFrequency,
}: {
  trainingFrequency: '3x' | '5x' | 'daily' | null;
}) {
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'annual'>('monthly');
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
        <AppText className="mt-2 text-center text-[15px] leading-6 text-ink-mute">
          See everything Tempo tracks.
        </AppText>
      </View>

      {/* Personalized stat */}
      <View className="mt-4 flex-row items-center gap-3 rounded-xl border border-rule bg-paper-lift px-4 py-3">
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
      <View className="mt-4 gap-2.5">
        <PaywallFeature icon={RotateCcw} iconColor={SAGE} label="Return rate analytics" detail="See your focus curve improve week over week" />
        <PaywallFeature icon={Clock3} iconColor={EMBER} label="Stamina up to 9" detail="60+ minute blocks for deep work and coding" />
        <PaywallFeature icon={Bell} iconColor={CLAY} label="Scheduled reps" detail="Tempo reminds you when it's time to train" />
      </View>

      {/* Plan selector — compact radio rows */}
      <View className="mt-5 gap-2">
        <PlanRow
          label="Monthly"
          price="$6.99"
          period="/mo"
          badge="7-day free trial"
          selected={selectedPlan === 'monthly'}
          onPress={() => setSelectedPlan('monthly')}
        />
        <PlanRow
          label="Annual"
          price="$3.33"
          period="/mo"
          badge="Save 52%"
          badgeColor={SAGE}
          detail="$39.99 billed yearly"
          selected={selectedPlan === 'annual'}
          onPress={() => setSelectedPlan('annual')}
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
  badge,
  badgeColor,
  detail,
  selected,
  onPress,
}: {
  label: string;
  price: string;
  period: string;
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
      className={`flex-row items-center justify-between rounded-xl border px-4 py-3.5 ${
        selected ? 'border-ember bg-ember/5' : 'border-rule bg-paper-lift'
      }`}
      pressScale={0.985}
    >
      <View className="flex-row items-center gap-3">
        {/* Radio dot */}
        <View
          className={`h-4 w-4 items-center justify-center rounded-full border-2 ${
            selected ? 'border-ember' : 'border-rule'
          }`}
        >
          {selected && <View className="h-2 w-2 rounded-full bg-ember" />}
        </View>
        <View>
          <Text className={`text-sm font-bold ${selected ? 'text-ink' : 'text-ink-mute'}`}>{label}</Text>
          {detail ? (
            <AppText className="mt-0.5 text-xs leading-4 text-ink-faint">{detail}</AppText>
          ) : null}
        </View>
      </View>
      <View className="items-end gap-1">
        <View className="flex-row items-baseline gap-0.5">
          <Text
            className={selected ? 'text-ink' : 'text-ink-mute'}
            style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 20, lineHeight: 24, fontVariant: ['tabular-nums'] }}
          >
            {price}
          </Text>
          <Text className="text-xs text-ink-faint">{period}</Text>
        </View>
        <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: badgeColor ? `${badgeColor}22` : '#c75a2c22' }}>
          <Text
            className="text-[10px] font-bold uppercase tracking-wide"
            style={{ color: badgeColor ?? EMBER }}
          >
            {badge}
          </Text>
        </View>
      </View>
    </MotionPressable>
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
        accessibilityLabel="Preview your focus data. Tap to continue."
        className="h-32 min-h-[44px] overflow-hidden rounded-2xl border border-rule bg-paper-lift p-3"
        pressScale={0.985}
      >
        <View style={{ opacity: 0.45 }}>
          <FakeHeroSummary />
        </View>
        <View
          className="absolute inset-0 items-center justify-center px-6"
          style={{ backgroundColor: 'rgba(247,244,240,0.62)' }}
        >
          <Text className="text-center text-base font-bold text-ink">
            This will be your data.
          </Text>
          <Text className="mt-1.5 text-center text-sm font-bold text-ember">
            See it in full →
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
