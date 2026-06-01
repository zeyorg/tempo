import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, Platform, Pressable, Text, View } from 'react-native';
import { LevelProgressionSheet } from '../shared/components/LevelProgressionSheet';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { formatDistanceToNow } from 'date-fns';
import { ChevronDown, Flame, LifeBuoy } from 'lucide-react-native';
import { AppText, Button, Card, Screen } from '../components';
import { StaminaRing } from '../shared/components/StaminaRing';
import { todayKeyFromTime } from '../shared/lib/dateTime';
import { getRecommendedSession, SessionRecommendation } from '../shared/lib/recommendation';
import { getTodaySummary } from '../shared/lib/todaySummary';
import { getProgressionInfo, resolveTrainingDays } from '../shared/lib/progression';
import { getRepStatus } from '../shared/lib/trainingMetrics';
import { getActiveChallengeViews } from '../shared/lib/challenges';
import { getDailyCapacityRemaining } from '../shared/lib/load';
import { getStaminaTracking } from '../shared/lib/stamina';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../shared/lib/fonts';
import { SessionData, UserState } from '../shared/types';
import { LastSavedReward } from './types';
import { MotionPressable } from '../shared/components/MotionPressable';

declare const __DEV__: boolean;
const ENABLE_DEV_TEST_CONTROLS = typeof __DEV__ !== 'undefined' && __DEV__;

