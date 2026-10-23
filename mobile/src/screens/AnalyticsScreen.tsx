import React, { useMemo, useEffect, useRef, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { format, startOfDay, subDays } from 'date-fns';
import { formatDurationLabel, timeFromDayKey, todayKeyFromTime } from '../shared/lib/dateTime';
import {
  BadgeCheck,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudOff,
  Dumbbell,
  Flame,
  Gauge,
  HeartPulse,
  Lock,
  LucideIcon,
  Route,
  RotateCcw,
  RefreshCw,
  Settings,
  Minus,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  User,
  Info,
} from 'lucide-react-native';
import { AppText, Card, Screen, SectionLabel, StatLabel } from '../components';
import { SkillStageModal } from '../shared/components/SkillStageModal';
import { FocusTankSheet } from '../shared/components/FocusTankSheet';
import { LevelProgressionSheet } from '../shared/components/LevelProgressionSheet';
import { AchievementDetailSheet } from '../shared/components/AchievementDetailSheet';
import { ACHIEVEMENT_IMAGES, ACHIEVEMENT_CATEGORY } from '../shared/lib/achievementDisplay';
import { getAchievements, getLatestUnlockedMilestone, getSkillStages, Achievement, SkillStage, SkillStageId } from '../shared/lib/achievements';
import { getWeeklyLoadTrend } from '../shared/lib/analytics';
import { getDailyCapacityPoints, capacityForLevel } from '../shared/lib/load';
import { getProgressTrend, ProgressTrend, TrendMetric } from '../shared/lib/progressTrend';
import { getWeeklyConsistency } from '../shared/lib/weeklyConsistency';
import { getStaminaTracking } from '../shared/lib/stamina';
import { getFocusRepMetrics, getLifetimeTotals } from '../shared/lib/trainingMetrics';
import { getPersonalRecords, PersonalRecord } from '../shared/lib/personalBests';
import { buildFocusTankBreakdown } from '../shared/lib/focusTankBreakdown';
import { getTodaySummary } from '../shared/lib/todaySummary';
import { getActiveChallengeViews, ActiveChallengeView, getChallengeById, ChallengeDefinition } from '../shared/lib/challenges';
import { getHeatmapCells, heatmapIntensity, HeatmapCell } from '../shared/lib/heatmap';
import { getUrgeInsights, UrgeInsights } from '../shared/lib/urgeInsights';
import { ChallengeProgress, ScheduledRep, UserState } from '../shared/types';
import { formatScheduledRepDays, formatScheduledRepTime } from '../shared/lib/scheduledRep';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DonutChart, LineChart, SegmentedProgressArc } from '../shared/components/Charts';
import { buildRepStatusChartData, buildShareChartData, canShowShareDonut, ChartSliceDatum } from '../shared/lib/chartData';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD, TYPE_STYLES } from '../shared/lib/fonts';
import { ensureRepCategories, getCategoryAnalytics, CategoryAnalyticsRow } from '../shared/lib/categories';
import { isPremiumUser } from '../shared/lib/premium';
import { UpgradePaywallSheet } from '../shared/components/UpgradePaywallSheet';
import { PremiumAnalyticsPreview } from '../shared/components/PremiumAnalyticsPreview';
import { PremiumLockedRow, PremiumSignalBadge, PremiumSignalIcon } from '../shared/components/PremiumSignal';
import { PaywallPlan, PAYWALL_CTA_LABEL } from '../shared/constants/paywall';
import {
  PREMIUM_GATE_LOCKED_ANALYTICS_BODY,
  PREMIUM_GATE_LOCKED_ANALYTICS_TITLE,
} from '../shared/constants/premiumGate';
import { motion, useReducedMotionPreference } from '../shared/lib/motion';
import {
  aggregateReturnRateByWeek,
  aggregateReturnRateByWindow,
  getAvgDurationWindow,
  getCommitmentHitsLastFourWeeks,
  getEarliestSessionDayOffset,
  getTrainingDaysInWindow,
} from '../shared/lib/premiumAnalytics';
import { COLORS } from '../shared/lib/colors';
import { track } from '../shared/lib/posthog';
import type { CloudSyncStatus } from '../supabase/cloudSyncAuthorization';

const EMBER = '#a33028';
const TEAL = '#5c8567';
const SLATE = COLORS.inkSoft;
const CLAY = '#a37a4f';
const RUST = '#c2380a';

const SKILL_STAGE_COLOR: Record<SkillStageId, string> = {
  awareness: CLAY,
  delay: TEAL,
  return: EMBER,
  friction: CLAY,
  endurance: RUST,
  recovery: TEAL,
};
const INK_MUTE = '#2e2622';
const RULE = '#ddd4c4';
const PROGRESS_FILL_DURATION_MS = 400;
const ANALYTICS_SECTION_ENTER_MS = 180;
const ANALYTICS_SECTION_EXIT_MS = 130;

const SKILL_PATH_UNLOCK_REPS = 20;
const MIN_RETURN_RATE_ATTEMPTS = 3;
const MIN_PATTERN_URGES = 5;
type ReturnRateTrendRange = 'recent' | 'trend';

function getPreviewReturnRateTrend(): ReturnType<typeof aggregateReturnRateByWeek> {
  const today = startOfDay(new Date());
  return [28, 21, 14, 7, 0].map((daysAgo, index) => ({
    weekStart: startOfDay(subDays(today, daysAgo)).getTime(),
    returnRate: [0.42, 0.52, 0.61, 0.66, 0.72][index],
    attempts: [6, 8, 9, 12, 11][index],
  }));
}

const PREVIEW_URGE_INSIGHTS: UrgeInsights = {
  totalUrges: 34,
  routeShares: [
    { route: 'Phone', count: 13, share: 0.38 },
    { route: 'Email', count: 9, share: 0.26 },
    { route: 'Task switching', count: 7, share: 0.21 },
    { route: 'Fatigue', count: 5, share: 0.15 },
  ],
  topRoute: { route: 'Phone', count: 13, share: 0.38 },
  averageFirstUrgeMinute: 12,
  firstUrgeDataPoints: 18,
  returnRate: 0.68,
  returnsCount: 17,
  attemptsCount: 25,
  hourBuckets: Array.from({ length: 24 }, (_, hour) => ({
    hour,
    count: hour === 9 ? 2 : hour === 10 ? 6 : hour === 11 ? 4 : hour === 15 ? 3 : hour === 20 ? 5 : hour === 21 ? 2 : 0,
  })),
  peakHour: 10,
  routeOutcomes: [
    { route: 'Phone', returned: 7, failed: 6, total: 13 },
    { route: 'Email', returned: 6, failed: 3, total: 9 },
    { route: 'Task switching', returned: 5, failed: 2, total: 7 },
  ],
  categoryShares: [
    { category: 'Deep work', count: 14, share: 0.41 },
    { category: 'School work', count: 11, share: 0.32 },
    { category: 'Reading', count: 6, share: 0.18 },
  ],
  categoryOutcomes: [
    { category: 'Deep work', returned: 8, failed: 4, total: 12 },
    { category: 'School work', returned: 6, failed: 5, total: 11 },
    { category: 'Reading', returned: 5, failed: 1, total: 6 },
  ],
};

const PREVIEW_CATEGORY_ANALYTICS: CategoryAnalyticsRow[] = [
  { label: 'Deep work', color: EMBER, repCount: 18, returnRate: 0.72, returnedCount: 8, attemptsCount: 11 },
  { label: 'School work', color: TEAL, repCount: 12, returnRate: 0.58, returnedCount: 7, attemptsCount: 12 },
  { label: 'Reading', color: CLAY, repCount: 9, returnRate: 0.83, returnedCount: 5, attemptsCount: 6 },
];

const PREVIEW_PERSONAL_RECORDS: PersonalRecord[] = [
  { kind: 'range', label: 'Trained range', value: '35m' },
  { kind: 'clean', label: 'Longest clean rep', value: '42m' },
  { kind: 'returns', label: 'Best comeback day', value: '4' },
];

const PREVIEW_OUTCOME_SLICES = [
  { key: 'Clean', value: 18, color: TEAL },
  { key: 'Returned', value: 17, color: EMBER },
  { key: 'Escaped', value: 8, color: RUST },
];

const PREVIEW_HOURLY_BARS = [0.2, 0.55, 0.78, 0.46, 0.34, 0.68, 0.42];

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function percent(value: number): `${number}%` {
  return `${Math.round(clamp(value) * 100)}%` as `${number}%`;
}

