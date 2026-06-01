import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { ArrowLeft, Footprints, Flower2, Leaf, Moon, StretchVertical, type LucideIcon } from 'lucide-react-native';
import { AppText, Button, Card, IconButton, Screen, StatLabel } from '../components';
import { RECOVERY_TYPES } from '../shared/constants/session';
import { formatDuration } from '../shared/lib/format';
import { SessionMode, SessionType, UserState } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DISPLAY_FONT_BOLD } from '../shared/lib/fonts';

const RECOVERY_ICONS: Record<string, LucideIcon> = {
  Walk: Footprints,
  Meditation: Flower2,
  Stretch: StretchVertical,
  NSDR: Moon,
};

function TypePill({ value, active, onPress }: { value: SessionType; active: boolean; onPress: (value: SessionType) => void }) {
  const Icon = RECOVERY_ICONS[value];
  const box = active ? 'border-sage bg-sage/15' : 'border-rule bg-paper-lift';
  const text = active ? 'text-sage' : 'text-ink-mute';
  const color = active ? '#5c8567' : '#867f78';
  return (
    <MotionPressable
      onPress={() => onPress(value)}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      className={'min-h-11 flex-row items-center gap-2 rounded-lg border px-3 py-2 ' + box}
      pressScale={0.985}
    >
      {Icon && <Icon size={15} color={color} />}
      <Text className={'text-sm font-semibold ' + text}>{value}</Text>
    </MotionPressable>
  );
}

export function RecoveryView({
  userState,
  onStart,
  onBack,
}: {
  userState: UserState;
  onStart: (
    goal: string,
    type: SessionType,
    mode: SessionMode,
    depth: 'Deep' | 'Shallow',
    targetDurationMinutes: number,
    isManual?: boolean,
    manualDurationMins?: number,
  ) => void;
  onBack: () => void;
}) {
  const [type, setType] = useState<SessionType>('Walk');
  const [duration, setDuration] = useState(15);
  const [showHistory, setShowHistory] = useState(false);
  const recent = userState.sessions.filter(s => s.mode === 'Recovery').slice(-5).reverse();
  const goal =
    type === 'Walk'
      ? 'Take a quiet walk and let attention reset'
      : type === 'NSDR'
        ? 'Do NSDR and downshift attention'
        : type === 'Meditation'
          ? 'Sit quietly and return to breath'
          : 'Release tension and clear the body';

  return (
    <Screen>
      <View className="mb-5 flex-row items-center">
        <IconButton icon={ArrowLeft} label="Back" onPress={onBack} />
      </View>

      <View className="mb-6 rounded-lg border border-sage/25 bg-sage/10 p-5">
        <View className="mb-3 flex-row items-center gap-2">
          <Leaf size={17} color="#5c8567" />
          <Text className="text-sm font-semibold text-sage">Reset</Text>
        </View>
        <Text
          className="text-2xl text-ink"
          style={{ fontFamily: DISPLAY_FONT_BOLD, lineHeight: 30, paddingBottom: 2 }}
        >
          Reset before the next rep.
        </Text>
        <AppText className="max-w-[310px] text-sm leading-5 text-ink-mute">
          You are not quitting. You are lowering pressure so the next rep can happen.
        </AppText>
      </View>

      <StatLabel>Type</StatLabel>
      <View className="mb-5 flex-row flex-wrap gap-2">
        {RECOVERY_TYPES.map(item => (
          <TypePill key={item} value={item} active={type === item} onPress={setType} />
        ))}
      </View>

      <StatLabel>Duration</StatLabel>
      <AppText className="mb-3 text-xs leading-5 text-ink-mute">
        Pick the shortest reset that will actually happen.
      </AppText>
      <View className="mb-5 flex-row gap-2">
        {[5, 15, 30].map(item => (
          <MotionPressable
            key={item}
            onPress={() => setDuration(item)}
            accessibilityRole="button"
            accessibilityState={{ selected: duration === item }}
            className={'min-h-12 min-w-[72px] items-center justify-center rounded-lg border px-4 py-3 ' + (duration === item ? 'border-sage bg-sage' : 'border-rule bg-paper-lift')}
            pressScale={0.985}
          >
            <Text
              className={duration === item ? 'text-lg text-paper' : 'text-base font-semibold text-ink-mute'}
              style={{ fontFamily: duration === item ? DISPLAY_FONT_BOLD : undefined, fontVariant: ['tabular-nums'] }}
            >
              {item}m
            </Text>
          </MotionPressable>
        ))}
      </View>

      <View className="mb-6 flex-row gap-3">
        <Button variant="teal" onPress={() => onStart(goal, type, 'Recovery', 'Shallow', duration)} className="flex-1">Start Reset</Button>
        <Button variant="secondary" onPress={() => onStart(goal, type, 'Recovery', 'Shallow', duration, true, duration)} className="flex-1">Log past</Button>
      </View>

      <StatLabel>Next smallest rep</StatLabel>
      <View className="mb-6 flex-row gap-3">
        <Button onPress={() => onStart('Return to the next smallest task', 'Problem Solving', 'Light', 'Deep', 5)} className="flex-1">Start 5m</Button>
        <Button variant="secondary" onPress={() => onStart('Return to the next smallest task', 'Problem Solving', 'Light', 'Deep', 10)} className="flex-1">Start 10m</Button>
      </View>

      {recent.length > 0 && (
        <MotionPressable
          onPress={() => setShowHistory(prev => !prev)}
          accessibilityRole="button"
          className="mb-3 self-center rounded-full border border-rule bg-paper-lift px-4 py-2"
        >
          <Text className="text-xs font-semibold text-ink-mute">{showHistory ? 'Hide history' : 'View history'}</Text>
        </MotionPressable>
      )}
      {showHistory &&
        recent.map(session => {
          const Icon = RECOVERY_ICONS[session.type];
          return (
            <Card key={session.id} className="mb-3">
              <View className="flex-row items-center gap-3">
                {Icon && <Icon size={18} color="#5c8567" />}
                <View className="flex-1">
                  <Text className="font-bold text-ink">{session.type}</Text>
                  <AppText className="text-ink-faint">{formatDuration(session.durationSeconds)}</AppText>
                </View>
              </View>
            </Card>
          );
        })}
    </Screen>
  );
}
