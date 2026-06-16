import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { format, startOfDay, subDays } from 'date-fns';
import {
  Award,
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  Gauge,
  HeartPulse,
  Lock,
  LucideIcon,
  Route,
  RotateCcw,
  Settings,
  ShieldCheck,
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
import { getAchievements, getSkillStages, getWeeklySnapshot, Achievement, SkillStage } from '../shared/lib/achievements';
import { getWeeklyLoadTrend } from '../shared/lib/analytics';
import { getDailyCapacityPoints } from '../shared/lib/load';
import { getProgressTrend, ProgressTrend, TrendMetric } from '../shared/lib/progressTrend';
import { getProgressionInfo, resolveTrainingDays } from '../shared/lib/progression';
import { getStaminaTracking } from '../shared/lib/stamina';
import { getFocusRepMetrics, getLifetimeTotals } from '../shared/lib/trainingMetrics';
import { getPersonalRecords, PersonalRecord } from '../shared/lib/personalBests';
import { buildFocusTankBreakdown } from '../shared/lib/focusTankBreakdown';
import { getTodaySummary } from '../shared/lib/todaySummary';
import { getActiveChallengeViews, ActiveChallengeView } from '../shared/lib/challenges';
import { getHeatmapCells, heatmapIntensity, HeatmapCell } from '../shared/lib/heatmap';
import { getUrgeInsights, UrgeInsights } from '../shared/lib/urgeInsights';
import { ScheduledRep, UserState } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DonutChart, SegmentedProgressArc } from '../shared/components/Charts';
import { buildRepStatusChartData, buildShareChartData, canShowShareDonut, ChartSliceDatum } from '../shared/lib/chartData';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../shared/lib/fonts';

const ORANGE = '#c75a2c';
const TEAL = '#5c8567';
const SLATE = '#a8a39d';
const CLAY = '#a37a4f';
const RUST = '#b04a2a';

const SKILL_PATH_UNLOCK_REPS = 20;
const MIN_RETURN_RATE_ATTEMPTS = 3;
const MIN_PATTERN_URGES = 5;

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function percent(value: number): `${number}%` {
  return `${Math.round(clamp(value) * 100)}%` as `${number}%`;
}

function ProgressBar({ value, color = ORANGE, track = 'bg-paper-lift' }: { value: number; color?: string; track?: string }) {
  return (
    <View className={`h-2 overflow-hidden rounded-full ${track}`}>
      <View className="h-full rounded-full" style={{ width: percent(value), backgroundColor: color }} />
    </View>
  );
}

function getClosestAchievements(achievements: Achievement[]): Achievement[] {
  const unlocked = achievements.filter(achievement => achievement.unlocked);
  const closest = achievements
    .filter(achievement => !achievement.unlocked)
    .sort((a, b) => (b.progress / b.target) - (a.progress / a.target))
    .slice(0, 3);

  return [...unlocked.slice(-1), ...closest].slice(0, 3);
}