function ProgressBar({ value, color = EMBER, track = 'bg-paper-lift' }: { value: number; color?: string; track?: string }) {
  const reduceMotion = useReducedMotionPreference();
  const fillWidth = useSharedValue(0);

  useEffect(() => {
    const width = clamp(value) * 100;
    fillWidth.value = reduceMotion
      ? width
      : withTiming(width, { duration: PROGRESS_FILL_DURATION_MS });
  }, [value, reduceMotion, fillWidth]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${fillWidth.value}%` as `${number}%`,
  }));

  return (
    <View className={`h-2 overflow-hidden rounded-full ${track}`}>
      <Animated.View className="h-full rounded-full" style={[{ backgroundColor: color }, fillStyle]} />
    </View>
  );
}

export function AnalyticsView({
  userState,
  dayKey,
  onNavigateToDashboard,
  onNavigateToLog,
  onOpenSettings,
  onOpenSignUp,
  onOpenSignIn,
  accountEmail,
  syncStatus,
  onSignOut,
  onUpgrade,
  isActive = true,
}: {
  userState: UserState;
  /** Shared local-day key from AppRoot; changes at midnight and on foreground. */
  dayKey?: string;
  onNavigateToDashboard?: () => void;
  /** Opens the Log on an exact local date (YYYY-MM-DD), at any age. */
  onNavigateToLog?: (dayKey: string) => void;
  onOpenSettings?: () => void;
  onOpenSignUp?: () => void;
  onOpenSignIn?: () => void;
  accountEmail?: string | null;
  syncStatus?: CloudSyncStatus;
  onSignOut?: () => void;
  onUpgrade?: (plan: PaywallPlan) => void;
  /** Whether the Profile tab is the pager's current tab. AppRoot keeps every
   * tab mounted (just panned off to the side), so a Modal-based sheet opened
   * here stays presented above whichever tab becomes active next unless it's
   * explicitly closed on a tab switch (F-068). */
  isActive?: boolean;
}) {
  const premium = isPremiumUser(userState.preferences);
  useEffect(() => {
    if (isActive) track('analytics_viewed');
  }, [isActive]);
  const sessionAnalytics = useMemo(() => {
    const sessions = userState.sessions;
    return {
      metrics: getFocusRepMetrics(sessions),
      stamina: getStaminaTracking(sessions),
      consistency: getWeeklyConsistency(sessions, {
        targetDays: userState.preferences?.trainingFrequency,
        trainingFrequencyHistory: userState.preferences?.trainingFrequencyHistory,
      }),
      today: getTodaySummary(sessions),
      urgeInsights: getUrgeInsights(sessions),
      focusTank: buildFocusTankBreakdown(sessions),
      stages: premium ? getSkillStages(sessions) : [],
      achievements: premium ? getAchievements(sessions) : [],
      weeklyTrend: getWeeklyLoadTrend(premium ? sessions : []),
      dailyCapacity: getDailyCapacityPoints(premium ? sessions : []),
      progressTrend: getProgressTrend(premium ? sessions : []),
      lifetime: getLifetimeTotals(premium ? sessions : []),
      records: premium ? getPersonalRecords(sessions) : [],
    };
    // dayKey is a dependency, not an input: Today, the Focus Tank and the
    // weekly aggregates are all anchored to the current local day, so they must
    // rebuild at a day/week boundary even with an unchanged sessions array.
  }, [premium, userState.sessions, userState.preferences?.trainingFrequency, userState.preferences?.trainingFrequencyHistory, dayKey]);
  const {
    metrics,
    stamina,
    consistency,
    today,
    urgeInsights,
    focusTank,
    stages,
    achievements,
    weeklyTrend,
    dailyCapacity,
    progressTrend,
    lifetime,
    records,
  } = sessionAnalytics;
  const challengeViews = useMemo(
    () => premium ? getActiveChallengeViews(userState) : [],
    [premium, userState.activeChallenges, userState.sessions],
  );
  // Training milestones: completed challenges, most recently completed first.
  const completedChallengeEntries = useMemo(
    () => premium
      ? [...(userState.completedChallenges || [])].sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
      : [],
    [premium, userState.completedChallenges],
  );
  const isEmpty = metrics.totalReps === 0 && userState.sessions.length === 0;
  const [activeStage, setActiveStage] = useState<SkillStage | null>(null);
  // Store only the id and re-derive the live achievement below (not the
  // whole object) -- holding a frozen object reference here meant the sheet
  // kept showing stale progress/unlock data if `achievements` recomputed
  // while it was open (F-068, same stale-reference mechanism as F-020).
  const [selectedAchievementId, setSelectedAchievementId] = useState<string | null>(null);
  const [achievementSheetOpen, setAchievementSheetOpen] = useState(false);

  const showSkillPath = premium && metrics.totalReps >= SKILL_PATH_UNLOCK_REPS;
  const currentStage = stages.find(stage => stage.current);

  const [showBreakdown, setShowBreakdown] = useState(false);
  const reduceMotion = useReducedMotionPreference();
  const breakdownChevronRot = useSharedValue(0);
  const breakdownChevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${breakdownChevronRot.value}deg` }],
  }));

  useEffect(() => {
    const rotation = showBreakdown ? 180 : 0;
    breakdownChevronRot.value = reduceMotion
      ? rotation
      : withTiming(rotation, { duration: motion.duration.standard });
  }, [showBreakdown, reduceMotion, breakdownChevronRot]);
  const [levelSheetOpen, setLevelSheetOpen] = useState(false);
  const [focusTankSheetOpen, setFocusTankSheetOpen] = useState(false);
  // Training-load bar drill-down: the exact local date key of the tapped bar.
  // A date key rather than a days-ago offset so bars from older weeks still
  // resolve to the right calendar day when handed to the Log.
  const [tankDayKey, setTankDayKey] = useState<string | null>(null);
  const [categoryPaywallOpen, setCategoryPaywallOpen] = useState(false);
  const [premiumAnalyticsPaywallOpen, setPremiumAnalyticsPaywallOpen] = useState(false);

  // AppRoot's pager keeps every tab mounted and just pans the inactive ones
  // off-screen (see AppRoot.tsx's tab track). A Modal-based sheet (iOS native
  // Modal) opened from here ignores that offset entirely and stays presented
  // above whichever tab becomes active next, so force-close local sheet
  // state whenever this tab stops being the active one (F-068).
  useEffect(() => {
    if (isActive) return;
    setLevelSheetOpen(false);
    setFocusTankSheetOpen(false);
    setTankDayKey(null);
    setAchievementSheetOpen(false);
    setActiveStage(null);
    setCategoryPaywallOpen(false);
    setPremiumAnalyticsPaywallOpen(false);
  }, [isActive]);
  const tankDay = tankDayKey === null ? null : startOfDay(new Date(timeFromDayKey(tankDayKey)));
  // Chronologically most-recently-unlocked achievement (F-099), not whichever
  // happens to sit last in getAchievements' fixed array order.
  const latestMilestone = getLatestUnlockedMilestone(achievements, userState.preferences?.achievementUnlockedAt);
  const trainingFrequency = userState.preferences?.trainingFrequency;
  const returnRateTrend30 = useMemo(() => premium ? aggregateReturnRateByWindow(userState.sessions, 30) : [], [premium, userState.sessions]);
  const returnRateTrend90 = useMemo(() => premium ? aggregateReturnRateByWindow(userState.sessions, 90) : [], [premium, userState.sessions]);
  const durationFourWeeksAgo = useMemo(() => premium ? getAvgDurationWindow(userState.sessions, 4) : null, [premium, userState.sessions]);
  const durationThisWeek = useMemo(() => premium ? getAvgDurationWindow(userState.sessions, 0) : null, [premium, userState.sessions]);
  const commitmentHits = useMemo(
    () => premium && trainingFrequency ? getCommitmentHitsLastFourWeeks(userState.sessions, trainingFrequency) : null,
    [premium, trainingFrequency, userState.sessions],
  );
  const trainingDaysThisWeek = useMemo(() => premium ? getTrainingDaysInWindow(userState.sessions) : 0, [premium, userState.sessions]);
  const earliestDayOffset = useMemo(() => premium ? getEarliestSessionDayOffset(userState.sessions) : 0, [premium, userState.sessions]);
  const { categories, categoryAnalytics } = useMemo(() => {
    const categories = premium ? ensureRepCategories(userState) : [];
    return {
      categories,
      categoryAnalytics: premium ? getCategoryAnalytics(userState.sessions, categories) : [],
    };
  }, [premium, userState.repCategories, userState.sessions]);

  if (isEmpty) {
    return (
      <>
        <Screen>
          <ProfileHeader level={stamina.level} targetMinutes={stamina.currentDurationTarget} repsToday={today.focusCount} consistencyLabel={consistency.label} consistencyCompactLabel={consistency.compactLabel} onOpenSettings={onOpenSettings} onOpenSignUp={onOpenSignUp} onOpenSignIn={onOpenSignIn} accountEmail={accountEmail} syncStatus={syncStatus} onSignOut={onSignOut} premium={premium} onUpgrade={onUpgrade ? () => setPremiumAnalyticsPaywallOpen(true) : undefined} />
          <ProgressEmptyState
            onNavigateToDashboard={onNavigateToDashboard}
            onUnlock={!premium ? () => setPremiumAnalyticsPaywallOpen(true) : undefined}
          />
        </Screen>
        <UpgradePaywallSheet
          surface="analytics"
          visible={premiumAnalyticsPaywallOpen}
          onClose={() => setPremiumAnalyticsPaywallOpen(false)}
          onSelectPlan={plan => {
            setPremiumAnalyticsPaywallOpen(false);
            onUpgrade?.(plan);
          }}
        />
      </>
    );
  }

  return (
    <>
    <Screen>
      <ProfileHeader level={stamina.level} targetMinutes={stamina.currentDurationTarget} repsToday={today.focusCount} consistencyLabel={consistency.label} consistencyCompactLabel={consistency.compactLabel} onOpenSettings={onOpenSettings} onOpenSignUp={onOpenSignUp} onOpenSignIn={onOpenSignIn} accountEmail={accountEmail} syncStatus={syncStatus} onSignOut={onSignOut} premium={premium} onUpgrade={onUpgrade ? () => setPremiumAnalyticsPaywallOpen(true) : undefined} />
      {!premium && (
        <>
          <StaminaCard stamina={stamina} focusTank={focusTank} onPress={() => setLevelSheetOpen(true)} onFocusTankPress={() => setFocusTankSheetOpen(true)} />
          <FreeReturnLoopCard
            returns={urgeInsights.returnsCount}
            returnRate={urgeInsights.returnRate}
            returnAttempts={urgeInsights.attemptsCount}
          />
          <LockedPremiumAnalyticsSection onUnlock={() => setPremiumAnalyticsPaywallOpen(true)} />
        </>
      )}

      {premium && (
        <>
      <SectionHeader title="Core stats" />
      <HeroSummary
        returns={urgeInsights.returnsCount}
        returnRate={urgeInsights.returnRate}
        returnAttempts={urgeInsights.attemptsCount}
        averageFirstUrgeMinute={urgeInsights.averageFirstUrgeMinute}
        firstUrgeDataPoints={urgeInsights.firstUrgeDataPoints}
        topRoute={urgeInsights.topRoute?.route || null}
        topRouteCount={urgeInsights.topRoute?.count || 0}
        totalUrges={urgeInsights.totalUrges}
        repsToday={today.focusCount}
        urgesHandled={metrics.urgesHandled + metrics.emergencyUrges}
      />
      <StaminaCard stamina={stamina} focusTank={focusTank} onPress={() => setLevelSheetOpen(true)} onFocusTankPress={() => setFocusTankSheetOpen(true)} />

      <MotionPressable
        onPress={() => setShowBreakdown(prev => !prev)}
        accessibilityRole="button"
        accessibilityState={{ expanded: showBreakdown }}
        accessibilityLabel={showBreakdown ? 'Hide deeper stats' : 'Show deeper stats'}
        className="mb-5 flex-row items-center justify-center gap-1.5 rounded-lg border border-rule bg-paper-lift px-4 py-3"
        pressScale={0.99}
      >
        <Text className="text-sm font-semibold text-ink-mute">{showBreakdown ? 'Hide deeper stats' : 'Show deeper stats'}</Text>
        <Animated.View style={breakdownChevronStyle}>
          <ChevronDown size={15} color={COLORS.inkSoft} />
        </Animated.View>
      </MotionPressable>

      {showBreakdown && (
        <Animated.View
          entering={FadeIn.duration(ANALYTICS_SECTION_ENTER_MS)}
          exiting={FadeOut.duration(ANALYTICS_SECTION_EXIT_MS)}
        >
          <RepStatusDistribution
            clean={metrics.completedReps}
            returned={metrics.returnedReps}
            escaped={metrics.failedReps}
            total={metrics.totalReps}
          />
          <LifetimeTotalsStrip totals={lifetime} />
          <WeeklyGraph
            sessions={userState.sessions}
            premium
            weeklyTrend={weeklyTrend}
            dailyCapacity={dailyCapacity}
            earliestDayOffset={earliestDayOffset}
            onBarTap={setTankDayKey}
          />

          {/* Trend: am I getting stronger week over week */}
          {progressTrend.hasData && (
            <>
              <SectionHeader title="Your progress" />
              <Text className="-mt-1 mb-2 text-xs text-ink-faint">Compared with last week</Text>
              <ProgressTrendCard trend={progressTrend} />
            </>
          )}

          {/* Consistency: the calm, positive pattern view */}
          <SectionHeader title="Consistency" />
          <ConsistencyHeatmap sessions={userState.sessions} />

          {!!userState.preferences?.scheduledReps?.length && (
            <View className="mb-5">
              <StatLabel>Scheduled reps</StatLabel>
              <Card>
                {userState.preferences!.scheduledReps!.map((rep, i) => (
                  <ScheduledRepRow key={rep.id} rep={rep} last={i === userState.preferences!.scheduledReps!.length - 1} />
                ))}
              </Card>
            </View>
          )}

          {urgeInsights.totalUrges > 0 && (
            <>
              <SectionHeader title="Your urges" />
              <UrgeInsightsCard insights={urgeInsights} />
            </>
          )}

          <SectionHeader title="Trends" />
              <PremiumTrendsCard
                premium
                returnRateTrend30={returnRateTrend30}
                returnRateTrend90={returnRateTrend90}
                dataAgeDays={earliestDayOffset + 1}
                durationFourWeeksAgo={durationFourWeeksAgo}
                durationThisWeek={durationThisWeek}
                onUnlock={() => setPremiumAnalyticsPaywallOpen(true)}
              />

          <SectionHeader title="By category" />
          <CategoryAnalyticsCard
                rows={categoryAnalytics}
                premium
                onUnlock={() => setCategoryPaywallOpen(true)}
              />

          {/* Records: wins, bests, and what's close */}
          <SectionHeader title="Records" />
              {latestMilestone && <MilestoneSpotlight achievement={latestMilestone} />}
              {records.length > 0 && <RecordsCard records={records} />}
              <SectionHeader title="Commitment" />
              <CommitmentCard
                premium
                frequency={trainingFrequency}
                trainingDaysThisWeek={trainingDaysThisWeek}
                hitsLastFourWeeks={commitmentHits}
                onUnlock={() => setPremiumAnalyticsPaywallOpen(true)}
              />
          {challengeViews.length > 0 && (
            <Card className="mb-4 border-rule">
              <StatLabel>Active challenge</StatLabel>
              {challengeViews.map(view => (
                <ChallengeRow key={view.definition.id} view={view} />
              ))}
            </Card>
          )}
          {completedChallengeEntries.length > 0 && (
            <TrainingMilestonesCard entries={completedChallengeEntries} />
          )}
          {showSkillPath && currentStage && (
            <View className="mb-4">
              <StatLabel>Current focus</StatLabel>
              <MotionPressable
                onPress={() => setActiveStage(currentStage)}
                accessibilityRole="button"
                accessibilityLabel={`Current focus: ${currentStage.title}. ${currentStage.nextAction}`}
                pressScale={0.98}
                style={{
                  borderRadius: 16,
                  borderWidth: 1.5,
                  borderColor: SKILL_STAGE_COLOR[currentStage.id],
                  backgroundColor: `${SKILL_STAGE_COLOR[currentStage.id]}1a`,
                  padding: 14,
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: SKILL_STAGE_COLOR[currentStage.id], marginBottom: 6 }}>
                  {currentStage.title}
                </Text>
                <Text style={{ fontSize: 13, lineHeight: 19, color: '#2e2622' }}>{currentStage.nextAction}</Text>
                <Text style={{ marginTop: 8, fontSize: 11, fontWeight: '600', color: '#3d3530' }}>{currentStage.progressLabel}</Text>
              </MotionPressable>
            </View>
          )}

          {achievements.length > 0 && (
            <>
              <SectionHeader title="Training badges" />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 20 }}>
                {achievements.map(achievement => (
                  <AchievementBadge
                    key={achievement.id}
                    achievement={achievement}
                    onPress={() => {
                      setSelectedAchievementId(achievement.id);
                      setAchievementSheetOpen(true);
                    }}
                  />
                ))}
              </View>
            </>
          )}
        </Animated.View>
      )}
        </>
      )}

      <SkillStageModal stage={activeStage} visible={activeStage !== null} onClose={() => setActiveStage(null)} />
    </Screen>
    <LevelProgressionSheet
      visible={levelSheetOpen}
      onClose={() => setLevelSheetOpen(false)}
      currentLevel={stamina.level}
      completionsHit={stamina.completionsHit}
      completionsRequired={stamina.completionsRequired}
    />
    <FocusTankSheet
      visible={focusTankSheetOpen}
      sessions={userState.sessions}
      onClose={() => setFocusTankSheetOpen(false)}
    />
    {tankDay !== null && tankDayKey !== null && (
      <FocusTankSheet
        visible
        sessions={userState.sessions}
        dayStart={tankDay.getTime()}
        title={`${format(tankDay, 'EEE, MMM d')} · Focus Load`}
        onSeeReps={() => { const key = tankDayKey; setTankDayKey(null); onNavigateToLog?.(key); }}
        onClose={() => setTankDayKey(null)}
      />
    )}
    <AchievementDetailSheet
      achievement={selectedAchievementId ? achievements.find(a => a.id === selectedAchievementId) ?? null : null}
      visible={achievementSheetOpen}
      onClose={() => setAchievementSheetOpen(false)}
    />
    <UpgradePaywallSheet
      surface="analytics"
      visible={categoryPaywallOpen}
      onClose={() => setCategoryPaywallOpen(false)}
      onSelectPlan={plan => {
        setCategoryPaywallOpen(false);
        onUpgrade?.(plan);
      }}
    />
    <UpgradePaywallSheet
      surface="analytics"
      visible={premiumAnalyticsPaywallOpen}
      onClose={() => setPremiumAnalyticsPaywallOpen(false)}
      onSelectPlan={plan => {
        setPremiumAnalyticsPaywallOpen(false);
        onUpgrade?.(plan);
      }}
    />
    </>
  );
}

