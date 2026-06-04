import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, Text, View } from 'react-native';
import { FocusTankSheet } from '../shared/components/FocusTankSheet';
import { FocusTankInfoModal } from '../shared/components/FocusTankInfoModal';
import { LevelProgressionSheet } from '../shared/components/LevelProgressionSheet';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { formatDistanceToNow } from 'date-fns';
import { Flame, Info, LifeBuoy, Moon } from 'lucide-react-native';
import { AppText, Button, Card, Screen } from '../components';
import { StaminaRing } from '../shared/components/StaminaRing';
import { todayKeyFromTime } from '../shared/lib/dateTime';
import { getQuickRepDefaults, getRecommendedSession, SessionRecommendation } from '../shared/lib/recommendation';
import { getTodaySummary } from '../shared/lib/todaySummary';
import { getProgressionInfo, resolveTrainingDays } from '../shared/lib/progression';
import { getRepStatus } from '../shared/lib/trainingMetrics';
import { getActiveChallengeViews } from '../shared/lib/challenges';
import { getDailyCapacityRemaining, getDailyCapacityPoints, calculateDailyLoad } from '../shared/lib/load';
import { getModeLabel } from '../shared/constants/session';
import { getStaminaTracking } from '../shared/lib/stamina';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../shared/lib/fonts';
import { SessionData, UserState } from '../shared/types';
import { LastSavedReward } from './types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { ConfirmSheet } from '../shared/components/ConfirmSheet';

const ENABLE_DEV_TEST_CONTROLS = true;

function getDashboardTodayStats(sessions: SessionData[]) {
  const todayKey = todayKeyLocal();
  const todaysSessions = sessions.filter(session => todayKeyFromTime(session.startTime) === todayKey);
  const todayFocusMinutes = todaysSessions
    .filter(session => !session.isEmergencyUrge && session.mode !== 'Recovery')
    .reduce((sum, session) => sum + Math.round((session.durationSeconds || 0) / 60), 0);
  const todayUrges = todaysSessions.reduce(
    (sum, session) => sum + (session.pauses?.filter(pause => pause.type === 'urge').length || 0) + (session.isEmergencyUrge ? 1 : 0),
    0,
  );
  const lastRep = [...todaysSessions]
    .filter(session => !session.isEmergencyUrge)
    .sort((a, b) => b.startTime - a.startTime)[0];

  return { todayFocusMinutes, todayUrges, lastRep };
}

