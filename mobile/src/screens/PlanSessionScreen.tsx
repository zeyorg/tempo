import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Text, useWindowDimensions, View } from 'react-native';
import { ArrowLeft, CalendarDays, Check, ChevronDown, ChevronUp, Pencil, Target, Waves, Zap } from 'lucide-react-native';
import { AppText, Button, IconButton, Screen, StatLabel, TextField } from '../components';
import { adjustClockTime, ClockTime, formatDurationLabel } from '../shared/lib/dateTime';
import { getQuickRepDefaults, getRecommendedSession, SessionRecommendation } from '../shared/lib/recommendation';
import { getDailyCapacityPoints, getDailyCapacityRemaining, getLoadFactor, LOW_FOCUS_TANK_THRESHOLD_PERCENT } from '../shared/lib/load';
import { capStaminaForPlan, getDurationLadder, getStaminaTracking, snapToLadder, STAMINA_LEVELS } from '../shared/lib/stamina';
import { ScheduledRep, SessionMode, SessionType, UserState } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { CategoryPickerSection } from '../shared/components/CategoryPickerSection';
import { UpgradePaywallSheet } from '../shared/components/UpgradePaywallSheet';
import { DurationPickerSheet } from '../shared/components/DurationPickerSheet';
import { ensureRepCategories, findCategoryByName } from '../shared/lib/categories';
import { PaywallPlan } from '../shared/constants/paywall';
import { createId } from '../id';
import { getLocalDayKey } from '../shared/lib/calendar';
import DateTimePicker from '@react-native-community/datetimepicker';
import { DISPLAY_FONT, TYPE_STYLES } from '../shared/lib/fonts';
import { getPlanSessionEffortIconNames } from '../shared/lib/planSessionEffortIcons';
import { formatScheduledRepDays, formatScheduledRepTime, getScheduledRepModeLabel, SCHEDULED_REP_DAY_LABELS } from '../shared/lib/scheduledRep';
import { COLORS } from '../shared/lib/colors';
import { FREE_MAX_LEVEL } from '../shared/constants/premiumGate';
import { isPremiumUser } from '../shared/lib/premium';
import { type RevenueCatPlanDetails, type RevenueCatResult } from '../modules/revenueCat';

const DAY_LABELS = SCHEDULED_REP_DAY_LABELS;

// F-092: the goal field had no length limit anywhere in the stack, unlike
// category names (CATEGORY_NAME_MAX_LENGTH). Scoped to this field only.
const PLAN_SESSION_GOAL_MAX_LENGTH = 240;

// Single focus scale shown to the user. Each stop maps to the internal
// (mode, depth) pair the rest of the app stores and scores against:
//   Shallow -> depth 'Shallow' (load-exempt admin work, lenient analytics)
//   Light/Moderate/Deep -> depth 'Deep' with the matching mode ('Deep' = 'Intense')
type IntensityStop = 'Shallow' | 'Light' | 'Moderate' | 'Deep';

const INTENSITY_STOPS: {
  stop: IntensityStop;
  mode: SessionMode;
  depth: 'Deep' | 'Shallow';
  depthMarks: number; // 0 => use the Waves icon (shallow, not a heat level)
  tag: string;
  line: string;
}[] = [
  { stop: 'Shallow', mode: 'Light', depth: 'Shallow', depthMarks: 0, tag: 'Admin', line: 'Light cost. Email, notes, logistics - easy on the tank.' },
  { stop: 'Light', mode: 'Light', depth: 'Deep', depthMarks: 1, tag: 'Steady', line: 'Low drain. Warm into it, no heroics.' },
  { stop: 'Moderate', mode: 'Moderate', depth: 'Deep', depthMarks: 2, tag: 'Working', line: 'Standard load. A focused block at your trained range.' },
  { stop: 'Deep', mode: 'Intense', depth: 'Deep', depthMarks: 3, tag: 'Push', line: 'High drain. Hardest task, smallest window. Earn the next tier.' },
];

const modeToStop = (m?: SessionMode, depth?: 'Deep' | 'Shallow'): IntensityStop =>
  depth === 'Shallow' ? 'Shallow' : m === 'Intense' ? 'Deep' : m === 'Moderate' ? 'Moderate' : 'Light';

type TemplateRestoreState = {
  goal: string;
  editingGoal: boolean;
  stop: IntensityStop;
  duration: number;
  selectedCategory: string | null;
  manual: boolean;
  showSchedulePanel: boolean;
};

// mode alone is ambiguous ('Light' mode covers both the Shallow and Light
// stops, split by depth) -- restoring a previously-picked stop needs both.
const stopFromModeDepth = (mode: SessionMode, depth: 'Deep' | 'Shallow'): IntensityStop =>
  INTENSITY_STOPS.find(s => s.mode === mode && s.depth === depth)?.stop ?? modeToStop(mode);

