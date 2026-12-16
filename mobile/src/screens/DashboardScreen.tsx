import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { FocusTankSheet } from '../shared/components/FocusTankSheet';
import { LevelProgressionSheet } from '../shared/components/LevelProgressionSheet';
import { ArrowLeft, CalendarDays, ChevronRight, LifeBuoy, Moon, Pencil, Play, SlidersHorizontal, X } from 'lucide-react-native';
import { AppText, Button, Card, Screen } from '../components';
import { StaminaRing } from '../shared/components/StaminaRing';
import { formatDurationLabel, todayKey, todayKeyFromTime } from '../shared/lib/dateTime';
import { getQuickRepDefaults, getRecommendedSession, SessionRecommendation } from '../shared/lib/recommendation';
import { getTodaySummary } from '../shared/lib/todaySummary';
import { getWeeklyConsistency } from '../shared/lib/weeklyConsistency';
import { ActiveChallengeView, getActiveChallengeViews } from '../shared/lib/challenges';
import { getDailyCapacityRemaining, getDailyCapacityPoints, calculateDailyLoad } from '../shared/lib/load';
import { getFocusTankCapacityFill } from '../shared/lib/focusTankBreakdown';
import { getModeLabel } from '../shared/constants/session';
import type { RepStartSource } from '../shared/constants/posthog';
import { capStaminaForPlan, getStaminaTracking, isLevelLocked, STAMINA_LEVELS } from '../shared/lib/stamina';
import { isPremiumUser } from '../shared/lib/premium';
import { UpgradePaywallSheet } from '../shared/components/UpgradePaywallSheet';
import { PaywallPlan } from '../shared/constants/paywall';
import { type RevenueCatPlanDetails, type RevenueCatResult } from '../modules/revenueCat';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD, TYPE_STYLES } from '../shared/lib/fonts';
import { getLayoutScale, scaled } from '../shared/lib/layoutScale';
import { formatScheduledRepDays, formatScheduledRepTime, getDueScheduledRep, getScheduledRepModeLabel, isScheduledRepDueNow, withScheduledRepWeekdayStarts, SCHEDULED_REP_DAY_LABELS, SCHEDULED_REP_INTENSITY_STOPS, type ScheduledRepIntensity, sortScheduledReps } from '../shared/lib/scheduledRep';
import { ScheduledRep, SessionMode, UserState } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DurationPickerSheet } from '../shared/components/DurationPickerSheet';
import { TempoLogo } from '../shared/components/TempoLogo';
import { getDefaultEscapeRoutes } from '../shared/lib/escapeRoutes';
import { motion, useReducedMotionPreference } from '../shared/lib/motion';
import { COLORS } from '../shared/lib/colors';
import { canUndoShutdownHere } from '../shared/lib/shutdownCompletion';
import { START_BLOCK_COPY, type StartRepBlock } from '../shared/lib/startRepGate';
import { formatPlanFocusLabel, formatPlanTime, getPlanTiming } from '../shared/lib/planEditor';
import { getDashboardNextPlan, type PlanCalendarEntry } from '../shared/lib/repsCalendar';
import { dayKeyToLocalNoonDate, getLocalDayKey } from '../shared/lib/calendar';
import { format } from 'date-fns';

const DASHBOARD_RING_SIZE = 236;
const TANK_FILL_DURATION_MS = 500;
const DASHBOARD_SECTION_ENTER_MS = 180;
const DASHBOARD_FOCUS_TANK_ENTER_DELAY_MS = motion.duration.press;
const DASHBOARD_CTA_ENTER_DELAY_MS = 120;
const TODAY_STAT_FADE_MS = 150;

