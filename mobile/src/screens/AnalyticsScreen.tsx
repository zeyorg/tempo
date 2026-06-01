import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { format } from 'date-fns';
import {
  Award,
  BadgeCheck,
  BarChart3,
  CheckCircle2,
  Dumbbell,
  Flame,
  HeartPulse,
  Lock,
  LucideIcon,
  Route,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react-native';
import { AppText, Card, Screen, StatLabel } from '../components';
import { SkillStageModal } from '../shared/components/SkillStageModal';
import { getAchievements, getSkillStages, getWeeklySnapshot, Achievement, SkillStage } from '../shared/lib/achievements';
import { getWeeklyLoadTrend } from '../shared/lib/analytics';
import { formatDurationLabel } from '../shared/lib/dateTime';
import { getProgressionInfo } from '../shared/lib/progression';
import { getStaminaTracking } from '../shared/lib/stamina';
import { getFocusRepMetrics } from '../shared/lib/trainingMetrics';
import { getDashboardCoachSignal } from '../shared/lib/sessionHelpers';
import { getTodaySummary } from '../shared/lib/todaySummary';
import { getActiveChallengeViews, ActiveChallengeView } from '../shared/lib/challenges';
import { getHeatmapCells, heatmapIntensity, HeatmapCell } from '../shared/lib/heatmap';
import { getUrgeInsights, UrgeInsights } from '../shared/lib/urgeInsights';
import { ScheduledRep, UserState } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../shared/lib/fonts';

const ORANGE = '#c75a2c';
const TEAL = '#5c8567';
const SLATE = '#a8a39d';
const CLAY = '#a37a4f';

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

export function AnalyticsView({ userState }: { userState: UserState }) {
  const metrics = getFocusRepMetrics(userState.sessions);
  const stamina = getStaminaTracking(userState.sessions);
  const weekly = getWeeklySnapshot(userState.sessions);
  const stages = getSkillStages(userState.sessions);
  const achievements = getAchievements(userState.sessions);
  const progression = getProgressionInfo(userState.sessions);
  const weeklyTrend = getWeeklyLoadTrend(userState.sessions);
  const today = getTodaySummary(userState.sessions);
  const coachSignal = getDashboardCoachSignal(metrics, stamina.currentDurationTarget);
  const challengeViews = getActiveChallengeViews(userState);
  const urgeInsights = getUrgeInsights(userState.sessions);
  const isEmpty = metrics.totalReps === 0 && userState.sessions.length === 0;
  const [activeStage, setActiveStage] = useState<SkillStage | null>(null);
  const [showFullBreakdown, setShowFullBreakdown] = useState(false);

  const showSkillPath = metrics.totalReps >= SKILL_PATH_UNLOCK_REPS;

  const [showAllBadges, setShowAllBadges] = useState(false);
  const closestBadges = (() => {
    const unlocked = achievements.filter(a => a.unlocked);
    const closest = achievements
      .filter(a => !a.unlocked)
      .sort((a, b) => (b.progress / b.target) - (a.progress / a.target))
      .slice(0, 3);
    return [...unlocked.slice(-1), ...closest].slice(0, 3);
  })();

  if (isEmpty) {
    return (
      <Screen>
        <View className="mb-5">
          <Text className="text-ink" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.88} style={{ fontFamily: DISPLAY_FONT, fontSize: 31, lineHeight: 37 }}>What you've trained</Text>
          <AppText className="text-ink-mute">{userState.trainingGoal || 'Train your attention'}</AppText>
        </View>
        <ProgressEmptyState />
      </Screen>
    );
  }

  return (
    <Screen>
      <View className="mb-4">
        <Text className="text-ink" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.88} style={{ fontFamily: DISPLAY_FONT, fontSize: 31, lineHeight: 37 }}>What you've trained</Text>
        <AppText className="mt-0.5 text-sm text-ink-mute">{userState.trainingGoal || 'Train your attention'}</AppText>
      </View>

      <ReturnLoopSummary metrics={metrics} insights={urgeInsights} />

      <View className="mb-4 rounded-lg bg-paper-lift px-4 py-3">
        <Text className="mb-1 text-[10px] font-bold uppercase tracking-widest text-ink-faint">Coach</Text>
        <AppText className="text-[14px] leading-5 text-ink">{coachSignal}</AppText>
      </View>

      <SectionHeader title="Today" />
      <TodaySummaryStrip
        streak={progression.streak}
        repsToday={today.focusCount}
        urges={metrics.urgesHandled + metrics.emergencyUrges}
        returns={metrics.successfulReturns}
      />

      <SectionHeader title="This week" />
      <WeeklyGraph weeklyTrend={weeklyTrend} totalReps={metrics.totalReps} streak={progression.streak} />
      {weekly.skillImproved && weekly.skillImproved !== 'Baseline' && (
        <View className="mb-5 rounded-lg bg-paper-lift px-4 py-3">
          <StatLabel className="mb-1 text-sage">Strongest skill</StatLabel>
          <Text className="text-base font-semibold text-ink">{weekly.skillImproved}</Text>
          {weekly.mainEscapeRoute && <AppText className="mt-1 text-xs text-ink-mute">Main route: {weekly.mainEscapeRoute}</AppText>}
        </View>
      )}
      {urgeInsights.totalUrges > 0 && (
        <>
          <SectionHeader title="Return loop details" />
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
      <Card className="mb-5">
        <StatLabel>Target duration</StatLabel>
        <Text className="text-2xl font-bold text-ink">{formatDurationLabel(stamina.currentDurationTarget)}</Text>
        <View className="mt-3 flex-row items-center justify-between">
          <Text className="text-xs text-ink-mute">Toward {formatDurationLabel(stamina.reachTarget)}</Text>
          <Text className="text-xs font-bold text-ink-mute">{stamina.completionsHit}/{stamina.completionsRequired}</Text>
        </View>
        <View className="mt-2">
          <ProgressBar value={stamina.completionsRequired > 0 ? stamina.completionsHit / stamina.completionsRequired : 1} color={TEAL} />
        </View>
      </Card>

      <View className="mb-3">
        <MotionPressable
          onPress={() => setShowFullBreakdown(prev => !prev)}
          accessibilityRole="button"
          accessibilityLabel={showFullBreakdown ? 'Hide full analytics breakdown' : 'Show full analytics breakdown'}
          className="rounded-lg border border-rule bg-paper-lift px-4 py-3"
        >
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <Text className="text-sm font-bold text-ink">{showFullBreakdown ? 'Hide full breakdown' : 'Show full breakdown'}</Text>
              <Text className="mt-1 text-xs leading-5 text-ink-mute">Challenges, badges, skill path, and heatmap live here so returns stay first.</Text>
            </View>
            <Text className="text-lg font-bold text-ink-mute">{showFullBreakdown ? '-' : '+'}</Text>
          </View>
        </MotionPressable>
      </View>

      {showFullBreakdown && (
        <View>
          {challengeViews.length > 0 && (
            <Card className="mb-5 border-rule">
              <StatLabel>Active challenge</StatLabel>
              {challengeViews.map(view => (
                <ChallengeRow key={view.definition.id} view={view} />
              ))}
            </Card>
          )}

          <SectionHeader title="All time" />
          <ConsistencyHeatmap sessions={userState.sessions} />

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
              <StatLabel>Training records</StatLabel>
              <MotionPressable onPress={() => setShowAllBadges(prev => !prev)} accessibilityRole="button" accessibilityLabel={showAllBadges ? 'Show closest badges' : `See all ${achievements.length} badges`}>
                <Text className="text-xs font-semibold text-ink-mute">{showAllBadges ? 'Show closest' : `See all ${achievements.length}`}</Text>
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
  );
}

function SectionHeader({ title }: { title: string }) {
  return (
    <Text className="mb-2 mt-1 text-[11px] font-bold uppercase tracking-widest text-ink-faint">{title}</Text>
  );
}

function TodaySummaryStrip({
  streak,
  repsToday,
  urges,
  returns,
}: {
  streak: number;
  repsToday: number;
  urges: number;
  returns: number;
}) {
  const items = [
    { icon: Flame, label: 'Streak', value: `${streak}d`, detail: 'current', color: CLAY },
    { icon: Dumbbell, label: 'Reps', value: String(repsToday), detail: 'today', color: ORANGE },
    { icon: ShieldCheck, label: 'Urges', value: String(urges), detail: 'handled', color: TEAL },
    { icon: RotateCcw, label: 'Returns', value: String(returns), detail: 'after urge', color: '#6a635d' },
  ];

  return (
    <View className="mb-4 flex-row flex-wrap gap-2.5">
      {items.map(item => (
        <TodayMetric key={item.label} {...item} />
      ))}
    </View>
  );
}

function TodayMetric({
  icon: Icon,
  label,
  value,
  detail,
  color,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  detail: string;
  color: string;
}) {
  return (
    <View className="min-h-[96px] basis-[47%] flex-1 rounded-lg border border-rule/60 bg-paper-lift p-3">
      <View className="mb-2">
        <View className="h-7 w-7 items-center justify-center rounded-lg bg-paper">
          <Icon size={15} color={color} strokeWidth={1.8} />
        </View>
      </View>
      <Text className="text-[10px] font-bold uppercase tracking-wide text-ink-faint">{label}</Text>
      <Text
        className="mt-0.5 text-ink"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.78}
        style={{ color, fontFamily: DISPLAY_FONT_BOLD, fontSize: 24, lineHeight: 28, fontVariant: ['tabular-nums'] }}
      >
        {value}
      </Text>
      <Text className="mt-0.5 text-[10px] font-semibold text-ink-faint" numberOfLines={1}>{detail}</Text>
    </View>
  );
}

function ReturnLoopSummary({
  metrics,
  insights,
}: {
  metrics: ReturnType<typeof getFocusRepMetrics>;
  insights: UrgeInsights;
}) {
  const hasReturnRate = insights.returnRate !== null && insights.attemptsCount >= MIN_RETURN_RATE_ATTEMPTS;
  const hasTimingPattern = insights.averageFirstUrgeMinute !== null && insights.firstUrgeDataPoints >= MIN_PATTERN_URGES;
  const hasRoutePattern = !!insights.topRoute && insights.totalUrges >= MIN_PATTERN_URGES;
  const returnRateLabel = hasReturnRate ? `${Math.round((insights.returnRate || 0) * 100)}%` : 'Learning';
  const focusFuseLabel = hasTimingPattern ? `Min ${insights.averageFirstUrgeMinute}` : `${Math.max(0, MIN_PATTERN_URGES - insights.firstUrgeDataPoints)} more`;
  const routeLabel = hasRoutePattern && insights.topRoute ? insights.topRoute.route : 'Not yet';
  const returnDetail = hasReturnRate
    ? `${insights.returnsCount}/${insights.attemptsCount} comeback chances`
    : insights.attemptsCount > 0
      ? `${insights.attemptsCount}/${MIN_RETURN_RATE_ATTEMPTS} comeback chances logged`
      : 'Log urges to reveal it';
  const fuseDetail = hasTimingPattern
    ? `${insights.firstUrgeDataPoints} reps with urge timing`
    : 'Needs five timed urges';
  const routeDetail = hasRoutePattern && insights.topRoute
    ? `${insights.topRoute.count} of ${insights.totalUrges} urges`
    : 'Needs five logged routes';

  return (
    <Card className="mb-4 border-sage/30 bg-sage/10 p-4">
      <View className="mb-4">
        <Text className="text-[10px] font-bold uppercase tracking-widest text-sage">Return loop</Text>
        <Text className="mt-1 text-ink" style={{ fontFamily: DISPLAY_FONT, fontSize: 27, lineHeight: 32 }}>
          The comeback is the rep.
        </Text>
        <Text className="mt-1 text-sm leading-5 text-ink-mute">
          Tempo tracks whether urges turned into returns before it calls anything a pattern.
        </Text>
      </View>

      <View className="mb-3 flex-row gap-3">
        <View className="flex-1 rounded-lg bg-paper px-3 py-3">
          <StatLabel>Return rate</StatLabel>
          <Text className="text-2xl font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
            {returnRateLabel}
          </Text>
          <Text className="mt-1 text-[11px] leading-4 text-ink-mute">{returnDetail}</Text>
        </View>
        <View className="flex-1 rounded-lg bg-paper px-3 py-3">
          <StatLabel>Returns</StatLabel>
          <Text className="text-2xl font-bold text-sage" style={{ fontVariant: ['tabular-nums'] }}>
            {metrics.successfulReturns}
          </Text>
          <Text className="mt-1 text-[11px] leading-4 text-ink-mute">Meaningful returns after an urge.</Text>
        </View>
      </View>

      <View className="flex-row gap-3">
        <View className="flex-1 rounded-lg bg-paper px-3 py-3">
          <StatLabel>Focus fuse</StatLabel>
          <Text className="text-2xl font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
            {focusFuseLabel}
          </Text>
          <Text className="mt-1 text-[11px] leading-4 text-ink-mute">{fuseDetail}</Text>
        </View>
        <View className="flex-1 rounded-lg bg-paper px-3 py-3">
          <StatLabel>Top escape route</StatLabel>
          <Text className="text-2xl font-bold text-ink" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>
            {routeLabel}
          </Text>
          <Text className="mt-1 text-[11px] leading-4 text-ink-mute">{routeDetail}</Text>
        </View>
      </View>
    </Card>
  );
}

function WeeklyGraph({
  weeklyTrend,
  totalReps,
  streak,
}: {
  weeklyTrend: ReturnType<typeof getWeeklyLoadTrend>;
  totalReps: number;
  streak: number;
}) {
  const maxLoad = Math.max(1, ...weeklyTrend.map(day => day.load));
  const weeklyLoad = weeklyTrend.reduce((sum, day) => sum + day.load, 0);

  return (
    <Card className="mb-5 p-4">
      <View className="mb-4">
        <View>
          <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, fontSize: 25, lineHeight: 30 }}>Training load</Text>
        </View>
        <Text className="mt-1 text-[13px] leading-5 text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
          {totalReps} total reps, {streak}d streak, {Math.round(weeklyLoad)} load
        </Text>
      </View>

      <View className="h-32 flex-row items-end justify-between">
        {weeklyTrend.map(day => {
          const isActive = day.load > 0;
          const height = isActive ? 18 + clamp(day.load / maxLoad) * 80 : 8;
          const barColor = isActive && day.load === maxLoad ? ORANGE : isActive ? TEAL : '#ddd4c4';

          return (
            <View key={day.date.toISOString()} className="w-[34px] items-center justify-end">
              <View className="h-24 w-full items-center justify-end rounded-lg bg-paper">
                <View
                  className="w-5 rounded-t-md"
                  style={{ height, backgroundColor: barColor, opacity: isActive ? 0.9 : 0.65 }}
                />
              </View>
              <Text className="mt-2 text-[10px] font-bold uppercase text-ink-faint">{format(day.date, 'EEE').slice(0, 1)}</Text>
            </View>
          );
        })}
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

function ProgressEmptyState() {
  return (
    <View>
      <View className="mb-5 items-center rounded-2xl border border-ember/30 bg-ember/10 px-5 py-8">
        <View className="mb-4 h-16 w-16 items-center justify-center rounded-full border-2 border-ember/40 bg-paper">
          <BarChart3 size={28} color="#c75a2c" />
        </View>
        <Text className="mb-2 text-center text-2xl font-semibold text-ink">The comeback is the rep.</Text>
        <AppText className="text-center text-sm leading-5 text-ink-mute">
          Finish one rep, then log the urges you return from. Tempo waits for enough reps before naming patterns.
        </AppText>
      </View>

      <Text className="mb-3 text-[11px] font-bold uppercase tracking-widest text-ink-faint">What will appear here</Text>
      <View className="gap-3 opacity-70">
        <View className="rounded-xl border border-dashed border-rule bg-paper-lift p-4">
          <StatLabel>Top escape route</StatLabel>
          <Text className="text-xl font-semibold text-ink-mute">Needs logged urges</Text>
          <Text className="mt-1 text-xs text-ink-faint">Five routes gives this enough signal.</Text>
        </View>
        <View className="rounded-xl border border-dashed border-rule bg-paper-lift p-4">
          <StatLabel>Focus fuse</StatLabel>
          <Text className="text-xl font-semibold text-ink-mute">Needs timed urges</Text>
          <Text className="mt-1 text-xs text-ink-faint">First-urge timing stays quiet until it has enough reps.</Text>
        </View>
        <View className="rounded-xl border border-dashed border-rule bg-paper-lift p-4">
          <StatLabel>Return rate</StatLabel>
          <Text className="text-xl font-semibold text-ink-mute">First comeback chances</Text>
          <Text className="mt-1 text-xs text-ink-faint">Clean / Returned / Escaped will shape this once those labels exist.</Text>
        </View>
      </View>
    </View>
  );
}

const URGE_CONFIDENCE_THRESHOLD = 5;

function UrgeInsightsCard({ insights }: { insights: UrgeInsights }) {
  const peakLabel = (h: number | null) => {
    if (h === null) return null;
    const h12 = h % 12 === 0 ? 12 : h % 12;
    const ampm = h < 12 ? 'AM' : 'PM';
    return `${h12} ${ampm}`;
  };

  const peak = peakLabel(insights.peakHour);
  const maxHour = Math.max(1, ...insights.hourBuckets.map(b => b.count));
  const routeConfident = insights.totalUrges >= URGE_CONFIDENCE_THRESHOLD;
  const timingConfident = insights.firstUrgeDataPoints >= URGE_CONFIDENCE_THRESHOLD;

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
              <View className="mb-3 flex-row items-baseline gap-2">
                <Text className="text-2xl font-bold text-ink">{insights.topRoute.route}</Text>
                <Text className="text-base font-bold text-ember" style={{ fontVariant: ['tabular-nums'] }}>
                  {Math.round(insights.topRoute.share * 100)}%
                </Text>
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

      {/* When urges hit */}
      <View className="mb-3 flex-row gap-3">
        {insights.averageFirstUrgeMinute !== null && (
          <Card className="flex-1">
            <StatLabel>Breaking point</StatLabel>
            {timingConfident ? (
              <>
                <Text className="text-2xl font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
                  Min {insights.averageFirstUrgeMinute}
                </Text>
                <Text className="mt-1 text-xs text-ink-mute">Average first urge.</Text>
              </>
            ) : (
              <Text className="mt-1 text-sm leading-5 text-ink-mute">
                Timing pattern forms after {URGE_CONFIDENCE_THRESHOLD} reps with urges.
              </Text>
            )}
          </Card>
        )}
        {insights.returnRate !== null && (
          <Card className="flex-1">
            <StatLabel>Return rate</StatLabel>
            <Text className="text-2xl font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
              {Math.round(insights.returnRate * 100)}%
            </Text>
            <Text className="mt-1 text-xs text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
              {insights.returnsCount}/{insights.attemptsCount} times
            </Text>
          </Card>
        )}
      </View>

      {/* Hour-of-day pattern */}
      {peak && (
        <Card className="mb-3">
          <View className="mb-3 flex-row items-center justify-between">
            <StatLabel className="mb-0">When urges hit</StatLabel>
            <Text className="text-xs font-semibold text-ember">Peak {peak}</Text>
          </View>
          <View className="h-16 flex-row items-end gap-[2px]">
            {insights.hourBuckets.map(b => {
              const h = b.count === 0 ? 4 : 6 + (b.count / maxHour) * 50;
              const isPeak = b.count === maxHour && b.count > 0;
              return (
                <View key={b.hour} className="flex-1 items-center justify-end">
                  <View
                    style={{
                      width: '100%',
                      height: h,
                      borderRadius: 2,
                      backgroundColor: b.count === 0 ? '#ede7df' : isPeak ? '#c75a2c' : 'rgba(199,90,44,0.45)',
                    }}
                  />
                </View>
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