function getRecoveryActionReason(recommendation: SessionRecommendation) {
  const why = recommendation.why || recommendation.reason;
  if (why.includes('focus load')) return "Today's focus load is nearly spent. Reset.";
  if (why.includes('at least two')) return 'At least two recent focus reps broke down. Reset.';
  if (why.includes('same escape route')) return 'The same escape route repeated recently. Reset, then remove the trigger.';
  if (why.includes('low-energy')) return 'Recent notes show low energy. Reset before another rep.';
  return recommendation.reason;
}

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
  onResetOnboarding,
  onOpenChallenge,
  autoEndMessage,
  onDismissAutoEndMessage,
  showPostRecoveryNudge,
  onDismissPostRecoveryNudge,
  onStartPostRecoveryRep,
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
  onResetOnboarding: () => void;
  onOpenChallenge?: () => void;
  autoEndMessage?: string | null;
  onDismissAutoEndMessage?: () => void;
  showPostRecoveryNudge?: boolean;
  onDismissPostRecoveryNudge?: () => void;
  onStartPostRecoveryRep?: (durationMinutes: number) => void;
}) {
  const recommended = getRecommendedSession(userState);
  const quickRep = getQuickRepDefaults(userState);
  const today = getTodaySummary(userState.sessions);
  const progression = getProgressionInfo(userState.sessions, resolveTrainingDays(userState.preferences));
  const stamina = getStaminaTracking(userState.sessions);
  const capacityRemaining = getDailyCapacityRemaining(userState.sessions);
  const dailyCap = getDailyCapacityPoints(userState.sessions);
  const ptsRemaining = Math.max(0, Math.round(dailyCap - calculateDailyLoad(userState.sessions)));
  const tankState = capacityRemaining >= 60 ? 'Ready to push' : capacityRemaining >= 30 ? 'Moderate load today' : 'Recovery recommended';
  const tomorrow = userState.tomorrowsTask;
  const showTomorrow = tomorrow && tomorrow.shutdownDate < todayKeyLocal();

  const { todayFocusMinutes, todayUrges, lastRep } = getDashboardTodayStats(userState.sessions);
  const activeChallenge = getActiveChallengeViews(userState).find(v => !v.isComplete);
  const likelyEscapeRoute = quickRep.predictedEscapeRoute && quickRep.predictedEscapeRoute !== 'None'
    ? quickRep.predictedEscapeRoute
    : today.latestRoute || today.mainRoute || (
      userState.preferences?.defaultEscapeRoute && userState.preferences.defaultEscapeRoute !== 'None'
        ? userState.preferences.defaultEscapeRoute
        : null
    );

  const contextLine = today.focusCount === 0
      ? 'First rep today'
      : `Rep ${today.focusCount + 1} today`;
  const actionReasonLine = quickRep.reason;
  const recoveryActionLine = recommended.kind === 'recovery' ? getRecoveryActionReason(recommended) : null;
  const startLabel = 'Start Rep';
  const [devOpen, setDevOpen] = useState(false);
  const [devTapCount, setDevTapCount] = useState(0);
  const devTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showCloseDayConfirm, setShowCloseDayConfirm] = useState(false);
  const [showFocusTankSheet, setShowFocusTankSheet] = useState(false);
  const [showFocusTankInfo, setShowFocusTankInfo] = useState(false);
  const [showLevelSheet, setShowLevelSheet] = useState(false);
  const [tankLabelWidth, setTankLabelWidth] = useState(0);

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <View className="mb-4 flex-row items-center justify-between">
          <Pressable onPress={() => {
              if (!ENABLE_DEV_TEST_CONTROLS) return;
              if (devTapTimer.current) clearTimeout(devTapTimer.current);
              const next = devTapCount + 1;
              if (next >= 5) {
                setDevTapCount(0);
                setDevOpen(prev => !prev);
              } else {
                setDevTapCount(next);
                devTapTimer.current = setTimeout(() => setDevTapCount(0), 1500);
              }
            }}>
            <View className="flex-row items-center">
              <Image
                source={require('../../tempologoV2.png')}
                style={{
                  width: Platform.OS === 'web' ? 62 : 68,
                  height: Platform.OS === 'web' ? 62 : 68,
                  marginLeft: Platform.OS === 'web' ? -6 : -8,
                  marginRight: Platform.OS === 'web' ? 1 : -2,
                }}
                resizeMode="contain"
              />
              <View>
                <Text
                  className="text-ink"
                  style={{
                    fontFamily: DISPLAY_FONT,
                    fontWeight: '500',
                    fontSize: Platform.OS === 'web' ? 22 : 24,
                    lineHeight: Platform.OS === 'web' ? 27 : 30,
                    paddingBottom: 2,
                  }}
                >
                  Tempo
                </Text>
                <AppText className="text-xs text-ink-faint">{userState.trainingGoal || 'Focus training'}</AppText>
              </View>
            </View>
          </Pressable>
          <View className="flex-row items-center gap-3">
            {progression.streak > 0 && <StreakChip streak={progression.streak} onPress={() => setShowLevelSheet(true)} />}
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
          <View className="mb-5 items-center">
            <MotionPressable
              onPress={() => setShowLevelSheet(true)}
              accessibilityRole="button"
              accessibilityLabel={`Level ${stamina.level} stamina ring. Tap to view level progression.`}
              pressScale={0.98}
              className="items-center justify-center"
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

          <View className="mb-4 w-full rounded-lg border border-sage/20 bg-sage/10" style={{ position: 'relative' }}>
            {/* Entire widget → breakdown. Original layout preserved exactly. */}
            <MotionPressable
              onPress={() => setShowFocusTankSheet(true)}
              accessibilityRole="button"
              accessibilityLabel="View today's focus load breakdown."
              pressScale={0.99}
            >
              <View className="px-3 pb-1.5 pt-2.5">
                <View className="flex-row items-center justify-between">
                  <View>
                    <View className="flex-row items-center">
                      <Text
                        className="text-[10px] font-bold uppercase tracking-widest text-sage"
                        onLayout={(e) => setTankLabelWidth(e.nativeEvent.layout.width)}
                      >
                        Focus tank
                      </Text>
                      {/* Invisible spacer reserves horizontal room for the absolutely-positioned ⓘ */}
                      <View style={{ width: 22 }} />
                    </View>
                    <Text className="mt-0.5 text-xs text-sage">{tankState}</Text>
                  </View>
                  <Text className="font-semibold text-sage" style={{ fontVariant: ['tabular-nums'] }}>
                    <Text className="text-sm">{capacityRemaining}%</Text>
                    <Text className="text-[11px] font-normal text-sage/70"> · {ptsRemaining} of {dailyCap} pts</Text>
                  </Text>
                </View>
              </View>
              <View className="px-3 pb-2.5">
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
            </MotionPressable>
            {/* ⓘ: sibling to MotionPressable, absolutely positioned over the label — no nesting */}
            {tankLabelWidth > 0 && (
              <Pressable
                onPress={() => setShowFocusTankInfo(true)}
                accessibilityRole="button"
                accessibilityLabel="Learn how the Focus Tank is calculated"
                style={{
                  position: 'absolute',
                  top: 4,
                  left: 12 + tankLabelWidth + 2,
                  width: 32,
                  height: 32,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Info size={13} color="#5c8567" />
              </Pressable>
            )}
          </View>

          {autoEndMessage && (
            <View className="mb-3 flex-row items-center justify-between">
              <Text className="flex-1 pr-2 text-sm text-ink-mute">{autoEndMessage}</Text>
              <Pressable
                onPress={onDismissAutoEndMessage}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Dismiss auto-end message"
              >
                <Text className="text-xs text-ink-faint">×</Text>
              </Pressable>
            </View>
          )}

          <View className="mb-4 border-y border-rule/70 py-3">
            <View className="flex-row items-start justify-between gap-4">
              <View className="flex-1">
                <Text className="text-[12px] font-semibold uppercase tracking-wide text-ink-mute">Next rep</Text>
                <Text className="mt-1 text-base font-semibold text-ink">{contextLine}</Text>
                <Text className="mt-1 text-sm leading-5 text-ink-mute">
                  {likelyEscapeRoute
                    ? `Likely escape route: ${likelyEscapeRoute}`
                    : `${getModeLabel(quickRep.mode)} rep, tuned to your current range.`}
                </Text>
              </View>
              <View className="items-end">
                <Text
                  className="text-ink"
                  style={{ fontFamily: DISPLAY_FONT, fontSize: 38, lineHeight: 40, fontVariant: ['tabular-nums'] }}
                >
                  {quickRep.durationMinutes}m
                </Text>
                <Text className="mt-1 text-[11px] font-bold uppercase tracking-widest text-ink-faint">
                  {getModeLabel(quickRep.mode)}
                </Text>
              </View>
            </View>
          </View>

          <MotionPressable
            onPress={() => onStartRep(quickRep)}
            accessibilityRole="button"
            accessibilityLabel={startLabel}
            className="h-16 w-full items-center justify-center rounded-xl bg-ember px-6"
            pressScale={0.97}
          >
            <Text
              className="text-center text-paper"
              style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 22, lineHeight: 28, letterSpacing: 0.3, paddingBottom: 2 }}
            >
              {startLabel}
            </Text>
            <Text className="mt-0.5 text-center text-xs font-semibold uppercase tracking-widest text-paper/70">
              {quickRep.durationMinutes}m · {getModeLabel(quickRep.mode)}
            </Text>
          </MotionPressable>

          <Text numberOfLines={2} className="mx-3 mt-3 text-center text-xs leading-4 text-ink-faint">
            {actionReasonLine}
          </Text>

          {recoveryActionLine && (
            <View className="mt-3 rounded-lg border border-clay/30 bg-clay/10 px-3 py-3">
              <Text className="mb-2 text-center text-xs leading-4 text-clay">
                {recoveryActionLine}
              </Text>
              <View className="flex-row gap-2">
                <Button onPress={onCustomizeRep} variant="secondary" className="flex-1">
                  Plan session
                </Button>
                <Button onPress={onRecoveryClick} variant="teal" className="flex-1">
                  Start Reset
                </Button>
              </View>
            </View>
          )}

          {showPostRecoveryNudge && onStartPostRecoveryRep && (
            <PostRecoveryNudge
              onStart={onStartPostRecoveryRep}
              onDismiss={onDismissPostRecoveryNudge}
            />
          )}

          {activeChallenge && (
            <MotionPressable
              onPress={() => onOpenChallenge?.()}
              accessibilityRole="button"
              accessibilityLabel={`Open Stats for challenge ${activeChallenge.definition.name}.`}
              className="mt-3 w-full rounded-lg border border-rule bg-paper-lift px-3 py-2.5"
              pressScale={0.99}
            >
              <View className="gap-1.5">
                <Text className="text-[10px] font-bold uppercase tracking-widest text-ink-faint">Challenge</Text>
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm font-semibold text-ink">{activeChallenge.definition.name}</Text>
                  <Text className="text-xs text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
                    {activeChallenge.progress}/{activeChallenge.target}
                  </Text>
                </View>
                <Text className="text-xs leading-4 text-ink-mute">{activeChallenge.definition.description}</Text>
                <View className="mt-0.5 flex-row gap-1">
                  {Array.from({ length: activeChallenge.target }).map((_, i) => (
                    <View
                      key={i}
                      className={`h-1.5 flex-1 rounded-full ${i < activeChallenge.progress ? 'bg-ink-mute' : 'bg-rule'}`}
                    />
                  ))}
                </View>
              </View>
            </MotionPressable>
          )}

          <Text className="my-4 text-center text-sm font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
            <Text className="text-ink">{today.focusCount}</Text>
            <Text className="text-ink-mute"> {today.focusCount === 1 ? 'rep' : 'reps'} · </Text>
            <Text className="text-ink">{today.returned}</Text>
            <Text className="text-ink-mute"> {today.returned === 1 ? 'return' : 'returns'} · </Text>
            <Text className="text-ink">{todayUrges}</Text>
            <Text className="text-ink-mute"> {todayUrges === 1 ? 'urge' : 'urges'}</Text>
          </Text>

          {!recoveryActionLine && (
            <Button onPress={onCustomizeRep} variant="secondary" className="mb-8 w-full">Plan session</Button>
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
            <View className="mb-4 w-full rounded-lg border border-clay/25 bg-clay/10 px-3 py-2.5">
              <Text className="text-center text-xs leading-5 text-clay">
                You showed up {progression.brokenStreak} days straight. Every finish line is a starting line. Start again.
              </Text>
            </View>
          )}

        </View>

        <View className="flex-row gap-3 pb-2">
          <MotionPressable
            onPress={() => setShowCloseDayConfirm(true)}
            accessibilityRole="button"
            accessibilityLabel="Close Day"
            className="min-h-12 flex-1 flex-row items-center justify-center gap-2 rounded-lg border border-rule bg-paper-lift px-4 py-3"
            pressScale={0.97}
          >
            <Moon size={16} color="#6b6560" />
            <Text className="text-sm font-bold text-ink">Close Day</Text>
          </MotionPressable>
        </View>
        {userState.lastShutdownDate && <Button variant="ghost" onPress={onUndoShutdownClick}>Undo Shutdown</Button>}

        {ENABLE_DEV_TEST_CONTROLS && devOpen && (
          <View className="mt-4 rounded-lg border border-rule bg-paper-lift p-3">
            <Text className="mb-3 text-xs font-bold uppercase tracking-widest text-ink-faint">Dev tools</Text>
            <View className="flex-row gap-3">
              <Button variant="secondary" onPress={onSeedTestData} className="flex-1">Seed</Button>
              <Button variant="danger" onPress={onClearTestData} className="flex-1">Clear</Button>
              <Button variant="danger" onPress={onResetOnboarding} className="flex-1">Onboard</Button>
            </View>
          </View>
        )}
      </Screen>
      <ConfirmSheet
        visible={showCloseDayConfirm}
        title="Done for today?"
        description="You can come back any time. Closing the day parks tomorrow's first task."
        confirmLabel="Close the day"
        cancelLabel="Not yet"
        onConfirm={() => { setShowCloseDayConfirm(false); onShutdownClick(); }}
        onCancel={() => setShowCloseDayConfirm(false)}
      />
      <LevelProgressionSheet
        visible={showLevelSheet}
        onClose={() => setShowLevelSheet(false)}
        currentLevel={stamina.level}
        completionsHit={stamina.completionsHit}
        completionsRequired={stamina.completionsRequired}
      />
      <FocusTankSheet
        visible={showFocusTankSheet}
        sessions={userState.sessions}
        onClose={() => setShowFocusTankSheet(false)}
      />
      <FocusTankInfoModal
        visible={showFocusTankInfo}
        onClose={() => setShowFocusTankInfo(false)}
      />
    </View>
  );
}