function CategoryAnalyticsCard({
  rows,
  premium,
  onUnlock,
}: {
  rows: CategoryAnalyticsRow[];
  premium: boolean;
  onUnlock: () => void;
}) {
  if (!premium) {
    return (
      <PremiumLockedRow
        title="Return rate by project"
        detail="Tag reps to see which projects cost focus. See where you return."
        actionLabel="Unlock pattern"
        onPress={onUnlock}
        accessibilityLabel="Unlock per-category analytics with Premium"
        className="mb-5"
      />
    );
  }

  if (rows.length === 0) {
    return (
      <View className="mb-5 rounded-2xl border border-rule bg-paper-lift p-4">
        <Text className="text-sm text-ink-mute">Tag reps with a category when you plan a rep to see breakdowns here.</Text>
      </View>
    );
  }

  return (
    <View className="mb-5 rounded-2xl border border-rule bg-paper-lift px-4 py-3">
      {rows.map((row, index) => {
        const accent = row.color ?? SLATE;
        const rateLabel = row.returnRate !== null ? `${Math.round(row.returnRate * 100)}% return` : 'Need more data';
        return (
          <View key={row.label} className={'py-3 ' + (index < rows.length - 1 ? 'border-b border-rule' : '')}>
            <View className="mb-2 flex-row items-center justify-between gap-3">
              <View className="flex-row items-center gap-2">
                <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: accent }} />
                <Text className="text-sm font-semibold text-ink">{row.label}</Text>
              </View>
              <Text className="text-xs font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                {row.repCount} rep{row.repCount === 1 ? '' : 's'}
              </Text>
            </View>
            <View className="flex-row items-center justify-between gap-3">
              <ProgressBar value={row.returnRate ?? 0} color={accent} />
              <Text className="min-w-[88px] text-right text-xs font-bold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                {rateLabel}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// One identity stat, rendered as a soft pill chip (icon + value). Carries the
// header's "who am I in training" metadata with more presence than a thin caption,
// matching the inline-stat treatment in the Yazio / Duolingo "You" references.
function IdentityChip({ icon: Icon, value, tint, accessibilityLabel }: { icon: LucideIcon; value: string; tint: string; accessibilityLabel?: string }) {
  return (
    <View accessibilityLabel={accessibilityLabel} className="flex-row items-center gap-1 rounded-full border border-rule/70 bg-paper py-1 pl-2 pr-2.5">
      <Icon size={13} color={tint} strokeWidth={2.1} />
      <Text className="text-xs font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>{value}</Text>
    </View>
  );
}

function PlanBadge({ premium, onPress }: { premium: boolean; onPress?: () => void }) {
  const inner = (
    <View className={`rounded-full px-2 py-0.5 ${premium ? 'border border-ember/40 bg-ember/10' : 'border border-rule bg-paper-lift'}`}>
      <Text className={`text-xs font-bold tracking-widest ${premium ? 'text-ember' : 'text-ink-faint'}`}>
        {premium ? '✦ PREMIUM' : 'FREE'}
      </Text>
    </View>
  );
  if (!onPress) return inner;
  return (
    <MotionPressable onPress={onPress} pressScale={0.95} accessibilityRole="button" accessibilityLabel={premium ? 'Premium plan active' : 'Upgrade to Premium'}>
      {inner}
    </MotionPressable>
  );
}

// Profile identity block: a filled avatar + "You" + inline stat chips (level,
// trained range, weekly rhythm), with a settings gear top-right, closed by a hairline rule
// so the identity reads as its own zone before the stats narrative begins. Modeled
// on the Yazio / Duolingo "You" header (identity left, gear top-right, inline
// stats), kept in paper/ink. The full gear→Settings push lives in TEM-146; here it
// opens Settings directly.
function ProfileHeader({
  level,
  targetMinutes,
  repsToday,
  consistencyLabel,
  consistencyCompactLabel,
  onOpenSettings,
  onOpenSignUp,
  onOpenSignIn,
  accountEmail,
  syncStatus,
  onSignOut,
  premium,
  onUpgrade,
}: {
  level: number;
  targetMinutes: number;
  repsToday: number;
  consistencyLabel: string;
  consistencyCompactLabel: string;
  onOpenSettings?: () => void;
  onOpenSignUp?: () => void;
  onOpenSignIn?: () => void;
  accountEmail?: string | null;
  syncStatus?: CloudSyncStatus;
  onSignOut?: () => void;
  premium?: boolean;
  onUpgrade?: () => void;
}) {
  const syncPresentation = syncStatus?.kind === 'error'
    ? {
        Icon: CloudOff,
        title: 'Sync needs attention',
        detail: 'Your reps are safe on this device. Check your connection.',
        tint: RUST,
      }
    : syncStatus?.kind === 'syncing'
      ? { Icon: RefreshCw, title: 'Syncing your reps', detail: null, tint: CLAY }
      : syncStatus?.kind === 'synced'
        ? { Icon: Cloud, title: 'Cloud sync on', detail: null, tint: TEAL }
        : null;
  const SyncStatusIcon = syncPresentation?.Icon;

  return (
    <View className="mb-6 pt-3">
      <View className="flex-row items-center">
        <View className="mr-3.5 h-[60px] w-[60px] items-center justify-center rounded-full border border-sage/30 bg-sage/15">
          <User size={28} color={TEAL} strokeWidth={1.9} />
        </View>
        <View className="flex-1">
          <View className="flex-row items-center gap-2">
            <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body30Tight }}>You</Text>
            <PlanBadge premium={premium ?? false} onPress={!premium ? onUpgrade : undefined} />
          </View>
          <Text className="mt-0.5 text-xs font-bold uppercase tracking-[1.8px] text-ink-faint">Training Profile</Text>
        </View>
        {onOpenSettings && (
          <MotionPressable
            onPress={onOpenSettings}
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            className="h-11 w-11 items-center justify-center rounded-full"
            pressScale={0.92}
          >
            <Settings size={22} color={INK_MUTE} strokeWidth={1.9} />
          </MotionPressable>
        )}
      </View>
      <View className="mt-4 flex-row flex-wrap gap-2">
        <IdentityChip icon={Gauge} value={`Level ${level}`} tint={TEAL} />
        <IdentityChip icon={Dumbbell} value={`${repsToday} rep${repsToday === 1 ? '' : 's'} today`} tint={TEAL} />
        <IdentityChip icon={Target} value={`${formatDurationLabel(targetMinutes)} range`} tint={CLAY} />
        <IdentityChip icon={CalendarDays} value={consistencyCompactLabel} tint={EMBER} accessibilityLabel={`Weekly consistency: ${consistencyLabel}`} />
      </View>
      {accountEmail ? (
        <View className="mt-5">
          <Text className="text-xs font-bold uppercase tracking-[1.8px] text-ink-faint">Signed in as</Text>
          <Text className="mt-1 text-base font-bold text-ink" numberOfLines={1}>{accountEmail}</Text>
          {syncPresentation && SyncStatusIcon ? (
            <View
              accessible
              accessibilityLiveRegion="polite"
              accessibilityLabel={[syncPresentation.title, syncPresentation.detail].filter(Boolean).join('. ')}
              className="mt-2 flex-row items-start gap-2"
            >
              <SyncStatusIcon size={16} color={syncPresentation.tint} strokeWidth={1.9} />
              <View className="min-w-0 flex-1">
                <Text className="text-sm font-bold text-ink">{syncPresentation.title}</Text>
                {syncPresentation.detail ? (
                  <Text className="mt-0.5 text-sm leading-5 text-ink-mute">{syncPresentation.detail}</Text>
                ) : null}
              </View>
            </View>
          ) : null}
          {onSignOut && (
            <MotionPressable
              onPress={() => {
                Alert.alert('Sign out?', "You'll need to sign in again to sync your data.", [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Sign out', style: 'destructive', onPress: onSignOut },
                ]);
              }}
              accessibilityRole="button"
              accessibilityLabel="Sign out"
              className="mt-3 min-h-[54px] items-center justify-center rounded-full border border-rule bg-paper-lift px-4 py-3"
              pressScale={0.98}
            >
              <Text className="text-base font-bold text-ink">Sign out</Text>
            </MotionPressable>
          )}
        </View>
      ) : (
        <>
          {(onOpenSignUp || onOpenSignIn) && (
            <View className="mt-5 flex-row gap-3">
              {onOpenSignUp && (
                <MotionPressable
                  onPress={onOpenSignUp}
                  accessibilityRole="button"
                  accessibilityLabel="Create account"
                  className="flex-1 min-h-[54px] items-center justify-center rounded-full border border-rule bg-paper-lift px-4 py-3"
                  pressScale={0.98}
                >
                  <Text className="text-base font-bold text-ink">Create account</Text>
                </MotionPressable>
              )}
              {onOpenSignIn && (
                <MotionPressable
                  onPress={onOpenSignIn}
                  accessibilityRole="button"
                  accessibilityLabel="Sign in"
                  className="flex-1 min-h-[54px] items-center justify-center rounded-full border border-rule bg-paper-lift px-4 py-3"
                  pressScale={0.98}
                >
                  <Text className="text-base font-bold text-ink">Sign in</Text>
                </MotionPressable>
              )}
            </View>
          )}
        </>
      )}
      <View className="mt-5 h-px bg-rule" />
    </View>
  );
}

// Stamina / Focus Tank: level + target read on first paint; the arc shows reps
// toward the next level and the Focus Tank's remaining daily capacity sits alongside.
function StaminaCard({
  stamina,
  focusTank,
  onPress,
  onFocusTankPress,
}: {
  stamina: ReturnType<typeof getStaminaTracking>;
  focusTank: ReturnType<typeof buildFocusTankBreakdown>;
  onPress: () => void;
  onFocusTankPress: () => void;
}) {
  const focusTankFill = clamp(focusTank.remainingPercent / 100);
  const focusTankColor = focusTank.remainingPercent >= 60 ? TEAL : focusTank.remainingPercent >= 30 ? CLAY : RUST;
  // Today's tank size is set by the level you started the day at. If you've since
  // leveled up, the bigger tank kicks in tomorrow — surface that as a reward, not a mismatch.
  const nextResetCapacity = capacityForLevel(stamina.level);
  const tankGrowsTomorrow = nextResetCapacity > focusTank.capacityPoints;
  const isMaxLevel = stamina.isMaxLvl;
  return (
    <View className="mb-5 rounded-lg border border-rule bg-paper-lift overflow-hidden">
      <MotionPressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={isMaxLevel ? `Level ${stamina.level}, max level reached. Open level progression.` : `Level ${stamina.level}, ${formatDurationLabel(stamina.currentDurationTarget)} range. Open level progression.`}
        pressScale={0.99}
        className="p-4 pb-3"
      >
        <View className="flex-row items-center gap-4">
          <SegmentedProgressArc
            total={isMaxLevel ? 1 : Math.max(1, stamina.completionsRequired)}
            filled={isMaxLevel ? 1 : stamina.completionsHit}
            color={TEAL}
            trackColor={COLORS.rule}
            size={112}
            strokeWidth={14}
            gapDegrees={4}
          >
            <Text className="text-xs font-bold uppercase tracking-wide text-ink-faint">Level</Text>
            <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body30, fontVariant: ['tabular-nums'] }}>
              {stamina.level}
            </Text>
          </SegmentedProgressArc>
          <View className="flex-1">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1">
                <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body24 }}>
                  {isMaxLevel ? 'Max level' : `${formatDurationLabel(stamina.currentDurationTarget)} range`}
                </Text>
                <Text className="mt-1 text-xs leading-4 text-ink-mute">
                  {isMaxLevel ? 'Full level path reached. Tap to review your progress.' : 'Target stays visible. Tap for the full level path.'}
                </Text>
              </View>
              <ChevronRight size={17} color={COLORS.inkSoft} />
            </View>
          </View>
        </View>
      </MotionPressable>
      <MotionPressable
        onPress={onFocusTankPress}
        accessibilityRole="button"
        accessibilityLabel="Open Focus Tank breakdown."
        pressScale={0.99}
        className="border-t border-rule px-4 pb-4 pt-3"
      >
        <View className="mb-2 flex-row items-baseline justify-between gap-2">
          <Text className="text-xs font-bold uppercase tracking-wide text-ink-faint">Focus Tank</Text>
          <Text className="text-sm font-bold leading-5" style={{ color: focusTankColor, fontVariant: ['tabular-nums'] }}>
            {Math.round(focusTank.remainingPercent)}% left
          </Text>
        </View>
        <View className="h-3 overflow-hidden rounded-full bg-rule">
          <View
            className="h-full rounded-full"
            style={{ width: `${Math.round(focusTankFill * 100)}%`, backgroundColor: focusTankColor }}
          />
        </View>
        <Text className="mt-1.5 text-xs leading-4 text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
          {Math.max(0, Math.round(focusTank.capacityPoints - focusTank.usedPoints))}/{Math.round(focusTank.capacityPoints)} pts left today
        </Text>
        {tankGrowsTomorrow && (
          <Text className="mt-0.5 text-xs leading-4 text-sage" style={{ fontVariant: ['tabular-nums'] }}>
            {nextResetCapacity} pts after tomorrow's reset
          </Text>
        )}
      </MotionPressable>
    </View>
  );
}