export function AnalyticsView({ userState, onNavigateToDashboard, onNavigateToLog, onOpenSettings }: { userState: UserState; onNavigateToDashboard?: () => void; onNavigateToLog?: (dayOffset: number) => void; onOpenSettings?: () => void }) {
  const metrics = getFocusRepMetrics(userState.sessions);
  const stamina = getStaminaTracking(userState.sessions);
  const stages = getSkillStages(userState.sessions);
  const achievements = getAchievements(userState.sessions);
  const progression = getProgressionInfo(userState.sessions, resolveTrainingDays(userState.preferences));
  const weeklyTrend = getWeeklyLoadTrend(userState.sessions);
  const dailyCapacity = getDailyCapacityPoints(userState.sessions);
  const progressTrend = getProgressTrend(userState.sessions);
  const today = getTodaySummary(userState.sessions);
  const challengeViews = getActiveChallengeViews(userState);
  const urgeInsights = getUrgeInsights(userState.sessions);
  const lifetime = getLifetimeTotals(userState.sessions);
  const records = getPersonalRecords(userState.sessions);
  const focusTank = buildFocusTankBreakdown(userState.sessions);
  const weeklySnapshot = getWeeklySnapshot(userState.sessions);
  const isEmpty = metrics.totalReps === 0 && userState.sessions.length === 0;
  const [activeStage, setActiveStage] = useState<SkillStage | null>(null);

  const showSkillPath = metrics.totalReps >= SKILL_PATH_UNLOCK_REPS;

  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showAllBadges, setShowAllBadges] = useState(false);
  const [levelSheetOpen, setLevelSheetOpen] = useState(false);
  // Training-load bar drill-down: how many days ago the tapped bar is (0 = today).
  const [tankDayOffset, setTankDayOffset] = useState<number | null>(null);
  const tankDay = tankDayOffset === null ? null : startOfDay(subDays(new Date(), tankDayOffset));
  const closestBadges = getClosestAchievements(achievements);
  const latestMilestone = achievements.filter(achievement => achievement.unlocked).slice(-1)[0] ?? null;
  const trainingFrequency = userState.preferences?.trainingFrequency;

  if (isEmpty) {
    return (
      <Screen>
        <ProfileHeader level={stamina.level} targetMinutes={stamina.currentDurationTarget} streak={progression.streak} onOpenSettings={onOpenSettings} />
        <ProgressEmptyState onNavigateToDashboard={onNavigateToDashboard} />
      </Screen>
    );
  }

  return (
    <>
    <Screen>
      <ProfileHeader level={stamina.level} targetMinutes={stamina.currentDurationTarget} streak={progression.streak} onOpenSettings={onOpenSettings} />

      {/* Hero: lead with the comeback, the win that defines the product (+ streak + snapshots) */}
      <HeroSummary
        returns={metrics.successfulReturns}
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

      {/* Stamina + Focus Tank: level and target visible on first paint; tap opens the level sheet */}
      <StaminaCard stamina={stamina} focusTank={focusTank} onPress={() => setLevelSheetOpen(true)} />

      {/* Clean / Returned / Escaped: the product's core rep taxonomy */}
      <RepStatusDistribution
        clean={metrics.completedReps}
        returned={metrics.returnedReps}
        escaped={metrics.failedReps}
        total={metrics.totalReps}
      />

      {/* Lifetime totals: the career line */}
      <LifetimeTotalsStrip totals={lifetime} />

      {/* Training load: the 7-day rhythm; bars tap through to REPS */}
      <WeeklyGraph weeklyTrend={weeklyTrend} dailyCapacity={dailyCapacity} onBarTap={setTankDayOffset} />

      {/* Everything diagnostic lives behind opt-in disclosure so first paint stays calm */}
      <MotionPressable
        onPress={() => setShowBreakdown(prev => !prev)}
        accessibilityRole="button"
        accessibilityState={{ expanded: showBreakdown }}
        accessibilityLabel={showBreakdown ? 'Hide full breakdown' : 'Show full breakdown'}
        className="mb-5 flex-row items-center justify-center gap-1.5 rounded-lg border border-rule bg-paper-lift px-4 py-3"
        pressScale={0.99}
      >
        <Text className="text-sm font-semibold text-ink-mute">{showBreakdown ? 'Hide full breakdown' : 'Show full breakdown'}</Text>
        <Animated.View style={{ transform: [{ rotate: showBreakdown ? '180deg' : '0deg' }] }}>
          <ChevronDown size={15} color="#6a635d" />
        </Animated.View>
      </MotionPressable>

      {showBreakdown && (
        <View>
          {/* Trend: am I getting stronger week over week */}
          {progressTrend.hasData && (
            <>
              <SectionHeader title="Your progress" />
              <Text className="-mt-1 mb-2 text-xs text-ink-faint">Compared with last week</Text>
              <ProgressTrendCard trend={progressTrend} />
            </>
          )}

          {/* Records: wins, bests, and what's close */}
          <SectionHeader title="Records" />
          {latestMilestone && <MilestoneSpotlight achievement={latestMilestone} />}
          {records.length > 0 && <RecordsCard records={records} />}
          {trainingFrequency && (
            <CommitmentCard frequency={trainingFrequency} repsThisWeek={weeklySnapshot.focusReps} />
          )}
          {challengeViews.length > 0 && (
            <Card className="mb-4 border-rule">
              <StatLabel>Active challenge</StatLabel>
              {challengeViews.map(view => (
                <ChallengeRow key={view.definition.id} view={view} />
              ))}
            </Card>
          )}
          <View className="mb-5 rounded-lg bg-paper-lift px-4">
            {closestBadges.map((achievement, index, list) => (
              <AchievementRecord key={achievement.id} achievement={achievement} last={index === list.length - 1} />
            ))}
          </View>

          {/* Consistency: the calm, positive pattern view */}
          <SectionHeader title="Consistency" />
          <ConsistencyHeatmap sessions={userState.sessions} />

          {urgeInsights.totalUrges > 0 && (
            <>
              <SectionHeader title="Your urges" />
              <UrgeInsightsCard insights={urgeInsights} />
            </>
          )}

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

          {showSkillPath && (
            <View className="mb-4">
              <StatLabel>Skill Path</StatLabel>
              <View className="rounded-lg bg-paper-lift px-4">
                {stages.map((stage, index) => (
                  <MotionPressable key={stage.id} onPress={() => setActiveStage(stage)} accessibilityRole="button" accessibilityLabel={stage.id}>
                    <SkillRecord stage={stage} index={index + 1} last={index === stages.length - 1} />
                  </MotionPressable>
                ))}
              </View>
            </View>
          )}

          <View className="pb-2">
            <View className="mb-2 flex-row items-center justify-between">
              <StatLabel>All training records</StatLabel>
              <MotionPressable onPress={() => setShowAllBadges(prev => !prev)} accessibilityRole="button" accessibilityLabel={showAllBadges ? 'Show fewer badges' : `See all ${achievements.length} badges`} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} className="min-h-[44px] items-center justify-center px-1">
                <Text className="text-xs font-semibold text-ink-mute">{showAllBadges ? 'Show fewer' : `See all ${achievements.length}`}</Text>
              </MotionPressable>
            </View>
            <View className="rounded-lg bg-paper-lift px-4">
              {(showAllBadges ? achievements : closestBadges).map((achievement, index, list) => (
                <AchievementRecord key={achievement.id} achievement={achievement} last={index === list.length - 1} />
              ))}
            </View>
          </View>
        </View>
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
    {tankDay !== null && tankDayOffset !== null && (
      <FocusTankSheet
        visible
        sessions={userState.sessions}
        dayStart={tankDay.getTime()}
        title={`${format(tankDay, 'EEE, MMM d')} · Focus Load`}
        onSeeReps={() => { const off = tankDayOffset; setTankDayOffset(null); onNavigateToLog?.(off); }}
        onClose={() => setTankDayOffset(null)}
      />
    )}
    </>
  );
}

// One identity stat, rendered as a soft pill chip (icon + value). Carries the
// header's "who am I in training" metadata with more presence than a thin caption,
// matching the inline-stat treatment in the Yazio / Duolingo "You" references.
function IdentityChip({ icon: Icon, value, tint }: { icon: LucideIcon; value: string; tint: string }) {
  return (
    <View className="flex-row items-center gap-1.5 rounded-full bg-paper-lift py-1.5 pl-2.5 pr-3">
      <Icon size={13} color={tint} strokeWidth={2.1} />
      <Text className="text-[12px] font-semibold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{value}</Text>
    </View>
  );
}

