import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { ArrowLeft, Check } from 'lucide-react-native';
import { Button, IconButton, Screen, TextField } from '../components';
import { EscapeRoute, RitualState, SessionFrictionAction } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { getFrictionActionsForRoute } from '../shared/constants/friction';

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
  onToggle,
}: {
  label: string;
  sub: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <MotionPressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      className={'mb-3 flex-row items-center gap-4 rounded-2xl border p-4 ' + (checked ? 'border-sage/40 bg-sage/10' : 'border-rule bg-paper-lift')}
    >
      <View className={'h-8 w-8 items-center justify-center rounded-full border-2 ' + (checked ? 'border-sage bg-sage' : 'border-rule bg-paper')}>
        {checked && <Check size={16} color="#f7f4f0" strokeWidth={3} />}
      </View>
      <View className="flex-1">
        <Text className={'text-base font-bold ' + (checked ? 'text-sage' : 'text-ink')}>{label}</Text>
        <Text className="mt-0.5 text-xs leading-4 text-ink-mute">{sub}</Text>
      </View>
    </MotionPressable>
  );
}

export function RitualView({
  onStart,
  onBack,
  isRecovery = false,
  predictedEscapeRoute,
}: {
  onStart: (ritual: RitualState, frictionActions?: SessionFrictionAction[], protectedRep?: boolean) => void;
  onBack: () => void;
  isRecovery?: boolean;
  predictedEscapeRoute?: EscapeRoute;
}) {
  const [ritual, setRitual] = useState<RitualState>({
    dndOn: false,
    distractingAppsClosed: false,
    deskCleared: false,
    threeBreaths: false,
  });
  const friction = getFrictionActionsForRoute(predictedEscapeRoute);
  const [frictionState, setFrictionState] = useState<Record<string, SessionFrictionAction>>(() =>
    Object.fromEntries(friction.map(action => [action.id, { id: action.id, completed: false }]))
  );

  const visibleRituals = isRecovery ? RESET_RITUALS : FOCUS_RITUALS;
  const routeSpecific = !isRecovery && friction.length > 0;
  const completedFriction = Object.values(frictionState).filter(action => action.completed);
  const allChecked = routeSpecific
    ? completedFriction.length > 0
    : isRecovery
      ? visibleRituals.every(item => ritual[item.key])
      : visibleRituals.some(item => ritual[item.key]);

  const toggle = (key: keyof RitualState) =>
    setRitual(prev => ({ ...prev, [key]: !prev[key] }));
  const toggleFriction = (id: string) =>
    setFrictionState(prev => ({ ...prev, [id]: { ...prev[id], completed: !prev[id]?.completed } }));
  const updateFrictionValue = (id: string, value: string) =>
    setFrictionState(prev => ({ ...prev, [id]: { ...prev[id], id, value, completed: value.trim().length > 0 || prev[id]?.completed === true } }));
  const start = (protectedRep: boolean) => {
    const savedFriction = routeSpecific ? Object.values(frictionState) : undefined;
    onStart(ritual, savedFriction, protectedRep);
  };

  return (
    <Screen>
      <View className="mb-8 flex-row items-center justify-between">
        <IconButton icon={ArrowLeft} label="Back" onPress={onBack} />
        <Text className="text-lg font-bold text-ink">{isRecovery ? 'Reset ritual' : 'Protect this rep'}</Text>
        <View className="h-10 w-10" />
      </View>

      <Text className="mb-2 text-2xl font-bold text-ink">{isRecovery ? 'Downshift first.' : 'Make escape harder.'}</Text>
      <Text className="mb-8 text-sm leading-5 text-ink-mute">
        {isRecovery
          ? 'One check before the reset starts. Keep it easy enough to actually happen.'
          : predictedEscapeRoute && predictedEscapeRoute !== 'None'
            ? `Likely escape: ${predictedEscapeRoute}. Add one small bit of friction before the clock.`
            : 'Check one thing before the clock starts. This is how you train, not just track.'}
      </Text>

      <View>
        {routeSpecific ? (
          friction.map(action => {
            const saved = frictionState[action.id] || { id: action.id, completed: false };
            return (
              <View key={action.id} className="mb-3">
                <RitualRow
                  label={action.label}
                  sub={action.description || (action.kind === 'write' ? 'Write the bridge before the urge appears.' : 'Enough friction for awareness to catch up.')}
                  checked={saved.completed}
                  onToggle={() => toggleFriction(action.id)}
                />
                {action.kind === 'write' && saved.completed && (
                  <TextField
                    value={saved.value || ''}
                    onChangeText={value => updateFrictionValue(action.id, value)}
                    placeholder="Write it here..."
                    className="-mt-1 mb-2"
                  />
                )}
              </View>
            );
          })
        ) : (
          visibleRituals.map(r => (
            <RitualRow
              key={r.key}
              label={r.label}
              sub={r.sub}
              checked={ritual[r.key]}
              onToggle={() => toggle(r.key)}
            />
          ))
        )}
      </View>

      <View className="mt-8">
        <Button disabled={!allChecked} onPress={() => start(true)}>
          {isRecovery ? 'Start Reset' : 'Start protected rep'}
        </Button>
        {!isRecovery && (
          <Button variant="ghost" onPress={() => start(false)} className="mt-2">
            Start anyway
          </Button>
        )}
        {!allChecked && (
          <Text className="mt-3 text-center text-xs text-ink-faint">
            {isRecovery ? 'Take the grounding check to begin.' : 'Protect the rep with at least one action.'}
          </Text>
        )}
      </View>
    </Screen>
  );
}