type ColoredChartSlice = ChartSliceDatum & { color: string };

function withChartColors<T extends ChartSliceDatum>(slices: T[], colors: Record<string, string>, fallbacks = [EMBER, TEAL, CLAY, RUST, SLATE]): ColoredChartSlice[] {
  return slices.map((slice, index) => ({
    ...slice,
    color: colors[slice.key] || fallbacks[index % fallbacks.length],
  }));
}

function ChartRankRow({ row }: { row: ColoredChartSlice }) {
  return (
    <View className="flex-row items-center">
      <View style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: row.color }} />
      <View className="ml-2 flex-1 flex-row items-baseline justify-between gap-2">
        <Text className="flex-1 text-sm font-semibold text-ink" numberOfLines={1}>{row.label}</Text>
        <View className="flex-row items-baseline gap-1.5">
          <Text className="text-sm font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{row.value}</Text>
          <Text className="text-xs font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
            {Math.round(row.share * 100)}%
          </Text>
        </View>
      </View>
    </View>
  );
}

// Clean / Returned / Escaped — Tempo's core rep taxonomy, drawn as a single
// segmented bar plus a ranked read-out of exact counts. TEM-155 turns this into a
// donut; here it stays a calm distribution.
function MetricBarRow({
  label,
  detail,
  value,
  color = EMBER,
  last = false,
}: {
  label: string;
  detail: string;
  value: number;
  color?: string;
  last?: boolean;
}) {
  return (
    <View className={`py-2 ${last ? '' : 'border-b border-rule'}`}>
      <View className="mb-1.5 flex-row items-baseline justify-between gap-3">
        <Text className="flex-1 text-sm font-semibold text-ink" numberOfLines={1}>{label}</Text>
        <Text className="text-xs font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
          {detail}
        </Text>
      </View>
      <ProgressBar value={value} color={color} track="bg-rule" />
    </View>
  );
}

function OutcomeRateRow({ route, returned, total, last }: { route: string; returned: number; total: number; last: boolean }) {
  const ratio = total > 0 ? returned / total : 0;
  return (
    <View className={`py-2 ${last ? '' : 'border-b border-rule'}`}>
      <View className="mb-1.5 flex-row items-baseline justify-between gap-3">
        <Text className="flex-1 text-sm font-semibold text-ink" numberOfLines={1}>{route}</Text>
        <Text className="text-xs font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
          {returned} of {total} returned
        </Text>
      </View>
      <ProgressBar value={ratio} color={TEAL} track="bg-rule" />
    </View>
  );
}

function RepStatusDistribution({ clean, returned, escaped, total }: { clean: number; returned: number; escaped: number; total: number }) {
  const { slices } = buildRepStatusChartData({ clean, returned, escaped });
  const rows = withChartColors(slices, {
    clean: TEAL,
    returned: CLAY,
    escaped: EMBER,
  });
  return (
    <Card className="mb-5">
      <View className="mb-3 flex-row items-center justify-between">
        <StatLabel className="mb-0">How reps end</StatLabel>
        <Text className="text-xs font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
          {total} rep{total === 1 ? '' : 's'}
        </Text>
      </View>
      <View className="flex-row items-center gap-4">
        {total > 0 ? (
          <DonutChart slices={rows.map(row => ({ key: row.key, value: row.value, color: row.color }))}>
            <Text className="text-xs font-bold uppercase tracking-wide text-ink-faint">Total</Text>
            <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body24, fontVariant: ['tabular-nums'] }}>
              {total}
            </Text>
          </DonutChart>
        ) : (
          <View className="h-[116px] w-[116px] items-center justify-center rounded-full bg-paper">
            <Text className="text-xs font-semibold text-ink-faint">No reps yet</Text>
          </View>
        )}
        <View className="flex-1 gap-4">
          {rows.map(row => <ChartRankRow key={row.key} row={row} />)}
        </View>
      </View>
    </Card>
  );
}

// Lifetime career totals, plain figures separated by hairlines (no nested cards).
function LifetimeTotalsStrip({ totals }: { totals: ReturnType<typeof getLifetimeTotals> }) {
  const hours = Math.floor(totals.totalFocusSeconds / 3600);
  const minutes = Math.round((totals.totalFocusSeconds % 3600) / 60);
  const focusLabel = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  const cells = [
    { icon: Dumbbell, value: String(totals.totalReps), label: 'Total reps' },
    { icon: Clock, value: focusLabel, label: 'Focus time' },
  ];
  return (
    <View className="mb-5 flex-row rounded-lg bg-paper-lift px-2 py-4">
      {cells.map((cell, i) => {
        const Icon = cell.icon;
        return (
          <View key={cell.label} className={`flex-1 items-center px-1 ${i === 0 ? '' : 'border-l border-rule'}`}>
            <Icon size={15} color={COLORS.inkSoft} strokeWidth={2} />
            <Text className="mt-1.5 text-lg font-bold text-ink" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontVariant: ['tabular-nums'] }}>
              {cell.value}
            </Text>
            <Text className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-ink-faint">{cell.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const RECORD_ICONS: Record<PersonalRecord['kind'], LucideIcon> = {
  range: Trophy,
  fuse: HeartPulse,
  clean: BadgeCheck,
  returns: RotateCcw,
};

// Personal records: ranked label / value rows from getPersonalRecords.
function RecordsCard({ records }: { records: PersonalRecord[] }) {
  return (
    <Card className="mb-4">
      <StatLabel>Personal records</StatLabel>
      {records.map((record, i) => {
        const Icon = RECORD_ICONS[record.kind];
        return (
          <View key={record.kind} className={`flex-row items-center py-3 ${i === records.length - 1 ? '' : 'border-b border-rule'}`}>
            <View className="mr-3 h-8 w-8 items-center justify-center rounded-lg bg-paper">
              <Icon size={15} color={EMBER} strokeWidth={1.9} />
            </View>
            <Text className="flex-1 text-sm font-semibold text-ink" numberOfLines={1}>{record.label}</Text>
            <Text className="ml-3 text-base font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{record.value}</Text>
          </View>
        );
      })}
    </Card>
  );
}

function PremiumLockedCard({ title, body, onUnlock }: { title: string; body: string; onUnlock: () => void }) {
  return (
    <PremiumLockedRow
      title={title}
      detail={body}
      actionLabel="See this trend"
      onPress={onUnlock}
      accessibilityLabel={`${title}. Premium feature`}
      className="mb-4"
    />
  );
}

function LockedPreviewChartDeck() {
  return (
    <View className="mb-3 gap-2">
      <View className="rounded-2xl border border-rule bg-paper px-3 py-3">
        <View className="mb-2 flex-row items-center justify-between">
          <Text className="text-xs font-bold uppercase tracking-widest text-ink-faint">Return rate by week</Text>
          <Text className="text-base font-black text-ink" style={{ fontVariant: ['tabular-nums'] }}>72%</Text>
        </View>
        <LineChart
          values={[0.42, 0.52, 0.61, 0.66, 0.72]}
          labels={['May 27', 'Jun 3', 'Jun 10', 'Jun 17', 'Now']}
          color={TEAL}
          fillColor={TEAL}
          trackColor={RULE}
          height={102}
        />
      </View>

      <View className="rounded-2xl border border-rule bg-paper px-3 py-3">
        <Text className="mb-1 text-xs font-bold uppercase tracking-widest text-ink-faint">Urge distribution</Text>
        <View className="flex-row items-center gap-3">
          <DonutChart slices={PREVIEW_OUTCOME_SLICES} size={126} innerRadius={38} outerRadius={58}>
            <Text className="text-lg font-black text-ink" style={{ fontVariant: ['tabular-nums'] }}>43</Text>
            <Text className="text-xs font-bold uppercase tracking-wide text-ink-faint">reps</Text>
          </DonutChart>
          <View className="flex-1 gap-2">
            {[
              ['Clean', 18, TEAL],
              ['Returned', 17, EMBER],
              ['Escaped', 8, RUST],
            ].map(([label, value, color]) => (
              <View key={label as string}>
                <View className="mb-1 flex-row items-center justify-between">
                  <Text className="text-xs font-bold text-ink-mute">{label as string}</Text>
                  <Text className="text-xs font-black text-ink" style={{ fontVariant: ['tabular-nums'] }}>{value as number}</Text>
                </View>
                <View className="h-2 overflow-hidden rounded-full bg-paper-lift">
                  <View className="h-full rounded-full" style={{ width: `${Math.round(((value as number) / 18) * 100)}%`, backgroundColor: color as string }} />
                </View>
              </View>
            ))}
          </View>
        </View>
      </View>

    </View>
  );
}

function LockedPremiumAnalyticsSection({ onUnlock }: { onUnlock: () => void }) {
  return (
    <View className="mb-5">
      <SectionHeader title={PREMIUM_GATE_LOCKED_ANALYTICS_TITLE} />
      <MotionPressable
        onPress={onUnlock}
        accessibilityRole="button"
        accessibilityLabel="Locked Premium analytics preview. Start training with data."
        className="h-[680px] overflow-hidden rounded-[28px] border border-ember/25 bg-paper-lift"
        pressScale={0.995}
      >
        <View className="absolute -left-10 -top-12 h-32 w-32 rounded-full bg-ember/10" />
        <View className="absolute -bottom-12 -right-8 h-36 w-36 rounded-full bg-sage/10" />
        {/* Decorative sample charts behind the paywall blur. Hiding them from
            assistive tech needs BOTH props: importantForAccessibility is
            Android-only and accessibilityElementsHidden is iOS-only, so with
            just the former VoiceOver still reached these fake charts. */}
        <View
          className="p-3 opacity-75"
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Card className="mb-3 border-rule bg-paper">
            <View className="flex-row items-center justify-between gap-3">
              <View>
                <Text className="text-xs font-bold uppercase tracking-widest text-ember">Locked analytics preview</Text>
                <Text className="mt-1 text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body20 }}>Training data, not just stats</Text>
              </View>
              <View className="rounded-full border border-rule bg-paper-lift px-2.5 py-1">
                <Text className="text-xs font-bold text-ink-mute">example</Text>
              </View>
            </View>
          </Card>
          <LockedPreviewChartDeck />
          <SectionHeader title="Trends" />
          <Text className="mb-2 text-xs text-ink-faint">Return rate, duration, and consistency signals from sample reps.</Text>
          <PremiumTrendsCard
            premium
            returnRateTrend30={getPreviewReturnRateTrend()}
            returnRateTrend90={getPreviewReturnRateTrend()}
            dataAgeDays={35}
            durationFourWeeksAgo={22}
            durationThisWeek={34}
            onUnlock={onUnlock}
          />
          <SectionHeader title="Urge patterns" />
          {React.createElement(UrgeInsightsCard, { insights: PREVIEW_URGE_INSIGHTS })}
          <SectionHeader title="History" />
          <Text className="mb-2 text-xs text-ink-faint">Past reps grouped by route so you can see where training gets spent.</Text>
          <CategoryAnalyticsCard rows={PREVIEW_CATEGORY_ANALYTICS} premium onUnlock={onUnlock} />
          <SectionHeader title="Records" />
          <RecordsCard records={PREVIEW_PERSONAL_RECORDS} />
          <SectionHeader title="Commitment" />
          <CommitmentCard premium frequency={4} trainingDaysThisWeek={3} hitsLastFourWeeks={3} onUnlock={onUnlock} />
        </View>
        <BlurView
          intensity={24}
          tint="light"
          style={[StyleSheet.absoluteFill, { borderRadius: 28, overflow: 'hidden' }]}
          pointerEvents="none"
        >
          <View className="flex-1 items-center justify-center rounded-[28px] bg-paper/40 px-5">
            <View
              className="w-full max-w-[300px] items-center rounded-[28px] border border-rule bg-paper/88 px-5 py-5"
              style={{ shadowColor: EMBER, shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } }}
            >
              <View className="mb-3 h-12 w-12 items-center justify-center rounded-full border border-ember/25 bg-paper-lift">
                <Sparkles size={21} color={EMBER} strokeWidth={2.35} />
              </View>
              <Text
                className="text-center text-ink"
                style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body24 }}
              >
                See when and why you escape
              </Text>
              <Text className="mt-1 max-w-[250px] text-center text-xs leading-5 text-ink-mute">{PREMIUM_GATE_LOCKED_ANALYTICS_BODY}</Text>
              <View className="mt-3 rounded-full bg-ember px-4 py-2">
                <Text className="text-xs font-black text-paper">{PAYWALL_CTA_LABEL}</Text>
              </View>
            </View>
          </View>
        </BlurView>
      </MotionPressable>
    </View>
  );
}

