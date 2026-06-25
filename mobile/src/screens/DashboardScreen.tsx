import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { FocusTankSheet } from '../shared/components/FocusTankSheet';
import { LevelProgressionSheet } from '../shared/components/LevelProgressionSheet';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { CalendarDays, ChevronRight, Flame, LifeBuoy, Moon, SlidersHorizontal } from 'lucide-react-native';
import { AppText, Button, Card, Screen } from '../components';
import { StaminaRing } from '../shared/components/StaminaRing';
import { todayKeyFromTime } from '../shared/lib/dateTime';
import { getQuickRepDefaults, getRecommendedSession, SessionRecommendation } from '../shared/lib/recommendation';
import { getTodaySummary } from '../shared/lib/todaySummary';
import { getProgressionInfo, resolveTrainingDays } from '../shared/lib/progression';
import { ActiveChallengeView, getActiveChallengeViews } from '../shared/lib/challenges';
import { getDailyCapacityRemaining, getDailyCapacityPoints, calculateDailyLoad } from '../shared/lib/load';
import { getModeLabel } from '../shared/constants/session';
import { getStaminaTracking } from '../shared/lib/stamina';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../shared/lib/fonts';
import { ScheduledRep, SessionData, UserState } from '../shared/types';
import { LastSavedReward } from './types';
import { MotionPressable } from '../shared/components/MotionPressable';

const ENABLE_DEV_TEST_CONTROLS = true;
const DASHBOARD_RING_SIZE = 236;
const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

// Returns the first scheduled rep that is due right now (0–60 min window).
function getDueScheduledRep(reps: ScheduledRep[]): ScheduledRep | null {
  const now = new Date();
  const today = now.getDay();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  for (const rep of reps) {
    if (!rep.enabled) continue;
    if (!rep.daysOfWeek.includes(today)) continue;
    const repMins = rep.hour * 60 + rep.minute;
    if (nowMins >= repMins && nowMins - repMins <= 60) return rep;
  }
  return null;
}