function getFocusRecommendation(userState: UserState, premium: boolean, initialRecommendation?: SessionRecommendation): SessionRecommendation {
  if (initialRecommendation && initialRecommendation.kind !== 'recovery' && initialRecommendation.mode !== 'Recovery') {
    return initialRecommendation;
  }
  // Recovery was recommended but user chose to plan a focus rep — use the same
  // pattern-based algorithm as Quick Rep so duration/mode stay consistent.
  return { ...getQuickRepDefaults(userState, premium), goal: '' };
}

export function PlanSession({
  userState,
  initialRecommendation,
  initialGoal,
  initialCategory,
  initialDuration,
  initialMode,
  initialDepth,
  onStart,
  onCancel,
  onLadderSeen,
  onManageCategories,
  onUpgrade,
  onRestorePurchases,
  hasPremiumEntitlement,
  revenueCatPlanDetails,
  onScheduleRep,
  onAddCustomDuration,
}: {
  userState: UserState;
  initialRecommendation?: SessionRecommendation;
  initialGoal?: string;
  initialCategory?: string | null;
  initialDuration?: number;
  initialMode?: SessionMode;
  initialDepth?: 'Deep' | 'Shallow';
  onStart: (
    goal: string,
    type: SessionType,
    mode: SessionMode,
    depth: 'Deep' | 'Shallow',
    targetDurationMinutes: number,
    isManual?: boolean,
    manualDurationMins?: number,
    category?: string,
  ) => void;
  onCancel: () => void;
  onLadderSeen?: (level: number) => void;
  onManageCategories?: (
    goal: string,
    category: string | null,
    duration?: number,
    mode?: SessionMode,
    depth?: 'Deep' | 'Shallow',
  ) => void;
  onUpgrade?: (plan: PaywallPlan) => Promise<RevenueCatResult | void>;
  onRestorePurchases?: () => Promise<RevenueCatResult>;
  hasPremiumEntitlement?: boolean;
  revenueCatPlanDetails?: RevenueCatPlanDetails | null;
  onScheduleRep?: (rep: ScheduledRep) => void;
  onAddCustomDuration?: (duration: number) => void;
}) {
  const premium = isPremiumUser(userState.preferences, hasPremiumEntitlement);
  const defaults = useMemo(
    () => getFocusRecommendation(userState, premium, initialRecommendation || getRecommendedSession(userState, premium)),
    [initialRecommendation, userState, premium],
  );
  const stamina = useMemo(() => capStaminaForPlan(getStaminaTracking(userState.sessions), premium), [userState.sessions, premium]);
  // Visual weight at the decision point (TEM-109): this is the actually-reachable
  // "Start Rep" CTA when the tank is low, since the Dashboard's primary CTA
  // is preempted by the Recovery suggestion once capacity drops under 30%.
  const capacityRemaining = getDailyCapacityRemaining(userState.sessions, premium);
  const isLowFocusTank = capacityRemaining < LOW_FOCUS_TANK_THRESHOLD_PERCENT;
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.3;
  const [goal, setGoal] = useState(initialGoal ?? '');
  const [editingGoal, setEditingGoal] = useState(true);
  const [stop, setStop] = useState<IntensityStop>(
    initialMode && initialDepth
      ? stopFromModeDepth(initialMode, initialDepth)
      : defaults.mode === 'Recovery' ? 'Light' : modeToStop(defaults.mode),
  );

  // Duration chips: a cumulative ladder that grows with your stamina level (never fluctuates with the
  // recommendation), unioned with any custom durations the user has added.
  const ladder = useMemo(() => getDurationLadder(stamina), [stamina]);
  const [customDurations, setCustomDurations] = useState<number[]>(() => {
    const saved = userState.preferences?.customDurations || [];
    // A restored initialDuration (backing out of the Ritual screen) can be a
    // custom value never saved to preferences -- without adding it here, no
    // chip in the list below would match it, so nothing renders as selected.
    if (initialDuration && !ladder.includes(initialDuration) && !saved.includes(initialDuration)) {
      return [...saved, initialDuration].sort((a, b) => a - b);
    }
    return saved;
  });
  const templateReps = useMemo(
    () => (userState.preferences?.scheduledReps || []).slice().sort((a, b) => {
      const firstDayA = a.daysOfWeek[0] ?? 7;
      const firstDayB = b.daysOfWeek[0] ?? 7;
      return (firstDayA - firstDayB) || (a.hour - b.hour) || (a.minute - b.minute);
    }),
    [userState.preferences?.scheduledReps],
  );
  const canUseScheduledRepTemplates = premium && templateReps.length > 0;
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [scheduledTemplatesExpanded, setScheduledTemplatesExpanded] = useState(false);
  const templateRestoreRef = useRef<TemplateRestoreState | null>(null);
  const allDurations = useMemo(
    () => Array.from(new Set([...ladder, ...customDurations])).sort((a, b) => a - b),
    [ladder, customDurations],
  );
  // The recommendation is a highlight only — snapped to the nearest existing chip, never inserted.
  const recommendedDuration = useMemo(
    () => snapToLadder(defaults.durationMinutes, allDurations),
    [defaults.durationMinutes, allDurations],
  );
  const [duration, setDuration] = useState(initialDuration ?? recommendedDuration);

  // One-time "new" highlight on the duration(s) unlocked since the user last opened this menu.
  const [newlyUnlocked] = useState<Set<number>>(() => {
    const seen = userState.preferences?.seenLadderLevel ?? stamina.level;
    return new Set(STAMINA_LEVELS.filter(l => l.level > seen && l.level <= stamina.level).map(l => l.durationTarget));
  });
  const ladderSeenRef = useRef(false);
  useEffect(() => {
    if (ladderSeenRef.current) return;
    if ((userState.preferences?.seenLadderLevel ?? -1) < stamina.level) {
      ladderSeenRef.current = true;
      onLadderSeen?.(stamina.level);
    }
  }, [userState.preferences?.seenLadderLevel, stamina.level, onLadderSeen]);
  const [manual, setManual] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(initialCategory ?? null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [customDurationOpen, setCustomDurationOpen] = useState(false);
  const categories = useMemo(() => ensureRepCategories(userState), [userState]);
  // Null when `name` no longer matches any active (non-deleted) category.
  const resolveActiveCategoryName = (name?: string | null): string | null => (
    findCategoryByName(categories, name)?.name ?? null
  );
  const activeSelectedCategory = useMemo(
    () => resolveActiveCategoryName(selectedCategory),
    [categories, selectedCategory],
  );

  // F-093: `rep.category` is the raw, possibly-soft-deleted name a scheduled-rep
  // template was saved with. Comparing it verbatim against the resolved
  // `activeSelectedCategory` made this comparison permanently fail once that
  // category was deleted (null on one side, the dead name on the other) even
  // though the template's other fields still matched. Resolving both sides
  // through the same active-category lookup treats a deleted category
  // consistently on both sides instead.
  const isScheduledRepTemplateApplied = (rep: ScheduledRep) => (
    selectedTemplateId === rep.id &&
    !manual &&
    goal === (rep.label || '') &&
    duration === rep.durationMinutes &&
    stop === modeToStop(rep.mode, rep.depth) &&
    activeSelectedCategory === resolveActiveCategoryName(rep.category)
  );

  const appliedTemplateId = useMemo(
    () => templateReps.find(rep => isScheduledRepTemplateApplied(rep))?.id ?? null,
    [activeSelectedCategory, duration, goal, manual, selectedTemplateId, stop, templateReps],
  );

  const visibleTemplateReps = useMemo(() => {
    if (scheduledTemplatesExpanded) return templateReps;
    const collapsed = templateReps.slice(0, 3);
    if (!appliedTemplateId || collapsed.some(rep => rep.id === appliedTemplateId)) return collapsed;
    const selected = templateReps.find(rep => rep.id === appliedTemplateId);
    return selected ? [...collapsed.slice(0, 2), selected] : collapsed;
  }, [appliedTemplateId, scheduledTemplatesExpanded, templateReps]);

  const [showSchedulePanel, setShowSchedulePanel] = useState(false);
  // Hour and minute live in one state atom (not two separate useState calls)
  // so an adjustment is a single atomic setState with no nested/side-effecting
  // setState calls inside its updater (F-052) -- nesting setSchedHour inside
  // setSchedMinute's updater was not safe under React Strict Mode, which can
  // invoke an updater function twice to detect impurities; a nested setState
  // call would then fire twice too, double-applying the hour carry/borrow.
  const [schedTime, setSchedTime] = useState<ClockTime>({ hour: 9, minute: 0 });
  const [schedDays, setSchedDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [schedSaved, setSchedSaved] = useState(false);

  const adjustSchedMinutes = (delta: number) => setSchedTime(prev => adjustClockTime(prev, delta));

  const toggleSchedDay = (day: number) => {
    setSchedDays(prev =>
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const saveScheduledRep = () => {
    if (!premium) {
      setShowSchedulePanel(false);
      setPaywallOpen(true);
      return;
    }
    if (schedDays.length === 0) {
      Alert.alert('Pick at least one day', 'A schedule needs a day to fire on.');
      return;
    }
    const rep: ScheduledRep = {
      id: createId(),
      label: goal.trim() || undefined,
      hour: schedTime.hour,
      minute: schedTime.minute,
      daysOfWeek: schedDays,
      durationMinutes: duration,
      mode: current.mode,
      depth: current.depth,
      category: activeSelectedCategory || undefined,
      // The series begins today: the calendar must not invent earlier misses.
      startsOnDayKey: getLocalDayKey(),
      enabled: true,
    };
    onScheduleRep?.(rep);
    setShowSchedulePanel(false);
    setSchedSaved(true);
    setTimeout(() => setSchedSaved(false), 2000);
  };

  const canStart = goal.trim().length > 0;
  const title = manual ? 'Log past rep' : 'Plan rep';
  const current = INTENSITY_STOPS.find(s => s.stop === stop) ?? INTENSITY_STOPS[2];
  const estimatedCost = Math.round(duration * getLoadFactor(current.mode, current.depth));

  // Mirrors getStaminaTracking's own qualification rule (isStaminaWork = Deep && mode !== 'Recovery',
  // attemptedAtLevel = duration >= currentDurationTarget) so this preview can never drift from the
  // ring's actual scoring. isMaxLvl reps still count toward holding the level, but there's no next
  // level to name, so they fall into the warm-up copy branch below. Manual logs never qualify --
  // getStaminaTracking's `if (!session.isManual)` guard excludes them from level-up credit entirely.
  const meetsLevelDurationAndEffort =
    current.depth === 'Deep' &&
    current.mode !== 'Recovery' &&
    duration >= stamina.currentDurationTarget;
  const qualifiesForStaminaProgress = !manual && !stamina.isMaxLvl && meetsLevelDurationAndEffort;
  const wouldQualifyIfLive = !stamina.isMaxLvl && meetsLevelDurationAndEffort;
  const staminaProgressCopy = qualifiesForStaminaProgress
    ? `This ${duration}m Deep rep advances Level ${stamina.level + 1} if completed Clean or Returned.`
    : manual && wouldQualifyIfLive
    ? "Manual logs don't advance your trained range."
    : stamina.isMaxLvl && !premium
    ? `Free tier tops out at Level ${FREE_MAX_LEVEL}.`
    : `This is a warm-up rep. Your trained range stays at ${formatDurationLabel(stamina.currentDurationTarget)}.`;

  const applyScheduledRepTemplate = (rep: ScheduledRep) => {
    if (isScheduledRepTemplateApplied(rep)) {
      const restore = templateRestoreRef.current;
      if (restore) {
        setGoal(restore.goal);
        setEditingGoal(restore.editingGoal);
        setStop(restore.stop);
        setDuration(restore.duration);
        setSelectedCategory(restore.selectedCategory);
        setManual(restore.manual);
        setShowSchedulePanel(restore.showSchedulePanel);
      }
      templateRestoreRef.current = null;
      setSelectedTemplateId(null);
      return;
    }

    if (!selectedTemplateId) {
      templateRestoreRef.current = {
        goal,
        editingGoal,
        stop,
        duration,
        selectedCategory,
        manual,
        showSchedulePanel,
      };
    }

    setSelectedTemplateId(rep.id);
    setGoal(rep.label || '');
    setEditingGoal(true);
    setStop(modeToStop(rep.mode, rep.depth));
    setDuration(rep.durationMinutes);
    if (!allDurations.includes(rep.durationMinutes)) {
      setCustomDurations(prev => Array.from(new Set([...prev, rep.durationMinutes])).sort((a, b) => a - b));
    }
    setSelectedCategory(rep.category || null);
    setManual(false);
    setShowSchedulePanel(false);
  };

  // Focus Tank drain preview
  const totalPts = useMemo(() => getDailyCapacityPoints(userState.sessions, premium), [userState.sessions, premium]);
  const currentPts = Math.round((capacityRemaining / 100) * totalPts);
  const usedPts = Math.max(0, totalPts - currentPts);
  const remainingAfterPts = Math.max(0, currentPts - estimatedCost);
  const drainCapped = Math.min(estimatedCost, currentPts);
  const usedFrac = totalPts > 0 ? usedPts / totalPts : 0;
  const afterFrac = totalPts > 0 ? remainingAfterPts / totalPts : 0;
  const drainFrac = totalPts > 0 ? drainCapped / totalPts : 0;
  const currentPct = Math.round((currentPts / totalPts) * 100);
  const afterPct = Math.round((remainingAfterPts / totalPts) * 100);
  const tankEmpty      = currentPct <= 0; // already drained before this rep
  const tankOverdraw   = afterPct < 20;
  const tankShowWarn   = !tankOverdraw && (current.stop === 'Deep' || afterPct < 40);

  // One tone object drives all tank colours.
  // Scale: sage (easy) → clay (moderate) → ember (push) → rust (overdraw)
  const tankTone = tankOverdraw
    ? { text: 'text-rust-deep',  icon: '#c2380a', card: 'border-rust/30 bg-rust/10',   solid: 'bg-rust',  cost: 'bg-rust/40'  }
    : current.stop === 'Deep'
    ? { text: 'text-ember', icon: '#a33028', card: 'border-ember/25 bg-ember/10', solid: 'bg-ember', cost: 'bg-ember/40' }
    : current.stop === 'Shallow' || current.stop === 'Light'
    ? { text: 'text-sage-deep',  icon: '#5c8567', card: 'border-sage/30 bg-sage/10',   solid: 'bg-sage',  cost: 'bg-sage/40'  }
    : { text: 'text-clay-deep',  icon: '#a37a4f', card: 'border-clay/30 bg-clay/10',   solid: 'bg-clay',  cost: 'bg-clay/40'  };

  const openCustomDuration = () => setCustomDurationOpen(true);

  const applyCustomDuration = (minutes: number) => {
    setDuration(minutes);
    if (!ladder.includes(minutes) && !customDurations.includes(minutes)) {
      setCustomDurations(prev => [...prev, minutes].sort((a, b) => a - b));
      onAddCustomDuration?.(minutes);
    }
  };

  const handleStart = () => onStart(
    goal.trim(),
    defaults.type,
    current.mode,
    current.depth,
    duration,
    manual,
    manual ? duration : undefined,
    activeSelectedCategory ?? undefined,
  );

  return (
  <>
    <Screen>
      <View className="mb-6 flex-row items-center justify-between">
        <IconButton icon={ArrowLeft} label="Back" onPress={onCancel} />
        <Text className="shrink text-center text-lg font-bold text-ink">{title}</Text>
        <View className="h-10 w-10" />
      </View>

      {canUseScheduledRepTemplates && (
        <View className="mb-5 rounded-xl border border-rule bg-paper-lift p-4">
          <View className="mb-3 flex-row flex-wrap items-center justify-between gap-3">
            <View className="flex-row items-center gap-2">
              <CalendarDays size={15} color={COLORS.sage} />
              <StatLabel className="mb-0">Use scheduled rep</StatLabel>
            </View>
            <Text maxFontSizeMultiplier={1.3} className="text-xs font-semibold text-ink-faint">Optional template</Text>
          </View>
          <View className="gap-2">
            {visibleTemplateReps.map(rep => {
              const selected = isScheduledRepTemplateApplied(rep);
              const title = rep.label || `${formatDurationLabel(rep.durationMinutes)} rep`;
              const detail = `${formatScheduledRepDays(rep, ' / ')} / ${formatScheduledRepTime(rep)} / ${formatDurationLabel(rep.durationMinutes)} / ${getScheduledRepModeLabel(rep)}`;
              const repCategory = findCategoryByName(categories, rep.category);
              return (
                <MotionPressable
                  key={rep.id}
                  onPress={() => applyScheduledRepTemplate(rep)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Use scheduled rep template, ${title}, ${detail}${repCategory ? `, ${repCategory.name}` : ''}${selected ? ', selected, tap again to restore draft' : ''}`}
                  className={
                    'flex-row items-center gap-3 rounded-lg border px-3 py-3 ' +
                    (selected ? 'border-ember bg-ember/10' : 'border-rule bg-paper')
                  }
                >
                  <View className={'h-8 w-8 items-center justify-center rounded-lg ' + (selected ? 'bg-ember' : 'bg-sage/15')}>
                    {selected ? <Check size={15} color={COLORS.paperLift} /> : <CalendarDays size={15} color={COLORS.sage} />}
                  </View>
                  <View className="flex-1">
                    <View className="flex-row flex-wrap items-center gap-1.5">
                      <Text className="shrink text-sm font-bold text-ink" numberOfLines={1}>{title}</Text>
                      {repCategory && (
                        <View
                          className="flex-row items-center gap-1 self-start rounded-full border px-1.5 py-0.5"
                          style={{ borderColor: `${repCategory.color}66`, backgroundColor: `${repCategory.color}1A` }}
                        >
                          <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: repCategory.color }} />
                          <Text maxFontSizeMultiplier={1.3} className="text-xs font-semibold leading-3 text-ink-mute" numberOfLines={1}>{repCategory.name}</Text>
                        </View>
                      )}
                    </View>
                    <Text
                      className="mt-0.5 text-xs text-ink-mute"
                      numberOfLines={2}
                      style={{ fontVariant: ['tabular-nums'] }}
                    >
                      {detail}
                    </Text>
                  </View>
                </MotionPressable>
              );
            })}
          </View>
          {templateReps.length > 3 && (
            <MotionPressable
              onPress={() => setScheduledTemplatesExpanded(prev => !prev)}
              accessibilityRole="button"
              accessibilityLabel={scheduledTemplatesExpanded ? 'Collapse scheduled rep templates' : `Show all ${templateReps.length} scheduled rep templates`}
              className="mt-3 flex-row items-center justify-center gap-1.5 rounded-lg border border-rule bg-paper px-3 py-2"
            >
              <Text className="text-xs font-bold text-ink-mute">
                {scheduledTemplatesExpanded ? 'Show fewer' : `Show all ${templateReps.length}`}
              </Text>
              {scheduledTemplatesExpanded ? <ChevronUp size={13} color={COLORS.inkMute} /> : <ChevronDown size={13} color={COLORS.inkMute} />}
            </MotionPressable>
          )}
          <Text className="mt-3 text-xs text-ink-faint">Templates fill the form only. Tap the selected template again to restore your draft.</Text>
        </View>
      )}

      <StatLabel>Duration</StatLabel>
      <View className="mb-5 flex-row flex-wrap gap-2">
        {allDurations.map(item => {
          // Not gated on !isMaxLvl: the current target chip is still "your level target"
          // at peak level, it just has no further rung to name (see roleLabel/Next range below).
          const isTrainingTarget = item === stamina.currentDurationTarget;
          const isActive = duration === item;
          const isRecommended = item === recommendedDuration;
          const isScheduledSuggestion = schedSaved && isRecommended && item === duration;
          const suggestionBadgeLabel = isScheduledSuggestion ? 'Scheduled' : isRecommended ? 'Suggested' : null;
          const isNew = newlyUnlocked.has(item);
          const roleLabel = isTrainingTarget ? 'Trained' : null;
          return (
            <View key={item} style={{ alignItems: 'center' }}>
              <View style={{ position: 'relative' }}>
                <MotionPressable
                  onPress={() => setDuration(item)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  accessibilityLabel={
                    `${item} minutes` +
                    (isTrainingTarget ? ', your level target' : '') +
                    (suggestionBadgeLabel ? `, ${suggestionBadgeLabel.toLowerCase()}` : '') +
                    (isNew ? ', newly unlocked' : '') +
                    (roleLabel ? `, ${roleLabel.toLowerCase()}` : '')
                  }
                  className={'min-w-[64px] items-center rounded-lg border px-3 py-2 ' + (isActive ? 'border-ember bg-ember' : isTrainingTarget ? 'border-sage/60 bg-sage/10' : 'border-rule bg-paper-lift')}
                  style={isNew && !isActive ? { borderColor: '#a37a4f', borderStyle: 'dashed' } : undefined}
                >
                  <Text
                    maxFontSizeMultiplier={1.3}
                    className={isActive ? 'font-semibold text-paper' : 'font-semibold text-ink-mute'}
                    style={{ fontVariant: ['tabular-nums'] }}
                  >
                    {formatDurationLabel(item)}
                  </Text>
                </MotionPressable>
                {suggestionBadgeLabel && (
                  <View
                    style={{
                      position: 'absolute',
                      top: -3,
                      right: -3,
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: isScheduledSuggestion ? '#5c8567' : '#a37a4f',
                    }}
                  />
                )}
              </View>
              <View style={{ height: 8 }}>
                {isTrainingTarget && (
                  <View
                    style={{
                      marginTop: 2,
                      width: 28,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor: isActive ? '#a33028' : '#5c8567',
                    }}
                  />
                )}
              </View>
              {roleLabel && (
                <Text
                  maxFontSizeMultiplier={1.3}
                  className="mt-0.5 text-center text-[8px] font-bold uppercase tracking-wide text-ink-faint"
                  style={{ maxWidth: 72 }}
                  numberOfLines={2}
                >
                  {roleLabel}
                </Text>
              )}
              {suggestionBadgeLabel && (
                <Text
                  maxFontSizeMultiplier={1.3}
                  className="mt-0.5 text-center text-[8px] font-bold uppercase tracking-wide text-ink-faint"
                  style={{ maxWidth: 72 }}
                  numberOfLines={2}
                >
                  {suggestionBadgeLabel}
                </Text>
              )}
            </View>
          );
        })}
        <MotionPressable
          onPress={openCustomDuration}
          accessibilityRole="button"
          accessibilityLabel="Custom duration"
          className="rounded-lg border border-dashed border-rule bg-paper-lift px-3 py-2"
        >
          <Text maxFontSizeMultiplier={1.3} className="font-semibold text-ink-mute">Custom…</Text>
        </MotionPressable>
      </View>

      <StatLabel>Effort</StatLabel>
      <View className="mb-2 flex-row gap-1.5">
        {INTENSITY_STOPS.map(item => {
          const isActive = stop === item.stop;
          return (
            <MotionPressable
              key={item.stop}
              onPress={() => setStop(item.stop)}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              className={
                'flex-1 items-center rounded-2xl border px-1.5 py-3 ' +
                (isActive ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')
              }
            >
              <View className="h-4 flex-row gap-0.5">
                {getPlanSessionEffortIconNames(item.depthMarks).map((iconName, i) => (
                  iconName === 'Waves' ? (
                    <Waves key={iconName} size={16} color={isActive ? COLORS.rust : COLORS.ruleSoft} />
                  ) : (
                    <Zap
                      key={`${iconName}-${i}`}
                      size={16}
                      color={isActive ? COLORS.rust : COLORS.ruleSoft}
                    />
                  )
                ))}
              </View>
              <Text maxFontSizeMultiplier={1.3} className={'mt-1 text-sm font-bold ' + (isActive ? 'text-ember' : 'text-ink')}>{item.stop}</Text>
              <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-ink-faint">
                {item.tag}
              </Text>
            </MotionPressable>
          );
        })}
      </View>

      <Text className="mb-5 text-xs leading-5 text-ink-mute">{staminaProgressCopy}</Text>

      {/* Focus Tank drain preview */}
      <View className={`mb-5 rounded-xl border px-3 py-3 ${tankTone.card}`}>
        {/* Header: label + cost */}
        <View className="mb-2 flex-row flex-wrap items-center justify-between gap-x-2">
          <View className="flex-row items-center gap-1.5">
            <Zap size={12} color={tankTone.icon} />
            <Text maxFontSizeMultiplier={1.3} className={`text-xs font-bold uppercase tracking-wider ${tankTone.text}`}>
              Focus Tank
            </Text>
          </View>
          <Text className={`text-base font-bold ${tankTone.text}`} style={{ fontVariant: ['tabular-nums'] }}>
            −{estimatedCost} pts
          </Text>
        </View>

        {/* Bar left→right: remaining (solid colour) | cost (light tint of same colour) | used today (faded) */}
        <View className="mb-1.5 h-2 flex-row overflow-hidden rounded-full bg-rule">
          {remainingAfterPts > 0 && (
            <View style={{ flex: remainingAfterPts }} className={tankTone.solid} />
          )}
          {drainCapped > 0 && (
            <View style={{ flex: drainCapped }} className={tankTone.cost} />
          )}
          {usedPts > 0 && (
            <View style={{ flex: usedPts }} className="bg-ink/15" />
          )}
        </View>

        {/* Footer: percentage + warning label */}
        <View className="flex-row flex-wrap items-center justify-between gap-x-2">
          <Text className="text-xs text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
            {currentPct}% → {afterPct}% remaining
          </Text>
          {tankOverdraw && (
            <Text maxFontSizeMultiplier={1.3} className="text-xs font-bold uppercase tracking-wide text-rust-deep">
              {tankEmpty ? 'Tank empty' : 'Tank near empty'}
            </Text>
          )}
          {tankShowWarn && (
            <Text maxFontSizeMultiplier={1.3} className="text-xs font-semibold uppercase tracking-wide text-ember">
              High drain
            </Text>
          )}
        </View>
      </View>

      <View className="mb-5 rounded-2xl border border-ember/30 bg-ember/10 p-5">
        <View className="mb-3 flex-row items-center gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-xl bg-paper">
            <Target size={21} color={COLORS.rust} />
          </View>
          <View className="flex-1">
            <Text className="text-xl font-bold text-ink">Set the rep before the clock.</Text>
          </View>
        </View>

        {/* Goal — collapsed view shows tap-to-edit */}
        <View className="mb-2 flex-row items-end justify-between">
          <StatLabel className="mb-0">Goal</StatLabel>
          {!editingGoal && (
            <MotionPressable
              onPress={() => setEditingGoal(true)}
              className="flex-row items-center gap-1 rounded-md px-2 py-1"
              accessibilityRole="button"
              accessibilityLabel="Edit goal"
            >
              <Pencil size={12} color={COLORS.inkSoft} />
              <Text maxFontSizeMultiplier={1.3} className="text-xs font-semibold text-ink-mute">Edit</Text>
            </MotionPressable>
          )}
        </View>
        {editingGoal ? (
          <TextField value={goal} onChangeText={setGoal} placeholder="What are you working on?" multiline maxLength={PLAN_SESSION_GOAL_MAX_LENGTH} />
        ) : (
          <MotionPressable
            onPress={() => setEditingGoal(true)}
            accessibilityRole="button"
            accessibilityLabel="Goal. Tap to edit"
            className="flex-row items-center justify-between rounded-lg border border-dashed border-rule bg-paper-lift px-4 py-3"
          >
            <Text
              className={'flex-1 text-sm ' + (goal ? 'text-ink' : 'text-ink-faint italic')}
              numberOfLines={2}
            >
              {goal || 'What are you working on?'}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="ml-3 shrink-0 text-xs font-semibold uppercase tracking-wide text-ink-faint">Tap to edit</Text>
          </MotionPressable>
        )}
      </View>

      <CategoryPickerSection
        categories={categories}
        selectedName={activeSelectedCategory}
        onSelect={setSelectedCategory}
        preferences={userState.preferences}
        hasPremiumEntitlement={hasPremiumEntitlement}
        onManage={() => onManageCategories?.(goal, activeSelectedCategory, duration, current.mode, current.depth)}
        onLockedPress={() => setPaywallOpen(true)}
      />

      <View className={stacked ? 'gap-3' : 'flex-row gap-3'}>
        {!manual && isLowFocusTank ? (
          // Low-tank friction (TEM-109): muted, desaturated color + a label hint.
          // Still fully tappable -- friction, not a gate.
          <MotionPressable
            disabled={!canStart}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canStart }}
            onPress={handleStart}
            className={`min-h-[56px] ${stacked ? '' : 'flex-1 '}items-center justify-center rounded-xl bg-clay/80 px-5 py-4 ${!canStart ? 'opacity-50' : ''}`}
          >
            <Text maxFontSizeMultiplier={1.5} className="text-center text-base font-bold text-paper">Start Rep · Low Tank</Text>
          </MotionPressable>
        ) : (
          <Button disabled={!canStart} onPress={handleStart} className={stacked ? '' : 'flex-1'}>
            {manual ? 'Log rep' : 'Start Rep'}
          </Button>
        )}
        <Button variant="ghost" onPress={() => setManual(prev => !prev)} className={stacked ? '' : 'flex-1'}>
          {manual ? 'Live timer' : 'Log past rep'}
        </Button>
      </View>

      {schedSaved && (
        <View className="mt-3 items-center rounded-full border border-sage/30 bg-sage/15 py-2">
          <Text className="text-xs font-bold text-sage-deep">Added to schedule</Text>
        </View>
      )}

      {!showSchedulePanel && !schedSaved && (
        <MotionPressable
          onPress={() => premium ? setShowSchedulePanel(true) : setPaywallOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={premium ? 'Make scheduled rep' : 'Make scheduled rep, Premium feature'}
          className="mt-3 flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-rule py-3"
        >
          <CalendarDays size={15} color="#5c8567" />
          <Text className="text-sm font-semibold text-ink-mute">Make scheduled rep</Text>
        </MotionPressable>
      )}

      {showSchedulePanel && (
        <View className="mt-3 rounded-xl border border-rule bg-paper p-4">
          <StatLabel>Time</StatLabel>
          {Platform.OS === 'web' ? (
            <View className="mb-4 flex-row items-center justify-center gap-3">
              <MotionPressable
                onPress={() => setSchedTime(prev => ({ ...prev, hour: (prev.hour - 1 + 24) % 24 }))}
                className="h-10 w-10 items-center justify-center rounded-lg border border-rule bg-paper-lift"
                accessibilityRole="button"
                accessibilityLabel="Decrease hour"
              >
                <Text className="text-lg text-ink">−h</Text>
              </MotionPressable>
              <Text
                className="font-bold text-ink"
                style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body24Tall, fontVariant: ['tabular-nums'], paddingBottom: 4 }}
              >
                {String(schedTime.hour).padStart(2, '0')}:{String(schedTime.minute).padStart(2, '0')}
              </Text>
              <MotionPressable
                onPress={() => setSchedTime(prev => ({ ...prev, hour: (prev.hour + 1) % 24 }))}
                className="h-10 w-10 items-center justify-center rounded-lg border border-rule bg-paper-lift"
                accessibilityRole="button"
                accessibilityLabel="Increase hour"
              >
                <Text className="text-lg text-ink">+h</Text>
              </MotionPressable>
              <MotionPressable
                onPress={() => adjustSchedMinutes(-5)}
                className="h-10 w-10 items-center justify-center rounded-lg border border-rule bg-paper-lift"
                accessibilityRole="button"
                accessibilityLabel="Decrease minutes"
              >
                <Text className="text-lg text-ink">−5</Text>
              </MotionPressable>
              <MotionPressable
                onPress={() => adjustSchedMinutes(5)}
                className="h-10 w-10 items-center justify-center rounded-lg border border-rule bg-paper-lift"
                accessibilityRole="button"
                accessibilityLabel="Increase minutes"
              >
                <Text className="text-lg text-ink">+5</Text>
              </MotionPressable>
            </View>
          ) : (
            <DateTimePicker
              value={(() => { const d = new Date(); d.setHours(schedTime.hour, schedTime.minute, 0, 0); return d; })()}
              mode="time"
              display="spinner"
              minuteInterval={5}
              onChange={(_, d) => {
                if (!d) return;
                setSchedTime({ hour: d.getHours(), minute: d.getMinutes() });
              }}
            />
          )}

          <StatLabel>Days</StatLabel>
          <View className="mb-4 flex-row gap-1.5">
            {DAY_LABELS.map((label, day) => (
              <MotionPressable
                key={day}
                onPress={() => toggleSchedDay(day)}
                accessibilityRole="button"
                accessibilityState={{ selected: schedDays.includes(day) }}
                className={
                  'flex-1 items-center rounded-lg border py-2 ' +
                  (schedDays.includes(day) ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')
                }
              >
                <Text maxFontSizeMultiplier={1.3} className={'text-xs font-bold ' + (schedDays.includes(day) ? 'text-ember' : 'text-ink-mute')}>
                  {label}
                </Text>
              </MotionPressable>
            ))}
          </View>

          <View className={stacked ? 'gap-3' : 'flex-row gap-3'}>
            <Button variant="teal" onPress={saveScheduledRep} className={stacked ? '' : 'flex-1'}>Add to schedule</Button>
            <Button variant="secondary" onPress={() => setShowSchedulePanel(false)} className={stacked ? '' : 'flex-1'}>Cancel</Button>
          </View>
        </View>
      )}

    </Screen>
    <DurationPickerSheet
      visible={customDurationOpen}
      initialMinutes={duration}
      onConfirm={minutes => {
        applyCustomDuration(minutes);
        setCustomDurationOpen(false);
      }}
      onCancel={() => setCustomDurationOpen(false)}
    />
    <UpgradePaywallSheet
      surface="plan_session"
      visible={paywallOpen}
      hasPremiumEntitlement={hasPremiumEntitlement}
      onClose={() => setPaywallOpen(false)}
      onPurchase={onUpgrade}
      onRestorePurchases={onRestorePurchases}
      revenueCatPlanDetails={revenueCatPlanDetails}
    />
  </>
  );
}