function PremiumTrendsCard({
  premium,
  returnRateTrend30,
  returnRateTrend90,
  dataAgeDays,
  durationFourWeeksAgo,
  durationThisWeek,
  onUnlock,
}: {
  premium: boolean;
  returnRateTrend30: ReturnType<typeof aggregateReturnRateByWeek>;
  returnRateTrend90: ReturnType<typeof aggregateReturnRateByWeek>;
  dataAgeDays: number;
  durationFourWeeksAgo: number | null;
  durationThisWeek: number | null;
  onUnlock: () => void;
}) {
  const [selectedRange, setSelectedRange] = useState<ReturnRateTrendRange>('recent');

  if (!premium) {
    return (
      <PremiumLockedCard
        title="Weekly return-rate trend"
        body="Premium shows whether your comeback rate is improving week by week."
        onUnlock={onUnlock}
      />
    );
  }

  const showTrendRange = dataAgeDays >= 45;
  const effectiveRange: ReturnRateTrendRange = showTrendRange ? selectedRange : 'recent';
  const visibleTrend = effectiveRange === 'trend' ? returnRateTrend90 : returnRateTrend30;
  const validPoints = visibleTrend.filter(point => point.returnRate !== null);
  const newestWeek = visibleTrend[visibleTrend.length - 1];
  const latest = validPoints[validPoints.length - 1];
  const rangeAttempts = visibleTrend.reduce((sum, point) => sum + point.attempts, 0);
  const rangeReturns = visibleTrend.reduce((sum, point) => sum + ((point.returnRate || 0) * point.attempts), 0);
  const rangeReturnRate = rangeAttempts > 0 ? rangeReturns / rangeAttempts : null;
  const endLabel = latest && newestWeek?.weekStart === latest.weekStart ? 'Now' : latest ? format(latest.weekStart, 'MMM d') : '';
  const subtitle = effectiveRange === 'trend'
    ? dataAgeDays >= 90
      ? 'Weekly comeback chances over the last 90 days.'
      : 'Weekly comeback chances across your trend so far.'
    : 'Weekly comeback chances in your recent reps.';

  return (
    <>
      <Card className="mb-4 p-4">
        <View className="mb-4 flex-row items-start justify-between gap-3">
          <View className="flex-1">
            <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body24 }}>Return rate</Text>
            <Text className="mt-1 text-xs leading-4 text-ink-mute">{subtitle}</Text>
          </View>
          {rangeReturnRate !== null && (
            <Text
              className="min-w-[68px] text-right text-2xl font-bold text-ink"
              numberOfLines={1}
              allowFontScaling={false}
              style={{ fontVariant: ['tabular-nums'], lineHeight: TYPE_STYLES.body24.lineHeight }}
            >
              {Math.round(rangeReturnRate * 100)}%
            </Text>
          )}
        </View>
        {showTrendRange && (
          <View className="mb-4 flex-row rounded-xl border border-rule bg-paper p-1">
            {(['recent', 'trend'] as ReturnRateTrendRange[]).map(range => {
              const active = effectiveRange === range;
              return (
                <MotionPressable
                  key={range}
                  onPress={() => setSelectedRange(range)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={range === 'recent' ? 'Show recent 30 day return rate trend' : 'Show longer return rate trend'}
                  className={`flex-1 rounded-lg py-2 ${active ? 'bg-paper-lift' : ''}`}
                  pressScale={0.99}
                >
                  <Text className={`text-center text-xs font-bold ${active ? 'text-ink' : 'text-ink-mute'}`}>{range === 'recent' ? '30D' : 'Trend'}</Text>
                </MotionPressable>
              );
            })}
          </View>
        )}
        {validPoints.length < 3 ? (
          <View className="rounded-lg border border-dashed border-rule bg-paper px-4 py-5">
            <Text className="text-center text-sm font-semibold text-ink-mute">Keep training - trends appear after 3 weeks</Text>
          </View>
        ) : (
          <>
            <LineChart
              values={validPoints.map(point => point.returnRate || 0)}
              labels={validPoints.map(point => format(point.weekStart, 'MMM d'))}
              color={TEAL}
              fillColor={TEAL}
              trackColor={RULE}
            />
            <View className="mt-2 flex-row justify-between">
              <Text className="text-xs font-semibold text-ink-faint">{format(validPoints[0].weekStart, 'MMM d')}</Text>
              <Text className="text-xs font-semibold text-ink-faint">{endLabel}</Text>
            </View>
            <Text className="mt-2 text-xs leading-4 text-ink-faint">Only reps with urges count.</Text>
          </>
        )}
      </Card>
      <Card className="mb-5 p-4">
        <View className="mb-4">
          <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body24 }}>Average rep duration</Text>
          <Text className="mt-1 text-xs leading-4 text-ink-mute">How long your countable focus reps lasted, averaged by week.</Text>
        </View>
        {durationFourWeeksAgo === null || durationThisWeek === null ? (
          <Text className="text-sm leading-5 text-ink-mute">Keep training - this stat unlocks after 4 weeks</Text>
        ) : (
          <View className="flex-row items-center justify-between gap-3">
            <View>
              <Text className="text-xs font-semibold text-ink-faint">4 weeks ago</Text>
              <Text className="mt-1 text-2xl font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{durationFourWeeksAgo} min</Text>
            </View>
            <ChevronRight size={18} color={COLORS.inkSoft} />
            <View className="items-end">
              <Text className="text-xs font-semibold text-ink-faint">This week</Text>
              <Text className="mt-1 text-2xl font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{durationThisWeek} min</Text>
            </View>
          </View>
        )}
      </Card>
    </>
  );
}

function CommitmentCard({
  premium,
  frequency,
  trainingDaysThisWeek,
  hitsLastFourWeeks,
  onUnlock,
}: {
  premium: boolean;
  frequency?: number;
  trainingDaysThisWeek: number;
  hitsLastFourWeeks: number | null;
  onUnlock: () => void;
}) {
  if (!premium) {
    return (
      <PremiumLockedCard
        title="Training commitment"
        body="Premium compares your stated weekly goal with the last 4 weeks."
        onUnlock={onUnlock}
      />
    );
  }

  if (!frequency) {
    return (
      <Card className="mb-4">
        <StatLabel>Training commitment</StatLabel>
        <Text className="text-sm leading-5 text-ink-mute">Set a training goal in settings to unlock this card</Text>
      </Card>
    );
  }

  const target = frequency;
  const met = trainingDaysThisWeek >= target;
  return (
    <Card className="mb-4">
      <View className="mb-2 flex-row items-center justify-between">
        <StatLabel className="mb-0">This week's commitment</StatLabel>
        <Text className="text-xs font-bold" style={{ color: met ? TEAL : COLORS.inkSoft, fontVariant: ['tabular-nums'] }}>
          {trainingDaysThisWeek}/{target} days
        </Text>
      </View>
      <ProgressBar value={clamp(target > 0 ? trainingDaysThisWeek / target : 1)} color={met ? TEAL : EMBER} track="bg-paper" />
      <Text className="mt-2 text-xs leading-4 text-ink-mute">
        You committed to {target} days/week. You've hit it {hitsLastFourWeeks ?? 0} of the last 4 weeks.
      </Text>
    </Card>
  );
}

function SectionHeader({ title }: { title: string }) {
  return <SectionLabel className="mt-1">{title}</SectionLabel>;
}

