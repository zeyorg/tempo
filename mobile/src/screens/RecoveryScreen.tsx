import React, { useMemo, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { ArrowLeft, Leaf, Zap } from 'lucide-react-native';
import { AppText, Button, Card, IconButton, Screen, StatLabel } from '../components';
import { formatDuration } from '../shared/lib/format';
import { getStartOfToday } from '../shared/lib/dateTime';
import { getFocusTankCapacityFill } from '../shared/lib/focusTankBreakdown';
import { calculateDailyLoad, getDailyCapacityPoints, isCountableLoadSession, RECOVERY_CAP_RATIO, splitLoad } from '../shared/lib/load';
import { SessionData, SessionMode, SessionType, UserState } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { TextInputSheet } from '../shared/components/TextInputSheet';
import { CUSTOM_RESET_DURATION_INPUT } from '../shared/components/textInputSheetInput';
import { DISPLAY_FONT_BOLD } from '../shared/lib/fonts';
import { isPremiumUser } from '../shared/lib/premium';

const MANUAL_DURATIONS = [10, 15, 20, 30] as const;

export function RecoveryView({
  userState,
  onStart,
  onBack,
  hasPremiumEntitlement = false,
}: {
  userState: UserState;
  hasPremiumEntitlement?: boolean;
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
  const [duration, setDuration] = useState(15);
  const [customDurations, setCustomDurations] = useState<number[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [customDurationOpen, setCustomDurationOpen] = useState(false);
  const [showManualLog, setShowManualLog] = useState(false);
  const [manualDuration, setManualDuration] = useState<typeof MANUAL_DURATIONS[number]>(15);
  const standardDurations = [5, 10, 15, 30];
  const recent = userState.sessions.filter(s => s.mode === 'Recovery').slice(-5).reverse();

  const premium = isPremiumUser(userState.preferences, hasPremiumEntitlement);
  const tankPreview = useMemo(() => {
    const capacityPts = Math.round(getDailyCapacityPoints(userState.sessions, premium));
    const usedPts = Math.max(0, Math.round(calculateDailyLoad(userState.sessions)));
    // Same countable-session filter calculateDailyLoad uses internally (F-022) --
    // otherwise the cap-messaging math below (positiveLoad/existingRecovery) can
    // disagree with the before/after tank totals shown right next to it, since
    // those totals already go through calculateDailyLoad's isCountableLoadSession
    // gate and this computation previously did not.
    const todayLoadSessions = userState.sessions.filter(session => session.startTime >= getStartOfToday() && isCountableLoadSession(session));
    const { positiveLoad, recoveryLoad } = splitLoad(todayLoadSessions);
    const existingRecovery = Math.abs(recoveryLoad);
    const previewSession: SessionData = {
      id: 'recovery-preview',
      type: 'Recovery',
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
    const currentPct = capacityPts > 0 ? Math.round((currentPts / capacityPts) * 100) : 0;
    const afterPct = capacityPts > 0 ? Math.round((afterPts / capacityPts) * 100) : 0;
    const currentFill = getFocusTankCapacityFill(currentPct);
    const rawRestorePts = Math.round(duration * 0.75);
    const capPts = Math.round(positiveLoad * RECOVERY_CAP_RATIO);
    const availableRestorePts = Math.max(0, capPts - Math.round(existingRecovery));
    const capState =
      capPts <= 0
        ? {
            title: 'Recovery points not open yet',
            detail: 'Spend focus points first. This reset still counts.',
          }
        : availableRestorePts <= 0
          ? {
              title: 'Reset saved',
              detail: 'It counts as recovery, but won\'t count toward Focus Tank today.',
            }
          : restoredPts < rawRestorePts
            ? {
                title: 'Recovery cap applied',
                detail: `Restores +${restoredPts} pts today. Uses the remaining ${availableRestorePts} recovery pts.`,
              }
            : {
                title: 'Recovery points available',
                detail: `Up to ${availableRestorePts} pts can still be restored today.`,
              };

    return {
      afterUsedPts,
      currentPts,
      capState,
      restoredPts,
      currentFill,
      currentPct,
      afterPct,
    };
  }, [duration, userState.sessions, premium]);

  const handleCustomDuration = () => setCustomDurationOpen(true);
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.3;

  const applyCustomDuration = (minutes: number) => {
    setDuration(minutes);
    if (!standardDurations.includes(minutes) && !customDurations.includes(minutes)) {
      setCustomDurations(prev => [...prev, minutes].sort((a, b) => a - b));
    }
  };

  return (
    <Screen>
      <View className="mb-5 flex-row items-center">
        <IconButton icon={ArrowLeft} label="Back" onPress={onBack} />
      </View>

      <View className="mb-6 rounded-lg border border-sage/25 bg-sage/10 p-4">
        <View className="mb-2 flex-row items-center gap-2">
          <Leaf size={17} color="#5c8567" />
          <Text className="text-sm font-semibold text-sage-deep">Recovery reset</Text>
        </View>
        <Text
          className="text-2xl text-ink"
          style={{ fontFamily: DISPLAY_FONT_BOLD, lineHeight: 30, paddingBottom: 2 }}
        >
          Before the next rep.
        </Text>
        <AppText className="max-w-[310px] text-sm leading-5 text-ink-mute">
          Take {duration} minute{duration === 1 ? '' : 's'} to downshift. Come back with less friction.
        </AppText>
      </View>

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
          >
            <Text
              className={duration === item ? 'text-lg text-paper' : 'text-base font-semibold text-ink-mute'}
              maxFontSizeMultiplier={1.3}
              style={{ fontFamily: duration === item ? DISPLAY_FONT_BOLD : undefined, fontVariant: ['tabular-nums'] }}
            >
              {item}m
            </Text>
          </MotionPressable>
        ))}
        <MotionPressable
          onPress={handleCustomDuration}
          accessibilityRole="button"
          accessibilityLabel="Custom reset length"
          className="min-h-12 min-w-[92px] items-center justify-center rounded-lg border border-dashed border-rule bg-paper-lift px-4 py-3"
        >
          <Text className="text-base font-semibold text-ink-mute" maxFontSizeMultiplier={1.3}>Custom...</Text>
        </MotionPressable>
      </View>

      <View className="mb-6 rounded-xl border border-sage/30 bg-sage/10 px-3 py-3">
        <View className="mb-2 flex-row items-center justify-between" style={stacked ? { flexDirection: 'column', alignItems: 'flex-start' } : undefined}>
          <View className="flex-row items-center gap-1.5">
            <Zap size={12} color="#5c8567" />
            <Text className="text-xs font-bold uppercase tracking-wider text-sage-deep" maxFontSizeMultiplier={1.3}>
              Focus Tank
            </Text>
          </View>
          <Text className="text-base font-bold text-sage-deep" style={{ fontVariant: ['tabular-nums'] }}>
            +{tankPreview.restoredPts} pts
          </Text>
        </View>

        <View className="mb-1.5 h-2 flex-row overflow-hidden rounded-full bg-rule">
          {tankPreview.currentPts > 0 && (
            <View style={{ flex: tankPreview.currentPts, backgroundColor: tankPreview.currentFill.color }} />
          )}
          {tankPreview.restoredPts > 0 && (
            <View style={{ flex: tankPreview.restoredPts }} className="bg-sage/40" />
          )}
          {tankPreview.afterUsedPts > 0 && (
            <View style={{ flex: tankPreview.afterUsedPts }} className="bg-ink/15" />
          )}
        </View>

        <View className="flex-row items-center justify-between" style={stacked ? { flexDirection: 'column', alignItems: 'flex-start' } : undefined}>
          <Text className="text-xs text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
            {tankPreview.currentPct}% → {tankPreview.afterPct}% remaining
          </Text>
          <Text className="text-xs font-semibold uppercase tracking-wide text-sage-deep" maxFontSizeMultiplier={1.3}>
            Restores capacity
          </Text>
        </View>
        <Text className="mt-2 text-xs font-semibold text-ink-mute">
          {tankPreview.capState.title}
        </Text>
        <Text className="mt-1 text-xs leading-5 text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
          {tankPreview.capState.detail}
        </Text>
      </View>

      <Button
        variant="teal"
        onPress={() => onStart('Let attention reset.', 'Recovery', 'Recovery', 'Shallow', duration)}
        className="mb-4 w-full"
      >
        Start Reset
      </Button>

      <MotionPressable
        onPress={() => setShowManualLog(prev => !prev)}
        accessibilityRole="button"
        accessibilityLabel="Already recovered off-app? Log it"
        className="mb-4 items-center py-1"
      >
        <Text className="text-xs font-semibold text-ink-faint">
          {showManualLog ? 'Cancel' : 'Already recovered off-app? Log it'}
        </Text>
      </MotionPressable>

      {showManualLog && (
        <View className="mb-5 rounded-lg border border-rule bg-paper-lift px-4 py-4">
          <Text className="mb-3 text-sm font-semibold text-ink">How long did you recover?</Text>
          <View className="mb-4 flex-row gap-2">
            {MANUAL_DURATIONS.map(item => (
              <MotionPressable
                key={item}
                onPress={() => setManualDuration(item)}
                accessibilityRole="button"
                accessibilityState={{ selected: manualDuration === item }}
                className={'flex-1 min-h-11 items-center justify-center rounded-lg border ' + (manualDuration === item ? 'border-sage bg-sage' : 'border-rule bg-paper')}
              >
                <Text
                  className={manualDuration === item ? 'text-sm font-bold text-paper' : 'text-sm font-semibold text-ink-mute'}
                  maxFontSizeMultiplier={1.3}
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  {item}m
                </Text>
              </MotionPressable>
            ))}
          </View>
          <Button
            variant="secondary"
            onPress={() => {
              onStart('Let attention reset.', 'Recovery', 'Recovery', 'Shallow', manualDuration, true, manualDuration);
              setShowManualLog(false);
            }}
          >
            Log Recovery
          </Button>
        </View>
      )}

      {recent.length > 0 && (
        <MotionPressable
          onPress={() => setShowHistory(prev => !prev)}
          accessibilityRole="button"
          className="mb-4 min-h-12 w-full items-center justify-center rounded-lg border border-rule bg-paper-lift px-4 py-3"
        >
          <Text className="text-sm font-semibold text-ink">{showHistory ? 'Hide history' : 'View history'}</Text>
        </MotionPressable>
      )}
      {showHistory &&
        recent.map(session => (
          <Card key={session.id} className="mb-3">
            <View className="flex-row items-center gap-3">
              <Leaf size={18} color="#5c8567" />
              <View className="flex-1">
                <Text className="font-bold text-ink">Recovery reset</Text>
                <AppText className="text-ink-faint">{formatDuration(session.durationSeconds)}</AppText>
              </View>
            </View>
          </Card>
        ))}
      <TextInputSheet
        visible={customDurationOpen}
        config={CUSTOM_RESET_DURATION_INPUT}
        initialValue={String(duration)}
        onSubmit={applyCustomDuration}
        onCancel={() => setCustomDurationOpen(false)}
      />
    </Screen>
  );
}
