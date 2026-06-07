import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { ArrowLeft, Flame, HeartCrack } from 'lucide-react-native';
import { AppText, Button, IconButton, Screen } from '../components';
import { ESCAPE_ROUTES } from '../shared/constants/session';
import { EscapeRoute } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';

function Pill<T extends string>({
  value,
  active,
  onPress,
}: {
  value: T;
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
      <Text className={'text-sm font-semibold ' + text}>{value}</Text>
    </MotionPressable>
  );
}

export function Onboarding({
  onComplete,
}: {
  onComplete: (goal: string, defaultRoute?: EscapeRoute) => void;
}) {
  const goals = ['Coding Sprint', 'Exam Prep', 'Writing Push', 'Language Learning', 'General Focus', 'Hard Work'];
  const goalDescriptions: Record<string, string> = {
    'Coding Sprint': 'Longer deep work blocks, fewer interruptions expected.',
    'Exam Prep': 'Shorter reps, spaced recall, lower load targets.',
    'Writing Push': 'Steady drafting reps, visible returns, softer reset pressure.',
    'Language Learning': 'Short recall reps, frequent returns, low-friction restart.',
    'General Focus': 'Balanced rep length, simple urge logging, flexible targets.',
    'Hard Work': 'Heavier reps, clearer escape routes, stronger return practice.',
  };
  const [step, setStep] = useState<'focus' | 'route'>('focus');
  const [goal, setGoal] = useState<string | null>(null);
  const [route, setRoute] = useState<EscapeRoute | null>(null);

  return (
    <Screen>
      <View className="flex-1 justify-between">
        <View>
          {step === 'route' && (
            <View className="mb-2">
              <IconButton icon={ArrowLeft} label="Back" onPress={() => setStep('focus')} />
            </View>
          )}
          <View className="mb-2 flex-row items-center gap-1.5">
            <View className={`h-1.5 flex-1 rounded-full ${step === 'focus' ? 'bg-ember' : 'bg-ember/40'}`} />
            <View className={`h-1.5 flex-1 rounded-full ${step === 'route' ? 'bg-ember' : 'bg-rule'}`} />
          </View>
          <Text className="mb-6 text-[11px] font-bold uppercase tracking-widest text-ink-faint">
            Step {step === 'focus' ? '1' : '2'} of 2
          </Text>

          {step === 'focus' && (
            <View>
              <View className="mb-8 rounded-2xl border border-ember/30 bg-ember/10 p-4">
                <View className="mb-5 h-12 w-12 items-center justify-center rounded-full border-2 border-ember/40 bg-paper">
                  <Flame size={25} color="#c75a2c" />
                </View>
                <Text
                  className="text-4xl font-bold text-ink"
                  style={{ lineHeight: 44, paddingBottom: 4 }}
                  numberOfLines={2}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                >
                  Train focus like reps.
                </Text>
                <AppText className="mt-3 text-base leading-6 text-ink-mute">
                  Tempo keeps the next work block small, honest, and easy to log.
                </AppText>
              </View>

              <Text className="mb-3 text-lg font-bold text-ink">What should Tempo optimize around?</Text>
              <View className="mb-4 flex-row flex-wrap gap-3">
                {goals.map(item => <Pill key={item} value={item} active={goal === item} onPress={setGoal} />)}
              </View>
              <AppText className="text-sm leading-5 text-ink-mute">
                {goal ? goalDescriptions[goal] : 'Choose one so the first reps match your load.'}
              </AppText>
            </View>
          )}

          {step === 'route' && (
            <View>
              <View className="mb-8 rounded-2xl border border-rust/30 bg-rust/10 p-5">
                <View className="mb-5 h-20 w-20 items-center justify-center rounded-full border-2 border-rust/40 bg-paper">
                  <HeartCrack size={36} color="#b04a2a" />
                </View>
                <Text className="text-3xl font-bold text-ink" style={{ lineHeight: 38, paddingBottom: 3 }}>
                  What pulls you out?
                </Text>
                <AppText className="mt-3 text-base leading-6 text-ink-mute">
                  Naming the escape early makes it weaker when it shows up. We'll pre-fill the urge sheet with this.
                </AppText>
              </View>

              <Text className="mb-3 text-lg font-bold text-ink">Escape route</Text>
              <View className="mb-6 flex-row flex-wrap gap-3">
                {ESCAPE_ROUTES.filter(item => item !== 'None').map(item => (
                  <Pill key={item} value={item} active={route === item} onPress={setRoute} />
                ))}
              </View>
            </View>
          )}
        </View>

        {step === 'focus' ? (
          <Button disabled={!goal} onPress={() => setStep('route')} className={!goal ? 'opacity-40' : ''}>
            Next
          </Button>
        ) : (
          <View>
            <Button
              disabled={!route}
              onPress={() => goal && route && onComplete(goal, route)}
              className={!route ? 'opacity-40' : ''}
            >
              Start Tempo
            </Button>
            <Button variant="ghost" onPress={() => goal && onComplete(goal)} className="mt-3">
              Skip
            </Button>
          </View>
        )}
      </View>
    </Screen>
  );
}