const dashboardStyles = StyleSheet.create({
  ringDepth: {
    shadowColor: '#2a1a18',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 2,
  },
  focusTrack: {
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(92, 133, 103, 0.22)',
  },
  focusFill: {
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(30, 23, 20, 0.12)',
  },
  primaryButtonShadow: {
    backgroundColor: '#8c2824',
    borderRadius: 13,
    paddingBottom: 5,
    shadowColor: '#8c2824',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  challengeCard: {
    shadowColor: '#a37a4f',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 1,
  },
  resetButtonShadow: {
    backgroundColor: '#4f7259',
    borderRadius: 13,
    paddingBottom: 5,
    shadowColor: '#3d5c47',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
});

function getDashboardTodayStats(sessions: SessionData[]) {
  const todayKey = todayKeyLocal();
  const todaysSessions = sessions.filter(session => todayKeyFromTime(session.startTime) === todayKey);
  const todayFocusMinutes = todaysSessions
    .filter(session => !session.isEmergencyUrge && session.mode !== 'Recovery')
    .reduce((sum, session) => sum + Math.round((session.durationSeconds || 0) / 60), 0);
  const todayUrges = todaysSessions.reduce((sum, session) => {
    if (session.isEmergencyUrge) return sum + 1;
    return sum + (session.pauses?.filter(pause => pause.type === 'urge').length || 0);
  }, 0);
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

function getScheduledRepMode(rep: ScheduledRep) {
  if (rep.depth === 'Shallow') return 'Shallow';
  if (rep.mode === 'Intense') return 'Deep Work';
  return rep.mode || 'Moderate';
}

function formatScheduledRepTime(rep: ScheduledRep) {
  const hour12 = rep.hour % 12 === 0 ? 12 : rep.hour % 12;
  return `${hour12}:${String(rep.minute).padStart(2, '0')} ${rep.hour < 12 ? 'AM' : 'PM'}`;
}

function formatScheduledRepDays(rep: ScheduledRep) {
  if (rep.daysOfWeek.length === 7) return 'Every day';
  if (rep.daysOfWeek.length === 5 && rep.daysOfWeek.every(day => day >= 1 && day <= 5)) return 'Weekdays';
  return rep.daysOfWeek.map(day => DAY_LABELS[day]).join(' / ');
}

function sortScheduledReps(reps: ScheduledRep[]) {
  const now = new Date();
  const currentDay = now.getDay();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  return [...reps].sort((a, b) => nextRepOffset(a, currentDay, currentMinutes) - nextRepOffset(b, currentDay, currentMinutes));
}

function nextRepOffset(rep: ScheduledRep, currentDay: number, currentMinutes: number) {
  if (rep.daysOfWeek.length === 0) return Number.MAX_SAFE_INTEGER;
  const repMinutes = rep.hour * 60 + rep.minute;
  return Math.min(...rep.daysOfWeek.map(day => {
    const dayOffset = (day - currentDay + 7) % 7;
    const minuteOffset = repMinutes - currentMinutes;
    return dayOffset === 0 && minuteOffset <= 0 ? minuteOffset + 7 * 24 * 60 : dayOffset * 24 * 60 + minuteOffset;
  }));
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
  onOpenDevTools,
  onOpenChallenge,
  openLadderSignal,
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
  onOpenDevTools: () => void;
  onOpenChallenge?: () => void;
  openLadderSignal?: number;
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
  const tomorrow = userState.tomorrowsTask;
  const showTomorrow = tomorrow && tomorrow.shutdownDate < todayKeyLocal();

  const { todayUrges } = getDashboardTodayStats(userState.sessions);

  // First-run state: onboarding done, no sessions yet, first real return not yet earned.
  const isFirstRun = userState.onboardingComplete &&
    userState.sessions.length === 0 &&
    !userState.preferences?.hasFirstRealReturn;
  const [dismissedFirstRun, setDismissedFirstRun] = useState(false);
  const [firstRunDuration, setFirstRunDuration] = useState(5);
  const showFirstRun = isFirstRun && !dismissedFirstRun;
  const activeChallenge = getActiveChallengeViews(userState).find(v => !v.isComplete);
  const likelyEscapeRoute = quickRep.predictedEscapeRoute && quickRep.predictedEscapeRoute !== 'None'
    ? quickRep.predictedEscapeRoute === 'Other' && userState.preferences?.customDefaultEscapeRoute
      ? userState.preferences.customDefaultEscapeRoute
      : quickRep.predictedEscapeRoute
    : today.latestRoute || today.mainRoute || (
      userState.preferences?.defaultEscapeRoute && userState.preferences.defaultEscapeRoute !== 'None'
        ? userState.preferences.defaultEscapeRoute === 'Other' && userState.preferences.customDefaultEscapeRoute
          ? userState.preferences.customDefaultEscapeRoute
          : userState.preferences.defaultEscapeRoute
        : null
    );

  const contextLine = today.focusCount === 0
      ? 'First rep today'
      : `Rep ${today.focusCount + 1} today`;
  const actionReasonLine = quickRep.reason;
  const recoveryActionLine = recommended.kind === 'recovery' ? getRecoveryActionReason(recommended) : null;
  const upcomingScheduledReps = sortScheduledReps((userState.preferences?.scheduledReps || []).filter(rep => rep.enabled)).slice(0, 2);
  const dueRep = getDueScheduledRep(userState.preferences?.scheduledReps || []);
  const startLabel = dueRep
    ? `Start ${dueRep.label?.trim() || dueRep.category || 'Focus'} rep`
    : 'Start Rep';
  const startAction = dueRep
    ? () => onStartRep({
        goal: dueRep.label?.trim() || '',
        type: 'focus',
        mode: dueRep.mode ?? quickRep.mode,
        depth: dueRep.depth ?? quickRep.depth,
        durationMinutes: dueRep.durationMinutes,
        reason: `Scheduled at ${dueRep.hour % 12 || 12}:${String(dueRep.minute).padStart(2, '0')} ${dueRep.hour >= 12 ? 'PM' : 'AM'}`,
        predictedEscapeRoute: dueRep.escapeRoute,
      })
    : () => onStartRep(quickRep);
  const [devTapCount, setDevTapCount] = useState(0);
  const devTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showFocusTankSheet, setShowFocusTankSheet] = useState(false);
  const [showLevelSheet, setShowLevelSheet] = useState(false);

  // Open the Stamina Ladder when the parent signals (e.g. from the level-up milestone CTA).
  useEffect(() => {
    if (openLadderSignal) setShowLevelSheet(true);
  }, [openLadderSignal]);

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <View className="mb-3 flex-row items-center justify-between">
          <Pressable onPress={() => {
              if (!ENABLE_DEV_TEST_CONTROLS) return;
              if (devTapTimer.current) clearTimeout(devTapTimer.current);
              const next = devTapCount + 1;
              if (next >= 5) {
                setDevTapCount(0);
                onOpenDevTools();
              } else {
                setDevTapCount(next);
                devTapTimer.current = setTimeout(() => setDevTapCount(0), 1500);
              }
            }}>
            <View className="flex-row items-center">
              <Image
                source={require('../../tempologoV2.png')}
                style={{ width: 68, height: 68, marginLeft: -8, marginRight: -2 }}
                resizeMode="contain"
              />
              <Text
                className="text-ink"
                style={{ fontFamily: DISPLAY_FONT, fontWeight: '500', fontSize: 24, lineHeight: 30, paddingBottom: 2 }}
              >
                Tempo
              </Text>
            </View>
          </Pressable>
          <View className="flex-row items-center gap-3">
            {progression.streak > 0 && <StreakChip streak={progression.streak} onPress={() => setShowLevelSheet(true)} />}
            <MotionPressable
              onPress={onEmergencyClick}
              accessibilityRole="button"
              accessibilityLabel="Emergency urge, open urge surf"
              hitSlop={6}
              className="h-11 w-11 items-center justify-center rounded-full border border-rust/30 bg-rust/10"
            >
              <LifeBuoy size={19} color="#c2380a" />
            </MotionPressable>
          </View>
        </View>

        <View className="pb-4">
          {/* Ring + tank + stats dim when first-run banner is active */}
          <View style={showFirstRun ? { opacity: 0.35 } : undefined}>
          <View className="mb-3 items-center">
            <MotionPressable
              onPress={() => setShowLevelSheet(true)}
              accessibilityRole="button"
              accessibilityLabel={`Level ${stamina.level} stamina ring. Tap to view level progression.`}
              pressScale={0.98}
              className="items-center justify-center"
            >
              <View
                style={[
                  {
                    width: DASHBOARD_RING_SIZE,
                    height: DASHBOARD_RING_SIZE,
                    borderRadius: DASHBOARD_RING_SIZE / 2,
                    backgroundColor: '#f8f2e6',
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                  dashboardStyles.ringDepth,
                ]}
              >
                <StaminaRing
                  durationMinutes={stamina.currentDurationTarget}
                  completionsHit={stamina.completionsHit}
                  completionsRequired={stamina.completionsRequired}
                  level={stamina.level}
                  isMaxLevel={stamina.isMaxLvl}
                  reachTarget={stamina.reachTarget}
                  loggedToday={today.focusCount > 0}
                  size={DASHBOARD_RING_SIZE}
                />
              </View>
            </MotionPressable>
          </View>

          <View className="mb-3 w-full">
            {/* Entire widget → breakdown. Original layout preserved exactly. */}
            <MotionPressable
              onPress={() => setShowFocusTankSheet(true)}
              accessibilityRole="button"
              accessibilityLabel="View today's focus load breakdown."
              pressScale={0.99}
            >
              <View className="pb-1 pt-0.5">
                <View className="flex-row items-center justify-between">
                  <Text className="text-[10px] font-bold uppercase tracking-widest text-ink">
                    Focus tank
                  </Text>
                  <Text className="font-semibold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
                    <Text className="text-sm">{capacityRemaining}%</Text>
                    <Text className="text-[11px] font-normal text-ink-mute"> · {ptsRemaining} of {dailyCap} pts</Text>
                  </Text>
                </View>
              </View>
              <View className="pb-1">
                <View className="h-[7px] w-full overflow-hidden rounded-full bg-rule" style={dashboardStyles.focusTrack}>
                  <View
                    style={[
                      {
                        width: `${capacityRemaining}%`,
                        height: 7,
                        borderRadius: 999,
                        backgroundColor: capacityRemaining >= 60 ? '#5c8567' : capacityRemaining >= 30 ? '#a37a4f' : '#b04a2a',
                      },
                      dashboardStyles.focusFill,
                    ]}
                  />
                </View>
              </View>
            </MotionPressable>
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
          </View>{/* end dimming wrapper */}

          {/* First-run banner: replaces the normal CTA area until the first rep is started or dismissed */}
          {showFirstRun ? (
            <FirstRunBanner
              duration={firstRunDuration}
              escapeRoute={userState.preferences?.defaultEscapeRoute}
              quickRep={quickRep}
              onChangeDuration={setFirstRunDuration}
              onStart={() => onStartRep({ ...quickRep, durationMinutes: firstRunDuration })}
              onDismiss={() => setDismissedFirstRun(true)}
            />
          ) : recoveryActionLine ? (
            <>
              <View className="mb-3 border-y border-rule/70 py-3">
                <View className="flex-1">
                  <Text className="text-[12px] font-semibold uppercase tracking-wide text-clay">Recovery suggested</Text>
                  <Text className="mt-1 text-base font-semibold leading-5 text-ink-mute">{recoveryActionLine}</Text>
                </View>
              </View>

              <View style={dashboardStyles.resetButtonShadow}>
                <MotionPressable
                  onPress={onRecoveryClick}
                  accessibilityRole="button"
                  accessibilityLabel="Start a recovery reset"
                  className="h-[68px] w-full items-center justify-center rounded-xl bg-sage px-6"
                  pressScale={0.985}
                >
                  <Text
                    className="text-center text-paper"
                    style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 22, lineHeight: 28, letterSpacing: 0.2, paddingBottom: 2 }}
                  >
                    Start Reset
                  </Text>
                  <Text className="mt-0.5 text-center text-xs font-semibold uppercase tracking-widest text-paper/75">
                    Clear the pressure
                  </Text>
                </MotionPressable>
              </View>

              <MotionPressable
                onPress={onCustomizeRep}
                accessibilityRole="button"
                accessibilityLabel="Plan session"
                className="mt-2.5 h-[54px] w-full flex-row items-center justify-center gap-2 rounded-xl border border-rule bg-paper-lift"
                pressScale={0.985}
              >
                <SlidersHorizontal size={15} color="#2a2521" />
                <Text className="text-sm font-bold text-ink">Plan session</Text>
              </MotionPressable>
            </>
          ) : (
            <>
              <View className="mb-3 border-y border-rule/70 py-3">
                <View className="flex-row items-start justify-between gap-4">
                  <View className="flex-1">
                    {dueRep ? (
                      <>
                        <Text className="text-[12px] font-semibold uppercase tracking-wide text-ember">Scheduled rep</Text>
                        <Text className="mt-1 text-base font-semibold text-ink">{dueRep.label?.trim() || dueRep.category || 'Focus rep'}</Text>
                        <Text className="mt-1 text-sm leading-5 text-ink-mute">
                          {dueRep.escapeRoute && dueRep.escapeRoute !== 'None'
                            ? `Escape route: ${dueRep.escapeRoute}`
                            : `${getModeLabel(dueRep.mode ?? quickRep.mode)} · ${dueRep.depth ?? 'Deep'}`}
                        </Text>
                      </>
                    ) : (
                      <>
                        <Text className="text-[12px] font-semibold uppercase tracking-wide text-ink-mute">Next rep</Text>
                        <Text className="mt-1 text-base font-semibold text-ink">{contextLine}</Text>
                        <Text className="mt-1 text-sm leading-5 text-ink-mute">
                          {likelyEscapeRoute
                            ? `Likely escape route: ${likelyEscapeRoute}`
                            : `${getModeLabel(quickRep.mode)} rep, tuned to your current range.`}
                        </Text>
                      </>
                    )}
                  </View>
                  <View className="items-end">
                    <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, fontSize: 38, lineHeight: 40, fontVariant: ['tabular-nums'] }}>
                      {(dueRep ? dueRep.durationMinutes : quickRep.durationMinutes)}m
                    </Text>
                    <Text className="mt-1 text-[11px] font-bold uppercase tracking-widest text-ink-faint">
                      {getModeLabel(dueRep?.mode ?? quickRep.mode)}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={dashboardStyles.primaryButtonShadow}>
                <MotionPressable
                  onPress={startAction}
                  accessibilityRole="button"
                  accessibilityLabel={startLabel}
                  className="h-[68px] w-full items-center justify-center rounded-xl bg-ember px-6"
                  pressScale={0.985}
                >
                  <Text
                    className="text-center text-paper"
                    style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 22, lineHeight: 28, letterSpacing: 0.2, paddingBottom: 2 }}
                  >
                    {startLabel}
                  </Text>
                  <Text className="mt-0.5 text-center text-xs font-semibold uppercase tracking-widest text-paper/75">
                    {dueRep
                      ? `${dueRep.durationMinutes}m · ${getModeLabel(dueRep.mode ?? quickRep.mode)}`
                      : `${quickRep.durationMinutes}m · ${getModeLabel(quickRep.mode)}`}
                  </Text>
                </MotionPressable>
              </View>

              <MotionPressable
                onPress={onCustomizeRep}
                accessibilityRole="button"
                accessibilityLabel="Plan session"
                className="mt-2.5 h-[54px] w-full flex-row items-center justify-center gap-2 rounded-xl border border-rule bg-paper-lift"
                pressScale={0.985}
              >
                <SlidersHorizontal size={15} color="#2a2521" />
                <Text className="text-sm font-bold text-ink">Plan session</Text>
              </MotionPressable>
            </>
          )}

          {activeChallenge && (
            <DashboardChallengeCard
              challenge={activeChallenge}
              onOpenChallenge={onOpenChallenge}
            />
          )}

          {upcomingScheduledReps.length > 0 && (
            <View className="mt-3">
              <ScheduledRepPreview reps={upcomingScheduledReps} />
            </View>
          )}

          {showPostRecoveryNudge && onStartPostRecoveryRep && (
            <PostRecoveryNudge
              onStart={onStartPostRecoveryRep}
              onDismiss={onDismissPostRecoveryNudge}
            />
          )}

          <Text className="mb-2 mt-2 text-center text-sm font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
            <Text className="text-ink">{today.focusCount}</Text>
            <Text className="text-ink-mute"> {today.focusCount === 1 ? 'rep' : 'reps'} · </Text>
            <Text className="text-ink">{today.returned}</Text>
            <Text className="text-ink-mute"> {today.returned === 1 ? 'return' : 'returns'} · </Text>
            <Text className="text-ink">{todayUrges}</Text>
            <Text className="text-ink-mute"> {todayUrges === 1 ? 'urge' : 'urges'}</Text>
          </Text>

          {stamina.recentlySoftened && (
            <View className="mb-4 w-full rounded-lg border border-sage/30 bg-sage/10 px-3 py-2">
              <Text className="text-center text-xs leading-5 text-sage">
                Easing back to {stamina.currentDurationTarget}m. Re-earn {stamina.reachTarget}m when you're ready.
              </Text>
            </View>
          )}

          {!stamina.recentlySoftened && stamina.consistentlyDrained && (
            <View className="mb-4 w-full rounded-lg border border-clay/30 bg-clay/10 px-3 py-2">
              <Text className="text-center text-xs leading-5 text-clay">
                Your last few reps left you drained. Try a shorter target or a recovery reset before pushing again.
              </Text>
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


        </View>

        <View className="flex-row gap-3 pb-2">
          <MotionPressable
            onPress={onShutdownClick}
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
      </Screen>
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
    </View>
  );
}

