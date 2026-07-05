import React, { useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { ArrowLeft, Minus, Plus } from 'lucide-react-native';
import { AppText, Button, Card, IconButton, Screen, StatLabel } from '../components';
import { MotionPressable } from '../shared/components/MotionPressable';
import { SessionMode, UserState } from '../shared/types';
import { DevOutcome, SeedRepOpts } from '../shared/lib/devTools';
import { getStaminaTracking, STAMINA_LEVELS } from '../shared/lib/stamina';
import { getTodaySummary } from '../shared/lib/todaySummary';
import { getDailyCapacityRemaining } from '../shared/lib/load';
import { COLORS } from '../shared/lib/colors';

// Alert.alert buttons are unreliable on RN-web; fall back to window.confirm there so
// dev confirmations work in the web preview too.
function confirmThen(title: string, message: string, confirmLabel: string, action: () => void, destructive = false) {
  if (Platform.OS === 'web') {
    const ok = typeof window !== 'undefined' && window.confirm ? window.confirm(`${title}\n\n${message}`) : true;
    if (ok) action();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: action },
  ]);
}

const OUTCOMES: DevOutcome[] = ['clean', 'returned', 'escaped'];
const OUTCOME_LABEL: Record<DevOutcome, string> = { clean: 'Clean', returned: 'Returned', escaped: 'Escaped' };
const MODES: SessionMode[] = ['Light', 'Moderate', 'Intense'];

function Stepper({
  label,
  value,
  suffix,
  onChange,
  min,
  max,
  step = 1,
}: {
  label: string;
  value: number;
  suffix?: string;
  onChange: (next: number) => void;
  min: number;
  max: number;
  step?: number;
}) {
  const atMin = value <= min;
  const atMax = value >= max;
  return (
    <View className="mb-4">
      <StatLabel>{label}</StatLabel>
      <View className="flex-row items-center gap-3">
        <MotionPressable
          onPress={() => onChange(Math.max(min, value - step))}
          disabled={atMin}
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label}`}
          className={'h-11 w-11 items-center justify-center rounded-lg border border-rule bg-paper-lift ' + (atMin ? 'opacity-40' : '')}
        >
          <Minus size={16} color={COLORS.ink} />
        </MotionPressable>
        <View className="min-w-[88px] flex-1 items-center justify-center rounded-lg border border-rule bg-paper py-3">
          <Text className="text-lg font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
            {value}{suffix ? ` ${suffix}` : ''}
          </Text>
        </View>
        <MotionPressable
          onPress={() => onChange(Math.min(max, value + step))}
          disabled={atMax}
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label}`}
          className={'h-11 w-11 items-center justify-center rounded-lg border border-rule bg-paper-lift ' + (atMax ? 'opacity-40' : '')}
        >
          <Plus size={16} color={COLORS.ink} />
        </MotionPressable>
      </View>
    </View>
  );
}