const dashboardStyles = StyleSheet.create({
  ringDepth: {
    shadowColor: COLORS.ink,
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
    paddingBottom: 4,
    borderRadius: 13,
    shadowColor: '#8c2824',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  repAction: {
    minHeight: 68,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  challengeCard: {
    shadowColor: '#a37a4f',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 1,
  },
  resetButtonShadow: {
    paddingBottom: 5,
    borderRadius: 13,
    shadowColor: COLORS.sageDeep,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
});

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
  dayKey,
  onStartRep,
  onCustomizeRep,
  onRecoveryClick,
  onShutdownClick,
  onUndoShutdownClick,
  onEmergencyClick,
  onResumeTomorrowsTask,
  onDismissTomorrowsTask,
  onOpenChallenge,
  onOpenDevTools,
  openLadderSignal,
  onStartPlan,
  onOpenReps,
  onSaveScheduledRep,
  onDismissRingCoachmark,
  isActive = true,
  hasPremiumEntitlement = false,
  onUpgrade,
  onRestorePurchases,
  revenueCatPlanDetails,
  startRepBlock = null,
  showHistoryRestoreNotice = false,
  onSignIn,
}: {
  userState: UserState;
  /** Shared local-day key from AppRoot; changes at midnight and on foreground. */
  dayKey?: string;
  onStartRep: (defaults: SessionRecommendation, source: RepStartSource) => void;
  onCustomizeRep: () => void;
  onRecoveryClick: () => void;
  onShutdownClick: () => void;
  onUndoShutdownClick: () => void;
  onEmergencyClick: () => void;
  onResumeTomorrowsTask: () => void;
  onDismissTomorrowsTask: () => void;
  onOpenChallenge?: () => void;
  /** __DEV__ only: 5 quick taps on the logo open the seed menu. */
  onOpenDevTools?: () => void;
  openLadderSignal?: number;
  onStartPlan: (entry: PlanCalendarEntry) => void;
  onOpenReps: () => void;
  onSaveScheduledRep?: (rep: ScheduledRep) => void;
  /** Why Home cannot start a rep yet, or null when it can. See getStartRepBlock. */
  startRepBlock?: StartRepBlock | null;
  /** Signed in, no local history, and the account pull failed: say so instead of showing zeros. */
  showHistoryRestoreNotice?: boolean;
  onSignIn?: () => void;
  /** Persists preferences.hasSeenRingCoachmark = true; wire in AppRoot to a setUserState/preferences update. */
  onDismissRingCoachmark?: () => void;
  /** Whether the Home tab is the pager's current tab. AppRoot keeps every
   * tab mounted (just panned off to the side), so a Modal-based sheet opened
   * here stays presented above whichever tab becomes active next unless it's
   * explicitly closed on a tab switch (F-068). */
  isActive?: boolean;
  hasPremiumEntitlement?: boolean;
  onUpgrade?: (plan: PaywallPlan) => Promise<RevenueCatResult | void>;
  onRestorePurchases?: () => Promise<RevenueCatResult>;
  revenueCatPlanDetails?: RevenueCatPlanDetails | null;
}) {
  const [now, setNow] = useState(() => new Date());
  const logoTapsRef = useRef({ count: 0, last: 0 });
  const onLogoTap = () => {
    const t = Date.now();
    const taps = logoTapsRef.current;
    taps.count = t - taps.last < 600 ? taps.count + 1 : 1;
    taps.last = t;
    if (taps.count >= 5) { taps.count = 0; onOpenDevTools?.(); }
  };
  const premium = isPremiumUser(userState.preferences, hasPremiumEntitlement);
  const sessionAnalytics = useMemo(() => {
    const sessions = userState.sessions;
    const capacityRemaining = getDailyCapacityRemaining(sessions, premium);
    const dailyCap = getDailyCapacityPoints(sessions, premium);
    return {
      recommended: getRecommendedSession(userState, premium),
      quickRep: getQuickRepDefaults(userState, premium),
      today: getTodaySummary(sessions),
      consistency: getWeeklyConsistency(sessions, {
        targetDays: userState.preferences?.trainingFrequency,
        trainingFrequencyHistory: userState.preferences?.trainingFrequencyHistory,
      }),
      stamina: capStaminaForPlan(getStaminaTracking(sessions), premium),
      capacityRemaining,
      dailyCap,
      ptsRemaining: Math.max(0, Math.round(dailyCap - calculateDailyLoad(sessions))),
    };
    // dayKey is a dependency, not an input: every value here is scoped to
    // "today", so the memo must rebuild when the local calendar day rolls over
    // even though `sessions` has not changed.
  }, [userState.sessions, userState.preferences?.trainingFrequency, userState.preferences?.trainingFrequencyHistory, dayKey, premium]);
  const {
    recommended,
    quickRep,
    today,
    consistency,
    stamina,
    capacityRemaining,
    dailyCap,
    ptsRemaining,
  } = sessionAnalytics;
  const tankCapacityFill = getFocusTankCapacityFill(capacityRemaining);
  const tomorrow = userState.tomorrowsTask;
  const showTomorrow = tomorrow && tomorrow.shutdownDate < todayKey();

  // First-run state: onboarding done, no sessions yet, first real return not yet earned.
  const isFirstRun = userState.onboardingComplete &&
    userState.sessions.length === 0 &&
    !userState.preferences?.hasFirstRealReturn;
  const [dismissedFirstRun, setDismissedFirstRun] = useState(false);
  const [firstRunDuration, setFirstRunDuration] = useState(15);
  const [firstRunCustomDurationOpen, setFirstRunCustomDurationOpen] = useState(false);
  const showFirstRun = isFirstRun && !dismissedFirstRun;
  // One-time coachmark introducing the stamina ring, for returning users on a normal
  // Home view (not shown during the first-run banner). Local state hides it immediately
  // on dismiss without waiting for the persisted preferences round-trip.
  const [ringCoachmarkDismissedLocally, setRingCoachmarkDismissedLocally] = useState(false);
  const showRingCoachmark = !showFirstRun && !userState.preferences?.hasSeenRingCoachmark && !ringCoachmarkDismissedLocally;
  const handleDismissRingCoachmark = () => {
    setRingCoachmarkDismissedLocally(true);
    onDismissRingCoachmark?.();
  };
  const activeChallenge = useMemo(
    () => getActiveChallengeViews(userState).find(v => !v.isComplete),
    [userState.activeChallenges, userState.sessions],
  );
  const defaultRoute = getDefaultEscapeRoutes(userState.preferences)[0];
  const likelyEscapeRoute = today.latestRoute || today.mainRoute || (
    defaultRoute
      ? defaultRoute === 'Other' && userState.preferences?.customDefaultEscapeRoute
        ? userState.preferences.customDefaultEscapeRoute
        : defaultRoute
      : null
  );

  const contextLine = today.focusCount === 0
      ? 'First rep today'
      : `Rep ${today.focusCount + 1} today`;
  const actionReasonLine = quickRep.reason;
  const recoveryActionLine = recommended.kind === 'recovery' ? getRecoveryActionReason(recommended) : null;
  // One next plan (one-off or recurring) from today onward. Browsing and editing live in Reps.
  const nextPlan = useMemo(() => getDashboardNextPlan({
    plannedReps: userState.plannedReps ?? [],
    scheduledReps: userState.preferences?.scheduledReps ?? [],
    sessions: userState.sessions,
    todayDayKey: todayKey(now.getTime()),
  }), [userState.plannedReps, userState.preferences?.scheduledReps, userState.sessions, now]);
  // Recurring next plans keep the existing series editor here; one-off plans are edited in Reps.
  const nextSeries = nextPlan?.kind === 'recurring' ? nextPlan.scheduledRep ?? null : null;
  const [editingRep, setEditingRep] = useState<ScheduledRep | null>(null);
  const dueRep = getDueScheduledRep(userState.preferences?.scheduledReps || [], now, userState.sessions);
  const startLabel = dueRep
    ? `Start ${dueRep.label?.trim() || dueRep.category || 'Focus'} rep`
    : 'Start Rep';
  const startAction = dueRep
    ? () => onStartRep({
        goal: dueRep.label?.trim() || '',
        type: 'Focus',
        mode: dueRep.mode ?? quickRep.mode,
        depth: dueRep.depth ?? quickRep.depth,
        durationMinutes: dueRep.durationMinutes,
        // Without this the scheduled rep's category is dropped and the saved
        // session lands in Uncategorised.
        ...(dueRep.category ? { category: dueRep.category } : {}),
        reason: `Scheduled at ${dueRep.hour % 12 || 12}:${String(dueRep.minute).padStart(2, '0')} ${dueRep.hour >= 12 ? 'PM' : 'AM'}`,
        // Lets the due-occurrence check see this occurrence has been started/completed,
        // so it stops being offered again inside the same 60-minute due window.
        scheduledRepId: dueRep.id,
      }, 'scheduled')
    // F-140: this branch only renders/fires when recoveryActionLine is falsy
    // (see the `recoveryActionLine ? ... : (Next rep card)` split below), so
    // `recommended` is guaranteed non-Recovery-flavored here already -- no
    // extra fallback needed. Using `quickRep` here silently discarded
    // getRecommendedSession's real risk signals (overestimated-last-rep,
    // ACWR overreach, etc.), offering a HARDER session right after one broke
    // down. handleStartRecommended already normalizes an empty `goal`.
    : () => onStartRep(recommended, 'quick_rep');
  const [showFocusTankSheet, setShowFocusTankSheet] = useState(false);
  const startBlocked = startRepBlock !== null;
  const [showLevelSheet, setShowLevelSheet] = useState(false);
  const [levelPaywallOpen, setLevelPaywallOpen] = useState(false);
  const reduceMotion = useReducedMotionPreference();
  const { fontScale, width: viewportWidth } = useWindowDimensions();
  const stacked = fontScale > 1.5;
  const layoutScale = getLayoutScale(viewportWidth);
  const ringSize = scaled(DASHBOARD_RING_SIZE, layoutScale);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(interval);
  }, []);

  // AppRoot's pager keeps every tab mounted and just pans the inactive ones
  // off-screen (see AppRoot.tsx's tab track). A Modal-based sheet (iOS native
  // Modal) opened from here ignores that offset entirely and stays presented
  // above whichever tab becomes active next, so force-close local sheet
  // state whenever this tab stops being the active one (F-068).
  useEffect(() => {
    if (isActive) return;
    setShowFocusTankSheet(false);
    setShowLevelSheet(false);
    setLevelPaywallOpen(false);
    setEditingRep(null);
    // The first-run card's custom-duration picker (DurationPickerSheet) also
    // renders via DraggableSheet's presentInModal path, so it's subject to
    // the exact same native-Modal-escapes-tab-switch mechanism as the other
    // three sheets above -- missing it here left it floating over whichever
    // tab became active next, reachable by any first-time user (F-068).
    setFirstRunCustomDurationOpen(false);
  }, [isActive]);

  // Open the Stamina Ladder when the parent signals (e.g. from the level-up milestone CTA).
  useEffect(() => {
    if (openLadderSignal) setShowLevelSheet(true);
  }, [openLadderSignal]);

  const tankFillWidth = useSharedValue(capacityRemaining);
  useEffect(() => {
    tankFillWidth.value = reduceMotion
      ? capacityRemaining
      : withTiming(capacityRemaining, { duration: TANK_FILL_DURATION_MS });
  }, [capacityRemaining, reduceMotion, tankFillWidth]);
  const tankFillStyle = useAnimatedStyle(() => ({
    width: `${tankFillWidth.value}%` as any,
  }));

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <View className="mb-3 flex-row items-center justify-between" style={stacked ? { flexWrap: 'wrap', rowGap: 8 } : undefined}>
          <View>
            <View className="flex-row items-center">
              <View style={{ width: 68, height: 68, marginLeft: -8, marginRight: 0, alignItems: 'center', justifyContent: 'center' }}>
                <Pressable onPress={onLogoTap} disabled={!onOpenDevTools} accessible={false}>
                  <TempoLogo size={scaled(36, layoutScale)} />
                </Pressable>
              </View>
              <Text
                className="text-ink"
                maxFontSizeMultiplier={1.3}
                style={{ fontFamily: DISPLAY_FONT, fontWeight: '500', ...TYPE_STYLES.body24Loose, fontSize: scaled(TYPE_STYLES.body24Loose.fontSize, layoutScale), lineHeight: scaled(TYPE_STYLES.body24Loose.lineHeight, layoutScale), paddingBottom: 2 }}
              >
                Tempo
              </Text>
            </View>
          </View>
          <View className="flex-row items-center gap-3">
            <ConsistencyChip label={consistency.label} compactLabel={consistency.compactLabel} />
            <MotionPressable
              onPress={onEmergencyClick}
              accessibilityRole="button"
              accessibilityLabel="Emergency urge, open urge surf"
              hitSlop={6}
              style={{ height: 44, width: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: 'rgba(194, 56, 10, 0.3)', backgroundColor: 'rgba(194, 56, 10, 0.1)' }}
            >
              <LifeBuoy size={19} color="#c2380a" />
            </MotionPressable>
          </View>
        </View>

        <View className="pb-4">
          {/* Ring + tank + stats dim when first-run banner is active */}
          <View style={showFirstRun ? { opacity: 0.35 } : undefined}>
          <Animated.View entering={FadeIn.duration(reduceMotion ? motion.duration.instant : motion.duration.standard)} className="mb-3 items-center">
            <MotionPressable
              onPress={() => setShowLevelSheet(true)}
              accessibilityRole="button"
              accessibilityLabel={`Level ${stamina.level} stamina ring. Tap to view level progression.`}
              className="items-center justify-center"
            >
              <View
                style={[
                  {
                    width: ringSize,
                    height: ringSize,
                    borderRadius: ringSize / 2,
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
                  nextLevelLocked={isLevelLocked(stamina.level + 1, premium)}
                  reachTarget={stamina.reachTarget}
                  loggedToday={today.focusCount > 0}
                  size={ringSize}
                />
              </View>
            </MotionPressable>
          </Animated.View>

          {showRingCoachmark ? (
            <Animated.View
              entering={FadeIn.duration(reduceMotion ? motion.duration.instant : motion.duration.standard)}
              className="mb-3 w-full flex-row items-start gap-2 rounded-xl border border-rule bg-paper-lift px-3 py-2.5"
            >
              <Text className="flex-1 text-xs leading-4 text-ink-mute">
                At-range Deep reps fill this ring. Clean and Returned both count.
              </Text>
              <MotionPressable
                onPress={handleDismissRingCoachmark}
                accessibilityRole="button"
                accessibilityLabel="Dismiss stamina ring tip"
                hitSlop={8}
                style={{ marginTop: -2 }}
              >
                <X size={15} color={COLORS.inkFaint} />
              </MotionPressable>
            </Animated.View>
          ) : null}

          <Animated.View entering={FadeIn.delay(reduceMotion ? motion.duration.instant : DASHBOARD_FOCUS_TANK_ENTER_DELAY_MS).duration(reduceMotion ? motion.duration.instant : DASHBOARD_SECTION_ENTER_MS)} className="mb-3 w-full">
            {/* Entire widget → breakdown. Original layout preserved exactly. */}
            <MotionPressable
              onPress={() => setShowFocusTankSheet(true)}
              accessibilityRole="button"
              accessibilityLabel="View today's focus load breakdown."
            >
              <View className="pb-1 pt-0.5">
                <View className="flex-row items-center justify-between" style={stacked ? { flexDirection: 'column', alignItems: 'flex-start' } : undefined}>
                  <Text className="text-xs font-bold uppercase tracking-widest text-ink" maxFontSizeMultiplier={1.3}>
                    Focus tank
                  </Text>
                  <Text className="font-semibold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
                    <Text className="text-sm">{capacityRemaining}%</Text>
                    <Text className="text-xs font-normal text-ink-mute"> · {ptsRemaining} of {dailyCap} pts</Text>
                  </Text>
                </View>
              </View>
              <View className="pb-1">
                <View className="h-2 w-full overflow-hidden rounded-full bg-rule" style={dashboardStyles.focusTrack}>
                  <Animated.View
                    style={[
                      tankFillStyle,
                      {
                        height: 8,
                        borderRadius: 999,
                        backgroundColor: tankCapacityFill.color,
                      },
                      dashboardStyles.focusFill,
                    ]}
                  />
                </View>
              </View>
            </MotionPressable>
          </Animated.View>

          <Animated.View entering={FadeIn.delay(reduceMotion ? motion.duration.instant : motion.duration.press).duration(reduceMotion ? motion.duration.instant : DASHBOARD_SECTION_ENTER_MS)} className="w-full">
            <TodaySummaryStrip
              focusCount={today.focusCount}
              returned={today.returned}
              urges={today.urges}
              reduceMotion={reduceMotion}
            />
          </Animated.View>
          </View>{/* end dimming wrapper */}

          <Animated.View
            key={showFirstRun ? 'first-run' : recoveryActionLine ? `recovery:${recoveryActionLine}` : dueRep ? `due:${dueRep.id}` : 'next'}
            entering={FadeIn.delay(reduceMotion ? motion.duration.instant : DASHBOARD_CTA_ENTER_DELAY_MS).duration(reduceMotion ? motion.duration.instant : motion.duration.fast)}
            className="w-full"
          >
          {/* First-run banner: replaces the normal CTA area until the first rep is started or dismissed */}
          {showFirstRun ? (
            <FirstRunBanner
              duration={firstRunDuration}
              escapeRoute={defaultRoute}
              quickRep={quickRep}
              onChangeDuration={setFirstRunDuration}
              onOpenCustomDuration={() => setFirstRunCustomDurationOpen(true)}
              onStart={() => onStartRep({ ...quickRep, durationMinutes: firstRunDuration }, 'quick_rep')}
              startBlocked={startBlocked}
              onDismiss={() => setDismissedFirstRun(true)}
            />
          ) : recoveryActionLine ? (
            <>
              <View className="mb-3 border-y border-rule/70 py-3">
                <View className="flex-1">
                  <Text className="text-xs font-semibold uppercase tracking-wide text-clay-deep">Recovery suggested</Text>
                  <Text className="mt-1 text-base font-semibold leading-5 text-ink-mute">{recoveryActionLine}</Text>
                </View>
              </View>

              <View style={dashboardStyles.resetButtonShadow}>
                <View style={{ position: 'absolute', top: 5, left: 0, right: 0, bottom: 0, borderRadius: 13, backgroundColor: COLORS.sageDeep }} />
                <MotionPressable
                  onPress={onRecoveryClick}
                  accessibilityRole="button"
                  accessibilityLabel="Start a recovery reset"
                  sinkDepth={5}
                  style={[dashboardStyles.repAction, { backgroundColor: COLORS.sage }]}
                >
                  <Text
                    className="text-center text-paper"
                    style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body24, fontSize: scaled(TYPE_STYLES.body24.fontSize, layoutScale), lineHeight: scaled(TYPE_STYLES.body24.lineHeight, layoutScale), letterSpacing: 0.2, paddingBottom: 2 }}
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
                style={{ marginTop: 10, minHeight: 54, width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, borderWidth: 1, borderColor: '#ddd4c4', backgroundColor: '#fdf8f0' }}
              >
                <SlidersHorizontal size={15} color={COLORS.ink} />
                <Text className="text-sm font-bold text-ink" maxFontSizeMultiplier={1.5}>Plan session</Text>
              </MotionPressable>
            </>
          ) : (
            <>
              <View className="mb-3 border-y border-rule/70 py-3">
                <View className="flex-row items-start justify-between gap-4" style={stacked ? { flexDirection: 'column' } : undefined}>
                  <View className="flex-1" style={stacked ? { flexBasis: 'auto' } : undefined}>
                    {dueRep ? (
                      <>
                        <Text className="text-xs font-semibold uppercase tracking-wide text-ember">Scheduled rep</Text>
                        <Text className="mt-1 text-base font-semibold text-ink">{dueRep.label?.trim() || dueRep.category || 'Focus rep'}</Text>
                        <Text className="mt-1 text-sm leading-5 text-ink-mute">
                          {getModeLabel(dueRep.mode ?? quickRep.mode)} · {dueRep.depth ?? 'Deep'}
                        </Text>
                      </>
                    ) : (
                      <>
                        <Text className="text-xs font-semibold uppercase tracking-wide text-ink-mute">Next rep</Text>
                        <Text className="mt-1 text-base font-semibold text-ink">{contextLine}</Text>
                        <Text className="mt-1 text-sm leading-5 text-ink-mute">
                          {likelyEscapeRoute
                            ? `Likely escape route: ${likelyEscapeRoute}`
                            // F-140: risk-aware recommended.mode, not the unadjusted quickRep.mode.
                            : `${getModeLabel(recommended.mode)} rep, tuned to your current range.`}
                        </Text>
                      </>
                    )}
                  </View>
                  <View className="items-end" style={stacked ? { alignItems: 'flex-start' } : undefined}>
                    <Text className="text-ink" maxFontSizeMultiplier={1.2} style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.display40Tight, fontSize: scaled(TYPE_STYLES.display40Tight.fontSize, layoutScale), lineHeight: scaled(TYPE_STYLES.display40Tight.lineHeight, layoutScale), fontVariant: ['tabular-nums'] }}>
                      {formatDurationLabel(dueRep ? dueRep.durationMinutes : recommended.durationMinutes)}
                    </Text>
                    <Text className="mt-1 text-xs font-bold uppercase tracking-widest text-ink-faint" maxFontSizeMultiplier={1.3}>
                      {getModeLabel(dueRep ? (dueRep.mode ?? quickRep.mode) : recommended.mode)}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={dashboardStyles.primaryButtonShadow}>
                <View style={{ position: 'absolute', top: 4, left: 0, right: 0, bottom: 0, borderRadius: 13, backgroundColor: '#8c2824' }} />
                <MotionPressable
                  onPress={startAction}
                  accessibilityRole="button"
                  accessibilityLabel={startLabel}
                  disabled={startBlocked}
                  sinkDepth={5}
                  style={[dashboardStyles.repAction, { backgroundColor: '#a33028' }, { minHeight: scaled(68, layoutScale), paddingVertical: scaled(8, layoutScale) }]}
                >
                  <Text
                    className="text-center text-paper"
                    style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body24, fontSize: scaled(TYPE_STYLES.body24.fontSize, layoutScale), lineHeight: scaled(TYPE_STYLES.body24.lineHeight, layoutScale), letterSpacing: 0.2, paddingBottom: 2 }}
                  >
                    {startLabel}
                  </Text>
                  <Text className="mt-0.5 text-center text-xs font-semibold uppercase tracking-widest text-paper/75">
                    {dueRep
                      ? `${formatDurationLabel(dueRep.durationMinutes)} · ${getModeLabel(dueRep.mode ?? quickRep.mode)}`
                      // F-140: risk-aware recommended values, not the unadjusted quickRep ones.
                      : `${formatDurationLabel(recommended.durationMinutes)} · ${getModeLabel(recommended.mode)}`}
                  </Text>
                </MotionPressable>
              </View>

              <MotionPressable
                onPress={onCustomizeRep}
                accessibilityRole="button"
                accessibilityLabel="Plan session"
                style={{ marginTop: 10, minHeight: 54, width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, borderWidth: 1, borderColor: '#ddd4c4', backgroundColor: '#fdf8f0' }}
              >
                <SlidersHorizontal size={15} color={COLORS.ink} />
                <Text className="text-sm font-bold text-ink" maxFontSizeMultiplier={1.5}>Plan session</Text>
              </MotionPressable>
            </>
          )}
          </Animated.View>

          {startRepBlock ? (
            <View className="mt-3 flex-row items-center justify-between gap-3" style={stacked ? { flexDirection: 'column', alignItems: 'flex-start' } : undefined}>
              <Text className="flex-1 text-sm leading-5 text-ink-mute" style={stacked ? { flexBasis: 'auto' } : undefined}>{START_BLOCK_COPY[startRepBlock]}</Text>
              {startRepBlock === 'signInRequired' && onSignIn ? (
                <Pressable
                  onPress={onSignIn}
                  accessibilityRole="button"
                  accessibilityLabel="Sign in"
                  testID="home-start-sign-in"
                  hitSlop={8}
                  style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}
                >
                  <Text className="text-sm font-bold text-ember">Sign in</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {showHistoryRestoreNotice ? (
            <Text
              className="mt-3 text-center text-xs leading-5 text-ink-faint"
              testID="home-history-restore-notice"
            >
              Your history returns when Tempo connects.
            </Text>
          ) : null}

          {activeChallenge && (
            <DashboardChallengeCard
              challenge={activeChallenge}
              onOpenChallenge={onOpenChallenge}
            />
          )}

          {nextPlan ? (
            <View className="mt-3">
              <ScheduledRepPreview
                entry={nextPlan}
                now={now}
                onStart={() => onStartPlan(nextPlan)}
                startBlocked={startBlocked}
                onEdit={nextSeries && onSaveScheduledRep ? () => setEditingRep(nextSeries) : undefined}
                onOpenReps={onOpenReps}
              />
            </View>
          ) : null}

          {stamina.recentlySoftened && (!stamina.isMaxLvl || premium) && (
            <View className="mb-4 w-full rounded-lg border border-sage/30 bg-sage/10 px-3 py-2">
              <Text className="text-center text-xs leading-5 text-sage-deep">
                Easing back to {formatDurationLabel(stamina.currentDurationTarget)}. Re-earn {formatDurationLabel(stamina.reachTarget)} when you're ready.
              </Text>
            </View>
          )}

          {!stamina.recentlySoftened && stamina.consistentlyDrained && (
            <View className="mb-4 w-full rounded-lg border border-clay/30 bg-clay/10 px-3 py-2">
              <Text className="text-center text-xs leading-5 text-clay-deep">
                Your last few reps left you drained. Try a shorter target or a recovery reset before pushing again.
              </Text>
            </View>
          )}

          {showTomorrow && tomorrow && (
            <Card className="mb-6 w-full border-rule bg-paper-lift">
              <AppText className="mb-2 text-xs uppercase tracking-widest text-ink-mute">Yesterday you committed to</AppText>
              <Text className="mb-3 text-base font-semibold text-ink">{tomorrow.text}</Text>
              <View className="flex-row gap-3" style={stacked ? { flexDirection: 'column' } : undefined}>
                <Button onPress={onResumeTomorrowsTask} className={stacked ? 'w-full' : 'flex-1'}>Start this</Button>
                <Button onPress={onDismissTomorrowsTask} variant="ghost" className={stacked ? 'w-full' : 'flex-1'}>Dismiss</Button>
              </View>
            </Card>
          )}


        </View>

        <View className="flex-row gap-3 pb-2">
          <MotionPressable
            onPress={onShutdownClick}
            accessibilityRole="button"
            accessibilityLabel="Close Day"
            style={{ minHeight: 48, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 8, borderWidth: 1, borderColor: '#ddd4c4', backgroundColor: '#fdf8f0', paddingHorizontal: 16, paddingVertical: 12 }}
          >
            <Moon size={16} color={COLORS.inkSoft} />
            <Text className="text-sm font-bold text-ink">Close Day</Text>
          </MotionPressable>
        </View>
        {/* Only offer Undo on the same day the shutdown happened -- bare
            truthiness let this persist indefinitely across days, unlike the
            Tomorrow-task card above which correctly gates on a day boundary
            (F-075). */}
        {canUndoShutdownHere(userState, todayKey()) && <Button variant="ghost" onPress={onUndoShutdownClick}>Undo Shutdown</Button>}
      </Screen>
      <DurationPickerSheet
        visible={firstRunCustomDurationOpen}
        initialMinutes={firstRunDuration}
        onConfirm={minutes => {
          setFirstRunDuration(minutes);
          setFirstRunCustomDurationOpen(false);
        }}
        onCancel={() => setFirstRunCustomDurationOpen(false)}
      />
      <LevelProgressionSheet
        visible={showLevelSheet}
        onClose={() => setShowLevelSheet(false)}
        currentLevel={stamina.level}
        completionsHit={stamina.completionsHit}
        completionsRequired={stamina.completionsRequired}
        premium={premium}
        onUpgrade={() => { setShowLevelSheet(false); setLevelPaywallOpen(true); }}
      />
      <UpgradePaywallSheet
        surface="analytics"
        visible={levelPaywallOpen}
        hasPremiumEntitlement={hasPremiumEntitlement}
        onClose={() => setLevelPaywallOpen(false)}
        onPurchase={onUpgrade}
        revenueCatPlanDetails={revenueCatPlanDetails}
        onRestorePurchases={onRestorePurchases}
      />
      <FocusTankSheet
        visible={showFocusTankSheet}
        sessions={userState.sessions}
        premium={premium}
        onClose={() => setShowFocusTankSheet(false)}
      />
      {editingRep && onSaveScheduledRep && (
        <ScheduledRepEditModal
          rep={editingRep}
          onSave={rep => { onSaveScheduledRep(rep); setEditingRep(null); }}
          onClose={() => setEditingRep(null)}
        />
      )}
    </View>
  );
}

function ScheduledRepPreview({ entry, now, onStart, startBlocked = false, onEdit, onOpenReps }: {
  entry: PlanCalendarEntry;
  now: Date;
  onStart: () => void;
  startBlocked?: boolean;
  /** Recurring occurrences reuse the existing series editor; one-off plans are edited in Reps. */
  onEdit?: () => void;
  onOpenReps: () => void;
}) {
  const timing = getPlanTiming(entry.dayKey, todayKeyFromTime(now.getTime()));
  const goal = entry.goal.trim() || 'Focus rep';
  const when = timing === 'today'
    ? 'Today'
    : timing === 'past'
      ? 'Not completed'
      : format(dayKeyToLocalNoonDate(entry.dayKey), 'EEE, MMM d');
  const timeLabel = entry.time ? formatPlanTime(entry.time) : 'Any time';
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.5;
  return (
    <Card className="mb-4 border-rule bg-paper-lift">
      <View className="mb-3 flex-row items-center gap-2" style={stacked ? { flexWrap: 'wrap' } : undefined}>
        <View className="h-8 w-8 items-center justify-center rounded-lg border border-rule bg-paper">
          <CalendarDays size={15} color="#5c8567" />
        </View>
        <View className="flex-1" style={stacked ? { flexBasis: '100%' } : undefined}>
          <Text className="text-sm font-bold text-ink">Scheduled reps</Text>
          <Text className="text-xs text-ink-mute">{`Next planned focus block · ${when} · ${timeLabel}`}</Text>
        </View>
        {onEdit ? (
          <MotionPressable
            onPress={onEdit}
            accessibilityRole="button"
            accessibilityLabel="Edit scheduled rep"
            className="h-7 w-7 items-center justify-center"
            hitSlop={{ top: 12, bottom: 4, left: 8, right: 8 }}
          >
            <Pencil size={14} color={COLORS.inkSoft} />
          </MotionPressable>
        ) : null}
        <MotionPressable
          onPress={onOpenReps}
          accessibilityRole="button"
          accessibilityLabel="Open all reps"
          hitSlop={8}
          className="min-h-9 justify-center"
        >
          <Text className="text-xs font-semibold text-ember" maxFontSizeMultiplier={1.5}>All reps</Text>
        </MotionPressable>
      </View>
      <View className="flex-row items-center justify-between gap-3" style={stacked ? { flexDirection: 'column', alignItems: 'flex-start' } : undefined}>
        <View className="flex-1" style={stacked ? { flexBasis: 'auto' } : undefined}>
          <Text className="text-sm font-semibold text-ink" numberOfLines={2}>{goal}</Text>
          <Text className="mt-0.5 text-xs text-ink-mute">
            {`${formatDurationLabel(entry.durationMinutes)} / ${formatPlanFocusLabel(entry.mode, entry.depth)}`}
          </Text>
        </View>
        <MotionPressable
          onPress={onStart}
          accessibilityRole="button"
          accessibilityLabel={`Start ${goal}`}
          disabled={startBlocked}
          className="min-h-11 flex-row items-center gap-1.5 rounded-xl bg-ember px-4"
        >
          <Play size={14} color="#fdf8f0" fill="#fdf8f0" />
          <Text className="text-sm font-bold text-paper" maxFontSizeMultiplier={1.5}>Start</Text>
        </MotionPressable>
      </View>
    </Card>
  );
}

type ScheduledIntensity = ScheduledRepIntensity;
const INTENSITY_STOPS = SCHEDULED_REP_INTENSITY_STOPS;
const EDIT_DAY_LABELS = SCHEDULED_REP_DAY_LABELS;

export function ScheduledRepEditModal({ rep, onSave, onClose }: { rep: ScheduledRep; onSave: (rep: ScheduledRep) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.5;
  const [draft, setDraft] = useState<ScheduledRep>({ ...rep });
  const [customDurationOpen, setCustomDurationOpen] = useState(false);
  const [stop, setStop] = useState<ScheduledIntensity>(
    INTENSITY_STOPS.find(s => s.mode === rep.mode && s.depth === rep.depth)?.stop ?? 'Moderate'
  );

  const save = () => {
    if (draft.daysOfWeek.length === 0) {
      Alert.alert('Pick at least one day', 'A schedule needs a day to fire on.');
      return;
    }
    const intensity = INTENSITY_STOPS.find(s => s.stop === stop) ?? INTENSITY_STOPS[2];
    // A weekday added to an existing series only starts claiming occurrences
    // from today, so editing the schedule cannot rewrite the past.
    onSave(withScheduledRepWeekdayStarts(
      rep,
      { ...draft, mode: intensity.mode, depth: intensity.depth },
      getLocalDayKey(),
    ));
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View className="flex-1 bg-paper" style={{ paddingTop: insets.top }}>
        <View className="flex-row items-center gap-3 border-b border-rule px-4 py-3">
          <MotionPressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Back" className="h-9 w-9 items-center justify-center">
            <ArrowLeft size={20} color={COLORS.ink} />
          </MotionPressable>
          <Text className="text-base font-bold text-ink">Edit scheduled rep</Text>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
          <Text className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-mute">Name</Text>
          <View className="mb-5 rounded-xl border border-rule bg-paper-lift px-3 py-2">
            <TextInput
              value={draft.label ?? ''}
              onChangeText={v => setDraft(prev => ({ ...prev, label: v }))}
              placeholder="What are you working on?"
              placeholderTextColor={COLORS.inkSoft}
              className="text-sm text-ink"
              style={{ minHeight: 36 }}
            />
          </View>

          <Text className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-mute">Time</Text>
          {Platform.OS === 'web' ? (
            <Text className="mb-5 text-sm text-ink-mute">Time editing available on iOS</Text>
          ) : (
            <DateTimePicker
              value={(() => { const d = new Date(); d.setHours(draft.hour, draft.minute, 0, 0); return d; })()}
              mode="time" display="spinner" minuteInterval={5}
              onChange={(_, d) => { if (!d) return; setDraft(prev => ({ ...prev, hour: d.getHours(), minute: d.getMinutes() })); }}
            />
          )}

          <Text className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-mute">Days</Text>
          <View className="mb-5 flex-row gap-1.5">
            {EDIT_DAY_LABELS.map((label, day) => (
              <MotionPressable
                key={day}
                onPress={() => setDraft(prev => ({
                  ...prev,
                  daysOfWeek: prev.daysOfWeek.includes(day) ? prev.daysOfWeek.filter(d => d !== day) : [...prev.daysOfWeek, day].sort(),
                }))}
                accessibilityRole="button"
                accessibilityState={{ selected: draft.daysOfWeek.includes(day) }}
                className={'flex-1 items-center rounded-lg border py-2 ' + (draft.daysOfWeek.includes(day) ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')}
              >
                <Text className={'text-xs font-bold ' + (draft.daysOfWeek.includes(day) ? 'text-ember' : 'text-ink-mute')} maxFontSizeMultiplier={1.3}>{label}</Text>
              </MotionPressable>
            ))}
          </View>

          <Text className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-mute">Duration</Text>
          <View className="mb-5 flex-row flex-wrap gap-2">
            {[10, 15, 25, 45, 60].map(item => (
              <MotionPressable key={item} onPress={() => setDraft(prev => ({ ...prev, durationMinutes: item }))}
                accessibilityRole="button"
                accessibilityState={{ selected: draft.durationMinutes === item }}
                className={'rounded-lg border px-3 py-2 ' + (draft.durationMinutes === item ? 'border-ember bg-ember' : 'border-rule bg-paper-lift')}>
                <Text className={draft.durationMinutes === item ? 'font-semibold text-paper' : 'font-semibold text-ink-mute'} style={{ fontVariant: ['tabular-nums'] }}>{formatDurationLabel(item)}</Text>
              </MotionPressable>
            ))}
            {![10, 15, 25, 45, 60].includes(draft.durationMinutes) && (
              <View className="rounded-lg border border-ember bg-ember px-3 py-2">
                <Text className="font-semibold text-paper" style={{ fontVariant: ['tabular-nums'] }}>{formatDurationLabel(draft.durationMinutes)}</Text>
              </View>
            )}
            <MotionPressable onPress={() => setCustomDurationOpen(true)} accessibilityRole="button" accessibilityLabel="Custom duration" className="rounded-lg border border-rule bg-paper-lift px-3 py-2">
              <Text className="font-semibold text-ink-mute">Custom…</Text>
            </MotionPressable>
          </View>

          <Text className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-mute">Depth mode</Text>
          <View className="mb-5 flex-row gap-1.5" style={stacked ? { flexWrap: 'wrap' } : undefined}>
            {INTENSITY_STOPS.map(item => (
              <MotionPressable key={item.stop} onPress={() => setStop(item.stop)}
                accessibilityRole="button"
                accessibilityState={{ selected: stop === item.stop }}
                className={'flex-1 items-center rounded-lg border px-1 py-2 ' + (stop === item.stop ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')}
                style={stacked ? { flexBasis: '45%' } : undefined}>
                <Text className={'text-xs font-bold ' + (stop === item.stop ? 'text-ember' : 'text-ink-mute')} maxFontSizeMultiplier={1.3}>{item.stop}</Text>
              </MotionPressable>
            ))}
          </View>

          <View className="mt-2 flex-row gap-3" style={stacked ? { flexDirection: 'column' } : undefined}>
            <Button variant="teal" onPress={save} className={stacked ? 'w-full' : 'flex-1'}>Save</Button>
            <Button variant="secondary" onPress={onClose} className={stacked ? 'w-full' : 'flex-1'}>Cancel</Button>
          </View>
        </ScrollView>
        <DurationPickerSheet
          visible={customDurationOpen}
          initialMinutes={draft.durationMinutes}
          onConfirm={minutes => {
            setDraft(prev => ({ ...prev, durationMinutes: minutes }));
            setCustomDurationOpen(false);
          }}
          onCancel={() => setCustomDurationOpen(false)}
        />
      </View>
    </Modal>
  );
}

function ConsistencyChip({ label, compactLabel }: { label: string; compactLabel: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`Weekly consistency: ${label}`}
      className="flex-row items-center gap-1 rounded-full border border-clay/25 bg-paper px-2.5 py-1"
    >
      <CalendarDays size={13} color="#a37a4f" />
      <Text className="text-xs font-semibold text-clay-deep" maxFontSizeMultiplier={1.3} style={{ fontVariant: ['tabular-nums'] }}>{compactLabel}</Text>
    </View>
  );
}

function TodaySummaryStrip({
  focusCount,
  returned,
  urges,
  reduceMotion,
}: {
  focusCount: number;
  returned: number;
  urges: number;
  reduceMotion: boolean;
}) {
  const fade = FadeIn.duration(reduceMotion ? motion.duration.instant : TODAY_STAT_FADE_MS);
  return (
    <View className="mb-3 flex-row items-baseline justify-center" style={{ flexWrap: 'wrap' }}>
      <Animated.View key={focusCount} entering={fade}>
        <Text className="text-sm font-semibold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{focusCount}</Text>
      </Animated.View>
      <Text className="text-sm font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}> {focusCount === 1 ? 'rep' : 'reps'} · </Text>
      <Animated.View key={`r${returned}`} entering={fade}>
        <Text className="text-sm font-semibold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{returned}</Text>
      </Animated.View>
      <Text className="text-sm font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}> {returned === 1 ? 'return' : 'returns'} · </Text>
      <Animated.View key={`u${urges}`} entering={fade}>
        <Text className="text-sm font-semibold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{urges}</Text>
      </Animated.View>
      <Text className="text-sm font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}> {urges === 1 ? 'urge' : 'urges'}</Text>
    </View>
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
      style={[dashboardStyles.challengeCard, { marginTop: 12, width: '100%', borderRadius: 12, borderWidth: 1, borderColor: '#ddd4c4', backgroundColor: '#fdf8f0', paddingHorizontal: 12, paddingVertical: 8 }]}
    >
      <View className="gap-1.5">
        <View className="flex-row items-center justify-between gap-3">
          <View className="min-w-0 flex-1">
            <Text className="text-xs font-bold uppercase tracking-widest text-ink-faint">Challenge</Text>
            <Text numberOfLines={1} className="mt-0.5 text-sm font-semibold leading-5 text-ink">
              {challenge.definition.name}
            </Text>
          </View>
          <View className="flex-row items-center gap-1">
            <Text className="text-xs font-semibold text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
              {challenge.progress}/{challenge.target}
            </Text>
            <ChevronRight size={14} color={COLORS.inkSoft} />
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
const LEVEL_ONE_TARGET_MINUTES = STAMINA_LEVELS[0].durationTarget;

function FirstRunBanner({
  duration,
  escapeRoute,
  quickRep,
  onChangeDuration,
  onOpenCustomDuration,
  onStart,
  onDismiss,
  startBlocked = false,
}: {
  duration: number;
  escapeRoute?: string;
  quickRep: ReturnType<typeof getQuickRepDefaults>;
  onChangeDuration: (d: number) => void;
  onOpenCustomDuration: () => void;
  onStart: () => void;
  onDismiss: () => void;
  startBlocked?: boolean;
}) {
  const routeLine = escapeRoute && escapeRoute !== 'None'
    ? `You said ${escapeRoute.toLowerCase()} pulls you. Let's see you return.`
    : 'Your focus muscle grows here.';
  const { fontScale, width: viewportWidth } = useWindowDimensions();
  const stacked = fontScale > 1.5;
  const layoutScale = getLayoutScale(viewportWidth);

  return (
    <View>
      <View className="mb-3 border-y border-rule/70 py-3">
        <View className="flex-row items-start justify-between gap-4" style={stacked ? { flexDirection: 'column' } : undefined}>
          <View className="flex-1" style={stacked ? { flexBasis: 'auto' } : undefined}>
            <Text className="text-xs font-semibold uppercase tracking-wide text-ink-mute">Your first rep</Text>
            <Text className="mt-1 text-base font-semibold text-ink">Start here.</Text>
            <Text className="mt-1 text-sm leading-5 text-ink-mute">{routeLine}</Text>
          </View>
          <View className="items-end" style={stacked ? { alignItems: 'flex-start' } : undefined}>
            <Text
              className="text-ink"
              maxFontSizeMultiplier={1.2}
              style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.display40Tight, fontSize: scaled(TYPE_STYLES.display40Tight.fontSize, layoutScale), lineHeight: scaled(TYPE_STYLES.display40Tight.lineHeight, layoutScale), fontVariant: ['tabular-nums'] }}
            >
              {formatDurationLabel(duration)}
            </Text>
            <Text className="mt-1 text-xs font-bold uppercase tracking-widest text-ink-faint" maxFontSizeMultiplier={1.3}>
              {getModeLabel(quickRep.mode)}
            </Text>
          </View>
        </View>
        {/* Simple inline duration picker */}
        <View className="mt-3 flex-row gap-2">
          {FIRST_RUN_DURATIONS.map(d => (
            <MotionPressable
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
            </MotionPressable>
          ))}
        </View>
        <Text className="mt-2 text-xs leading-4 text-ink-faint">
          {duration === LEVEL_ONE_TARGET_MINUTES
            ? `${LEVEL_ONE_TARGET_MINUTES}m is your Level 1 rep.`
            : 'Starter rep — shorter reps still build your rhythm and challenges.'}
        </Text>
        {/* In-app sheet works on every platform (was Android-dead via Alert.prompt). */}
        <MotionPressable
          onPress={onOpenCustomDuration}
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
              ? `Custom: ${formatDurationLabel(duration)}`
              : 'Custom duration…'}
          </Text>
        </MotionPressable>
      </View>

      <View style={dashboardStyles.primaryButtonShadow}>
        <View style={{ position: 'absolute', top: 4, left: 0, right: 0, bottom: 0, borderRadius: 13, backgroundColor: '#8c2824' }} />
        <MotionPressable
          onPress={onStart}
          accessibilityRole="button"
          accessibilityLabel="Start your first rep"
          disabled={startBlocked}
          style={[dashboardStyles.repAction, { backgroundColor: '#a33028' }, { minHeight: scaled(68, layoutScale), paddingVertical: scaled(8, layoutScale) }]}
          sinkDepth={5}
        >
          <Text
            className="text-center text-paper"
            style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body24, fontSize: scaled(TYPE_STYLES.body24.fontSize, layoutScale), lineHeight: scaled(TYPE_STYLES.body24.lineHeight, layoutScale), letterSpacing: 0.2, paddingBottom: 2 }}
          >
            Start your first rep
          </Text>
          <Text className="mt-0.5 text-center text-xs font-semibold uppercase tracking-widest text-paper/75">
            {duration}m · {getModeLabel(quickRep.mode)}
          </Text>
        </MotionPressable>
      </View>

      <MotionPressable
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Skip for now"
        className="mt-3 h-11 w-full items-center justify-center"
      >
        <Text className="text-sm font-semibold text-ink-faint">Skip for now</Text>
      </MotionPressable>
    </View>
  );
}