function ScheduledRepPreview({ reps }: { reps: ScheduledRep[] }) {
  const now = new Date();
  const today = now.getDay();
  const nowMins = now.getHours() * 60 + now.getMinutes();

  function repStatus(rep: ScheduledRep): 'now' | number | null {
    if (!rep.daysOfWeek.includes(today)) return null;
    const repMins = rep.hour * 60 + rep.minute;
    if (nowMins >= repMins && nowMins - repMins <= 60) return 'now';
    const minsUntil = repMins - nowMins;
    if (minsUntil > 0 && minsUntil <= 20) return minsUntil;
    return null;
  }

  return (
    <Card className="mb-4 border-rule bg-paper-lift">
      <View className="mb-3 flex-row items-center gap-2">
        <View className="h-8 w-8 items-center justify-center rounded-lg border border-rule bg-paper">
          <CalendarDays size={15} color="#5c8567" />
        </View>
        <View className="flex-1">
          <Text className="text-sm font-bold text-ink">Scheduled reps</Text>
          <Text className="text-xs text-ink-mute">Next planned focus blocks</Text>
        </View>
      </View>
      {reps.map((rep, idx) => {
        const status = repStatus(rep);
        return (
          <View key={rep.id} className={`py-2 ${idx === reps.length - 1 ? '' : 'border-b border-rule'}`}>
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1">
                <Text className="text-sm font-semibold text-ink">{rep.label?.trim() || rep.category || 'Focus rep'}</Text>
                <Text className="mt-0.5 text-xs text-ink-mute">
                  {rep.durationMinutes}m / {getScheduledRepMode(rep)} / {formatScheduledRepDays(rep)}
                </Text>
              </View>
              <View className="items-end gap-1">
                <Text className="text-sm font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{formatScheduledRepTime(rep)}</Text>
                {status === 'now' && (
                  <View className="rounded-full bg-ember/15 px-2 py-0.5">
                    <Text className="text-[10px] font-bold uppercase tracking-wide text-ember">Now</Text>
                  </View>
                )}
                {typeof status === 'number' && (
                  <View className="rounded-full bg-clay/15 px-2 py-0.5">
                    <Text className="text-[10px] font-bold uppercase tracking-wide text-clay">In {status}m</Text>
                  </View>
                )}
              </View>
            </View>
          </View>
        );
      })}
    </Card>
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

function DashboardChallengeCard({
  challenge,
  onOpenChallenge,
}: {
  challenge: ActiveChallengeView;
  onOpenChallenge?: () => void;
}) {
  return (
    <MotionPressable
      onPress={() => onOpenChallenge?.()}
      accessibilityRole="button"
      accessibilityLabel={`Open Stats for challenge ${challenge.definition.name}.`}
      className="mt-3 w-full rounded-xl border border-rule bg-paper-lift px-3 py-2"
      pressScale={0.99}
      style={dashboardStyles.challengeCard}
    >
      <View className="gap-1.5">
        <View className="flex-row items-center justify-between gap-3">
          <View className="min-w-0 flex-1">
            <Text className="text-[10px] font-bold uppercase tracking-widest text-ink-faint">Challenge</Text>
            <Text numberOfLines={1} className="mt-0.5 text-sm font-semibold leading-5 text-ink">
              {challenge.definition.name}
            </Text>
          </View>
          <View className="flex-row items-center gap-1">
            <Text className="text-xs font-semibold text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
              {challenge.progress}/{challenge.target}
            </Text>
            <ChevronRight size={14} color="#867f78" />
          </View>
        </View>
        <View className="flex-row gap-1.5">
          {Array.from({ length: challenge.target }).map((_, i) => (
            <View
              key={i}
              className={`h-1.5 flex-1 rounded-full ${i < challenge.progress ? 'bg-sage' : 'bg-rule'}`}
            />
          ))}
        </View>
      </View>
    </MotionPressable>
  );
}

const FIRST_RUN_DURATIONS = [3, 5, 10, 15] as const;

function FirstRunBanner({
  duration,
  escapeRoute,
  quickRep,
  onChangeDuration,
  onStart,
  onDismiss,
}: {
  duration: number;
  escapeRoute?: string;
  quickRep: ReturnType<typeof getQuickRepDefaults>;
  onChangeDuration: (d: number) => void;
  onStart: () => void;
  onDismiss: () => void;
}) {
  const routeLine = escapeRoute && escapeRoute !== 'None'
    ? `You said ${escapeRoute.toLowerCase()} pulls you — let's see you return.`
    : 'Your focus muscle grows here.';

  const openCustomDuration = () => {
    const apply = (n: number) => {
      const minutes = Math.min(180, Math.max(1, Math.round(n)));
      onChangeDuration(minutes);
    };
    if (Alert.prompt) {
      Alert.prompt('Custom duration', 'Minutes (1–180)',
        [{ text: 'Cancel', style: 'cancel' }, { text: 'Use', onPress: (v?: string) => { const n = Number(v); if (Number.isFinite(n) && n >= 1) apply(n); } }],
        'plain-text', String(duration), 'numeric');
      return;
    }
    if (typeof window !== 'undefined') {
      const v = window.prompt('Custom duration in minutes (1–180)', String(duration));
      if (v == null) return;
      const n = Number(v);
      if (Number.isFinite(n) && n >= 1) apply(n);
    }
  };
  return (
    <View>
      <View className="mb-3 border-y border-rule/70 py-3">
        <View className="flex-row items-start justify-between gap-4">
          <View className="flex-1">
            <Text className="text-[12px] font-semibold uppercase tracking-wide text-ink-mute">Your first rep</Text>
            <Text className="mt-1 text-base font-semibold text-ink">Start here.</Text>
            <Text className="mt-1 text-sm leading-5 text-ink-mute">{routeLine}</Text>
          </View>
          <View className="items-end">
            <Text
              className="text-ink"
              style={{ fontFamily: DISPLAY_FONT, fontSize: 38, lineHeight: 40, fontVariant: ['tabular-nums'] }}
            >
              {duration}m
            </Text>
            <Text className="mt-1 text-[11px] font-bold uppercase tracking-widest text-ink-faint">
              {getModeLabel(quickRep.mode)}
            </Text>
          </View>
        </View>
        {/* Simple inline duration picker */}
        <View className="mt-3 flex-row gap-2">
          {FIRST_RUN_DURATIONS.map(d => (
            <Pressable
              key={d}
              onPress={() => onChangeDuration(d)}
              accessibilityRole="button"
              accessibilityState={{ selected: d === duration }}
              className={`flex-1 items-center justify-center rounded-lg border py-2 ${
                d === duration ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift'
              }`}
            >
              <Text className={`text-sm font-semibold ${d === duration ? 'text-ember' : 'text-ink-mute'}`}>
                {d}m
              </Text>
            </Pressable>
          ))}
        </View>
        {/* Alert.prompt is iOS-only; window.prompt is web-only — no-op on Android */}
        {Platform.OS !== 'android' && <Pressable
          onPress={openCustomDuration}
          accessibilityRole="button"
          accessibilityLabel="Custom duration"
          className="mt-2 items-center py-1"
        >
          <Text className={`text-sm font-semibold ${
            !FIRST_RUN_DURATIONS.includes(duration as typeof FIRST_RUN_DURATIONS[number])
              ? 'text-ember'
              : 'text-ink-faint'
          }`}>
            {!FIRST_RUN_DURATIONS.includes(duration as typeof FIRST_RUN_DURATIONS[number])
              ? `Custom: ${duration}m`
              : 'Custom duration…'}
          </Text>
        </Pressable>}
      </View>

      <View style={dashboardStyles.primaryButtonShadow}>
        <MotionPressable
          onPress={onStart}
          accessibilityRole="button"
          accessibilityLabel="Start your first rep"
          className="h-[68px] w-full items-center justify-center rounded-xl bg-ember px-6"
          pressScale={0.985}
        >
          <Text
            className="text-center text-paper"
            style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 22, lineHeight: 28, letterSpacing: 0.2, paddingBottom: 2 }}
          >
            Start your first rep
          </Text>
          <Text className="mt-0.5 text-center text-xs font-semibold uppercase tracking-widest text-paper/75">
            {duration}m · {getModeLabel(quickRep.mode)}
          </Text>
        </MotionPressable>
      </View>

      <Pressable
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Skip for now"
        className="mt-3 h-11 w-full items-center justify-center"
      >
        <Text className="text-sm font-semibold text-ink-faint">Skip for now</Text>
      </Pressable>
    </View>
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
