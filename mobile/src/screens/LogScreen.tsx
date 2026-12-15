import { START_BLOCK_COPY, type StartRepBlock } from '../shared/lib/startRepGate';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Slider from '@react-native-community/slider';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Activity, BookmarkPlus, Calendar, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Clock, Dumbbell, Eye, HeartPulse, SlidersHorizontal, Tag, Target, Undo, Waves, X, Zap } from 'lucide-react-native';
import { LucideIcon } from 'lucide-react-native';
import { format, formatDistanceToNow } from 'date-fns';
import { AppText, Button, Card, IconButton, Screen, StatLabel, TextField } from '../components';
import { formatDuration } from '../shared/lib/format';

import { track } from '../shared/lib/posthog';
import { getRepStatus, getUrgeCount, canSaveAsClean } from '../shared/lib/trainingMetrics';
import { getSessionProgressSignals } from '../shared/lib/achievements';
import { RepsCalendarButton, RepsFilterButton, RepsWeekStrip, RepsScopeToggle, ShowPlannedToggle, RepsMonthSheet, RepSectionHeading, RepsSectionNote, PlanRow, CompletedRow, PlanRepButton, PlanActionSheet } from './components/RepsCalendarParts';
import { ScheduledRepEditModal } from './DashboardScreen';
import { addCalendarDays, dayKeyToLocalNoonDate, getLocalDayKey, getWeekDayKeys, resolveMonthSheetAnchor } from '../shared/lib/calendar';
import { buildRepCalendarSections, getRepCalendarMarkers, type PlanCalendarEntry, type RepCalendarSection, type RepsCalendarState } from '../shared/lib/repsCalendar';
import type { CalendarSelectionStore } from '../shared/lib/calendarSelectionStore';
import { createPendingInteraction, interactionTiming } from '../shared/lib/interactionTiming';
import { RepTimeline } from '../shared/components/RepTimeline';
import { DraggableSheet } from '../shared/components/DraggableSheet';
import { nativeTabBarOverlayHeight } from '../modules/nativeTabBar';
import {

  LOG_DURATION_FILTERS,
  LOG_DURATION_FILTER_LABELS,
  LOG_EFFORT_FILTERS,
  LOG_EFFORT_FILTER_LABELS,
  LOG_FILTERS,
  LOG_FILTER_LABELS,
  LOG_OUTCOME_FILTERS,
  LOG_OUTCOME_FILTER_LABELS,
  LogDurationFilter,
  LogEffortFilter,
  LogDayView,
  LogFilter,
  LogOutcomeFilter,
  canStepPinnedDay,

  dayLabelForKey,
  filterLogSessionsForDay,
  formatDurationFilterLabel,
  getHiddenShortRunCount,
  getLoggableSessions,
  groupLogSessionsByDay,
  stepDayViewNewer,
  stepDayViewOlder,
} from '../shared/lib/logFilters';
import { daysAgoForDayKey, timeFromDayKey } from '../shared/lib/dateTime';
import { getEarliestSessionDayOffset } from '../shared/lib/premiumAnalytics';
import { MotionPressable } from '../shared/components/MotionPressable';
import { CategoryPickerSection } from '../shared/components/CategoryPickerSection';
import { UpgradePaywallSheet } from '../shared/components/UpgradePaywallSheet';
import { ensureRepCategories, matchesCategoryFilter, UNCATEGORISED_LABEL } from '../shared/lib/categories';
import { isPremiumUser } from '../shared/lib/premium';
import { PaywallPlan } from '../shared/constants/paywall';
import { type RevenueCatPlanDetails, type RevenueCatResult } from '../modules/revenueCat';
import { PlannedRep, ReflectionTag, RepCategory, RepOutcome, ScheduledRep, SessionData, UserState } from '../shared/types';
import { getModeLabel, REFLECTION_TAGS } from '../shared/constants/session';
import { RepCard } from '../shared/components/RepCard';
import { LogStat, MetricCard } from './components/ScreenParts';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD, TYPE_STYLES } from '../shared/lib/fonts';
import { motion, useReducedMotionPreference } from '../shared/lib/motion';
import { COLORS } from '../shared/lib/colors';
import { applyRepEdits, splitRepMinutes } from '../shared/lib/repEditor';
import { getActualEscapeRoutes } from '../shared/lib/escapeRoutes';

const LOG_REP_CARD_STAGGER_MS = 40;

function getSessionKindLabel(session: SessionData) {
  if (session.isManual) return 'Manual Log';
  if (session.mode === 'Recovery') return 'Reset';
  if (session.depth === 'Shallow') return 'Light Rep';
  return 'Focus Rep';
}

function getStatusLabel(session: SessionData) {
  if (session.isManual) return 'history';
  const status = getRepStatus(session);
  if (status === 'returned') return 'returned';
  if (status === 'completed') return 'complete';
  if (status === 'recovery') return 'reset';
  return 'escaped';
}

function getStatusPillClass(session: SessionData) {
  if (session.isManual) return 'border-rule bg-paper-lift text-ink-mute';
  const status = getRepStatus(session);
  if (status === 'failed') return 'border-ember/40 bg-ember/15 text-ember';
  if (status === 'completed' || status === 'recovery') return 'border-sage/40 bg-sage/10 text-sage-deep';
  if (status === 'returned') return 'border-ember/40 bg-ember/10 text-clay-deep';
  return 'border-rule bg-paper-lift text-ink-mute';
}

function getDetailStatusLabel(session: SessionData) {
  if (session.isManual) return 'Manual History';
  const status = getRepStatus(session);
  if (status === 'returned') return 'Returned after urge';
  if (status === 'completed') return 'Completed rep';
  if (status === 'recovery') return 'Reset';
  return 'Escaped rep';
}

// getSessionProgressSignals() returns plain narrative strings from a small,
// fixed set -- map by prefix to a leading icon so the Reading card reads as
// distinct lines rather than a flat paragraph.
function getSignalMeta(signal: string): { icon: LucideIcon; color: string } {
  if (signal.startsWith('30-second')) return { icon: Zap, color: COLORS.inkSoft };
  if (signal.startsWith('Awareness rep')) return { icon: Eye, color: COLORS.inkSoft };
  if (signal.startsWith('First urge')) return { icon: Clock, color: COLORS.inkSoft };
  if (signal.startsWith('Return rep')) return { icon: Undo, color: COLORS.sage };
  if (signal.startsWith('Clean rep')) return { icon: CircleCheck, color: COLORS.sage };
  if (signal.startsWith('Failed urge rep') || signal.startsWith('Failure signal')) return { icon: CircleAlert, color: COLORS.ember };
  if (signal.startsWith('Pattern data improved')) return { icon: Tag, color: COLORS.inkSoft };
  return { icon: Eye, color: COLORS.inkSoft };
}

// Day headings for the Day view. Pure local-calendar formatting; never serializes through UTC.
function formatRepsDayHeading(dayKey: string, todayDayKey: string): string {
  const date = dayKeyToLocalNoonDate(dayKey);
  if (dayKey === todayDayKey) return `Today, ${format(date, 'MMMM d')}`;
  if (dayKey === addCalendarDays(todayDayKey, -1)) return `Yesterday, ${format(date, 'MMMM d')}`;
  return format(date, 'EEEE, MMMM d');
}