function FreeReturnLoopCard({
  returns,
  returnRate,
  returnAttempts,
}: {
  returns: number;
  returnRate: number | null;
  returnAttempts: number;
}) {
  const hasReturns = returns > 0;
  const returnRateReady = returnRate !== null && returnAttempts >= MIN_RETURN_RATE_ATTEMPTS;
  const returnedChances = returnRateReady ? Math.round((returnRate || 0) * returnAttempts) : 0;
  const returnRatePercent = returnRateReady ? Math.round((returnRate || 0) * 100) : 0;

  return (
    <View className="mb-5">
      <Text className="mb-3 text-xs font-bold uppercase tracking-[1.6px] text-ink-faint">The return loop</Text>
      <View className="rounded-lg border border-rule bg-paper-lift p-3.5">
        {hasReturns ? (
          <View className="flex-row items-center gap-3">
            <View className="h-9 w-9 items-center justify-center rounded-lg bg-sage/15">
              <RotateCcw size={18} color={TEAL} strokeWidth={1.9} />
            </View>
            <Text
              className="text-ink"
              style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.display40Tall, fontVariant: ['tabular-nums'] }}
            >
              {returns}
            </Text>
            <View className="flex-1">
              <Text style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body18, color: COLORS.ink }}>
                returned rep{returns === 1 ? '' : 's'}
              </Text>
              <AppText className="mt-0.5 text-sm leading-5 text-ink-mute">
                Reps saved after an urge.
              </AppText>
            </View>
          </View>
        ) : (
          <View>
            <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body24Roomy }}>
              The comeback is the rep.
            </Text>
            <AppText className="mt-1.5 text-sm leading-5 text-ink-mute">
              Your first return after an urge shows up here.
            </AppText>
          </View>
        )}

        {returnRateReady && (
          <View className="mt-3 border-t border-rule pt-3">
            <View className="flex-row items-baseline justify-between gap-3">
              <Text className="text-xs font-bold uppercase tracking-wide text-ink-faint">Return rate</Text>
              <Text className="text-xl font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
                {returnRatePercent}%
              </Text>
            </View>
            <Text className="mt-0.5 text-xs leading-4 text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
              {returnedChances} of {returnAttempts} comeback chances became returns
            </Text>
            <View className="mt-2 h-2 overflow-hidden rounded-full bg-rule">
              <View className="h-full rounded-full" style={{ width: `${returnRatePercent}%`, backgroundColor: EMBER }} />
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

function HeroSummary({
  returns,
  returnRate,
  returnAttempts,
  averageFirstUrgeMinute,
  firstUrgeDataPoints,
  topRoute,
  topRouteCount,
  totalUrges,
  repsToday,
  urgesHandled,
}: {
  returns: number;
  returnRate: number | null;
  returnAttempts: number;
  averageFirstUrgeMinute: number | null;
  firstUrgeDataPoints: number;
  topRoute: string | null;
  topRouteCount: number;
  totalUrges: number;
  repsToday: number;
  urgesHandled: number;
}) {
  const [showFuseInfo, setShowFuseInfo] = useState(false);
  const hasReturns = returns > 0;
  const returnRateReady = returnRate !== null && returnAttempts >= MIN_RETURN_RATE_ATTEMPTS;
  const returnedChances = returnRateReady ? Math.round((returnRate || 0) * returnAttempts) : 0;
  const returnRatePercent = returnRateReady ? Math.round((returnRate || 0) * 100) : 0;
  const focusFuseReady = averageFirstUrgeMinute !== null && firstUrgeDataPoints >= MIN_PATTERN_URGES;
  const routeReady = !!topRoute && totalUrges >= MIN_PATTERN_URGES;
  return (
    <View className="mb-5">
      <Text className="mb-3 text-xs font-bold uppercase tracking-[1.6px] text-ink-faint">The return loop</Text>
      {hasReturns ? (
        <>
          <View className="rounded-lg border border-rule bg-paper-lift p-3.5">
            <View className="flex-row items-center gap-3">
              <View className="h-9 w-9 items-center justify-center rounded-lg bg-sage/15">
                <RotateCcw size={18} color={TEAL} strokeWidth={1.9} />
              </View>
              <Text
                className="text-ink"
                style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.display40Tall, fontVariant: ['tabular-nums'] }}
              >
                {returns}
              </Text>
              <View className="flex-1">
                <Text style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body18, color: COLORS.ink }}>
                  returned rep{returns === 1 ? '' : 's'}
                </Text>
                <AppText className="mt-0.5 text-sm leading-5 text-ink-mute">
                  {returnRateReady
                    ? 'Reps saved after an urge.'
                    : `Return rate needs ${Math.max(0, MIN_RETURN_RATE_ATTEMPTS - returnAttempts)} more comeback chance${MIN_RETURN_RATE_ATTEMPTS - returnAttempts === 1 ? '' : 's'}.`}
                </AppText>
              </View>
            </View>

            {returnRateReady && (
              <View className="mt-3 border-t border-rule pt-3">
                <View className="flex-row items-baseline justify-between gap-3">
                  <Text className="text-xs font-bold uppercase tracking-wide text-ink-faint">
                    Return rate
                  </Text>
                  <Text className="text-xl font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
                    {returnRatePercent}%
                  </Text>
                </View>
                <Text className="mt-0.5 text-xs leading-4 text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                  {returnedChances} of {returnAttempts} comeback chances became returns
                </Text>
                <View className="mt-2 h-2 overflow-hidden rounded-full bg-rule">
                  <View
                    className="h-full rounded-full"
                    style={{ width: `${returnRatePercent}%`, backgroundColor: EMBER }}
                  />
                </View>
              </View>
            )}
          </View>
        </>
      ) : (
        <>
          <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body24Roomy }}>
            The comeback is the rep.
          </Text>
          <AppText className="mt-1.5 text-sm leading-5 text-ink-mute">
            Your first return after an urge shows up here. Name the urge, ride the wave, come back.
          </AppText>
        </>
      )}

      <View className="mt-4 flex-row gap-3">
        <SnapshotCard
          icon={Route}
          value={routeReady ? topRoute || 'Not yet' : 'Not yet'}
          label="Top route"
          detail={routeReady ? `${topRouteCount} of ${totalUrges} urges` : 'Needs five routes'}
          color={EMBER}
        />
        <SnapshotCard
          icon={HeartPulse}
          value={focusFuseReady ? `${averageFirstUrgeMinute}m` : `${Math.max(0, MIN_PATTERN_URGES - firstUrgeDataPoints)} more`}
          label="Avg first urge"
          detail={focusFuseReady ? `${firstUrgeDataPoints} timed urges` : 'Needs timed urges'}
          color={TEAL}
          onInfoPress={() => setShowFuseInfo(prev => !prev)}
          infoVisible={showFuseInfo}
        />
        <SnapshotCard
          icon={Dumbbell}
          value={String(repsToday)}
          label="Today"
          detail={`${urgesHandled} handled`}
          color={CLAY}
        />
      </View>

      {showFuseInfo && (
        <View className="mt-2 rounded-lg border border-sage/30 bg-sage/10 px-3 py-3">
          <Text className="text-xs leading-5 text-ink-mute">
            Average time before the first urge across your last {Math.max(firstUrgeDataPoints, MIN_PATTERN_URGES)} timed sessions. Later is better - it means early urges are giving you more room.
          </Text>
        </View>
      )}
    </View>
  );
}

function SnapshotCard({
  icon: Icon,
  value,
  label,
  detail,
  color,
  onInfoPress,
  infoVisible,
}: {
  icon: LucideIcon;
  value: string;
  label: string;
  detail: string;
  color: string;
  onInfoPress?: () => void;
  infoVisible?: boolean;
}) {
  return (
    <View className="flex-1 rounded-lg border border-rule bg-paper-lift p-3">
      <View className="mb-2 flex-row items-center justify-between gap-1">
        <View className="h-7 w-7 items-center justify-center rounded-md bg-paper">
          <Icon size={14} color={color} strokeWidth={2} />
        </View>
        {onInfoPress && (
          <Pressable
            onPress={onInfoPress}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={infoVisible ? 'Hide First Urge explanation' : 'Learn what First Urge means'}
            className="h-6 w-6 items-center justify-center"
          >
            <Info size={13} color={TEAL} />
          </Pressable>
        )}
      </View>
      <Text
        className="text-xl font-bold text-ink"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.72}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {value}
      </Text>
      <Text className="mt-1 text-xs font-semibold text-ink-faint">{label}</Text>
      <Text className="mt-1 text-xs leading-4 text-ink-faint" numberOfLines={2} style={{ fontVariant: ['tabular-nums'] }}>
        {detail}
      </Text>
    </View>
  );
}

function MilestoneSpotlight({ achievement }: { achievement: Achievement }) {
  const image = ACHIEVEMENT_IMAGES[achievement.id];
  return (
    <View className="mb-5 rounded-lg border border-rule bg-paper-lift p-3">
      <View className="flex-row items-center gap-3">
        <View className="h-11 w-9 items-center justify-center">
          {image ? (
            <Image source={image} resizeMode="contain" style={{ width: 36, height: 44 }} />
          ) : (
            <Trophy size={19} color={EMBER} strokeWidth={2} />
          )}
        </View>
        <View className="flex-1">
          <Text className="text-xs font-bold uppercase tracking-wide text-ember">Latest milestone</Text>
          <Text className="mt-0.5 text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body18 }} numberOfLines={1}>{achievement.title}</Text>
          <Text className="mt-0.5 text-xs leading-4 text-ink-mute" numberOfLines={2}>{achievement.description}</Text>
        </View>
      </View>
    </View>
  );
}

function formatTrendValue(m: TrendMetric): string {
  if (m.current === null) return '—';
  if (m.key === 'returnRate') return `${Math.round(m.current * 100)}%`;
  if (m.key === 'fuse') return `${m.current}m`;
  return `${m.current}m`;
}

function DeltaChip({ m }: { m: TrendMetric }) {
  if (m.delta === null || !m.confident || m.direction === null) return null;
  // Up is always a win; down is a setback except on volume, where lighter weeks are rest.
  const good = m.direction === 'up';
  const bad = m.direction === 'down' && m.key !== 'minutes';
  const color = good ? TEAL : bad ? CLAY : COLORS.inkSoft;
  const Icon = m.direction === 'up' ? TrendingUp : m.direction === 'down' ? TrendingDown : Minus;
  const magnitude =
    m.key === 'returnRate'
      ? `${Math.round(Math.abs(m.delta) * 100)}pt`
      : `${Math.abs(m.delta)}m`;
  const sign = m.direction === 'flat' ? '' : m.direction === 'up' ? '+' : '−';
  return (
    <View className="flex-row items-center gap-1">
      <Icon size={13} color={color} strokeWidth={2.2} />
      <Text className="text-xs font-bold" style={{ color, fontVariant: ['tabular-nums'] }}>
        {m.direction === 'flat' ? 'even' : `${sign}${magnitude}`}
      </Text>
    </View>
  );
}

function getSeriesExtremes(series: (number | null)[]) {
  const values = series.filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  return { low: Math.min(...values), high: Math.max(...values) };
}

function formatSparkLabel(value: number, metricKey: TrendMetric['key']) {
  if (metricKey === 'returnRate') return `${Math.round(value * 100)}%`;
  return `${value}m`;
}

function Sparkline({ series, metricKey }: { series: (number | null)[]; metricKey: TrendMetric['key'] }) {
  const max = Math.max(1, ...series.map(v => v ?? 0));
  const extremes = getSeriesExtremes(series);
  return (
    <View accessibilityLabel="Six week trend">
      <View className="h-14 flex-row items-end gap-2">
        {series.map((v, i) => {
          const isLast = i === series.length - 1;
          const height = v === null ? 4 : 8 + (v / max) * 44;
          const bg = v === null ? '#ddd4c4' : isLast ? EMBER : COLORS.ruleSoft;
          return <View key={i} style={{ flex: 1, height, borderRadius: 4, backgroundColor: bg }} />;
        })}
      </View>
      {extremes && (
        <View className="mt-1 flex-row justify-between">
          <Text className="text-xs font-semibold text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
            {formatSparkLabel(extremes.low, metricKey)}
          </Text>
          <Text className="text-xs font-semibold text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
            {formatSparkLabel(extremes.high, metricKey)}
          </Text>
        </View>
      )}
    </View>
  );
}

function ProgressTrendCard({ trend }: { trend: ProgressTrend }) {
  return (
    <Card className="mb-5">
      {trend.metrics.map((m, i) => (
        <View key={m.key} className={`py-3 ${i === trend.metrics.length - 1 ? '' : 'border-b border-rule'}`}>
          <View className="mb-3 flex-row items-start justify-between gap-3">
            <View className="flex-1">
              <Text style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body20, color: COLORS.ink }}>{m.label}</Text>
              <Text className="mt-0.5 text-xs leading-4 text-ink-mute" numberOfLines={2}>{m.caption}</Text>
            </View>
            <View className="items-end">
              <Text
                className="text-ink"
                style={{
                  fontFamily: DISPLAY_FONT_BOLD,
                  ...TYPE_STYLES.body24,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {formatTrendValue(m)}
              </Text>
              <View className="mt-1 min-h-[18px] items-end">
                <DeltaChip m={m} />
              </View>
            </View>
          </View>
          <Sparkline series={m.series} metricKey={m.key} />
        </View>
      ))}
    </Card>
  );
}

