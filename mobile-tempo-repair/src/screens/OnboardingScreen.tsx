import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { ArrowLeft, Flame, Route as RouteIcon, ShieldCheck, Target } from 'lucide-react-native';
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
  const [step, setStep] = useState<'focus' | 'route'>('focus');
  const [goal, setGoal] = useState(goals[0]);
  const [route, setRoute] = useState<EscapeRoute>('Phone');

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
              <View className="mb-8 rounded-2xl border border-ember/30 bg-ember/10 p-5">
                <View className="mb-5 h-20 w-20 items-center justify-center rounded-full border-2 border-ember/40 bg-paper">
                  <Flame size={38} color="#c75a2c" />
                </View>
                <Text
                  className="text-4xl font-bold text-ink"
                  style={{ lineHeight: 44, paddingBottom: 4 }}
                  numberOfLines={2}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                >
                  Train the moment you want to escape.
                </Text>
                <AppText className="mt-3 text-base leading-6 text-ink-mute">
                  Start one honest rep, catch the urge, delay, return. The comeback is the rep.
                </AppText>
                <View className="mt-5 flex-row gap-3">
                  <View className="flex-1 rounded-lg border border-rule bg-paper p-3">
                    <Target size={17} color="#5c8567" />
                    <Text className="mt-2 text-xs font-semibold text-ink-mute">Clear target</Text>
                  </View>
                  <View className="flex-1 rounded-lg border border-rule bg-paper p-3">
                    <ShieldCheck size={17} color="#5c8567" />
                    <Text className="mt-2 text-xs font-semibold text-ink-mute">Urge returns</Text>
                  </View>
                </View>
              </View>

              <Text className="mb-3 text-lg font-bold text-ink">What kind of first rep are you starting?</Text>
              <View className="mb-4 flex-row flex-wrap gap-3">
                {goals.map(item => <Pill key={item} value={item} active={goal === item} onPress={setGoal} />)}
              </View>
            </View>
          )}

          {step === 'route' && (
            <View>
              <View className="mb-8 rounded-2xl border border-rust/30 bg-rust/10 p-5">
                <View className="mb-5 h-20 w-20 items-center justify-center rounded-full border-2 border-rust/40 bg-paper">
                  <RouteIcon size={36} color="#b04a2a" />
                </View>
                <Text className="text-3xl font-bold text-ink" style={{ lineHeight: 38, paddingBottom: 3 }}>
                  What pulls you out?
                </Text>
                <AppText className="mt-3 text-base leading-6 text-ink-mute">
                  Naming the escape early makes it weaker when it shows up. We’ll pre-fill the urge sheet with this.
                </AppText>
              </View>

              <Text className="mb-3 text-lg font-bold text-ink">Your usual escape route</Text>
              <View className="mb-6 flex-row flex-wrap gap-3">
                {ESCAPE_ROUTES.filter(item => item !== 'None').map(item => (
                  <Pill key={item} value={item} active={route === item} onPress={setRoute} />
                ))}
              </View>
            </View>
          )}
        </View>

        {step === 'focus' ? (
          <Button onPress={() => setStep('route')}>Next</Button>
        ) : (
          <View className="flex-row gap-3">
            <Button variant="secondary" onPress={() => onComplete(goal)} className="flex-1">
              Skip
            </Button>
            <Button onPress={() => onComplete(goal, route)} className="flex-1">
              Start first 10m rep
            </Button>
          </View>
        )}
      </View>
    </Screen>
  );
}
