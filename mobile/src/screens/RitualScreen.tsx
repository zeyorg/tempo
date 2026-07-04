import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { ArrowLeft, Check } from 'lucide-react-native';
import { Button, IconButton, Screen } from '../components';
import { RitualState } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { fireHaptic } from '../shared/lib/haptics';
import { COLORS } from '../shared/lib/colors';

const FOCUS_RITUALS: { key: keyof RitualState; label: string; sub: string }[] = [
  { key: 'dndOn', label: 'Do Not Disturb on', sub: 'Silence everything except what you choose.' },
  { key: 'distractingAppsClosed', label: 'Close distracting apps', sub: 'One task open. Nothing pulling your eyes.' },
  { key: 'deskCleared', label: 'Desk cleared', sub: 'Physical space reflects mental space.' },
  { key: 'threeBreaths', label: 'Take 3 deep breaths', sub: "Reset. You're stepping up to the bar." },
];

const RESET_RITUALS: { key: keyof RitualState; label: string; sub: string }[] = [
  { key: 'threeBreaths', label: 'Take one settling breath', sub: 'Downshift first. The next rep can wait.' },
];

function RitualRow({
  label,
  sub,
  checked,
  active,
  onToggle,
}: {
  label: string;
  sub: string;
  checked: boolean;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <MotionPressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      className={
        'mb-3 flex-row items-center gap-4 rounded-2xl border p-4 ' +
        (checked ? 'border-sage/25 bg-sage/5' : active ? 'border-ember/40 bg-paper-lift' : 'border-rule bg-paper-lift/70')
      }
    >
      <View
        className={
          'h-8 w-8 items-center justify-center rounded-full border-2 ' +
          (checked ? 'border-sage/70 bg-sage/80' : active ? 'border-ember bg-paper' : 'border-rule bg-paper')
        }
      >
        {checked && <Check size={16} color={COLORS.paper} strokeWidth={3} />}
      </View>
      <View className="flex-1">
        <Text className={'text-base ' + (checked ? 'font-semibold text-ink-mute' : active ? 'font-bold text-ink' : 'font-semibold text-ink')}>
          {label}
        </Text>
        <Text className={'mt-0.5 text-xs leading-4 ' + (checked ? 'text-ink-faint' : 'text-ink-mute')}>{sub}</Text>
      </View>
    </MotionPressable>
  );
}

export function RitualView({
  onStart,
  onBack,
  isRecovery = false,
  countableRepCount = 0,
}: {
  onStart: (ritual: RitualState) => void;
  onBack: () => void;
  isRecovery?: boolean;
  countableRepCount?: number;
}) {
  const [ritual, setRitual] = useState<RitualState>({
    dndOn: false,
    distractingAppsClosed: false,
    deskCleared: false,
    threeBreaths: false,
  });
  const visibleRituals = isRecovery ? RESET_RITUALS : FOCUS_RITUALS;
  const allChecked = visibleRituals.every(item => ritual[item.key]);
  const firstIncompleteKey = visibleRituals.find(item => !ritual[item.key])?.key;
  const canSkipRitual = !isRecovery && countableRepCount >= 30;

  const toggle = (key: keyof RitualState) => {
    const next = { ...ritual, [key]: !ritual[key] };
    const isUnlocking = !ritual[key] && visibleRituals.every(item => next[item.key]);

    fireHaptic('start');
    if (isUnlocking) fireHaptic('complete');

    setRitual(next);
  };

  const skipRitual = () => {
    onStart({
      dndOn: true,
      distractingAppsClosed: true,
      deskCleared: true,
      threeBreaths: true,
    });
  };

  return (
    <Screen>
      <View className="mb-8 flex-row items-center justify-between">
        <IconButton icon={ArrowLeft} label="Back" onPress={onBack} />
        <Text className="text-lg font-bold text-ink">{isRecovery ? 'Reset ritual' : 'Pre-rep ritual'}</Text>
        <View className="h-10 w-10" />
      </View>

      <Text className="mb-2 text-2xl font-bold text-ink">{isRecovery ? 'Downshift first.' : 'Set the stage.'}</Text>
      <Text className="mb-8 text-sm leading-5 text-ink-mute">
        {isRecovery
          ? 'One check before the reset starts. Keep it easy enough to actually happen.'
          : 'Check each one before the clock starts. This is how you train, not just track.'}
      </Text>

      <View>
        {visibleRituals.map(r => (
          <RitualRow
            key={r.key}
            label={r.label}
            sub={r.sub}
            checked={ritual[r.key]}
            active={firstIncompleteKey === r.key}
            onToggle={() => toggle(r.key)}
          />
        ))}
      </View>

      {canSkipRitual && (
        <View className="mt-2 items-center">
          <Button variant="ghost" onPress={skipRitual} className="min-h-0 py-2">
            Skip ritual
          </Button>
          <Text className="mt-1 text-center text-xs leading-4 text-ink-faint">
            You've built the habit. Skip when you don't need the reminder.
          </Text>
        </View>
      )}

      <View className="mt-8">
        <Button disabled={!allChecked} onPress={() => onStart(ritual)}>
          {isRecovery ? 'Start Reset' : 'Start Rep'}
        </Button>
        {allChecked ? (
          <Text className="mt-3 text-center text-xs font-semibold text-sage">The stage is set.</Text>
        ) : (
          <Text className="mt-3 text-center text-xs text-ink-faint">
            {isRecovery ? 'Take the grounding check to begin.' : 'Check all four to begin.'}
          </Text>
        )}
      </View>
    </Screen>
  );
}