// Bars read against a full Focus Tank: how much of that day's capacity the
// training drained. Colour bands the drain so heavy days stand out on their own
// terms, not just relative to the week's busiest day.
function loadBandColor(ratio: number, isActive: boolean): string {
  if (!isActive) return '#ddd4c4';
  if (ratio > 0.85) return RUST;
  if (ratio >= 0.5) return CLAY;
  return TEAL;
}

function LoadLegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View className="flex-row items-center gap-1">
      <View style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: color }} />
      <Text className="text-xs font-semibold uppercase tracking-wide text-ink-mute">{label}</Text>
    </View>
  );
}

function WeeklyGraph({
  sessions,
  premium,
  weeklyTrend,
  dailyCapacity,
  earliestDayOffset,
  onBarTap,
}: {
  sessions: UserState['sessions'];
  premium: boolean;
  weeklyTrend: ReturnType<typeof getWeeklyLoadTrend>;
  dailyCapacity: number;
  earliestDayOffset: number;
  onBarTap?: (dayKey: string) => void;
}) {
  const [weekOffset, setWeekOffset] = useState(0);
  const visibleTrend = useMemo(
    () => (premium ? getWeeklyLoadTrend(sessions, weekOffset) : weeklyTrend),
    [premium, sessions, weekOffset, weeklyTrend],
  );
  const capacity = Math.max(1, dailyCapacity);
  const weeklyLoad = visibleTrend.reduce((sum, day) => sum + day.load, 0);
  const canGoBack = premium && weekOffset * 7 + 6 < earliestDayOffset;
  const canGoForward = premium && weekOffset > 0;
  const isEmptyWeek = visibleTrend.every(day => day.load === 0);

  return (
    <Card className="mb-5 p-4">
      <View className="mb-4">
        <View className="flex-row items-center justify-between gap-3">
          <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body24Loose }}>Training load</Text>
          {premium ? (
            <View className="flex-row items-center gap-1">
              <MotionPressable
                onPress={() => canGoBack && setWeekOffset(prev => prev + 1)}
                disabled={!canGoBack}
                accessibilityRole="button"
                accessibilityLabel="Show previous week"
                className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper"
                hitSlop={{ top: 4, bottom: 4, left: 8, right: 0 }}
                pressScale={0.94}
              >
                <ChevronLeft size={17} color={canGoBack ? INK_MUTE : COLORS.ruleSoft} />
              </MotionPressable>
              <MotionPressable
                onPress={() => canGoForward && setWeekOffset(prev => Math.max(0, prev - 1))}
                disabled={!canGoForward}
                accessibilityRole="button"
                accessibilityLabel="Show next week"
                className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper"
                hitSlop={{ top: 4, bottom: 4, left: 0, right: 8 }}
                pressScale={0.94}
              >
                <ChevronRight size={17} color={canGoForward ? INK_MUTE : COLORS.ruleSoft} />
              </MotionPressable>
            </View>
          ) : (
            <Text className="text-sm font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
              {Math.round(weeklyLoad)} tank load
            </Text>
          )}
        </View>
        <Text className="mt-1 text-xs leading-4 text-ink-faint">
          {weekOffset === 0 ? 'Tap a bar to open that day\'s reps.' : `${format(visibleTrend[0].date, 'MMM d')} - ${format(visibleTrend[6].date, 'MMM d')}`}
        </Text>
      </View>

      <View className="h-32 flex-row items-end justify-between">
        {visibleTrend.map((day, idx) => {
          const isActive = day.load > 0;
          const ratio = clamp(day.load / capacity);
          const height = isActive ? 14 + ratio * 80 : 8;
          const barColor = loadBandColor(ratio, isActive);
          // The bar's own local calendar date, so drill-down stays correct for
          // bars older than the Log's rolling 7-day window.
          const barDayKey = todayKeyFromTime(day.date.getTime());

          return (
            <MotionPressable
              key={day.date.toISOString()}
              className="w-[34px] items-center justify-end"
              onPress={() => onBarTap?.(barDayKey)}
              accessibilityRole="button"
              accessibilityLabel={`${format(day.date, 'EEE MMM d')}: ${Math.round(day.load)} load, ${Math.round(ratio * 100)}% of a full tank`}
            >
              <View className="h-24 w-full items-center justify-end rounded-lg bg-paper">
                <View
                  className="w-5 rounded-t-md"
                  style={{ height, backgroundColor: barColor, opacity: isActive ? 0.92 : 0.65 }}
                />
              </View>
              <Text className="mt-2 text-xs font-bold uppercase text-ink-faint">{format(day.date, 'EEE')}</Text>
            </MotionPressable>
          );
        })}
      </View>
      {isEmptyWeek && (
        <Text className="mt-3 text-center text-sm font-semibold text-ink-mute">
          {weekOffset === 0 ? 'No reps this week' : 'No reps in this week'}
        </Text>
      )}

      <View className="mt-3 flex-row items-center justify-end gap-3">
        <LoadLegendDot color={TEAL} label="Light" />
        <LoadLegendDot color={CLAY} label="Solid" />
        <LoadLegendDot color={RUST} label="Heavy" />
      </View>
    </Card>
  );
}

function ChallengeRow({ view }: { view: ActiveChallengeView }) {
  return (
    <View className="mt-2">
      <View className="mb-1 flex-row items-center justify-between">
        <Text className="text-sm font-semibold text-ink" numberOfLines={1}>{view.definition.name}</Text>
        <Text className="text-xs text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>{view.progress}/{view.target}</Text>
      </View>
      <Text className="mb-3 text-xs leading-5 text-ink-faint" numberOfLines={2}>{view.definition.description}</Text>
      <View className="flex-row gap-1">
        {Array.from({ length: view.target }).map((_, i) => (
          <View
            key={i}
            className={`h-1.5 flex-1 rounded-full ${i < view.progress ? 'bg-sage' : 'bg-rule'}`}
          />
        ))}
      </View>
    </View>
  );
}

// Training milestones: completed challenges read from userState.completedChallenges,
// with display copy resolved from the existing challenge definitions (no new data model).
const CHALLENGE_ICON: Record<string, { icon: LucideIcon; color: string }> = {
  'starter-3day': { icon: CalendarDays, color: CLAY },
  'return-trio': { icon: RotateCcw, color: TEAL },
  'deep-cut': { icon: Flame, color: RUST },
};