// Profile identity block: a filled avatar + "You" + inline stat chips (level,
// trained range, streak), with a settings gear top-right, closed by a hairline rule
// so the identity reads as its own zone before the stats narrative begins. Modeled
// on the Yazio / Duolingo "You" header (identity left, gear top-right, inline
// stats), kept in paper/ink. The full gear→Settings push lives in TEM-146; here it
// opens Settings directly.
function ProfileHeader({ level, targetMinutes, streak, onOpenSettings }: { level: number; targetMinutes: number; streak: number; onOpenSettings?: () => void }) {
  return (
    <View className="mb-6 pt-3">
      <View className="flex-row items-center">
        <View className="mr-3.5 h-[60px] w-[60px] items-center justify-center rounded-full border border-sage/30 bg-sage/15">
          <User size={28} color={TEAL} strokeWidth={1.9} />
        </View>
        <View className="flex-1">
          <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 28, lineHeight: 32 }}>You</Text>
          <Text className="mt-0.5 text-[12px] uppercase tracking-[1.5px] text-ink-faint">Training profile</Text>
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
            <Settings size={22} color="#6a635d" strokeWidth={1.9} />
          </MotionPressable>
        )}
      </View>
      <View className="mt-4 flex-row flex-wrap gap-2">
        <IdentityChip icon={Gauge} value={`Level ${level}`} tint={TEAL} />
        <IdentityChip icon={Target} value={`${targetMinutes}m range`} tint={CLAY} />
        {streak > 0 && <IdentityChip icon={Flame} value={`${streak}d streak`} tint={ORANGE} />}
      </View>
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
}: {
  stamina: ReturnType<typeof getStaminaTracking>;
  focusTank: ReturnType<typeof buildFocusTankBreakdown>;
  onPress: () => void;
}) {
  const focusTankFill = clamp(focusTank.remainingPercent / 100);
  const focusTankColor = focusTank.remainingPercent >= 60 ? TEAL : focusTank.remainingPercent >= 30 ? CLAY : RUST;
  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Level ${stamina.level}, ${stamina.currentDurationTarget} minute target. Open level progression.`}
      className="mb-5 rounded-lg bg-paper-lift p-4"
      pressScale={0.99}
    >
      <View>
        <View className="flex-row items-center gap-4">
          <SegmentedProgressArc
            total={Math.max(1, stamina.completionsRequired)}
            filled={stamina.completionsHit}
            color={TEAL}
            trackColor="#ddd4c9"
            size={112}
            strokeWidth={14}
            gapDegrees={4}
          >
            <Text className="text-[10px] font-bold uppercase tracking-wide text-ink-faint">Level</Text>
            <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 30, lineHeight: 34, fontVariant: ['tabular-nums'] }}>
              {stamina.level}
            </Text>
          </SegmentedProgressArc>
          <View className="flex-1">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1">
                <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, fontSize: 24, lineHeight: 29 }}>
                  {stamina.currentDurationTarget}-min range
                </Text>
                <Text className="mt-1 text-xs leading-4 text-ink-mute">
                  Target stays visible. Tap for the full level path.
                </Text>
              </View>
              <ChevronRight size={17} color="#867f78" />
            </View>
          </View>
        </View>
        <View className="mt-2 pt-1">
          <View className="mb-1.5 flex-row items-center justify-between gap-2">
            <Text className="text-[10px] font-bold uppercase tracking-wide text-ink-faint">Focus Tank</Text>
            <Text className="text-sm font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
              {Math.round(focusTank.remainingPercent)}% left
            </Text>
          </View>
          <View className="h-2.5 overflow-hidden rounded-full bg-paper">
            <View
              className="h-full rounded-full"
              style={{ width: `${Math.round(focusTankFill * 100)}%`, backgroundColor: focusTankColor }}
            />
          </View>
          <Text className="mt-1.5 text-[11px] leading-4 text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
            {Math.round(focusTank.capacityPoints - focusTank.usedPoints)}/{Math.round(focusTank.capacityPoints)} pts left
          </Text>
        </View>
      </View>
    </MotionPressable>
  );
}

type ColoredChartSlice = ChartSliceDatum & { color: string };

function withChartColors<T extends ChartSliceDatum>(slices: T[], colors: Record<string, string>): ColoredChartSlice[] {
  return slices.map((slice, index) => ({
    ...slice,
    color: colors[slice.key] || [ORANGE, TEAL, CLAY, RUST, SLATE][index % 5],
  }));
}

function ChartRankRow({ row }: { row: ColoredChartSlice }) {
  return (
    <View className="flex-row items-center">
      <View style={{ width: 9, height: 9, borderRadius: 999, backgroundColor: row.color }} />
      <View className="ml-2 flex-1">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-sm font-semibold text-ink" numberOfLines={1}>{row.label}</Text>
          <Text className="text-sm font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{row.value}</Text>
        </View>
        <View className="mt-0.5 flex-row items-center justify-between gap-2">
          {row.hint ? (
            <Text className="flex-1 text-[11px] leading-4 text-ink-faint" numberOfLines={1}>{row.hint}</Text>
          ) : (
            <View className="flex-1" />
          )}
          <Text className="w-10 text-right text-[11px] font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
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
function RepStatusDistribution({ clean, returned, escaped, total }: { clean: number; returned: number; escaped: number; total: number }) {
  const { slices } = buildRepStatusChartData({ clean, returned, escaped });
  const rows = withChartColors(slices, {
    clean: TEAL,
    returned: ORANGE,
    escaped: SLATE,
  });
  return (
    <Card className="mb-5">
      <View className="mb-3 flex-row items-center justify-between">
        <StatLabel className="mb-0">How reps end</StatLabel>
        <Text className="text-[11px] font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
          {total} rep{total === 1 ? '' : 's'}
        </Text>
      </View>
      <View className="flex-row items-center gap-4">
        {total > 0 ? (
          <DonutChart slices={rows.map(row => ({ key: row.key, value: row.value, color: row.color }))}>
            <Text className="text-[10px] font-bold uppercase tracking-wide text-ink-faint">Total</Text>
            <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 24, lineHeight: 28, fontVariant: ['tabular-nums'] }}>
              {total}
            </Text>
          </DonutChart>
        ) : (
          <View className="h-[116px] w-[116px] items-center justify-center rounded-full bg-paper">
            <Text className="text-xs font-semibold text-ink-faint">No reps yet</Text>
          </View>
        )}
        <View className="flex-1 gap-2.5">
          {rows.map(row => <ChartRankRow key={row.key} row={row} />)}
        </View>
      </View>
    </Card>
  );
}

// Lifetime career totals, three plain figures separated by hairlines (no nested
// cards): total reps, total focus time, longest streak.
function LifetimeTotalsStrip({ totals }: { totals: ReturnType<typeof getLifetimeTotals> }) {
  const hours = Math.floor(totals.totalFocusSeconds / 3600);
  const minutes = Math.round((totals.totalFocusSeconds % 3600) / 60);
  const focusLabel = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  const cells = [
    { icon: Dumbbell, value: String(totals.totalReps), label: 'Total reps' },
    { icon: Clock, value: focusLabel, label: 'Focus time' },
    { icon: Flame, value: `${totals.longestStreak}d`, label: 'Longest streak' },
  ];
  return (
    <View className="mb-5 flex-row rounded-lg bg-paper-lift px-2 py-4">
      {cells.map((cell, i) => {
        const Icon = cell.icon;
        return (
          <View key={cell.label} className={`flex-1 items-center px-1 ${i === 0 ? '' : 'border-l border-rule'}`}>
            <Icon size={15} color="#a8a39d" strokeWidth={2} />
            <Text className="mt-1.5 text-lg font-bold text-ink" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontVariant: ['tabular-nums'] }}>
              {cell.value}
            </Text>
            <Text className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-faint">{cell.label}</Text>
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
  returns: Flame,
};

// Personal records: ranked label / value rows from getPersonalRecords.
function RecordsCard({ records }: { records: PersonalRecord[] }) {
  return (
    <Card className="mb-4">
      <StatLabel>Personal records</StatLabel>
      {records.map((record, i) => {
        const Icon = RECORD_ICONS[record.kind];
        return (
          <View key={record.kind} className={`flex-row items-center py-2.5 ${i === records.length - 1 ? '' : 'border-b border-rule'}`}>
            <View className="mr-3 h-8 w-8 items-center justify-center rounded-lg bg-paper">
              <Icon size={15} color={ORANGE} strokeWidth={1.9} />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-ink">{record.label}</Text>
              <Text className="mt-0.5 text-[11px] leading-4 text-ink-faint" numberOfLines={1}>{record.caption}</Text>
            </View>
            <Text className="text-base font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{record.value}</Text>
          </View>
        );
      })}
    </Card>
  );
}

const FREQUENCY_TARGETS: Record<'3x' | '5x' | 'daily', number> = {
  '3x': 3,
  '5x': 5,
  daily: 7,
};

// Commitment vs consistency: the weekly target the user set against reps actually
// logged this week.
function CommitmentCard({ frequency, repsThisWeek }: { frequency: '3x' | '5x' | 'daily'; repsThisWeek: number }) {
  const target = FREQUENCY_TARGETS[frequency];
  const met = repsThisWeek >= target;
  return (
    <Card className="mb-4">
      <View className="mb-2 flex-row items-center justify-between">
        <StatLabel className="mb-0">This week's commitment</StatLabel>
        <Text className="text-xs font-bold" style={{ color: met ? TEAL : '#6a635d', fontVariant: ['tabular-nums'] }}>
          {repsThisWeek}/{target} reps
        </Text>
      </View>
      <ProgressBar value={clamp(target > 0 ? repsThisWeek / target : 1)} color={met ? TEAL : ORANGE} track="bg-paper" />
      <Text className="mt-2 text-xs leading-4 text-ink-mute">
        {met ? 'Goal met. The habit is holding.' : `${target - repsThisWeek} more to hit your ${frequency === 'daily' ? 'daily' : frequency} goal.`}
      </Text>
    </Card>
  );
}

function SectionHeader({ title }: { title: string }) {
  return <SectionLabel className="mt-1">{title}</SectionLabel>;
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
      <Text className="mb-3 text-[11px] font-bold uppercase tracking-[1.6px] text-ink-faint">The return loop</Text>
      {hasReturns ? (
        <>
          <View className="rounded-lg border border-rule bg-paper-lift p-3.5">
            <View className="flex-row items-start">
              <View className="flex-1">
                <View className="flex-row items-end gap-2.5">
                  <View className="mb-1.5 h-9 w-9 items-center justify-center rounded-lg bg-sage/15">
                    <RotateCcw size={18} color={TEAL} strokeWidth={1.9} />
                  </View>
                  <Text
                    className="text-ink"
                    style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 46, lineHeight: 50, fontVariant: ['tabular-nums'] }}
                  >
                    {returns}
                  </Text>
                </View>
                <Text className="mt-1 text-[15px] leading-5 text-ink-mute">
                  returned rep{returns === 1 ? '' : 's'}
                </Text>
              </View>

              {returnRateReady && (
                <View className="ml-3 items-end border-l border-rule pl-3">
                  <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 31, lineHeight: 35, fontVariant: ['tabular-nums'] }}>
                    {returnRatePercent}%
                  </Text>
                  <Text className="mt-1 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
                    return rate
                  </Text>
                </View>
              )}
            </View>

            <AppText className="mt-2 text-sm leading-5 text-ink-mute">
              {returnRateReady
                ? 'Reps saved after an urge.'
                : `Return rate needs ${Math.max(0, MIN_RETURN_RATE_ATTEMPTS - returnAttempts)} more comeback chance${MIN_RETURN_RATE_ATTEMPTS - returnAttempts === 1 ? '' : 's'}.`}
            </AppText>

            {returnRateReady && (
              <View className="mt-3">
                <View className="mb-2 flex-row items-baseline justify-between gap-3">
                  <Text className="text-xs font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                    {returnedChances} of {returnAttempts} comeback chances
                  </Text>
                </View>
                <View className="h-2 overflow-hidden rounded-full bg-rule">
                  <View
                    className="h-full rounded-full"
                    style={{ width: `${returnRatePercent}%`, backgroundColor: ORANGE }}
                  />
                </View>
              </View>
            )}
          </View>
        </>
      ) : (
        <>
          <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, fontSize: 25, lineHeight: 31 }}>
            The comeback is the rep.
          </Text>
          <AppText className="mt-1.5 text-sm leading-5 text-ink-mute">
            Your first return after an urge shows up here. Name the urge, ride the wave, come back.
          </AppText>
        </>
      )}

      <View className="mt-4 flex-row gap-2.5">
        <SnapshotCard
          icon={Route}
          value={routeReady ? topRoute || 'Not yet' : 'Not yet'}
          label="Top route"
          detail={routeReady ? `${topRouteCount} of ${totalUrges} urges` : 'Needs five routes'}
          color={ORANGE}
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
        <View className="mt-2 rounded-lg border border-sage/30 bg-sage/10 px-3 py-2.5">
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
            accessibilityLabel={infoVisible ? 'Hide Focus Fuse explanation' : 'Learn what Focus Fuse means'}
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
      <Text className="mt-1 text-[11px] font-semibold text-ink-faint">{label}</Text>
      <Text className="mt-1 text-[10px] leading-4 text-ink-faint" numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>
        {detail}
      </Text>
    </View>
  );
}

function MilestoneSpotlight({ achievement }: { achievement: Achievement }) {
  const Icon = ACHIEVEMENT_ICONS[achievement.id] ?? Trophy;
  return (
    <View className="mb-5 rounded-lg border border-rule bg-paper-lift p-3">
      <View className="flex-row items-center gap-3">
        <View className="h-9 w-9 items-center justify-center rounded-lg bg-ember/10">
          <Icon size={19} color={ORANGE} strokeWidth={2} />
        </View>
        <View className="flex-1">
          <Text className="text-[10px] font-bold uppercase tracking-wide text-ember">Latest milestone</Text>
          <Text className="mt-0.5 text-base font-bold text-ink" numberOfLines={1}>{achievement.title}</Text>
          <Text className="mt-0.5 text-xs leading-4 text-ink-mute" numberOfLines={2}>{achievement.description}</Text>
        </View>
      </View>
    </View>
  );
}

function formatTrendValue(m: TrendMetric): string {
  if (m.current === null) return '—';
  if (m.key === 'returnRate') return `${Math.round(m.current * 100)}%`;
  if (m.key === 'fuse') return `Min ${m.current}`;
  return `${m.current}m`;
}

function DeltaChip({ m }: { m: TrendMetric }) {
  if (m.delta === null || !m.confident || m.direction === null) return null;
  // Up is always a win; down is a setback except on volume, where lighter weeks are rest.
  const good = m.direction === 'up';
  const bad = m.direction === 'down' && m.key !== 'minutes';
  const color = good ? TEAL : bad ? CLAY : '#6a635d';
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

function getTrendDeltaTone(m: TrendMetric) {
  const good = m.direction === 'up';
  const bad = m.direction === 'down' && m.key !== 'minutes';
  return good ? TEAL : bad ? CLAY : '#6a635d';
}

function formatTrendDelta(m: TrendMetric): string {
  if (m.delta === null || !m.confident || m.direction === null) return formatTrendValue(m);
  if (m.direction === 'flat') return 'Even';
  const magnitude =
    m.key === 'returnRate'
      ? `${Math.round(Math.abs(m.delta) * 100)}pt`
      : `${Math.abs(m.delta)}m`;
  return `${m.direction === 'up' ? '+' : '-'}${magnitude}`;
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
    <View className="items-end" accessibilityLabel="Six week trend">
      <View className="h-10 flex-row items-end gap-[3px]">
        {series.map((v, i) => {
          const isLast = i === series.length - 1;
          const height = v === null ? 3 : 6 + (v / max) * 28;
          const bg = v === null ? '#ddd4c4' : isLast ? ORANGE : 'rgba(199,90,44,0.4)';
          return <View key={i} style={{ width: 6, height, borderRadius: 2, backgroundColor: bg }} />;
        })}
      </View>
      {extremes && (
        <Text className="mt-1 text-[9px] font-semibold text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
          {formatSparkLabel(extremes.low, metricKey)}-{formatSparkLabel(extremes.high, metricKey)}
        </Text>
      )}
    </View>
  );
}

function ProgressTrendCard({ trend }: { trend: ProgressTrend }) {
  return (
    <Card className="mb-5">
      {trend.metrics.map((m, i) => (
        <View key={m.key} className={`py-3 ${i === trend.metrics.length - 1 ? '' : 'border-b border-rule'}`}>
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-1">
              <Text className="text-[10px] font-bold uppercase tracking-widest text-ink-faint">{m.label}</Text>
              {m.key === 'fuse' && (
                <Text className="mt-0.5 text-[11px] leading-4 text-ink-faint">
                  Avg time before first urge
                </Text>
              )}
              <View className="mt-1 flex-row items-baseline gap-2">
                <Text
                  style={{
                    color: getTrendDeltaTone(m),
                    fontFamily: DISPLAY_FONT_BOLD,
                    fontSize: 22,
                    lineHeight: 24,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {formatTrendDelta(m)}
                </Text>
                <View className="flex-row items-baseline rounded-md bg-paper px-1.5 py-0.5">
                  <Text className="text-[10px] font-semibold text-ink-faint">
                    {m.delta === null || !m.confident ? 'current' : 'now'}
                  </Text>
                  <Text className="ml-1 text-[12px] font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
                    {formatTrendValue(m)}
                  </Text>
                </View>
              </View>
              <Text className="mt-1 text-xs leading-4 text-ink-mute">{m.caption}</Text>
            </View>
            <Sparkline series={m.series} metricKey={m.key} />
          </View>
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
      <Text className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">{label}</Text>
    </View>
  );
}

function WeeklyGraph({
  weeklyTrend,
  dailyCapacity,
  onBarTap,
}: {
  weeklyTrend: ReturnType<typeof getWeeklyLoadTrend>;
  dailyCapacity: number;
  onBarTap?: (dayOffset: number) => void;
}) {
  const capacity = Math.max(1, dailyCapacity);
  const weeklyLoad = weeklyTrend.reduce((sum, day) => sum + day.load, 0);

  return (
    <Card className="mb-5 p-4">
      <View className="mb-4">
        <View className="flex-row items-baseline justify-between">
          <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, fontSize: 25, lineHeight: 30 }}>Training load</Text>
          <Text className="text-[13px] font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
            {Math.round(weeklyLoad)} this week
          </Text>
        </View>
        <Text className="mt-1 text-[12px] leading-4 text-ink-faint">
          Each bar is the day's drain on a full Focus Tank.
        </Text>
      </View>

      <View className="h-32 flex-row items-end justify-between">
        {weeklyTrend.map((day, idx) => {
          const isActive = day.load > 0;
          const ratio = clamp(day.load / capacity);
          const height = isActive ? 14 + ratio * 80 : 8;
          const barColor = loadBandColor(ratio, isActive);
          const dayOffset = weeklyTrend.length - 1 - idx;

          return (
            <MotionPressable
              key={day.date.toISOString()}
              className="w-[34px] items-center justify-end"
              onPress={() => onBarTap?.(dayOffset)}
              accessibilityRole="button"
              accessibilityLabel={`${format(day.date, 'EEE MMM d')}: ${Math.round(day.load)} load, ${Math.round(ratio * 100)}% of a full tank`}
            >
              <View className="h-24 w-full items-center justify-end rounded-lg bg-paper">
                <View
                  className="w-5 rounded-t-md"
                  style={{ height, backgroundColor: barColor, opacity: isActive ? 0.92 : 0.65 }}
                />
              </View>
              <Text className="mt-2 text-[10px] font-bold uppercase text-ink-faint">{format(day.date, 'EEE').slice(0, 1)}</Text>
            </MotionPressable>
          );
        })}
      </View>

      <View className="mt-3 flex-row items-center justify-end gap-3">
        <LoadLegendDot color={TEAL} label="Light" />
        <LoadLegendDot color={CLAY} label="Solid" />
        <LoadLegendDot color={RUST} label="Heavy" />
      </View>
    </Card>
  );
}

function ChallengeRow({ view }: { view: ActiveChallengeView }) {
  const ratio = Math.max(0, Math.min(1, view.ratio));
  const width = `${Math.round(ratio * 100)}%` as `${number}%`;
  return (
    <View className="mt-2">
      <View className="mb-1 flex-row justify-between">
        <Text className="text-sm font-semibold text-ink" numberOfLines={1}>{view.definition.name}</Text>
        <Text className="text-xs text-ink-mute">{view.progress}/{view.target}</Text>
      </View>
      <Text className="mb-2 text-xs leading-5 text-ink-faint" numberOfLines={2}>{view.definition.description}</Text>
      <View className="h-2 overflow-hidden rounded-full bg-paper-lift">
        <View className="h-full rounded-full" style={{ width, backgroundColor: '#5c8567' }} />
      </View>
    </View>
  );
}

function SkillRecord({ stage, index, last }: { stage: SkillStage; index: number; last: boolean }) {
  const status = stage.current ? 'Current' : stage.unlocked ? 'Trained' : 'Locked';
  const progressColor = stage.current ? ORANGE : stage.unlocked ? TEAL : SLATE;
  const StatusIcon = stage.current ? Target : stage.unlocked ? CheckCircle2 : Lock;

  return (
    <View className={`py-3 ${last ? '' : 'border-b border-rule'}`}>
      <View className="mb-2 flex-row items-start gap-3">
        <View className="mt-0.5 h-8 w-8 items-center justify-center rounded-lg bg-paper">
          <StatusIcon size={16} color={progressColor} strokeWidth={1.9} />
        </View>
        <View className="flex-1">
          <View className="flex-row items-center justify-between gap-3">
            <Text className="flex-1 font-semibold text-ink" numberOfLines={1}>
              {index}. {stage.title}
            </Text>
            <Text className={`text-[10px] font-bold uppercase tracking-wide ${stage.current ? 'text-ember' : stage.unlocked ? 'text-sage' : 'text-ink-faint'}`}>
              {status}
            </Text>
          </View>
          <Text className="mt-1 text-xs leading-5 text-ink-faint" numberOfLines={2}>{stage.description}</Text>
          <View className="mt-2">
            <ProgressBar value={stage.progress} color={progressColor} track="bg-rule" />
          </View>
        </View>
      </View>
    </View>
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
        <Text className="text-[11px] font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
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
                ? '#ede7df'
                : `rgba(199,90,44,${0.18 + intensity * 0.82})`;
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
        <Text className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">Less</Text>
        {[0, 0.32, 0.55, 0.75, 1].map((step, i) => (
          <View
            key={i}
            style={{
              width: 12,
              height: 12,
              borderRadius: 3,
              backgroundColor: step === 0 ? '#ede7df' : `rgba(199,90,44,${0.18 + step * 0.82})`,
            }}
          />
        ))}
        <Text className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">More</Text>
      </View>
    </Card>
  );
}

function ScheduledRepRow({ rep, last }: { rep: ScheduledRep; last: boolean }) {
  const days = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const dayLabels = rep.daysOfWeek.length === 7
    ? 'Every day'
    : rep.daysOfWeek.length === 5 && rep.daysOfWeek.every(d => d >= 1 && d <= 5)
      ? 'Weekdays'
      : rep.daysOfWeek.map(d => days[d]).join(' · ');
  const hour12 = rep.hour % 12 === 0 ? 12 : rep.hour % 12;
  const ampm = rep.hour < 12 ? 'AM' : 'PM';
  return (
    <View className={`flex-row items-center justify-between py-2 ${last ? '' : 'border-b border-rule'}`}>
      <View className="flex-1">
        <Text className="text-sm font-semibold text-ink" numberOfLines={1}>
          {rep.label || 'Rep'} · {rep.durationMinutes}m
        </Text>
        <Text className="mt-0.5 text-xs text-ink-mute">{dayLabels}</Text>
      </View>
      <Text
        className="text-base font-bold text-ink"
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {hour12}:{String(rep.minute).padStart(2, '0')} {ampm}
      </Text>
      <View className={`ml-3 h-2 w-2 rounded-full ${rep.enabled ? 'bg-sage' : 'bg-rule'}`} />
    </View>
  );
}

const ACHIEVEMENT_ICONS: Record<string, LucideIcon> = {
  'first-catch': Sparkles,
  'delay-win': ShieldCheck,
  'returned-once': TrendingUp,
  'returned-three': Route,
  'pattern-found': Target,
  'friction-builder': Award,
  'clean-rep': BadgeCheck,
  'longer-fuse': HeartPulse,
  'range-unlock': Trophy,
  'comeback-rep': Flame,
};

function AchievementRecord({ achievement, last }: { achievement: Achievement; last: boolean }) {
  const progress = achievement.target > 0 ? achievement.progress / achievement.target : 0;
  const color = achievement.unlocked ? ORANGE : SLATE;
  const status = achievement.unlocked ? 'Logged' : `${achievement.progress}/${achievement.target}`;
  const Icon = achievement.unlocked ? (ACHIEVEMENT_ICONS[achievement.id] ?? Award) : Lock;

  return (
    <View className={`py-3 ${last ? '' : 'border-b border-rule'}`}>
      <View className="mb-2 flex-row items-start gap-3">
        <View className="mt-0.5 h-8 w-8 items-center justify-center rounded-lg bg-paper">
          <Icon size={16} color={color} strokeWidth={1.9} />
        </View>
        <View className="flex-1">
          <View className="flex-row items-start justify-between gap-3">
            <Text className="flex-1 font-semibold text-ink" numberOfLines={1}>{achievement.title}</Text>
            <Text className={`text-[10px] font-bold uppercase tracking-wide ${achievement.unlocked ? 'text-ember' : 'text-ink-faint'}`}>
              {status}
            </Text>
          </View>
          <Text className="mt-1 text-xs leading-5 text-ink-faint" numberOfLines={2}>{achievement.description}</Text>
        </View>
      </View>
      <ProgressBar value={progress} color={color} track="bg-rule" />
    </View>
  );
}

function ProgressEmptyState({ onNavigateToDashboard }: { onNavigateToDashboard?: () => void }) {
  return (
    <View>
      <View className="mb-6 items-center rounded-2xl border border-rule bg-paper-lift px-5 py-10">
        <View className="mb-4 h-16 w-16 items-center justify-center rounded-full border-2 border-rule bg-paper">
          <RotateCcw size={26} color="#867f78" />
        </View>
        <Text className="mb-2 text-center text-2xl font-semibold text-ink">No data yet.</Text>
        <AppText className="mb-5 text-center text-sm leading-5 text-ink-mute">
          You'll see your training patterns here after your first rep.
        </AppText>
        {onNavigateToDashboard && (
          <MotionPressable
            onPress={onNavigateToDashboard}
            accessibilityRole="button"
            accessibilityLabel="Start your first rep"
            className="rounded-xl bg-ember px-6 py-3"
            pressScale={0.97}
          >
            <Text className="text-sm font-bold text-paper">Start your first rep</Text>
          </MotionPressable>
        )}
      </View>

      <SectionLabel>What will appear here</SectionLabel>
      <View className="gap-3 opacity-70">
        <View className="rounded-xl border border-dashed border-rule bg-paper-lift p-4">
          <StatLabel>Return rate</StatLabel>
          <Text className="text-xl font-semibold text-ink-mute">First comeback chances</Text>
          <Text className="mt-1 text-xs text-ink-faint">Clean / Returned / Escaped will shape this once those labels exist.</Text>
        </View>
        <View className="rounded-xl border border-dashed border-rule bg-paper-lift p-4">
          <StatLabel>Focus fuse</StatLabel>
          <Text className="text-xl font-semibold text-ink-mute">Needs timed urges</Text>
          <Text className="mt-1 text-xs text-ink-faint">First-urge timing stays quiet until it has enough reps.</Text>
        </View>
        <View className="rounded-xl border border-dashed border-rule bg-paper-lift p-4">
          <StatLabel>Top escape route</StatLabel>
          <Text className="text-xl font-semibold text-ink-mute">Needs logged urges</Text>
          <Text className="mt-1 text-xs text-ink-faint">Five routes gives this enough signal.</Text>
        </View>
      </View>
    </View>
  );
}

const URGE_CONFIDENCE_THRESHOLD = 5;

function UrgeInsightsCard({ insights }: { insights: UrgeInsights }) {
  const [selectedHour, setSelectedHour] = useState<number | null>(insights.peakHour);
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
                    <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 22, lineHeight: 25, fontVariant: ['tabular-nums'] }}>
                      {Math.round(insights.topRoute.share * 100)}%
                    </Text>
                    <Text className="text-[9px] font-bold uppercase tracking-wide text-ink-faint">Top</Text>
                  </DonutChart>
                )}
                <View className="flex-1">
                  <Text className="text-2xl font-bold text-ink" numberOfLines={2}>{insights.topRoute.route}</Text>
                  <Text className="mt-1 text-xs leading-4 text-ink-mute">
                    Your main leak in the last logged urges.
                  </Text>
                </View>
              </View>
              <View className="gap-1.5">
                {insights.routeShares.slice(0, 4).map(item => (
                  <View key={item.route}>
                    <View className="mb-1 flex-row justify-between">
                      <Text className="text-xs font-semibold text-ink-mute">{item.route}</Text>
                      <Text className="text-xs text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                        {item.count} · {Math.round(item.share * 100)}%
                      </Text>
                    </View>
                    <View className="h-1.5 overflow-hidden rounded-full bg-rule">
                      <View
                        className="h-full rounded-full"
                        style={{ width: `${Math.round(item.share * 100)}%`, backgroundColor: '#c75a2c' }}
                      />
                    </View>
                  </View>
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
                  className="flex-1 items-center justify-end"
                  onPress={() => setSelectedHour(b.hour)}
                  accessibilityRole="button"
                  accessibilityLabel={`${peakLabel(b.hour)}: ${b.count} urge${b.count === 1 ? '' : 's'}`}
                  pressScale={0.95}
                >
                  <View
                    style={{
                      width: '100%',
                      height: h,
                      borderRadius: 4,
                      backgroundColor: b.count === 0 ? '#e8e1d8' : isSelected ? '#c75a2c' : isPeak ? 'rgba(199,90,44,0.72)' : 'rgba(199,90,44,0.36)',
                    }}
                  />
                </MotionPressable>
              );
            })}
          </View>
          <View className="mt-1 flex-row justify-between">
            <Text className="text-[9px] text-ink-faint">12a</Text>
            <Text className="text-[9px] text-ink-faint">6a</Text>
            <Text className="text-[9px] text-ink-faint">12p</Text>
            <Text className="text-[9px] text-ink-faint">6p</Text>
            <Text className="text-[9px] text-ink-faint">11p</Text>
          </View>
          {selectedBucket && selectedLabel && (
            <View className="mt-3 rounded-lg border border-rule bg-paper px-3 py-2">
              <Text className="text-xs font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
                {selectedLabel}: {selectedBucket.count} urge{selectedBucket.count === 1 ? '' : 's'}
              </Text>
              <Text className="mt-0.5 text-[11px] leading-4 text-ink-mute">
                {selectedBucket.count > 0 ? 'This is where the pattern clusters.' : 'No logged urges in this hour.'}
              </Text>
            </View>
          )}
        </Card>
      )}

      {/* Route × outcome */}
      {insights.routeOutcomes.length > 0 && (
        <Card className="mb-3">
          <StatLabel className="mb-0">Once you escape</StatLabel>
          <Text className="mb-3 text-xs text-ink-faint">How sessions ended after escaping to each route.</Text>
          {insights.routeOutcomes.slice(0, 5).map((row, i) => {
            const ratio = row.total > 0 ? row.returned / row.total : 0;
            return (
              <View key={row.route} className={`py-2 ${i === Math.min(4, insights.routeOutcomes.length - 1) ? '' : 'border-b border-rule'}`}>
                <View className="mb-1 flex-row justify-between">
                  <Text className="text-sm font-semibold text-ink">{row.route}</Text>
                  <Text className="text-xs font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                    {row.returned}/{row.total} salvaged
                  </Text>
                </View>
                <View className="h-1.5 flex-row overflow-hidden rounded-full bg-rule">
                  <View style={{ width: `${ratio * 100}%`, backgroundColor: '#5c8567' }} />
                  <View style={{ width: `${(1 - ratio) * 100}%`, backgroundColor: '#b04a2a', opacity: 0.4 }} />
                </View>
              </View>
            );
          })}
        </Card>
      )}

      {/* Category breakdown */}
      {insights.categoryShares.length > 0 && (
        <Card>
          <StatLabel className="mb-0">What's pulling you</StatLabel>
          <Text className="mb-3 text-xs text-ink-faint">Urge triggers you labeled mid-surf.</Text>
          {showCategoryDonut && (
            <View className="mb-3 flex-row items-center gap-4">
              <DonutChart
                size={104}
                innerRadius={30}
                outerRadius={47}
                slices={categoryRows.map(row => ({ key: row.key, value: row.value, color: row.color }))}
              >
                <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 22, lineHeight: 25, fontVariant: ['tabular-nums'] }}>
                  {insights.totalUrges}
                </Text>
                <Text className="text-[9px] font-bold uppercase tracking-wide text-ink-faint">Urges</Text>
              </DonutChart>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-ink" numberOfLines={1}>{categoryRows[0]?.label || 'Patterns'}</Text>
                <Text className="mt-1 text-xs leading-4 text-ink-mute">
                  Biggest trigger label in your current mix.
                </Text>
              </View>
            </View>
          )}
          {insights.categoryShares.slice(0, 5).map((item, i) => (
            <View key={item.category} className={`py-2 ${i < Math.min(4, insights.categoryShares.length - 1) ? 'border-b border-rule' : ''}`}>
              <View className="mb-1 flex-row justify-between">
                <Text className="text-sm font-semibold text-ink">{item.category}</Text>
                <Text className="text-xs text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                  {item.count} · {Math.round(item.share * 100)}%
                </Text>
              </View>
              <View className="h-1.5 overflow-hidden rounded-full bg-rule">
                <View
                  className="h-full rounded-full"
                  style={{ width: `${Math.round(item.share * 100)}%`, backgroundColor: '#a37a4f' }}
                />
              </View>
              {(() => {
                const outcome = insights.categoryOutcomes.find(o => o.category === item.category);
                if (!outcome || outcome.total === 0) return null;
                const rate = Math.round((outcome.returned / outcome.total) * 100);
                return (
                  <Text className="mt-1 text-[10px] text-ink-faint">
                    Returned {rate}% of the time after this urge
                  </Text>
                );
              })()}
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}