function StreakChip({ streak, onPress }: { streak: number; onPress?: () => void }) {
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
      <MotionPressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${streak}-day streak`}
        className="flex-row items-center gap-1.5 rounded-full border border-clay/40 bg-clay/15 px-3 py-1.5"
        pressScale={0.95}
      >
        <Flame size={16} color="#a37a4f" fill="#a37a4f" />
        <Text className="text-sm font-bold text-clay" style={{ fontVariant: ['tabular-nums'] }}>{streak}</Text>
      </MotionPressable>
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

function PostRecoveryNudge({
  onStart,
  onDismiss,
}: {
  onStart: (durationMinutes: number) => void;
  onDismiss?: () => void;
}) {
  return (
    <View className="mb-4 mt-1 w-full rounded-xl border border-sage/30 bg-sage/10 px-4 py-3">
      <View className="mb-2.5 flex-row items-start justify-between">
        <Text className="flex-1 pr-2 text-sm font-semibold leading-5 text-sage">
          Pressure's lower. Ready for a short one?
        </Text>
        {onDismiss && (
          <Pressable
            onPress={onDismiss}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Dismiss next-rep offer"
          >
            <Text className="text-base leading-5 text-sage/60">×</Text>
          </Pressable>
        )}
      </View>
      <View className="flex-row gap-2">
        <Pressable
          onPress={() => onStart(5)}
          accessibilityRole="button"
          accessibilityLabel="Start 5 minute rep"
          className="flex-1 items-center justify-center rounded-lg border border-sage bg-sage px-3 py-2"
        >
          <Text className="text-sm font-bold text-paper">5m rep</Text>
        </Pressable>
        <Pressable
          onPress={() => onStart(10)}
          accessibilityRole="button"
          accessibilityLabel="Start 10 minute rep"
          className="flex-1 items-center justify-center rounded-lg border border-sage/50 bg-paper px-3 py-2"
        >
          <Text className="text-sm font-semibold text-sage">10m rep</Text>
        </Pressable>
      </View>
    </View>
  );
}