export function LogView({
  userState,
  onDeleteSession,
  onUpdateSession,
  dayKey,

  onUpgrade,
  onRestorePurchases,
  hasPremiumEntitlement = false,
  revenueCatPlanDetails,
  onManageCategories,
  calendarStore,
  onPlanRep,
  onEditPlan,
  onRemovePlan,
  onStartPlan,
  startRepBlock,
  onSignIn,
  onSaveScheduledRep,
}: {
  userState: UserState;
  onDeleteSession: (id: string) => void;
  onUpdateSession: (session: SessionData) => void;
  /** Shared local-day key from AppRoot; changes at midnight and on foreground. */
  dayKey?: string;

  onUpgrade?: (plan: PaywallPlan) => Promise<RevenueCatResult | void>;
  onRestorePurchases?: () => Promise<RevenueCatResult>;
  hasPremiumEntitlement?: boolean;
  revenueCatPlanDetails?: RevenueCatPlanDetails | null;
  onManageCategories?: () => void;
  calendarStore: CalendarSelectionStore;
  onPlanRep: (dayKey: string) => void;
  onEditPlan: (rep: PlannedRep) => void;
  onRemovePlan: (rep: PlannedRep) => void;
  onStartPlan: (entry: PlanCalendarEntry) => { started: boolean; block: StartRepBlock | null };
  startRepBlock: StartRepBlock | null;
  onSignIn: () => void;
  onSaveScheduledRep: (rep: ScheduledRep) => void;
}) {
  const calendarState = useSyncExternalStore(calendarStore.subscribe, calendarStore.getSnapshot, calendarStore.getSnapshot);
  const onCalendarStateChange = calendarStore.set;
  const [calendarTiming] = useState(() => createPendingInteraction<RepsCalendarState>(interactionTiming));
  useLayoutEffect(() => {
    const unsubscribe = calendarStore.subscribe(() => calendarTiming.observe(calendarStore.getSnapshot()));
    return () => { unsubscribe(); calendarTiming.cancel(); };
  }, [calendarStore, calendarTiming]);
  useLayoutEffect(() => { calendarTiming.commit(calendarState); }, [calendarState, calendarTiming]);
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.5;
  const [selected, setSelected] = useState<SessionData | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editGoal, setEditGoal] = useState('');
  const [editActualHours, setEditActualHours] = useState('');
  const [editActualMinutes, setEditActualMinutes] = useState('');
  const [editTargetHours, setEditTargetHours] = useState('');
  const [editTargetMinutes, setEditTargetMinutes] = useState('');
  const [editOutcome, setEditOutcome] = useState<RepOutcome>('completed');
  const [filter, setFilter] = useState<LogFilter>('all');
  const [outcomeFilter, setOutcomeFilter] = useState<LogOutcomeFilter>('any');
  const [durationFilter, setDurationFilter] = useState<LogDurationFilter>('any');
  const [effortFilter, setEffortFilter] = useState<LogEffortFilter>('any');
  const [tagFilter, setTagFilter] = useState<ReflectionTag[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showPlanned, setShowPlanned] = useState(true);
  const [monthOpen, setMonthOpen] = useState(false);
  const [monthAnchorDayKey, setMonthAnchorDayKey] = useState(calendarState.selectedDayKey);
  const monthFollowsToday = useRef(false);
  const [actionEntry, setActionEntry] = useState<PlanCalendarEntry | null>(null);
  const [startFailure, setStartFailure] = useState<{ entry: PlanCalendarEntry; block: StartRepBlock } | null>(null);
  const startPlan = (entry: PlanCalendarEntry) => {
    const result = onStartPlan(entry);
    setStartFailure(result.block ? { entry, block: result.block } : null);
  };
  const [seriesEditing, setSeriesEditing] = useState<ScheduledRep | null>(null);
  const categories = useMemo(() => ensureRepCategories(userState), [userState]);
  const premium = isPremiumUser(userState.preferences, hasPremiumEntitlement);
  const categoryMatcher = useMemo(
    () => (session: SessionData, filter: string | null) => matchesCategoryFilter(session, categories, filter),
    [categories],
  );
  const toggleTag = (tag: ReflectionTag) =>
    setTagFilter(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]);

  // Built-in suggestions plus any tags the user has typed in from
  // RateSessionScreen (TEM-249), deduped case-insensitively.
  const tagOptions = useMemo(() => {
    const custom = (userState.preferences?.customReflectionTags || []).filter(
      t => !REFLECTION_TAGS.some(builtIn => builtIn.toLowerCase() === t.toLowerCase()),
    );
    return [...REFLECTION_TAGS, ...custom];
  }, [userState.preferences?.customReflectionTags]);

  const activeFilterCount = useMemo(() =>
    [filter !== 'all', outcomeFilter !== 'any', durationFilter !== 'any', effortFilter !== 'any', tagFilter.length > 0, Boolean(categoryFilter)]
      .filter(Boolean).length,
    [filter, outcomeFilter, durationFilter, effortFilter, tagFilter, categoryFilter],
  );
  const activeFilterSummary = useMemo(() => [
    filter !== 'all' ? LOG_FILTER_LABELS[filter] : null,
    outcomeFilter !== 'any' ? LOG_OUTCOME_FILTER_LABELS[outcomeFilter] : null,
    durationFilter !== 'any' ? formatDurationFilterLabel(durationFilter) : null,
    effortFilter !== 'any' ? LOG_EFFORT_FILTER_LABELS[effortFilter] : null,
    ...tagFilter,
    categoryFilter,
  ].filter((value): value is string => Boolean(value)).join(' · '), [
    filter,
    outcomeFilter,
    durationFilter,
    effortFilter,
    tagFilter,
    categoryFilter,
  ]);

  const allLoggable = useMemo(() => getLoggableSessions(userState.sessions), [userState.sessions]);
  const clearFilters = () => {
    setFilter('all');
    setOutcomeFilter('any');
    setDurationFilter('any');
    setEffortFilter('any');
    setTagFilter([]);
    setCategoryFilter(null);
  };

  // Anchor the Reps calendar to the shared local-day key rather than a mount-only timestamp, so Today and the
  // Monday-Sunday strip roll over with the rest of the app at midnight. Local noon of that day keeps the anchor
  // inside the intended day even across a DST shift.
  const now = useMemo(
    () => (dayKey ? timeFromDayKey(dayKey) : Date.now()),
    [dayKey],
  );
  const todayDayKey = getLocalDayKey(new Date(now));
  // A pinned analytics day is not "now": recurring projections must still be
  // bounded by the real current day, or a legacy series would claim the past
  // date the user happened to open.
  const currentDayKey = getLocalDayKey();
  useLayoutEffect(() => {
    const followsToday = monthFollowsToday.current;
    setMonthAnchorDayKey(previous => resolveMonthSheetAnchor(previous, todayDayKey, followsToday));
  }, [todayDayKey]);
  const selectedDayKey = calendarState.selectedDayKey;
  const scope = calendarState.scope;
  const plannedReps = useMemo(() => userState.plannedReps ?? [], [userState.plannedReps]);
  const scheduledReps = useMemo(() => userState.preferences?.scheduledReps ?? [], [userState.preferences?.scheduledReps]);
  const weekDayKeys = useMemo(() => getWeekDayKeys(selectedDayKey), [selectedDayKey]);
  const filterState = useMemo(
    () => ({ type: filter, outcome: outcomeFilter, duration: durationFilter, effort: effortFilter, tags: tagFilter, category: categoryFilter }),
    [filter, outcomeFilter, durationFilter, effortFilter, tagFilter, categoryFilter],
  );
  // Completed history follows every history filter; planned reps follow only Show planned reps.
  const sections = useMemo(
    () => buildRepCalendarSections({ state: userState, selectedDayKey, scope, filters: filterState, showPlanned, todayDayKey: currentDayKey, categoryMatcher }),
    [userState, selectedDayKey, scope, filterState, showPlanned, currentDayKey, categoryMatcher],
  );
  const markersFor = useCallback(
    (fromDayKey: string, throughDayKey: string) => getRepCalendarMarkers(
      userState.sessions,
      showPlanned ? plannedReps : [],
      showPlanned ? scheduledReps : [],
      fromDayKey,
      throughDayKey,
      currentDayKey,
    ),
    [userState.sessions, plannedReps, scheduledReps, showPlanned, currentDayKey],
  );
  const weekMarkers = useMemo(() => markersFor(weekDayKeys[0], weekDayKeys[6]), [markersFor, weekDayKeys]);
  const weekRangeLabel = `${format(dayKeyToLocalNoonDate(weekDayKeys[0]), 'MMMM d')} - ${format(dayKeyToLocalNoonDate(weekDayKeys[6]), 'MMMM d')}`;
  const hasAnyPlan = plannedReps.some(rep => rep.deletedAt === undefined) || scheduledReps.some(rep => rep.enabled);
  const hasActiveFilters = activeFilterCount > 0;


  const setCalendar = (next: Partial<RepsCalendarState>) => onCalendarStateChange({ ...calendarStore.getSnapshot(), ...next });
  const selectCalendarDay = (day: string, scope?: RepsCalendarState['scope']) => {
    const current = calendarStore.getSnapshot();
    const next = { ...current, selectedDayKey: day, scope: scope ?? current.scope };
    if (current.selectedDayKey === next.selectedDayKey && current.scope === next.scope) {
      calendarTiming.cancel();
      return;
    }
    calendarTiming.start('calendar-day', next);
    onCalendarStateChange(next);
  };
  const shiftWeek = (days: number) => setCalendar({ selectedDayKey: addCalendarDays(calendarStore.getSnapshot().selectedDayKey, days) });
  const openMonth = () => {
    monthFollowsToday.current = selectedDayKey === todayDayKey;
    setMonthAnchorDayKey(selectedDayKey);
    setMonthOpen(true);
  };



  useEffect(() => {
    if (!selected) return;
    const fresh = userState.sessions.find(session => session.id === selected.id);
    if (fresh) setSelected(fresh);
    else setSelected(null);
  }, [userState.sessions, userState.repCategories, selected?.id]);

  if (selected) {
    const startEdit = () => {
      setEditGoal(selected.goal);
      const actual = splitRepMinutes(selected.durationSeconds / 60);
      const target = splitRepMinutes(selected.targetDurationMinutes || 0);
      setEditActualHours(actual.hours);
      setEditActualMinutes(actual.minutes);
      setEditTargetHours(target.hours);
      setEditTargetMinutes(target.minutes);
      setEditOutcome(selected.outcome || (getRepStatus(selected) === 'returned' ? 'returned' : getRepStatus(selected) === 'failed' ? 'failed' : 'completed'));
      setIsEditing(true);
    };
    const cancelEdit = () => {
      setIsEditing(false);
      setEditGoal('');
      setEditActualHours('');
      setEditActualMinutes('');
      setEditTargetHours('');
      setEditTargetMinutes('');
    };
    const saveEdit = () => {
      const updated = applyRepEdits(selected, {
        goal: editGoal,
        actualHours: editActualHours,
        actualMinutes: editActualMinutes,
        targetHours: editTargetHours,
        targetMinutes: editTargetMinutes,
        outcome: editOutcome,
      });
      onUpdateSession(updated);
      track('log_entry_edited');
      setSelected(updated);
      cancelEdit();
    };

    const activeCategoryNames = new Set(categories.map(category => category.name));
    const selectedCategoryName =
      selected.category && activeCategoryNames.has(selected.category) ? selected.category : null;
    const canCategorize = selected.mode !== 'Recovery' && !selected.isEmergencyUrge;
    const returnedUrgeCount = selected.pauses?.filter(p => p.type === 'urge' && typeof p.returnedToFocusAtElapsedSeconds === 'number').length || 0;
    const progressSignals = getSessionProgressSignals(selected);
    const hasReadingContent = Boolean(
      selected.isManual ||
      selected.earlyEndReason ||
      progressSignals.length > 0 ||
      selected.reflectionTags?.length ||
      selected.reflectionNote,
    );
    // Edit cannot add an urge or route, so Clean eligibility is fixed here. A rep already
    // saved as Clean (legacy) stays Clean.
    const cleanEditable = getRepStatus(selected) === 'completed'
      || canSaveAsClean(getUrgeCount(selected), getActualEscapeRoutes(selected).length);

    const handleCategoryChange = (name: string | null) => {
      if ((selected.category ?? null) === name) return;
      const updated = { ...selected };
      if (name) updated.category = name;
      else delete updated.category;
      onUpdateSession(updated);
      track('log_entry_edited');
      setSelected(updated);
    };

    return (
    <>
      <Screen>
        <View className="mb-6 flex-row items-center gap-3">
          <IconButton icon={ChevronLeft} label="Back" onPress={() => setSelected(null)} />
          <Text className="text-2xl font-semibold text-ink">Rep detail</Text>
        </View>

        <Card className="mb-5 items-center rounded-2xl border-rule bg-paper-lift py-8">
          <Text maxFontSizeMultiplier={1.3} className={`mb-3 rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-widest ${getStatusPillClass(selected)}`}>
            {getDetailStatusLabel(selected)}
          </Text>
          <Text className="text-center text-2xl font-semibold text-ink">{selected.goal || 'Focus rep'}</Text>
          <AppText className="mt-3 text-xs text-ink-faint">
            {formatDistanceToNow(selected.startTime, { addSuffix: true })} / {format(selected.startTime, 'h:mm a')}
          </AppText>
          <View className="mt-3 rounded-full border border-rule bg-paper px-2.5 py-0.5">
            <Text maxFontSizeMultiplier={1.3} className="text-xs font-medium text-ink-mute">{getModeLabel(selected.mode)}</Text>
          </View>
          <View className="mt-5 flex-row flex-wrap justify-center gap-2">
            <Button variant="secondary" onPress={startEdit}>Edit</Button>
            <Button
              variant="danger"
              onPress={() => {
                Alert.alert('Delete this rep?', 'This cannot be undone.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => { onDeleteSession(selected.id); setSelected(null); } },
                ]);
              }}
            >
              Delete
            </Button>
          </View>
        </Card>

        {isEditing && (
          <Card className="mb-5">
            <StatLabel>Edit rep</StatLabel>
            <Text className="mb-2 text-sm font-semibold text-ink">What were you doing?</Text>
            <TextField value={editGoal} onChangeText={setEditGoal} placeholder="Focus rep" accessibilityLabel="Rep goal" multiline />

            <View className="mt-5">
              <Text className="mb-2 text-sm font-semibold text-ink">Actual time</Text>
              <View className="flex-row gap-3">
                <View className="flex-1">
                  <Text className="mb-1 text-xs text-ink-faint">Hours</Text>
                  <TextField value={editActualHours} onChangeText={setEditActualHours} keyboardType="numeric" accessibilityLabel="Actual time hours" />
                </View>
                <View className="flex-1">
                  <Text className="mb-1 text-xs text-ink-faint">Minutes</Text>
                  <TextField value={editActualMinutes} onChangeText={setEditActualMinutes} keyboardType="numeric" accessibilityLabel="Actual time minutes" />
                </View>
              </View>
            </View>

            {selected.mode !== 'Recovery' && (
              <View className="mt-5">
                <Text className="mb-2 text-sm font-semibold text-ink">Status</Text>
                <View className="flex-row gap-2">
                  {(['completed', 'returned', 'failed'] as RepOutcome[]).map(outcome => {
                    const active = editOutcome === outcome;
                    const blocked = outcome === 'completed' && !cleanEditable;
                    const labels: Record<RepOutcome, string> = { completed: 'Clean', returned: 'Returned', failed: 'Escaped' };
                    const activeClass: Record<RepOutcome, string> = {
                      completed: 'border-sage bg-sage/10 text-sage-deep',
                      returned: 'border-clay bg-clay/10 text-clay-deep',
                      failed: 'border-ember bg-ember/15 text-ember',
                    };
                    return (
                      <MotionPressable
                        key={outcome}
                        onPress={() => setEditOutcome(outcome)}
                        disabled={blocked}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active, disabled: blocked }}
                        className={`flex-1 items-center rounded-xl border py-3 ${active ? activeClass[outcome] : 'border-rule bg-paper-lift'}`}
                      >
                        <Text maxFontSizeMultiplier={1.3} className={`text-sm font-semibold ${active ? '' : 'text-ink-faint'}`}>{labels[outcome]}</Text>
                      </MotionPressable>
                    );
                  })}
                </View>
                {!cleanEditable && (
                  <Text className="mt-2 text-xs text-ink-faint">Clean needs no urges or escape routes.</Text>
                )}
              </View>
            )}

            <View className="mt-5">
              <Text className="mb-1 text-sm font-semibold text-ink">Target time</Text>
              <Text className="mb-2 text-xs text-ink-faint">Set both to 0 to remove the target.</Text>
              <View className="flex-row gap-3">
                <View className="flex-1">
                  <Text className="mb-1 text-xs text-ink-faint">Hours</Text>
                  <TextField value={editTargetHours} onChangeText={setEditTargetHours} keyboardType="numeric" accessibilityLabel="Target time hours" />
                </View>
                <View className="flex-1">
                  <Text className="mb-1 text-xs text-ink-faint">Minutes</Text>
                  <TextField value={editTargetMinutes} onChangeText={setEditTargetMinutes} keyboardType="numeric" accessibilityLabel="Target time minutes" />
                </View>
              </View>
            </View>

            <View className={`mt-3 gap-3 ${stacked ? '' : 'flex-row'}`}>
              <Button variant="teal" onPress={saveEdit} className={stacked ? '' : 'flex-1'}>Save changes</Button>
              <Button variant="secondary" onPress={cancelEdit} className={stacked ? '' : 'flex-1'}>Cancel</Button>
            </View>
          </Card>
        )}

        <View className="mb-5 flex-row flex-wrap gap-4">
          <MetricCard icon={Clock} label="Actual Time" value={formatDuration(selected.durationSeconds)} />
          <MetricCard icon={Target} label="Target" value={selected.targetDurationMinutes ? formatDuration(selected.targetDurationMinutes * 60) : 'No target'} />
          <MetricCard
            icon={Waves}
            label="Urges"
            value={String(getUrgeCount(selected))}
            accent={getUrgeCount(selected) > 0 ? 'text-ember' : undefined}
            caption={returnedUrgeCount > 0 ? `${returnedUrgeCount} returned` : undefined}
          />
        </View>

        <Card className="mb-5 rounded-2xl border-rule bg-paper-lift">
          <StatLabel className="mb-4">Timeline</StatLabel>
          <RepTimeline session={selected} />
        </Card>

        {canCategorize && (
          <Card className="mb-5 rounded-2xl border-rule bg-paper-lift">
            <CategoryPickerSection
              categories={categories}
              selectedName={selectedCategoryName}
              onSelect={handleCategoryChange}
              preferences={userState.preferences}
              hasPremiumEntitlement={hasPremiumEntitlement}
              onManage={() => onManageCategories?.()}
              onLockedPress={() => setPaywallOpen(true)}
              detailLayout
            />
            {selected.category && !selectedCategoryName && (
              <AppText className="mt-1 text-xs text-ink-faint">
                Previously tagged as “{selected.category}”. That category was removed. Pick a new one or leave untagged.
              </AppText>
            )}
          </Card>
        )}

        {hasReadingContent && (
        <Card className="rounded-2xl border-rule bg-paper-lift">
          <StatLabel className="mb-4">Reading</StatLabel>

          <View className="gap-3">
            {selected.isManual && (
              <View className="flex-row flex-wrap items-center justify-between gap-x-3">
                <Text className="text-xs text-ink-faint">Source</Text>
                <Text className="text-xs text-ink-mute">Manual log</Text>
              </View>
            )}
            {selected.earlyEndReason && (
              <View className="flex-row flex-wrap items-center justify-between gap-x-3">
                <Text className="text-xs text-ink-faint">Stopped because</Text>
                <Text className="shrink text-xs text-ink-mute">{selected.earlyEndReason}</Text>
              </View>
            )}
            {progressSignals.map((signal, index) => {
              const { icon: SignalIcon, color } = getSignalMeta(signal);
              return (
                <View key={index} className="flex-row items-start gap-2">
                  <SignalIcon size={15} color={color} style={{ marginTop: 1 }} />
                  <Text className="flex-1 text-sm leading-5 text-ink-mute">{signal}</Text>
                </View>
              );
            })}
          </View>

          {!!selected.reflectionTags?.length && (
            <View className="mt-4">
              <Text className="mb-2 text-xs font-bold uppercase tracking-widest text-ink-faint">Conditions</Text>
              <View className="flex-row flex-wrap gap-1.5">
                {selected.reflectionTags.map(tag => (
                  <View key={tag} className="rounded-full border border-rule bg-paper px-2.5 py-1">
                    <Text className="text-xs text-ink-mute">{tag}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {!!selected.reflectionNote && (
            <View className="mt-4 border-t border-rule pt-3">
              <Text className="text-sm leading-5 text-ink-mute">{selected.reflectionNote}</Text>
            </View>
          )}
        </Card>
        )}

        {selected.parkedThoughts && selected.parkedThoughts.length > 0 && (
          <Card className="mt-5 rounded-2xl border-rule bg-paper-lift">
            <View className="mb-3 flex-row items-center gap-1.5">
              <BookmarkPlus size={13} color={COLORS.inkSoft} />
              <StatLabel className="mb-0">Parked thoughts · {selected.parkedThoughts.length}</StatLabel>
            </View>
            {selected.parkedThoughts.map((pt, idx) => {
              const timeLabel = formatDuration(pt.capturedAtSeconds);
              const last = idx === selected.parkedThoughts!.length - 1;
              return (
                <View key={idx} className={`py-2 ${last ? '' : 'border-b border-rule'}`}>
                  <Text className="text-sm leading-5 text-ink">{pt.text}</Text>
                  <Text className="mt-0.5 text-xs text-ink-faint">at {timeLabel}</Text>
                </View>
              );
            })}
          </Card>
        )}
      </Screen>
      <UpgradePaywallSheet
        surface="log"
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

  const renderSection = (section: RepCalendarSection, compact: boolean) => {
    const planned = showPlanned ? section.plannedEntries : [];
    const showPlannedGroup = showPlanned && (!compact || planned.length > 0);
    const showCompletedGroup = !compact || section.completedSessions.length > 0;
    return (
      <React.Fragment key={section.dayKey}>
        {compact ? (
          <Text className="mb-2 mt-3 text-base text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD }}>
            {format(dayKeyToLocalNoonDate(section.dayKey), 'EEE, MMMM d')}
          </Text>
        ) : null}
        {showPlannedGroup ? (
          <>
            <RepSectionHeading label="Planned" compact={compact} />
            {planned.length === 0 ? <RepsSectionNote>Nothing planned for this day.</RepsSectionNote> : null}
            {planned.map(entry => (
              <React.Fragment key={`${entry.kind}-${entry.planReference.sourceId}-${entry.dayKey}`}>
              <PlanRow
                entry={entry}
                todayDayKey={todayDayKey}
                categories={categories}
                compact={compact}
                onStart={() => startPlan(entry)}
                onOpenActions={() => setActionEntry(entry)}
              />
              {startFailure && startFailure.entry.kind === entry.kind && startFailure.entry.planReference.sourceId === entry.planReference.sourceId && startFailure.entry.dayKey === entry.dayKey ? (
                <View accessibilityLiveRegion="polite" className="mb-4 flex-row items-center gap-3">
                  <Text className="flex-1 text-sm leading-5 text-ink-mute">{START_BLOCK_COPY[startFailure.block]}</Text>
                  {startFailure.block === 'signInRequired' ? (
                    <Pressable onPress={onSignIn} accessibilityRole="button" accessibilityLabel="Sign in" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
                      <Text className="text-sm font-bold text-ember">Sign in</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              </React.Fragment>
            ))}
          </>
        ) : null}
        {showCompletedGroup ? (
          <>
            <RepSectionHeading label="Completed" compact={compact} />
            {section.completedSessions.length === 0 && !compact && (allLoggable.length > 0 || hasAnyPlan || hasActiveFilters) ? (
              hasActiveFilters
                ? <RepsSectionNote action={{ label: 'Clear filters', onPress: clearFilters }}>No completed reps match these filters.</RepsSectionNote>
                : <RepsSectionNote>No completed reps on this day.</RepsSectionNote>
            ) : null}
            {section.completedSessions.map(session => (
              <CompletedRow key={session.id} session={session} categories={categories} compact={compact} onOpen={() => setSelected(session)} />
            ))}
          </>
        ) : null}
      </React.Fragment>
    );
  };
  const weekSections = sections.filter(section => (showPlanned && section.plannedEntries.length > 0) || section.completedSessions.length > 0);

  return (
  <>
    <Screen
      contentPaddingHorizontal={20}
      footer={(
        <View className="border-t border-rule bg-paper px-5 pt-1" style={{ paddingBottom: Math.max(4, nativeTabBarOverlayHeight() || insets.bottom) }}>
          <PlanRepButton onPress={() => onPlanRep(selectedDayKey)} />
        </View>
      )}
    >
      <View className="mb-4 flex-row items-center justify-between">
        <Text className="flex-1 pr-2 text-ink" numberOfLines={stacked ? undefined : 1} adjustsFontSizeToFit={!stacked} minimumFontScale={0.88} style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body24 }}>Your reps</Text>
        <View className="shrink-0 flex-row items-center gap-1">
          <RepsCalendarButton onPress={openMonth} />
          <RepsFilterButton activeCount={activeFilterCount} expanded={filtersOpen} onPress={() => setFiltersOpen(true)} />
        </View>
      </View>

      <RepsWeekStrip
        weekDayKeys={weekDayKeys}
        selectedDayKey={selectedDayKey}
        todayDayKey={todayDayKey}
        markers={weekMarkers}
        rangeLabel={weekRangeLabel}
        onSelect={next => selectCalendarDay(next)}
        onPreviousWeek={() => shiftWeek(-7)}
        onNextWeek={() => shiftWeek(7)}
        onToday={() => selectCalendarDay(todayDayKey)}
      />
      <RepsScopeToggle scope={scope} onChange={next => setCalendar({ scope: next })} />
      <ShowPlannedToggle value={showPlanned} onChange={setShowPlanned} />
      {startRepBlock ? (
        <View className="mb-4 flex-row items-center gap-3">
          <Text className="flex-1 text-sm leading-5 text-ink-mute">{START_BLOCK_COPY[startRepBlock]}</Text>
          {startRepBlock === 'signInRequired' ? (
            <Pressable onPress={onSignIn} accessibilityRole="button" accessibilityLabel="Sign in" testID="reps-start-sign-in" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text className="text-sm font-bold text-ember">Sign in</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {scope === 'day' ? (
        <>
          <Text className="mb-2 text-2xl text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD }}>
            {formatRepsDayHeading(selectedDayKey, todayDayKey)}
          </Text>
          {sections.map(section => renderSection(section, false))}
        </>
      ) : weekSections.length > 0 ? (
        weekSections.map(section => renderSection(section, true))
      ) : allLoggable.length > 0 || hasAnyPlan || hasActiveFilters ? (
        <RepsSectionNote>No reps this week. Plan one, or move to another week.</RepsSectionNote>
      ) : null}

      {allLoggable.length === 0 && !hasAnyPlan ? <RepLogEmptyState /> : null}
    </Screen>
    <RepsMonthSheet
      visible={monthOpen}
      anchorDayKey={monthAnchorDayKey}
      selectedDayKey={selectedDayKey}
      todayDayKey={todayDayKey}
      markersFor={markersFor}
      onAnchorChange={change => {
        monthFollowsToday.current = false;
        setMonthAnchorDayKey(change);
      }}
      onToday={() => {
        monthFollowsToday.current = true;
        selectCalendarDay(todayDayKey);
        setMonthAnchorDayKey(todayDayKey);
      }}
      onSelectDay={dayKey => {
        selectCalendarDay(dayKey, 'day');
      }}
      onClose={() => setMonthOpen(false)}
    />
    <PlanActionSheet
      entry={actionEntry}
      todayDayKey={todayDayKey}
      onClose={() => setActionEntry(null)}
      onStart={() => {
        const entry = actionEntry;
        setActionEntry(null);
        if (entry) startPlan(entry);
      }}
      onReschedule={() => {
        const entry = actionEntry;
        setActionEntry(null);
        if (entry?.plannedRep) onEditPlan(entry.plannedRep);
      }}
      onRemove={() => {
        const entry = actionEntry;
        setActionEntry(null);
        if (entry?.plannedRep) onRemovePlan(entry.plannedRep);
      }}
      onEditSeries={() => {
        const entry = actionEntry;
        setActionEntry(null);
        if (entry?.scheduledRep) setSeriesEditing(entry.scheduledRep);
      }}
    />
    {seriesEditing ? (
      <ScheduledRepEditModal
        rep={seriesEditing}
        onSave={rep => {
          onSaveScheduledRep(rep);
          setSeriesEditing(null);
        }}
        onClose={() => setSeriesEditing(null)}
      />
    ) : null}
    <FilterSheet
      visible={filtersOpen}
      activeCount={activeFilterCount}
      activeSummary={activeFilterSummary}
      onClose={() => setFiltersOpen(false)}
      onClear={clearFilters}
      filter={filter}
      onFilterChange={setFilter}
      outcomeFilter={outcomeFilter}
      onOutcomeChange={setOutcomeFilter}
      durationFilter={durationFilter}
      onDurationChange={setDurationFilter}
      effortFilter={effortFilter}
      onEffortChange={setEffortFilter}
      tagFilter={tagFilter}
      onTagChange={toggleTag}
      tagOptions={tagOptions}
      categoryFilter={categoryFilter}
      onCategoryChange={setCategoryFilter}
      categories={categories}
      premium={premium}
      onLockedCategoryPress={() => setPaywallOpen(true)}
    />
    <UpgradePaywallSheet
      surface="log"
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

function FilterSheet({
  visible,
  activeCount,
  activeSummary,
  onClose,
  onClear,
  filter,
  onFilterChange,
  outcomeFilter,
  onOutcomeChange,
  durationFilter,
  onDurationChange,
  effortFilter,
  onEffortChange,
  tagFilter,
  onTagChange,
  tagOptions,
  categoryFilter,
  onCategoryChange,
  categories,
  premium,
  onLockedCategoryPress,
}: {
  visible: boolean;
  activeCount: number;
  activeSummary: string;
  onClose: () => void;
  onClear: () => void;
  filter: LogFilter;
  onFilterChange: (filter: LogFilter) => void;
  outcomeFilter: LogOutcomeFilter;
  onOutcomeChange: (filter: LogOutcomeFilter) => void;
  durationFilter: LogDurationFilter;
  onDurationChange: (filter: LogDurationFilter) => void;
  effortFilter: LogEffortFilter;
  onEffortChange: (filter: LogEffortFilter) => void;
  tagFilter: ReflectionTag[];
  onTagChange: (tag: ReflectionTag) => void;
  tagOptions: ReflectionTag[];
  categoryFilter: string | null;
  onCategoryChange: (value: string | null) => void;
  categories: RepCategory[];
  premium: boolean;
  onLockedCategoryPress: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const largeText = fontScale > 1.2;
  return (
    <DraggableSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Close filters"
      presentInModal
      backdropColor="rgba(30, 23, 20, 0.25)"
      containerStyle={styles.sheetRoot}
      sheetStyle={{ ...styles.sheetPanel, ...(largeText ? { height: '88%', maxHeight: '88%' } : {}), paddingBottom: Math.max(12, insets.bottom) }}
      grip={(
          <View className="mb-2 flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1">
              {!largeText && <>
              <Text className="text-2xl text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD }}>Filter history</Text>
              <Text className="mt-0.5 text-xs text-ink-mute">Applies to completed history.</Text>
              </>}
            </View>
            <View className="shrink-0 flex-row items-center gap-1">
              <MotionPressable
                onPress={onClear}
                accessibilityRole="button"
                accessibilityLabel="Clear filters"
                hitSlop={{ top: 4, bottom: 4 }}
                className="min-h-10 justify-center px-2"
              >
                <Text className="text-sm font-semibold text-sage-deep">Clear</Text>
              </MotionPressable>
              <MotionPressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close filters"
                hitSlop={2}
                className="h-10 w-10 items-center justify-center rounded-full border border-rule bg-paper-lift"
              >
                <X size={18} color={COLORS.ink} />
              </MotionPressable>
            </View>
          </View>

      )}
    >
          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {largeText && (
              <View className="mb-2">
                <Text className="text-2xl text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD }}>Filter history</Text>
                <Text className="mt-0.5 text-xs text-ink-mute">Applies to completed history.</Text>
              </View>
            )}
            <LogFilterBar value={filter} onChange={onFilterChange} />
            <LogOutcomeFilterBar value={outcomeFilter} onChange={onOutcomeChange} />
            <LogDurationFilterSlider value={durationFilter} onChange={onDurationChange} />
            <LogEffortFilterBar value={effortFilter} onChange={onEffortChange} />
            <LogTagFilterBar value={tagFilter} onChange={onTagChange} tags={tagOptions} />
            <LogCategoryFilterBar
              value={categoryFilter}
              onChange={onCategoryChange}
              categories={categories}
              premium={premium}
              onLockedPress={onLockedCategoryPress}
            />
            {activeCount > 0 && <Text className="mt-2 text-xs text-ink-mute">{activeSummary}</Text>}
          </ScrollView>

          <View className="mt-2">
            <View className="mb-2 min-h-8 flex-row flex-wrap items-center justify-between gap-x-2 rounded-xl bg-rule/35 px-3 py-1">
              <Text className="text-xs font-semibold text-ink">{activeCount} active {activeCount === 1 ? 'filter' : 'filters'}</Text>
            </View>
            <Button variant="primary" onPress={onClose}>Show results</Button>
          </View>
    </DraggableSheet>
  );
}

const styles = StyleSheet.create({
  sheetRoot: {
    ...(Platform.OS === 'web' ? {
      alignSelf: 'center',
      maxWidth: '100%',
      overflow: 'hidden',
      width: 390,
    } : null),
  },
  // 70% (the board's sheet is 66-68%): the seven reflection tags need four chip rows beside the inline label, and
  // Category has to stay in view without scrolling. The baseline stacked that label and fit at 68%.
  sheetPanel: {
    height: '70%',
    maxHeight: '82%',
    backgroundColor: COLORS.paper,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: COLORS.rule,
    paddingHorizontal: 20,
    shadowOpacity: 0,
    elevation: 0,
  },
  sheetScroll: {
    flex: 1,
  },
  sheetContent: {
    paddingBottom: 4,
  },
  durationTickLabel: {
    position: 'absolute',
    top: 0,
    width: 64,
  },
  durationTickLabelStart: {
    left: 0,
    textAlign: 'left',
  },
  durationTickLabelEnd: {
    right: 0,
    textAlign: 'right',
  },
});

function LogFilterBar({ value, onChange }: { value: LogFilter; onChange: (filter: LogFilter) => void }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.2;
  return (
    <View className={`gap-2 border-b border-rule py-1.5 ${stacked ? '' : 'flex-row items-start'}`} accessibilityRole="tablist">
      <Text className={`text-[15px] text-ink ${stacked ? '' : 'w-[88px] shrink-0 pt-1.5'}`} style={{ fontFamily: DISPLAY_FONT_BOLD }}>Type</Text>
      <View className={stacked ? 'flex-row flex-wrap gap-1' : 'flex-1 flex-row gap-1'}>
        {LOG_FILTERS.map(filter => {
          const active = value === filter;
          return (
            <MotionPressable
              key={filter}
              onPress={() => onChange(filter)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={LOG_FILTER_LABELS[filter]}
              hitSlop={{ top: 6, bottom: 6 }}
              className={`min-h-8 items-center justify-center rounded-full border ${stacked ? 'px-2' : 'flex-1 px-1'} ${active ? 'border-ember bg-ember' : 'border-rule bg-paper-lift'}`}
            >
              <Text className={`text-xs font-bold ${active ? 'text-paper' : 'text-ink-mute'}`}>
                {LOG_FILTER_LABELS[filter]}
              </Text>
            </MotionPressable>
          );
        })}
      </View>
    </View>
  );
}

// One selected treatment for every group: solid ember with paper text. The label carries the outcome meaning.
function LogOutcomeFilterBar({ value, onChange }: { value: LogOutcomeFilter; onChange: (f: LogOutcomeFilter) => void }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.2;
  return (
    <View className={`gap-2 border-b border-rule py-1.5 ${stacked ? '' : 'flex-row items-start'}`} accessibilityRole="tablist">
      <Text className={`text-[15px] text-ink ${stacked ? '' : 'w-[88px] shrink-0 pt-1.5'}`} style={{ fontFamily: DISPLAY_FONT_BOLD }}>Outcome</Text>
      <View className={stacked ? 'flex-row flex-wrap gap-1' : 'flex-1 flex-row gap-1'}>
        {LOG_OUTCOME_FILTERS.map(f => {
          const active = value === f;
          return (
            <MotionPressable
              key={f}
              onPress={() => onChange(f)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={LOG_OUTCOME_FILTER_LABELS[f]}
              hitSlop={{ top: 6, bottom: 6 }}
              className={`min-h-8 items-center justify-center rounded-full border ${stacked ? 'px-2' : 'flex-1 px-1'} ${active ? 'border-ember bg-ember' : 'border-rule bg-paper-lift'}`}
            >
              <Text numberOfLines={stacked ? undefined : 1} adjustsFontSizeToFit={!stacked} minimumFontScale={0.75} className={`text-xs font-bold ${active ? 'text-paper' : 'text-ink-mute'}`}>
                {LOG_OUTCOME_FILTER_LABELS[f]}
              </Text>
            </MotionPressable>
          );
        })}
      </View>
    </View>
  );
}

function LogDurationFilterSlider({ value, onChange }: { value: LogDurationFilter; onChange: (filter: LogDurationFilter) => void }) {
  const sliderIndex = LOG_DURATION_FILTERS.indexOf(value);

  return (
    <View className="border-b border-rule py-1.5">
      <View className="mb-0.5 flex-row items-center justify-between">
        <Text className="text-[15px] text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD }}>Duration</Text>
        <Text className="text-sm text-ink" style={{ fontVariant: ['tabular-nums'] }}>
          {formatDurationFilterLabel(value)}
        </Text>
      </View>

      <Slider
        value={sliderIndex}
        onValueChange={(nextIndex: number) => {
          const clampedIndex = Math.max(0, Math.min(LOG_DURATION_FILTERS.length - 1, Math.round(nextIndex)));
          onChange(LOG_DURATION_FILTERS[clampedIndex]);
        }}
        minimumValue={0}
        maximumValue={LOG_DURATION_FILTERS.length - 1}
        step={1}
        thumbTintColor={COLORS.ember}
        thumbSize={20}
        minimumTrackTintColor={COLORS.ember}
        maximumTrackTintColor={COLORS.ruleSoft}
        style={{ width: '100%', height: 26 }}
        accessibilityLabel={`Rep length filter, ${formatDurationFilterLabel(value)}`}
      />

      <View className="h-4">
        {LOG_DURATION_FILTERS.map((filter, index) => (
          <Text
            key={filter}
            className={`text-[11px] font-semibold ${value === filter ? 'text-ember' : 'text-ink-mute'}`}
            style={[
              styles.durationTickLabel,
              index === 0
                ? styles.durationTickLabelStart
                : index === LOG_DURATION_FILTERS.length - 1
                  ? styles.durationTickLabelEnd
                  : {
                    left: `${(index / (LOG_DURATION_FILTERS.length - 1)) * 100}%`,
                    marginLeft: -32,
                    textAlign: 'center',
                  },
              { fontVariant: ['tabular-nums'] },
            ]}
          >
            {LOG_DURATION_FILTER_LABELS[filter]}
          </Text>
        ))}
      </View>
    </View>
  );
}






const FILTER_EMPTY_COPY: Record<LogFilter, { icon: typeof Activity; title: string; body: string }> = {
  all: { icon: Activity, title: 'Nothing here yet', body: 'Your training shows up here as you finish reps.' },
  reps: { icon: Dumbbell, title: 'No reps in this view', body: 'Focus blocks you complete land here.' },
  urges: { icon: Waves, title: 'No urges logged', body: 'Emergency urge practices you run show up here.' },
  resets: { icon: HeartPulse, title: 'No resets yet', body: 'Recovery sessions show up here.' },
};

function FilterEmptyState({ filter, durationFilter, hasActiveFilters, onClearFilters }: { filter: LogFilter; durationFilter: LogDurationFilter; hasActiveFilters: boolean; onClearFilters?: () => void }) {
  const { icon: Icon, title, body } = FILTER_EMPTY_COPY[filter];
  const activeDurationLabel = durationFilter === 'any' ? null : formatDurationFilterLabel(durationFilter);
  const durationOnlyAppliesToReps = activeDurationLabel && filter !== 'all' && filter !== 'reps';
  const activeFilterTitle = hasActiveFilters ? 'No reps match this filter.' : null;

  if (durationOnlyAppliesToReps) {
    return (
      <View className="items-center rounded-2xl border border-rule bg-paper-lift px-5 py-10">
        <View className="mb-4 h-14 w-14 items-center justify-center rounded-full border border-rule bg-paper">
          <Icon size={24} color={COLORS.inkSoft} />
        </View>
        <Text className="mb-1.5 text-center text-lg font-semibold text-ink">{activeFilterTitle ?? 'No matching sessions this week'}</Text>
        <AppText className="text-center text-sm leading-5 text-ink-mute">Rep length only applies to reps. Switch Type to Reps or All to use {activeDurationLabel}.</AppText>
        {hasActiveFilters && onClearFilters && (
          <MotionPressable onPress={onClearFilters} accessibilityRole="button" className="mt-4">
            <Text className="text-sm font-semibold text-ember">Clear filters</Text>
          </MotionPressable>
        )}
      </View>
    );
  }

  return (
    <View className="items-center rounded-2xl border border-rule bg-paper-lift px-5 py-10">
      <View className="mb-4 h-14 w-14 items-center justify-center rounded-full border border-rule bg-paper">
        <Icon size={24} color={COLORS.inkSoft} />
      </View>
      <Text className="mb-1.5 text-center text-lg font-semibold text-ink">{activeFilterTitle ?? (activeDurationLabel ? `No ${activeDurationLabel} reps` : title)}</Text>
      <AppText className="text-center text-sm leading-5 text-ink-mute">{activeDurationLabel ? 'Try another rep-length bucket to widen the view.' : body}</AppText>
      {hasActiveFilters && onClearFilters && (
        <MotionPressable onPress={onClearFilters} accessibilityRole="button" className="mt-4">
          <Text className="text-sm font-semibold text-ember">Clear filters</Text>
        </MotionPressable>
      )}
    </View>
  );
}


function LogEffortFilterBar({ value, onChange }: { value: LogEffortFilter; onChange: (f: LogEffortFilter) => void }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.2;
  return (
    <View className={`gap-2 border-b border-rule py-1.5 ${stacked ? '' : 'flex-row items-start'}`} accessibilityRole="tablist">
      <Text className={`text-[15px] text-ink ${stacked ? '' : 'w-[88px] shrink-0 pt-1.5'}`} style={{ fontFamily: DISPLAY_FONT_BOLD }}>Effort</Text>
      <View className={stacked ? 'flex-row flex-wrap gap-1' : 'flex-1 flex-row justify-between'}>
        {LOG_EFFORT_FILTERS.map(f => {
          const active = value === f;
          return (
            <MotionPressable
              key={f}
              onPress={() => onChange(f)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={LOG_EFFORT_FILTER_LABELS[f]}
              hitSlop={{ top: 6, bottom: 6 }}
              className={`min-h-8 items-center justify-center rounded-full border px-1.5 ${active ? 'border-ember bg-ember' : 'border-rule bg-paper-lift'}`}
            >
              <Text className={`text-[11px] font-bold ${active ? 'text-paper' : 'text-ink-mute'}`}>
                {LOG_EFFORT_FILTER_LABELS[f]}
              </Text>
            </MotionPressable>
          );
        })}
      </View>
    </View>
  );
}

function LogTagFilterBar({
  value,
  onChange,
  tags,
}: {
  value: ReflectionTag[];
  onChange: (tag: ReflectionTag) => void;
  // Built-in REFLECTION_TAGS plus any user-created tags (TEM-249). Defaults
  // to the built-in set alone so existing call sites keep working unchanged.
  tags?: ReflectionTag[];
}) {
  const tagList = tags ?? REFLECTION_TAGS;
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.2;
  return (
    <View className={`gap-2 border-b border-rule py-1.5 ${stacked ? '' : 'flex-row items-start'}`}>
      <Text className={`text-[15px] text-ink ${stacked ? '' : 'w-[88px] shrink-0 pt-1.5'}`} style={{ fontFamily: DISPLAY_FONT_BOLD }}>Reflection tags</Text>
      <View className={stacked ? 'flex-row flex-wrap gap-1' : 'flex-1 flex-row flex-wrap gap-1'}>
        {tagList.map(tag => {
          const active = value.includes(tag);
          return (
            <MotionPressable
              key={tag}
              onPress={() => onChange(tag)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: active }}
              accessibilityLabel={tag}
              hitSlop={{ top: 6, bottom: 6 }}
              className={`min-h-8 justify-center rounded-full border px-2 ${active ? 'border-ember bg-ember' : 'border-rule bg-paper-lift'}`}
            >
              <Text className={`text-[11px] font-semibold ${active ? 'text-paper' : 'text-ink-mute'}`}>
                {tag}
              </Text>
            </MotionPressable>
          );
        })}
      </View>
    </View>
  );
}

function LogCategoryFilterBar({
  value,
  onChange,
  categories,
  premium,
  onLockedPress,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  categories: RepCategory[];
  premium: boolean;
  onLockedPress: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.2;
  if (!premium) {
    return (
      <View className={`gap-2 py-1.5 ${stacked ? '' : 'flex-row items-center'}`}>
        <Text className={`text-[15px] text-ink ${stacked ? '' : 'w-[88px] shrink-0'}`} style={{ fontFamily: DISPLAY_FONT_BOLD }}>Category</Text>
        <MotionPressable
          onPress={onLockedPress}
          accessibilityRole="button"
          accessibilityLabel="Unlock category filter with Premium"
          className={`min-h-10 flex-row flex-wrap items-center justify-between gap-x-2 rounded-xl border border-rule bg-paper-lift px-3 py-2 ${stacked ? '' : 'flex-1'}`}
        >
          <Text className="text-sm font-semibold text-ink-mute">Filter by project</Text>
          <Text className="text-xs font-bold uppercase tracking-wide text-ember">Premium</Text>
        </MotionPressable>
      </View>
    );
  }

  return (
    <View className={`gap-2 py-1.5 ${stacked ? '' : 'flex-row items-start'}`}>
      <Text className={`text-[15px] text-ink ${stacked ? '' : 'w-[88px] shrink-0 pt-1.5'}`} style={{ fontFamily: DISPLAY_FONT_BOLD }}>Category</Text>
      <View className={stacked ? 'flex-row flex-wrap gap-1' : 'flex-1 flex-row flex-wrap gap-1.5'}>
        <CategoryFilterChip label="Any" active={!value} onPress={() => onChange(null)} />
        {categories.map(category => (
          <CategoryFilterChip
            key={category.id}
            label={category.name}
            color={category.color}
            active={value === category.name}
            onPress={() => onChange(value === category.name ? null : category.name)}
          />
        ))}
        <CategoryFilterChip
          label={UNCATEGORISED_LABEL}
          active={value === UNCATEGORISED_LABEL}
          onPress={() => onChange(value === UNCATEGORISED_LABEL ? null : UNCATEGORISED_LABEL)}
        />
      </View>
    </View>
  );
}

function CategoryFilterChip({
  label,
  color,
  active,
  onPress,
}: {
  label: string;
  color?: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      hitSlop={{ top: 4, bottom: 4 }}
      className={
        'min-h-9 flex-row items-center gap-1.5 rounded-full border px-3 py-1.5 ' +
        (active ? 'border-ember bg-ember' : 'border-rule bg-paper-lift')
      }
    >
      {color && <View className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />}
      <Text className={`text-xs font-semibold ${active ? 'text-paper' : 'text-ink-mute'}`}>{label}</Text>
    </MotionPressable>
  );
}

function RepLogEmptyState() {
  return (
    <View>
      <View className="mb-5 items-center rounded-2xl border border-ember/30 bg-ember/10 px-5 py-8">
        <View className="mb-4 h-16 w-16 items-center justify-center rounded-full border-2 border-ember/40 bg-paper">
          <Dumbbell size={28} color={COLORS.rust} />
        </View>
        <Text className="mb-2 text-center text-2xl font-semibold text-ink">No reps logged yet</Text>
        <AppText className="text-center text-sm leading-5 text-ink-mute" >
          Your training log fills in as you finish reps. Each card shows time, urges, and how you came back.
        </AppText>
      </View>

      <Text accessibilityLabel="Example rep: Focus rep, Untangle the auth flow, 25 minutes, target 25 minutes, 0 urges, Clean." className="mb-3 text-xs font-bold uppercase tracking-widest text-ink-faint">Example rep</Text>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <CompletedRow
          interactive={false}
          session={{ id: 'example', type: 'Focus', mode: 'Moderate', depth: 'Deep', startTime: new Date(2020, 0, 1, 10, 0).getTime(), endTime: new Date(2020, 0, 1, 10, 25).getTime(), durationSeconds: 1500, targetDurationMinutes: 25, goal: 'Untangle the auth flow', outcome: 'completed' }}
          categories={[]}
          onOpen={() => {}}
        />
      </View>
    </View>
  );
}