function TrainingMilestonesCard({ entries }: { entries: ChallengeProgress[] }) {
  const rows = entries
    .map(entry => ({ entry, def: getChallengeById(entry.id) }))
    .filter((row): row is { entry: ChallengeProgress; def: ChallengeDefinition } => row.def !== undefined);

  if (rows.length === 0) return null;

  return (
    <Card className="mb-4 border-rule">
      <StatLabel>Completed challenges</StatLabel>
      {rows.map(({ entry, def }, i) => {
        const { icon: ChallengeIcon, color } = CHALLENGE_ICON[def.id] ?? { icon: Trophy, color: EMBER };
        return (
          <View key={`${entry.id}-${entry.completedAt ?? i}`} className={`py-3 ${i === rows.length - 1 ? '' : 'border-b border-rule'}`}>
            <View className="flex-row items-start gap-3">
              <View className="mt-0.5 h-8 w-8 items-center justify-center rounded-lg bg-paper">
                <ChallengeIcon size={16} color={color} strokeWidth={1.9} />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-bold uppercase tracking-wide" style={{ color }}>Challenge complete</Text>
                <Text className="mt-1 font-semibold text-ink" numberOfLines={1}>{def.name}</Text>
                <Text className="mt-1 text-xs leading-5 text-ink-faint" numberOfLines={2}>{def.description}</Text>
              </View>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

function HeatmapSquare({ bg, label }: { bg: string; label: string }) {
  return (
    <View
      accessibilityLabel={label}
      style={{ aspectRatio: 1, borderRadius: 3, backgroundColor: bg }}
    />
  );
}

function ConsistencyHeatmap({ sessions }: { sessions: UserState['sessions'] }) {
  const cells = getHeatmapCells(sessions, 14);
  // Bucket by week (columns of 7 days)
  const weeks: HeatmapCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const totalActiveDays = cells.filter(c => c.count > 0).length;
  const totalMinutes = cells.reduce((sum, c) => sum + c.minutes, 0);
  const isEmpty = totalActiveDays === 0;

  return (
    <Card className="mb-5">
      <View className="mb-3 flex-row items-center justify-between">
        <StatLabel className="mb-0">Consistency · 14 weeks</StatLabel>
        <Text className="text-sm font-semibold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
          {totalActiveDays}d · {totalMinutes}m
        </Text>
      </View>
      <View className="flex-row gap-[3px]">
        {weeks.map((week, wIdx) => (
          <View key={wIdx} className="flex-1 gap-[3px]">
            {Array.from({ length: 7 }).map((_, dIdx) => {
              const cell = week[dIdx];
              if (!cell) return <View key={dIdx} style={{ aspectRatio: 1 }} />;
              const intensity = heatmapIntensity(cell.count);
              const bg = intensity === 0
                ? COLORS.ruleSoft
                : `rgba(92,133,103,${0.22 + intensity * 0.78})`;
              return (
                <HeatmapSquare
                  key={dIdx}
                  bg={bg}
                  label={`${cell.key}: ${cell.count} reps, ${cell.minutes}m`}
                />
              );
            })}
          </View>
        ))}
      </View>
      {isEmpty && (
        <Text className="mt-3 text-center text-xs leading-5 text-ink-mute">
          Each rep adds a mark here. The pattern gets clearer over time.
        </Text>
      )}
      <View className="mt-3 flex-row items-center justify-end gap-1.5">
        <Text className="text-xs font-semibold uppercase tracking-wide text-ink-mute">Less</Text>
        {[0, 0.32, 0.55, 0.75, 1].map((step, i) => (
          <View
            key={i}
            style={{
              width: 12,
              height: 12,
              borderRadius: 3,
              backgroundColor: step === 0 ? COLORS.ruleSoft : `rgba(92,133,103,${0.22 + step * 0.78})`,
            }}
          />
        ))}
        <Text className="text-xs font-semibold uppercase tracking-wide text-ink-mute">More</Text>
      </View>
    </Card>
  );
}

function ScheduledRepRow({ rep, last }: { rep: ScheduledRep; last: boolean }) {
  // F-125: previously hand-rolled its own day/time formatting (joining days
  // with a middle dot, a visible drift from the canonical helper's default
  // slash separator used by DashboardScreen/PlanSessionScreen/SettingsScreen)
  // instead of importing the shared helpers those three screens already use.
  const dayLabels = formatScheduledRepDays(rep);
  const timeLabel = formatScheduledRepTime(rep);
  return (
    <View className={`flex-row items-center justify-between py-2 ${last ? '' : 'border-b border-rule'}`}>
      <View className="flex-1">
        <Text className="text-sm font-semibold text-ink" numberOfLines={1}>
          {rep.label || 'Rep'} · {formatDurationLabel(rep.durationMinutes)}
        </Text>
        <Text className="mt-0.5 text-xs text-ink-mute">{dayLabels}</Text>
      </View>
      <Text
        className="text-base font-bold text-ink"
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {timeLabel}
      </Text>
      <View className={`ml-3 h-2 w-2 rounded-full ${rep.enabled ? 'bg-sage' : 'bg-rule'}`} />
    </View>
  );
}

function AchievementBadge({ achievement, onPress }: { achievement: Achievement; onPress: () => void }) {
  const category = ACHIEVEMENT_CATEGORY[achievement.id];
  const caption = achievement.unlocked ? category?.label : `${category?.label ?? ''}${category?.label ? ' · ' : ''}${achievement.progress}/${achievement.target}`;
  const image = ACHIEVEMENT_IMAGES[achievement.id];

  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${achievement.title}. ${category?.label ?? ''}. ${achievement.unlocked ? 'Logged' : `${achievement.progress}/${achievement.target} progress`}. View details.`}
      pressScale={0.97}
      style={{
        width: '48%',
        marginBottom: 16,
        alignItems: 'center',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#ddd4c4',
        backgroundColor: '#fdf8f0',
        paddingHorizontal: 8,
        paddingVertical: 12,
      }}
    >
      <View style={{ marginBottom: 8, height: 64, width: 56, alignItems: 'center', justifyContent: 'center' }}>
        {image ? (
          <Image source={image} resizeMode="contain" style={{ width: 56, height: 70, opacity: achievement.unlocked ? 1 : 0.35 }} />
        ) : (
          <Trophy size={32} color={COLORS.inkSoft} strokeWidth={1.6} style={{ opacity: achievement.unlocked ? 1 : 0.35 }} />
        )}
        {achievement.unlocked ? (
          <View style={{ position: 'absolute', right: -4, top: -4, height: 20, width: 20, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#5c8567' }}>
            <Check size={11} color="#f8f2e6" strokeWidth={2.6} />
          </View>
        ) : (
          <View style={{ position: 'absolute', right: -4, top: -4, height: 20, width: 20, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#867f78' }}>
            <Lock size={10} color="#f8f2e6" strokeWidth={2.2} />
          </View>
        )}
      </View>
      <Text style={{ textAlign: 'center', fontSize: 12, fontWeight: '600', color: '#1e1714' }} numberOfLines={2}>{achievement.title}</Text>
      <Text style={{ marginTop: 2, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4, color: achievement.unlocked ? category?.color : COLORS.inkSoft }} numberOfLines={1}>
        {caption}
      </Text>
    </MotionPressable>
  );
}

function ProgressEmptyState({ onNavigateToDashboard, onUnlock }: { onNavigateToDashboard?: () => void; onUnlock?: () => void }) {
  return (
    <View>
      <View className="mb-6 items-center rounded-2xl border border-rule bg-paper-lift px-5 py-10">
        <View className="mb-4 h-16 w-16 items-center justify-center rounded-full border-2 border-rule bg-paper">
          <RotateCcw size={26} color={COLORS.inkSoft} />
        </View>
        <Text className="mb-2 text-center text-2xl font-semibold text-ink">No analytics yet</Text>
        <AppText className="mb-5 text-center text-sm leading-5 text-ink-mute">
          Finish a few reps and Tempo will start showing your return loop, escape routes, and urge timing.
        </AppText>
        {onNavigateToDashboard && (
          <MotionPressable
            onPress={onNavigateToDashboard}
            accessibilityRole="button"
            accessibilityLabel="Start a rep"
            className="rounded-xl bg-ember px-6 py-3"
            pressScale={0.97}
          >
            <Text className="text-sm font-bold text-paper">Start a rep</Text>
          </MotionPressable>
        )}
      </View>

      {onUnlock && (
        <>
      <View className="mb-2 flex-row items-center justify-between gap-3">
        <SectionLabel>{PREMIUM_GATE_LOCKED_ANALYTICS_TITLE}</SectionLabel>
        <PremiumSignalBadge label="Preview" />
      </View>
      <MotionPressable
        onPress={onUnlock}
        accessibilityRole="button"
        accessibilityLabel="Locked Premium analytics preview. Start training with data."
        className="overflow-hidden rounded-[24px] border border-ember/25 bg-ember/8"
        pressScale={0.995}
      >
        <View className="absolute -left-10 -top-12 h-32 w-32 rounded-full bg-ember/10" />
        <View className="absolute -bottom-12 -right-8 h-36 w-36 rounded-full bg-sage/12" />
        <View className="p-3">
          <PremiumAnalyticsPreview compact />
          <View className="mt-2 items-center rounded-2xl border border-ember/25 bg-paper/90 px-4 py-4">
            <Text className="text-center text-base font-black text-ink">See the pattern after your reps stack up</Text>
            <Text className="mt-1 text-center text-xs leading-5 text-ink-mute">{PREMIUM_GATE_LOCKED_ANALYTICS_BODY}</Text>
            <View className="mt-3 rounded-full bg-ember px-4 py-2">
              <Text className="text-xs font-black text-paper">{PAYWALL_CTA_LABEL}</Text>
            </View>
          </View>
        </View>
      </MotionPressable>
        </>
      )}
    </View>
  );
}

const URGE_CONFIDENCE_THRESHOLD = 5;

function UrgeInsightsCard({ insights }: { insights: UrgeInsights }) {
  const [selectedHour, setSelectedHour] = useState<number | null>(insights.peakHour);
  const selectedHourByUser = useRef(false);

  useEffect(() => {
    if (!selectedHourByUser.current) setSelectedHour(insights.peakHour);
  }, [insights.peakHour]);

  const peakLabel = (h: number | null) => {
    if (h === null) return null;
    const h12 = h % 12 === 0 ? 12 : h % 12;
    const ampm = h < 12 ? 'AM' : 'PM';
    return `${h12} ${ampm}`;
  };

  const peak = peakLabel(insights.peakHour);
  const maxHour = Math.max(1, ...insights.hourBuckets.map(b => b.count));
  const routeConfident = insights.totalUrges >= URGE_CONFIDENCE_THRESHOLD;
  const routeRows = withChartColors(
    buildShareChartData(insights.routeShares, item => item.route, item => item.route).slice(0, 5),
    {},
    [EMBER, RUST, 'rgba(163,48,40,0.45)', 'rgba(163,48,40,0.28)', 'rgba(163,48,40,0.18)'],
  );
  const categoryRows = withChartColors(
    buildShareChartData(insights.categoryShares, item => item.category, item => item.category).slice(0, 5),
    { [insights.categoryShares[0]?.category || '']: CLAY },
  );
  const showRouteDonut = canShowShareDonut(insights.totalUrges, insights.routeShares.length, URGE_CONFIDENCE_THRESHOLD);
  const showCategoryDonut = canShowShareDonut(insights.totalUrges, insights.categoryShares.length, URGE_CONFIDENCE_THRESHOLD);
  const selectedBucket = selectedHour === null ? null : insights.hourBuckets.find(bucket => bucket.hour === selectedHour) || null;
  const selectedLabel = peakLabel(selectedBucket?.hour ?? null);

  return (
    <View className="mb-5">
      {/* Top route */}
      {insights.topRoute && (
        <Card className="mb-3">
          <View className="mb-3 flex-row items-center justify-between">
            <StatLabel className="mb-0">Top escape route</StatLabel>
            <Text className="text-xs font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
              {insights.totalUrges} urge{insights.totalUrges === 1 ? '' : 's'} total
            </Text>
          </View>
          {routeConfident ? (
            <>
              <View className="mb-3 flex-row items-center gap-4">
                {showRouteDonut && (
                  <DonutChart
                    size={108}
                    innerRadius={31}
                    outerRadius={49}
                    slices={routeRows.map(row => ({ key: row.key, value: row.value, color: row.color }))}
                  >
                    <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body24, fontVariant: ['tabular-nums'] }}>
                      {Math.round(insights.topRoute.share * 100)}%
                    </Text>
                    <Text className="text-xs font-bold uppercase tracking-wide text-ink-faint">Top</Text>
                  </DonutChart>
                )}
                <View className="flex-1">
                  <Text className="text-2xl font-bold text-ink" numberOfLines={2}>{insights.topRoute.route}</Text>
                  <Text className="mt-1 text-xs leading-4 text-ink-mute">
                    Most common escape route.
                  </Text>
                </View>
              </View>
              <View>
                {insights.routeShares.slice(0, 4).map((item, index, list) => (
                  <MetricBarRow
                    key={item.route}
                    label={item.route}
                    detail={`${item.count} urge${item.count === 1 ? '' : 's'} · ${Math.round(item.share * 100)}%`}
                    value={item.share}
                    color={EMBER}
                    last={index === list.length - 1}
                  />
                ))}
              </View>
            </>
          ) : (
            <Text className="text-sm leading-5 text-ink-mute">
              Pattern emerges around your {URGE_CONFIDENCE_THRESHOLD}th urge. Keep logging.
            </Text>
          )}
        </Card>
      )}

      {/* Hour-of-day pattern */}
      {peak && (
        <Card className="mb-3">
          <View className="mb-3 flex-row items-center justify-between">
            <StatLabel className="mb-0">When urges hit</StatLabel>
            <Text className="text-xs font-semibold text-ember">Peak {peak}</Text>
          </View>
          <View className="h-20 flex-row items-end gap-[2px] rounded-lg bg-paper px-2 pb-2 pt-3">
            {insights.hourBuckets.map(b => {
              const h = b.count === 0 ? 5 : 8 + (b.count / maxHour) * 58;
              const isPeak = b.count === maxHour && b.count > 0;
              const isSelected = selectedHour === b.hour;
              return (
                <MotionPressable
                  key={b.hour}
                  className="h-full flex-1 items-center justify-end"
                  onPress={() => {
                    selectedHourByUser.current = true;
                    setSelectedHour(b.hour);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${peakLabel(b.hour)}: ${b.count} urge${b.count === 1 ? '' : 's'}`}
                  pressScale={0.95}
                >
                  <View
                    style={{
                      width: '100%',
                      height: h,
                      borderRadius: 4,
                      backgroundColor: b.count === 0 ? COLORS.ruleSoft : isSelected ? EMBER : isPeak ? 'rgba(163,48,40,0.82)' : 'rgba(163,48,40,0.4)',
                    }}
                  />
                </MotionPressable>
              );
            })}
          </View>
          <View className="mt-1 flex-row justify-between">
            <Text className="text-xs text-ink-faint">12am</Text>
            <Text className="text-xs text-ink-faint">6am</Text>
            <Text className="text-xs text-ink-faint">12pm</Text>
            <Text className="text-xs text-ink-faint">6pm</Text>
            <Text className="text-xs text-ink-faint">11pm</Text>
          </View>
          {selectedBucket && selectedLabel && (
            <View className="mt-3 flex-row overflow-hidden rounded-lg border border-rule" style={{ backgroundColor: 'rgba(163,48,40,0.04)' }}>
              <View style={{ width: 3, backgroundColor: EMBER }} />
              <View className="flex-1 px-3 py-2">
                <Text className="text-xs font-bold" style={{ fontVariant: ['tabular-nums'] }}>
                  <Text style={{ color: EMBER }}>{selectedLabel}</Text>
                  <Text className="text-ink">{' · '}{selectedBucket.count} urge{selectedBucket.count === 1 ? '' : 's'}</Text>
                </Text>
                <Text className="mt-0.5 text-xs leading-4 text-ink-mute">
                  {selectedBucket.count === 0 ? 'No logged urges this hour.' : selectedBucket.count === maxHour ? 'Your peak distraction window.' : 'Urges logged this hour.'}
                </Text>
              </View>
            </View>
          )}
        </Card>
      )}

      {/* Route × outcome */}
      {insights.routeOutcomes.length > 0 && (
        <Card className="mb-3">
          <StatLabel className="mb-0">After each route</StatLabel>
          <Text className="mb-3 text-xs text-ink-faint">Return rate after each escape route.</Text>
          {insights.routeOutcomes.slice(0, 5).map((row, i, list) => (
            <OutcomeRateRow
              key={row.route}
              route={row.route}
              returned={row.returned}
              total={row.total}
              last={i === list.length - 1}
            />
          ))}
        </Card>
      )}

      {/* Category breakdown */}
      {insights.categoryShares.length > 0 && (
        <Card>
          <StatLabel className="mb-0">Urge triggers</StatLabel>
          <Text className="mb-3 text-xs text-ink-faint">Most logged urge labels.</Text>
          {showCategoryDonut && (
            <View className="mb-3 flex-row items-center gap-4">
              <DonutChart
                size={104}
                innerRadius={30}
                outerRadius={47}
                slices={categoryRows.map(row => ({ key: row.key, value: row.value, color: row.color }))}
              >
                <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD, ...TYPE_STYLES.body24, fontVariant: ['tabular-nums'] }}>
                  {insights.totalUrges}
                </Text>
                <Text className="text-xs font-bold uppercase tracking-wide text-ink-faint">Urges</Text>
              </DonutChart>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-ink" numberOfLines={1}>{categoryRows[0]?.label || 'Patterns'}</Text>
                <Text className="mt-1 text-xs leading-4 text-ink-mute">
                  Most common urge label.
                </Text>
              </View>
            </View>
          )}
          {insights.categoryShares.slice(0, 5).map((item, i, list) => (
            <MetricBarRow
              key={item.category}
              label={item.category}
              detail={`${item.count} urge${item.count === 1 ? '' : 's'} · ${Math.round(item.share * 100)}%`}
              value={item.share}
              color={CLAY}
              last={i === list.length - 1}
            />
          ))}
        </Card>
      )}
    </View>
  );
}
