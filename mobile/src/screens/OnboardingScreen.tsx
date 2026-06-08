import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, Text, View } from 'react-native';
import { ArrowLeft, Flame, HeartCrack, LogOut } from 'lucide-react-native';
import { AppText, Button, IconButton, Screen } from '../components';
import { ESCAPE_ROUTES } from '../shared/constants/session';
import { EscapeRoute } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DISPLAY_FONT_BOLD } from '../shared/lib/fonts';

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

  const descFadeAnim = useRef(new Animated.Value(0)).current;

  const next = () => setStep(prev => (prev + 1) as 1 | 2 | 3 | 4 | 5 | 6);
  const back = () => setStep(prev => (prev - 1) as 1 | 2 | 3 | 4 | 5 | 6);

  useEffect(() => {
    if (goal) {
      descFadeAnim.setValue(0);
      Animated.timing(descFadeAnim, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }).start();
    }
  }, [goal, descFadeAnim]);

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
                  <Animated.View style={{ opacity: descFadeAnim }}>
                    <AppText className="text-sm leading-5 text-ink-mute">{goalDescriptions[goal]}</AppText>
                  </Animated.View>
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
            <View className="py-8">
              <Text className="text-3xl font-bold text-ink">See how it works.</Text>
              <AppText className="mt-3 text-base leading-6 text-ink-mute">
                Interactive urge/return demo will live here.
              </AppText>
            </View>
          )}

          {/* Step 6 — Paywall (TEM-107) */}
          {step === 6 && (
            <View className="py-8">
              <Text className="text-3xl font-bold text-ink">Keep Training</Text>
              <AppText className="mt-3 text-base leading-6 text-ink-mute">
                Start your 7-day free trial to unlock all features.
              </AppText>
            </View>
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
        {step === 5 && (
          <Button onPress={next}>Next</Button>
        )}
        {step === 6 && (
          <View>
            <Button onPress={() => complete('trial')}>Start 7-Day Trial</Button>
            <Button variant="ghost" onPress={() => complete('free')} className="mt-3">
              Skip
            </Button>
          </View>
        )}
      </View>
    </Screen>
  );
}