export function Dashboard({
  userState,
  lastSavedReward,
  onStartRep,
  onCustomizeRep,
  onRecoveryClick,
  onShutdownClick,
  onUndoShutdownClick,
  onEmergencyClick,
  onResumeTomorrowsTask,
  onDismissTomorrowsTask,
  onSeedTestData,
  onClearTestData,
  onOpenChallenge,
}: {
  userState: UserState;
  lastSavedReward?: LastSavedReward;
  onStartRep: (defaults: SessionRecommendation) => void;
  onCustomizeRep: () => void;
  onRecoveryClick: () => void;
  onShutdownClick: () => void;
  onUndoShutdownClick: () => void;
  onEmergencyClick: () => void;
  onResumeTomorrowsTask: () => void;
  onDismissTomorrowsTask: () => void;
  onSeedTestData: () => void;
  onClearTestData: () => void;
  onOpenChallenge?: () => void;
}) {
  const recommended = getRecommendedSession(userState);
  const today = getTodaySummary(userState.sessions);
  const progression = getProgressionInfo(userState.sessions, resolveTrainingDays(userState.preferences));
  const stamina = getStaminaTracking(userState.sessions);
  const capacityRemaining = getDailyCapacityRemaining(userState.sessions);
  const tomorrow = userState.tomorrowsTask;
  const showTomorrow = tomorrow && tomorrow.shutdownDate < todayKeyLocal();

  const todayKey = todayKeyLocal();
  const todaysSessions = userState.sessions.filter(s => todayKeyFromTime(s.startTime) === todayKey);
  const todayFocusMinutes = todaysSessions
    .filter(s => !s.isEmergencyUrge && s.mode !== 'Recovery')
    .reduce((sum, s) => sum + Math.round((s.durationSeconds || 0) / 60), 0);
  const todayUrges = todaysSessions.reduce(
    (sum, s) => sum + (s.pauses?.filter(p => p.type === 'urge').length || 0) + (s.isEmergencyUrge ? 1 : 0),
    0,
  );
  const lastRep = [...todaysSessions]
    .filter(s => !s.isEmergencyUrge)
    .sort((a, b) => b.startTime - a.startTime)[0];
  const activeChallenge = getActiveChallengeViews(userState).find(v => !v.isComplete);
  const likelyEscapeRoute = recommended.predictedEscapeRoute && recommended.predictedEscapeRoute !== 'None'
    ? recommended.predictedEscapeRoute
    : today.latestRoute || today.mainRoute || (
      userState.preferences?.defaultEscapeRoute && userState.preferences.defaultEscapeRoute !== 'None'
        ? userState.preferences.defaultEscapeRoute
        : null
    );

  const contextLine = recommended.kind === 'recovery'
    ? 'Reset suggested'
    : today.focusCount === 0
      ? 'First rep today'
      : `Rep ${today.focusCount + 1} today`;
  const reasonLine = recommended.reason;
  const resetWhy = recommended.kind === 'recovery' ? (recommended.why || recommended.reason) : null;
  const startLabel = recommended.kind === 'recovery' ? 'Start Reset' : 'Start Rep';
  const [devOpen, setDevOpen] = useState(false);
  const [showLevelSheet, setShowLevelSheet] = useState(false);
  const [resetWhyOpen, setResetWhyOpen] = useState(false);

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <View className="mb-5 flex-row items-center justify-between">
          <Pressable onLongPress={() => ENABLE_DEV_TEST_CONTROLS && setDevOpen(prev => !prev)}>
            <View className="flex-row items-center">
              <Image source={require('../../tempologoV2.png')} style={{ width: 84, height: 84, marginLeft: -10, marginRight: -5 }} resizeMode="contain" />
              <View>
                <Text className="text-2xl text-ink" style={{ fontFamily: DISPLAY_FONT, fontWeight: '500', lineHeight: 30, paddingBottom: 2 }}>Tempo</Text>
                <AppText className="text-xs text-ink-faint">{userState.trainingGoal || 'Focus training'}</AppText>
              </View>
            </View>
          </Pressable>
          <View className="flex-row items-center gap-3">
            {progression.streak > 0 && <StreakChip streak={progression.streak} />}
            <MotionPressable
              onPress={onEmergencyClick}
              accessibilityRole="button"
              accessibilityLabel="Emergency urge, open urge surf"
              hitSlop={6}
              className="rounded-full border border-rust/40 bg-rust/10 p-3"
            >
              <LifeBuoy size={20} color="#c2380a" />
            </MotionPressable>
          </View>
        </View>

        <View className="pb-4">
          <Card className="mb-4 border border-ember/20">
            <View className="mb-3 flex-row items-center justify-between">
              <Text className="text-[11px] font-bold uppercase tracking-widest text-ink-faint">Stamina</Text>
              <View className="rounded-lg border border-rule bg-paper px-3 py-1.5">
                <Text className="text-[11px] font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                  L{stamina.level} · {stamina.currentDurationTarget}m range
                </Text>
              </View>
            </View>

            <View className="mb-3 h-[214px] items-center justify-center overflow-visible">
              <MotionPressable
                onPress={() => setShowLevelSheet(true)}
                accessibilityRole="button"
                accessibilityLabel={`Level ${stamina.level} stamina ring. Tap to view level progression.`}
                pressScale={0.97}
                style={{ transform: [{ scale: 0.9 }] }}
              >
                <StaminaRing
                  durationMinutes={stamina.currentDurationTarget}
                  completionsHit={stamina.completionsHit}
                  completionsRequired={stamina.completionsRequired}
                  level={stamina.level}
                  levelLabel={`Level ${stamina.level}`}
                  isMaxLevel={stamina.isMaxLvl}
                  reachTarget={stamina.reachTarget}
                  capacityRemaining={capacityRemaining}
                  loggedToday={today.focusCount > 0}
                />
              </MotionPressable>
            </View>

            <View className="mb-3 rounded-lg border border-rule bg-paper px-3 py-2.5">
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-1">
                  <Text className="text-[10px] font-bold uppercase tracking-widest text-ink-faint">Next rep</Text>
                  <Text className="mt-1 text-sm font-semibold text-ink">{contextLine}</Text>
                  <Text className="mt-0.5 text-xs font-bold uppercase tracking-widest text-ink-mute">
                    {recommended.mode} {recommended.depth.toLowerCase()} rep
                  </Text>
                </View>
                <Text
                  className="text-ink"
                  style={{ fontFamily: DISPLAY_FONT, fontSize: 36, lineHeight: 42, fontVariant: ['tabular-nums'] }}
                >
                  {recommended.durationMinutes}m
                </Text>
              </View>
            </View>

            {likelyEscapeRoute && (
              <View className="mb-4 rounded-lg border border-clay/25 bg-clay/10 px-3 py-2">
                <Text className="text-xs font-semibold text-clay">
                  Likely escape route: {likelyEscapeRoute}
                </Text>
                <Text className="mt-1 text-xs leading-4 text-ink-mute">
                  Name it now so the urge has less room to choose for you.
                </Text>
              </View>
            )}

            <View className="mb-4 flex-row rounded-lg border border-rule bg-paper px-3 py-2">
              <TodayStat value={today.focusCount} label={today.focusCount === 1 ? 'rep' : 'reps'} />
              <TodayStat value={today.returned} label={today.returned === 1 ? 'return' : 'returns'} />
              <TodayStat value={todayUrges} label={todayUrges === 1 ? 'urge' : 'urges'} />
            </View>

            <MotionPressable
              onPress={() => onStartRep(recommended)}
              accessibilityRole="button"
              accessibilityLabel={startLabel}
              className="min-h-[58px] w-full items-center justify-center rounded-xl bg-ember px-6 py-3"
              pressScale={0.97}
            >
              <Text
                className="text-center text-paper"
                style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 22, lineHeight: 28, letterSpacing: 0.3, paddingBottom: 2 }}
              >
                {startLabel}
              </Text>
              <Text className="mt-0.5 text-center text-xs font-semibold uppercase tracking-widest text-paper/70">
                {recommended.type}
              </Text>
            </MotionPressable>
            <Text numberOfLines={2} className="mt-3 text-center text-xs leading-4 text-ink-faint">
              {reasonLine}
            </Text>
            <Button onPress={onCustomizeRep} variant="secondary" className="mt-3 w-full">Plan session</Button>
          </Card>

          <View className="mb-4 w-full rounded-lg border border-sage/20 bg-sage/10 px-3 py-2.5">
            <View className="mb-1.5 flex-row items-center justify-between">
              <View>
                <Text className="text-[10px] font-bold uppercase tracking-widest text-sage">Focus tank</Text>
                <Text className="mt-0.5 text-xs text-sage">Support gauge, not a quota.</Text>
              </View>
              <Text className="text-[11px] font-semibold text-sage" style={{ fontVariant: ['tabular-nums'] }}>{capacityRemaining}% left</Text>
            </View>
            <View className="h-[5px] w-full overflow-hidden rounded-full bg-rule">
              <View
                style={{
                  width: `${capacityRemaining}%`,
                  height: 5,
                  borderRadius: 999,
                  backgroundColor: capacityRemaining >= 60 ? '#5c8567' : capacityRemaining >= 30 ? '#a37a4f' : '#b04a2a',
                }}
              />
            </View>
          </View>

          {resetWhy && (
            <MotionPressable
              onPress={() => setResetWhyOpen(prev => !prev)}
              accessibilityRole="button"
              accessibilityState={{ expanded: resetWhyOpen }}
              className="mb-3 w-full rounded-lg border border-sage/25 bg-sage/10 px-3 py-2"
              pressScale={0.99}
            >
              <View className="flex-row items-center justify-center gap-1.5">
                <Text className="text-xs font-semibold text-sage">Why reset?</Text>
                <Animated.View style={{ transform: [{ rotate: resetWhyOpen ? '180deg' : '0deg' }] }}>
                  <ChevronDown size={13} color="#5c8567" />
                </Animated.View>
              </View>
              {resetWhyOpen && (
                <Text className="mt-1.5 text-center text-xs leading-5 text-sage">
                  {resetWhy}
                </Text>
              )}
            </MotionPressable>
          )}

          {stamina.recentlySoftened && (
            <View className="mb-4 w-full rounded-lg border border-sage/30 bg-sage/10 px-3 py-2">
              <Text className="text-center text-xs leading-5 text-sage">
                Easing back to {stamina.currentDurationTarget}m. Re-earn {stamina.reachTarget}m when you're ready.
              </Text>
            </View>
          )}

          {today.focusCount > 0 && lastRep && (
            <View className="mb-4 w-full items-center">
              <Text className="text-xs text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
                {todayFocusMinutes}m focused today
              </Text>
              <LastRepLine session={lastRep} />
            </View>
          )}

          {showTomorrow && tomorrow && (
            <Card className="mb-6 w-full border-rule bg-paper-lift">
              <AppText className="mb-2 text-xs uppercase tracking-widest text-ink-mute">Yesterday you committed to</AppText>
              <Text className="mb-3 text-base font-semibold text-ink">{tomorrow.text}</Text>
              <View className="flex-row gap-3">
                <Button onPress={onResumeTomorrowsTask} className="flex-1">Start this</Button>
                <Button onPress={onDismissTomorrowsTask} variant="ghost" className="flex-1">Dismiss</Button>
              </View>
            </Card>
          )}

          {progression.streak === 0 && progression.brokenStreak >= 2 && (
            <View className="mb-4 w-full rounded-lg border border-ember/25 bg-ember/10 px-3 py-2.5">
              <Text className="text-center text-xs leading-5 text-ember">
                You showed up {progression.brokenStreak} days straight. Every finish line is a starting line. Start again.
              </Text>
            </View>
          )}

          {activeChallenge && (
            <MotionPressable
              onPress={() => onOpenChallenge?.()}
              accessibilityRole="button"
              accessibilityLabel={`Open Stats for challenge ${activeChallenge.definition.name}.`}
              className="mb-4 w-full rounded-lg border border-rule bg-paper-lift px-3 py-2.5"
              pressScale={0.99}
            >
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-1">
                  <Text className="text-[10px] font-bold uppercase tracking-widest text-ink-faint">Training extras</Text>
                  <Text className="mt-0.5 text-xs text-ink-mute" numberOfLines={1}>
                    Challenge progress is in Stats.
                  </Text>
                </View>
                <Text className="text-xs font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                  {activeChallenge.progress}/{activeChallenge.target}
                </Text>
              </View>
            </MotionPressable>
          )}
        </View>

        <View className="flex-row gap-3 pb-2">
          <Button onPress={onRecoveryClick} variant="ghost" className="flex-1">Reset</Button>
          <Button
            onPress={() => {
              if (Platform.OS === 'web') {
                if (window.confirm('Done for today?\n\nYou can come back any time. Closing the day parks tomorrow\'s first task.')) {
                  onShutdownClick();
                }
              } else {
                Alert.alert(
                  'Done for today?',
                  'You can come back any time. Closing the day parks tomorrow\'s first task.',
                  [
                    { text: 'Not yet', style: 'cancel' },
                    { text: 'Close the day', onPress: onShutdownClick },
                  ],
                );
              }
            }}
            variant="ghost"
            className="flex-1"
          >
            Close Day
          </Button>
        </View>
        {userState.lastShutdownDate && <Button variant="ghost" onPress={onUndoShutdownClick}>Undo Shutdown</Button>}

        {ENABLE_DEV_TEST_CONTROLS && devOpen && (
          <View className="mt-4 rounded-lg border border-rule bg-paper-lift p-3">
            <Text className="mb-3 text-xs font-bold uppercase tracking-widest text-ink-faint">Dev tools</Text>
            <View className="flex-row gap-3">
              <Button variant="secondary" onPress={onSeedTestData} className="flex-1">Seed</Button>
              <Button variant="danger" onPress={onClearTestData} className="flex-1">Clear</Button>
            </View>
          </View>
        )}
      </Screen>
      <LevelProgressionSheet
        visible={showLevelSheet}
        onClose={() => setShowLevelSheet(false)}
        currentLevel={stamina.level}
        completionsHit={stamina.completionsHit}
        completionsRequired={stamina.completionsRequired}
      />
    </View>
  );
}