function Segment<T extends string>({
  label,
  options,
  value,
  onChange,
  toLabel,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
  toLabel?: (option: T) => string;
}) {
  return (
    <View className="mb-4">
      <StatLabel>{label}</StatLabel>
      <View className="flex-row gap-2">
        {options.map(option => {
          const active = option === value;
          return (
            <MotionPressable
              key={option}
              onPress={() => onChange(option)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              className={'flex-1 items-center rounded-lg border py-3 ' + (active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')}
            >
              <Text className={'text-sm font-semibold ' + (active ? 'text-ember' : 'text-ink-mute')}>
                {toLabel ? toLabel(option) : option}
              </Text>
            </MotionPressable>
          );
        })}
      </View>
    </View>
  );
}

function ReadoutStat({ value, label }: { value: string; label: string }) {
  return (
    <View className="flex-1">
      <Text className="text-2xl font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{value}</Text>
      <Text className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{label}</Text>
    </View>
  );
}

export function DevToolsView({
  userState,
  onSeedReps,
  onSetLevel,
  onLogRep,
  onSeedThreeDay,
  onClearData,
  onResetOnboarding,
  onBack,
}: {
  userState: UserState;
  onSeedReps: (opts: SeedRepOpts) => void;
  onSetLevel: (level: number) => void;
  onLogRep: (opts: Omit<SeedRepOpts, 'count'>) => void;
  onSeedThreeDay: () => void;
  onClearData: () => void;
  onResetOnboarding: () => void;
  onBack: () => void;
}) {
  const stamina = getStaminaTracking(userState.sessions);
  const today = getTodaySummary(userState.sessions);
  const tankRemaining = Math.round(getDailyCapacityRemaining(userState.sessions));

  // Shared rep-builder form, drives both "Add N reps" and "Log 1 now".
  const [count, setCount] = useState(2);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [outcome, setOutcome] = useState<DevOutcome>('clean');
  const [urges, setUrges] = useState(0);
  const [mode, setMode] = useState<SessionMode>('Moderate');
  const [depth, setDepth] = useState<'Deep' | 'Shallow'>('Deep');
  const [targetLevel, setTargetLevel] = useState(stamina.level);

  const repOpts = (): Omit<SeedRepOpts, 'count'> => ({ durationMinutes, outcome, urges, mode, depth });

  const applyLevel = () => {
    confirmThen(
      `Set level to ${targetLevel}?`,
      'This rebuilds your rep history with clean reps to land exactly on that level. Existing reps are replaced. Preferences stay.',
      `Set level ${targetLevel}`,
      () => onSetLevel(targetLevel),
    );
  };

  return (
    <View className="flex-1">
      <Screen>
        <View className="mb-4">
          <IconButton icon={ArrowLeft} label="Back to dashboard" onPress={onBack} />
        </View>
        <View className="mb-5">
          <Text className="text-3xl font-semibold text-ink">Dev tools</Text>
          <AppText className="text-ink-mute">Shape app state to watch how the product reacts.</AppText>
        </View>

        {/* Live state readout */}
        <StatLabel>Current state</StatLabel>
        <Card className="mb-6">
          <View className="flex-row">
            <ReadoutStat value={`L${stamina.level}`} label={stamina.isMaxLvl ? 'Max level' : `${stamina.completionsHit}/${stamina.completionsRequired} pips`} />
            <ReadoutStat value={`${today.focusCount}`} label="Reps today" />
            <ReadoutStat value={`${tankRemaining}%`} label="Tank left" />
          </View>
          <Text className="mt-3 text-xs text-ink-mute">
            Today: {today.completed} clean · {today.returned} returned · {today.failed} escaped · target {stamina.currentDurationTarget}m
          </Text>
        </Card>

        {/* Rep builder */}
        <StatLabel>Build reps</StatLabel>
        <Card className="mb-6">
          <Segment label="Outcome" options={OUTCOMES} value={outcome} onChange={setOutcome} toLabel={o => OUTCOME_LABEL[o]} />
          <Stepper label="Duration" value={durationMinutes} suffix="min" onChange={setDurationMinutes} min={1} max={180} step={5} />
          <Stepper label="Urges per rep" value={urges} onChange={setUrges} min={0} max={10} />
          <Segment label="Mode" options={MODES} value={mode} onChange={setMode} />
          <Segment label="Depth" options={['Deep', 'Shallow'] as const} value={depth} onChange={setDepth} />
          <Stepper label="How many reps" value={count} onChange={setCount} min={1} max={10} />
          <View className="flex-row gap-3">
            <Button variant="teal" onPress={() => onSeedReps({ ...repOpts(), count })} className="flex-1">
              {`Add ${count} ${outcome} rep${count === 1 ? '' : 's'}`}
            </Button>
            <Button variant="secondary" onPress={() => onLogRep(repOpts())} className="flex-1">Log 1 now</Button>
          </View>
          <Text className="mt-3 text-[11px] leading-4 text-ink-faint">
            Reps land on today. Only Deep, non-escaped reps at or above your level's target train your level.
          </Text>
        </Card>

        {/* Set level */}
        <StatLabel>Set level</StatLabel>
        <Card className="mb-6">
          <View className="mb-3 flex-row flex-wrap gap-2">
            {STAMINA_LEVELS.map(tier => {
              const active = tier.level === targetLevel;
              return (
                <MotionPressable
                  key={tier.level}
                  onPress={() => setTargetLevel(tier.level)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  className={'h-11 w-11 items-center justify-center rounded-lg border ' + (active ? 'border-ember bg-ember' : 'border-rule bg-paper-lift')}
                >
                  <Text className={'text-sm font-bold ' + (active ? 'text-paper' : 'text-ink-mute')} style={{ fontVariant: ['tabular-nums'] }}>
                    {tier.level}
                  </Text>
                </MotionPressable>
              );
            })}
          </View>
          <Text className="mb-3 text-xs text-ink-mute">
            Level {targetLevel}: {STAMINA_LEVELS[targetLevel - 1].durationTarget}m target
            {targetLevel < STAMINA_LEVELS.length ? ` · ${STAMINA_LEVELS[targetLevel - 1].completionsRequired} reps to advance` : ' · peak level'}
          </Text>
          <Button variant="primary" onPress={applyLevel}>Rebuild history at level {targetLevel}</Button>
        </Card>

        {/* Presets */}
        <StatLabel>Presets</StatLabel>
        <Card className="mb-6">
          <Button variant="secondary" onPress={onSeedThreeDay} className="mb-3">Seed sample history</Button>
          <Button
            variant="secondary"
            onPress={() => confirmThen('Reset onboarding?', 'Sends you back through the onboarding flow on next load.', 'Reset onboarding', onResetOnboarding)}
            className="mb-3"
          >
            Reset onboarding
          </Button>
          <Button
            variant="danger"
            onPress={() => confirmThen('Wipe all reps?', 'Clears every rep, urge, and challenge. Cannot be undone.', 'Wipe', onClearData, true)}
          >
            Wipe all data
          </Button>
        </Card>

        {Platform.OS === 'web' && (
          <AppText className="px-1 text-[11px] leading-5 text-ink-mute">
            Web preview shares state with the app. Alerts fall back to the browser confirm dialog.
          </AppText>
        )}
      </Screen>
    </View>
  );
}
