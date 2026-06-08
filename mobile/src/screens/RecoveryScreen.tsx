import React, { useMemo, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { ArrowLeft, Footprints, Flower2, Leaf, Moon, StretchVertical, Zap, type LucideIcon } from 'lucide-react-native';
import { AppText, Button, Card, IconButton, Screen, StatLabel } from '../components';
import { RECOVERY_TYPES } from '../shared/constants/session';
import { formatDuration } from '../shared/lib/format';
import { calculateDailyLoad, calculateSessionLoad, getDailyCapacityPoints } from '../shared/lib/load';
import { SessionData, SessionMode, SessionType, UserState } from '../shared/types';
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
  const [customDurations, setCustomDurations] = useState<number[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const standardDurations = [5, 10, 15, 30];
  const recent = userState.sessions.filter(s => s.mode === 'Recovery').slice(-5).reverse();
  const tankPreview = useMemo(() => {
    const capacityPts = Math.round(getDailyCapacityPoints(userState.sessions));
    const usedPts = Math.max(0, Math.round(calculateDailyLoad(userState.sessions)));
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayLoadSessions = userState.sessions.filter(session => session.startTime >= startOfToday.getTime());
    const positiveLoad = todayLoadSessions.reduce((sum, session) => {
      const load = calculateSessionLoad(session);
      return load > 0 ? sum + load : sum;
    }, 0);
    const existingRecovery = Math.abs(todayLoadSessions.reduce((sum, session) => {
      const load = calculateSessionLoad(session);
      return load < 0 ? sum + load : sum;
    }, 0));
    const previewSession: SessionData = {
      id: 'recovery-preview',
      type,
      mode: 'Recovery',
      depth: 'Shallow',
      startTime: Date.now(),
      endTime: Date.now() + duration * 60 * 1000,
      durationSeconds: duration * 60,
      targetDurationMinutes: duration,
      goal: 'Recovery reset preview',
    };
    const afterUsedPts = Math.max(0, Math.round(calculateDailyLoad([...userState.sessions, previewSession])));
    const currentPts = Math.max(0, capacityPts - usedPts);
    const afterPts = Math.max(0, capacityPts - afterUsedPts);
    const restoredPts = Math.max(0, afterPts - currentPts);
    const rawRestorePts = Math.round(duration * 0.75);
    const capPts = Math.round(positiveLoad * 0.3);
    const availableRestorePts = Math.max(0, capPts - Math.round(existingRecovery));
    const capState =
      capPts <= 0
        ? {
            title: 'No tank points to restore yet',
            detail: 'The 30% cap opens after focus strain. This reset still counts.',
          }
        : availableRestorePts <= 0
          ? {
              title: 'Recovery cap reached',
              detail: 'The 30% cap is used up for today. This reset still counts.',
            }
          : restoredPts < rawRestorePts
            ? {
                title: '30% cap is limiting this reset',
                detail: `This reset restores +${restoredPts} pts from the ${availableRestorePts} pts left today.`,
              }
            : {
                title: '30% recovery cap',
                detail: `Up to ${availableRestorePts} pts can still be restored today.`,
              };

    return {
      afterUsedPts,
      currentPts,
      capState,
      restoredPts,
      currentPct: capacityPts > 0 ? Math.round((currentPts / capacityPts) * 100) : 0,
      afterPct: capacityPts > 0 ? Math.round((afterPts / capacityPts) * 100) : 0,
    };
  }, [duration, type, userState.sessions]);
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

      <View className="mb-6 rounded-lg border border-sage/25 bg-sage/10 p-4">
        <View className="mb-2 flex-row items-center gap-2">
          <Leaf size={17} color="#5c8567" />
          <Text className="text-sm font-semibold text-sage">Recovery reset</Text>
        </View>
        <Text
          className="text-2xl text-ink"
          style={{ fontFamily: DISPLAY_FONT_BOLD, lineHeight: 30, paddingBottom: 2 }}
        >
          Before the next rep.
        </Text>
        <AppText className="max-w-[310px] text-sm leading-5 text-ink-mute">
          Take {duration} minutes to downshift. Come back with less friction.
        </AppText>
      </View>

      <StatLabel>Type</StatLabel>
      <View className="mb-5 flex-row flex-wrap gap-2">
        {RECOVERY_TYPES.map(item => (
          <TypePill key={item} value={item} active={type === item} onPress={setType} />
        ))}
      </View>
      {type === 'NSDR' && (
        <View className="mb-5 rounded-lg border border-sage/25 bg-paper-lift px-4 py-3">
          <Text className="text-sm font-bold text-sage">NSDR reset</Text>
          <AppText className="mt-1 text-sm leading-5 text-ink-mute">
            Lie down, eyes closed. Rest without sleeping - 10-20 min.
          </AppText>
        </View>
      )}

      <StatLabel>Duration</StatLabel>
      <AppText className="mb-3 text-sm font-semibold leading-5 text-ink">
        Pick the shortest reset that will actually happen.
      </AppText>
      <View className="mb-5 flex-row flex-wrap gap-2">
        {Array.from(new Set([...standardDurations, ...customDurations])).sort((a, b) => a - b).map(item => (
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
        <MotionPressable
          onPress={() => {
            const apply = (n: number) => {
              const minutes = Math.min(180, Math.max(1, Math.round(n)));
              setDuration(minutes);
              if (!standardDurations.includes(minutes) && !customDurations.includes(minutes)) {
                setCustomDurations(prev => [...prev, minutes].sort((a, b) => a - b));
              }
            };

            if (Alert.prompt) {
              Alert.prompt(
                'Custom reset length',
                'Minutes (1-180)',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Use',
                    onPress: (input?: string) => {
                      const n = Number(input);
                      if (Number.isFinite(n) && n >= 1) apply(n);
                    },
                  },
                ],
                'plain-text',
                String(duration),
                'numeric',
              );
              return;
            }

            if (typeof window !== 'undefined') {
              const input = window.prompt('Custom reset length in minutes (1-180)', String(duration));
              if (input == null) return;
              const n = Number(input);
              if (Number.isFinite(n) && n >= 1) apply(n);
            }
          }}
          accessibilityRole="button"
          accessibilityLabel="Custom reset length"
          className="min-h-12 min-w-[92px] items-center justify-center rounded-lg border border-dashed border-rule bg-paper-lift px-4 py-3"
          pressScale={0.985}
        >
          <Text className="text-base font-semibold text-ink-mute">Custom...</Text>
        </MotionPressable>
      </View>

      <View className="mb-6 rounded-xl border border-sage/30 bg-sage/10 px-3 py-3">
        <View className="mb-2 flex-row items-center justify-between">
          <View className="flex-row items-center gap-1.5">
            <Zap size={12} color="#5c8567" />
            <Text className="text-[11px] font-bold uppercase tracking-wider text-sage">
              Focus Tank
            </Text>
          </View>
          <Text className="text-base font-bold text-sage" style={{ fontVariant: ['tabular-nums'] }}>
            +{tankPreview.restoredPts} pts
          </Text>
        </View>

        <View className="mb-1.5 h-2 flex-row overflow-hidden rounded-full bg-rule">
          {tankPreview.currentPts > 0 && (
            <View style={{ flex: tankPreview.currentPts }} className="bg-sage" />
          )}
          {tankPreview.restoredPts > 0 && (
            <View style={{ flex: tankPreview.restoredPts }} className="bg-sage/40" />
          )}
          {tankPreview.afterUsedPts > 0 && (
            <View style={{ flex: tankPreview.afterUsedPts }} className="bg-ink/15" />
          )}
        </View>

        <View className="flex-row items-center justify-between">
          <Text className="text-[11px] text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
            {tankPreview.currentPct}% {'->'} {tankPreview.afterPct}% remaining
          </Text>
          <Text className="text-[10px] font-semibold uppercase tracking-wide text-sage">
            Restores capacity
          </Text>
        </View>
        <Text className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
          {tankPreview.capState.title}
        </Text>
        <Text className="mt-0.5 text-[10px] leading-4 text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
          {tankPreview.capState.detail}
        </Text>
      </View>

      <View className="mb-6 flex-row gap-3">
        <Button variant="teal" onPress={() => onStart(goal, type, 'Recovery', 'Shallow', duration)} className="flex-1">Start Reset</Button>
        <Button variant="secondary" onPress={() => onStart(goal, type, 'Recovery', 'Shallow', duration, true, duration)} className="flex-1">Log past</Button>
      </View>

      {recent.length > 0 && (
        <MotionPressable
          onPress={() => setShowHistory(prev => !prev)}
          accessibilityRole="button"
          className="mb-4 min-h-12 w-full items-center justify-center rounded-lg border border-rule bg-paper-lift px-4 py-3"
          pressScale={0.985}
        >
          <Text className="text-sm font-semibold text-ink">{showHistory ? 'Hide history' : 'View history'}</Text>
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