function TodayStat({ value, label }: { value: number; label: string }) {
  return (
    <View className="flex-1 items-center">
      <Text className="text-base font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{value}</Text>
      <Text className="mt-0.5 text-[10px] font-bold uppercase tracking-widest text-ink-faint">{label}</Text>
    </View>
  );
}

function StreakChip({ streak }: { streak: number }) {
  const scale = useSharedValue(1);
  const prev = useRef(streak);
  useEffect(() => {
    if (streak > prev.current) {
      scale.value = withSequence(
        withTiming(1.08, { duration: 140, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) }),
      );
    }
    prev.current = streak;
  }, [streak, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={style}>
      <View className="flex-row items-center gap-1 rounded-full border border-ember/30 bg-ember/10 px-2.5 py-1">
        <Flame size={13} color="#a33028" fill="#a33028" />
        <Text className="text-xs font-bold text-ember">{streak}</Text>
      </View>
    </Animated.View>
  );
}

function LastRepLine({ session }: { session: SessionData }) {
  const status = getRepStatus(session);
  const label = status === 'completed' ? 'Clean' : status === 'returned' ? 'Returned' : status === 'recovery' ? 'Reset' : 'Logged';
  const color = status === 'failed' ? 'text-rust' : status === 'returned' ? 'text-clay' : 'text-sage';
  const minutes = Math.max(1, Math.round((session.durationSeconds || 0) / 60));
  const ago = formatDistanceToNow(session.startTime, { addSuffix: true });
  return (
    <Text className="mt-1 text-xs text-ink-faint">
      Last: <Text className={`font-semibold ${color}`}>{label}</Text> {minutes}m, {ago}
    </Text>
  );
}

function todayKeyLocal(): string {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
