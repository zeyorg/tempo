import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Slider from '@react-native-community/slider';
import { Activity, BookmarkPlus, Calendar, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Clock, Dumbbell, Eye, HeartPulse, SlidersHorizontal, Tag, Target, Undo, Waves, X, Zap } from 'lucide-react-native';
import { LucideIcon } from 'lucide-react-native';
import { format, formatDistanceToNow } from 'date-fns';
import { AppText, Button, Card, IconButton, Screen, StatLabel, TextField } from '../components';
import { formatDuration } from '../shared/lib/format';
import { track } from '../shared/lib/posthog';
import { getRepStatus, getUrgeCount, canSaveAsClean } from '../shared/lib/trainingMetrics';
import { getSessionProgressSignals } from '../shared/lib/achievements';
import { RepTimeline } from '../shared/components/RepTimeline';
import {
  LOG_DAY_WINDOW,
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
  dayKeyForOffset,
  dayLabelForKey,
  filterLogSessionsForDay,
  formatDurationFilterLabel,
  getHiddenShortRunCount,
  getLoggableSessions,
  groupLogSessionsByDay,
  stepDayViewNewer,
  stepDayViewOlder,
} from '../shared/lib/logFilters';
import { daysAgoForDayKey, resolveDayKeySelection, timeFromDayKey } from '../shared/lib/dateTime';
import { getEarliestSessionDayOffset } from '../shared/lib/premiumAnalytics';
import { MotionPressable } from '../shared/components/MotionPressable';
import { CategoryPickerSection } from '../shared/components/CategoryPickerSection';
import { UpgradePaywallSheet } from '../shared/components/UpgradePaywallSheet';
import { ensureRepCategories, matchesCategoryFilter, UNCATEGORISED_LABEL } from '../shared/lib/categories';
import { isPremiumUser } from '../shared/lib/premium';
import { PaywallPlan } from '../shared/constants/paywall';
import { type RevenueCatPlanDetails, type RevenueCatResult } from '../modules/revenueCat';
import { ReflectionTag, RepCategory, RepOutcome, SessionData, UserState } from '../shared/types';
import { getModeLabel, REFLECTION_TAGS } from '../shared/constants/session';
import { RepCard } from '../shared/components/RepCard';
import { LogStat, MetricCard } from './components/ScreenParts';
import { DISPLAY_FONT, TYPE_STYLES } from '../shared/lib/fonts';
import { motion, useReducedMotionPreference } from '../shared/lib/motion';
import { COLORS } from '../shared/lib/colors';
import { applyRepEdits, splitRepMinutes } from '../shared/lib/repEditor';
import { getActualEscapeRoutes } from '../shared/lib/escapeRoutes';
import { hasRateReturn } from '../shared/lib/trainingMetrics';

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
  if (status === 'completed' || status === 'recovery') return 'border-sage/40 bg-sage/10 text-sage';
  if (status === 'returned') return 'border-ember/40 bg-ember/10 text-clay';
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

export function LogView({
  userState,
  onDeleteSession,
  onUpdateSession,
  dayKey,
  initialDayKey = null,
  onUpgrade,
  onRestorePurchases,
  hasPremiumEntitlement = false,
  revenueCatPlanDetails,
  onManageCategories,
}: {
  userState: UserState;
  onDeleteSession: (id: string) => void;
  onUpdateSession: (session: SessionData) => void;
  /** Shared local-day key from AppRoot; changes at midnight and on foreground. */
  dayKey?: string;
  /** Exact local date (YYYY-MM-DD) to open on, e.g. from an Analytics bar tap. */
  initialDayKey?: string | null;
  onUpgrade?: (plan: PaywallPlan) => Promise<RevenueCatResult | void>;
  onRestorePurchases?: () => Promise<RevenueCatResult>;
  hasPremiumEntitlement?: boolean;
  revenueCatPlanDetails?: RevenueCatPlanDetails | null;
  onManageCategories?: () => void;
}) {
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
  const [dayView, setDayView] = useState<LogDayView>(0);
  // Set only when the requested date falls outside the rolling 7-day window;
  // that day is then rendered on its own instead of being clamped into range.
  const [pinnedDayKey, setPinnedDayKey] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const reduceMotion = useReducedMotionPreference();
  const repCardEntering = (index: number) =>
    FadeIn.delay(reduceMotion ? motion.duration.instant : Math.min(index, 5) * LOG_REP_CARD_STAGGER_MS)
      .duration(reduceMotion ? motion.duration.instant : motion.duration.fast);
  const categories = useMemo(() => ensureRepCategories(userState), [userState]);
  const premium = isPremiumUser(userState.preferences, hasPremiumEntitlement);
  const categoryMatcher = useMemo(
    () => (session: SessionData, filter: string | null) => matchesCategoryFilter(session, categories, filter),
    [categories],
  );
  // Anchor the 7-day window to the shared local-day key rather than a
  // mount-only timestamp, so the window and its Today/Yesterday labels roll
  // over with the rest of the app at midnight. Local noon of that day keeps the
  // anchor inside the intended day even across a DST shift.
  const now = useMemo(
    () => (dayKey ? timeFromDayKey(dayKey) : Date.now()),
    [dayKey],
  );

  useEffect(() => {
    // Cleared (e.g. the user navigated away from the tab): back to today.
    if (!initialDayKey) {
      setPinnedDayKey(null);
      setDayView(0);
      return;
    }
    const selection = resolveDayKeySelection(initialDayKey, LOG_DAY_WINDOW, now);
    if ('offset' in selection) {
      setPinnedDayKey(null);
      setDayView(selection.offset);
    } else {
      setPinnedDayKey(selection.pinnedDayKey);
    }
    // `now` is intentionally excluded: re-resolving on a midnight rollover
    // would silently slide an explicitly requested date to a new offset.
  }, [initialDayKey]);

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

  const allLoggable = useMemo(() => getLoggableSessions(userState.sessions), [userState.sessions]);
  const daySections = useMemo(
    () => groupLogSessionsByDay(userState.sessions, filter, now, outcomeFilter, durationFilter, effortFilter, tagFilter, categoryFilter, categoryMatcher),
    [userState.sessions, filter, now, outcomeFilter, durationFilter, effortFilter, tagFilter, categoryFilter, categoryMatcher],
  );
  const hiddenShortSessionCount = getHiddenShortRunCount(userState.sessions);

  const clearFilters = () => {
    setFilter('all');
    setOutcomeFilter('any');
    setDurationFilter('any');
    setEffortFilter('any');
    setTagFilter([]);
    setCategoryFilter(null);
    setPinnedDayKey(null);
    setDayView(0);
  };

  const offset = typeof dayView === 'number' ? dayView : 0;
  // A date older than the window gets its own section built on demand, so an
  // Analytics drill-down always lands on the exact date it represents -- with
  // that date's real label and its real (possibly empty) rep list.
  const pinnedSection = useMemo(
    () => pinnedDayKey
      ? {
          dayKey: pinnedDayKey,
          label: dayLabelForKey(pinnedDayKey, now),
          sessions: filterLogSessionsForDay(userState.sessions, filter, pinnedDayKey, outcomeFilter, durationFilter, effortFilter, tagFilter, categoryFilter, categoryMatcher),
        }
      : null,
    [pinnedDayKey, now, userState.sessions, filter, outcomeFilter, durationFilter, effortFilter, tagFilter, categoryFilter, categoryMatcher],
  );
  const currentSection = pinnedSection ?? (typeof dayView === 'number' ? daySections[offset] : null);
  // The earliest calendar day the user actually has a session on -- the floor
  // a pinned day can never step past when going older (F-112). Falls back to
  // 0 (today) when there are no sessions at all, which correctly disables
  // "older" rather than allowing an unbounded walk through empty days.
  const earliestSessionOffset = useMemo(
    () => getEarliestSessionDayOffset(userState.sessions, now),
    [userState.sessions, now],
  );
  const pinnedOffset = pinnedDayKey ? daysAgoForDayKey(pinnedDayKey, now) : null;
  // While pinned, the arrows step the pinned date itself; otherwise they page
  // the 7-day window exactly as before.
  const stepPinnedDay = (deltaDays: number) => {
    if (!pinnedDayKey) return false;
    const stepped = dayKeyForOffset(deltaDays, timeFromDayKey(pinnedDayKey));
    const steppedOffset = daysAgoForDayKey(stepped, now);
    if (!canStepPinnedDay(deltaDays, steppedOffset, earliestSessionOffset)) return true;
    const selection = resolveDayKeySelection(stepped, LOG_DAY_WINDOW, now);
    if ('offset' in selection) {
      setPinnedDayKey(null);
      setDayView(selection.offset);
    } else {
      setPinnedDayKey(selection.pinnedDayKey);
    }
    return true;
  };
  const goOlder = () => {
    if (stepPinnedDay(1)) return;
    // Functional updater (F-113): two chevron taps landing in the same
    // render/commit batch must each move one day, not both read the same
    // stale `offset` and silently collapse into a single day of movement.
    setDayView(stepDayViewOlder);
  };
  const goNewer = () => {
    if (stepPinnedDay(-1)) return;
    setDayView(stepDayViewNewer);
  };
  const toggleAll = () => {
    setPinnedDayKey(null);
    setDayView(dayView === 'all' ? 0 : 'all');
  };
  const nonEmptyDays = daySections.filter(section => section.sessions.length > 0);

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
      // Only a new Returned pick is checked; a stored Returned is kept on other edits.
      if (editOutcome === 'returned' && editOutcome !== selected.outcome && !hasRateReturn(updated, selected.outcome === undefined)) {
        Alert.alert('Add a real return first', 'Returned reps need an urge and a recorded return. Choose Escaped or adjust the rep details.');
        return;
      }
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
          <Text className={`mb-3 rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-widest ${getStatusPillClass(selected)}`}>
            {getDetailStatusLabel(selected)}
          </Text>
          <Text className="text-center text-2xl font-semibold text-ink">{selected.goal || 'Focus rep'}</Text>
          <AppText className="mt-3 text-xs text-ink-faint">
            {formatDistanceToNow(selected.startTime, { addSuffix: true })} / {format(selected.startTime, 'h:mm a')}
          </AppText>
          <View className="mt-3 rounded-full border border-rule bg-paper px-2.5 py-0.5">
            <Text className="text-xs font-medium text-ink-mute">{getModeLabel(selected.mode)}</Text>
          </View>
          <View className="mt-5 flex-row gap-2">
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
                      completed: 'border-sage bg-sage/10 text-sage',
                      returned: 'border-clay bg-clay/10 text-clay',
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
                        <Text className={`text-sm font-semibold ${active ? '' : 'text-ink-faint'}`}>{labels[outcome]}</Text>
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

            <View className="mt-3 flex-row gap-3">
              <Button variant="teal" onPress={saveEdit} className="flex-1">Save changes</Button>
              <Button variant="secondary" onPress={cancelEdit} className="flex-1">Cancel</Button>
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
              <View className="flex-row items-center justify-between">
                <Text className="text-xs text-ink-faint">Source</Text>
                <Text className="text-xs text-ink-mute">Manual log</Text>
              </View>
            )}
            {selected.earlyEndReason && (
              <View className="flex-row items-center justify-between">
                <Text className="text-xs text-ink-faint">Stopped because</Text>
                <Text className="text-xs text-ink-mute">{selected.earlyEndReason}</Text>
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
              const m = Math.floor(pt.capturedAtSeconds / 60);
              const s = pt.capturedAtSeconds % 60;
              const timeLabel = m > 0 ? `${m}m ${s}s` : `${s}s`;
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

  return (
  <>
    <Screen>
      <View className="mb-5 flex-row items-center justify-between">
        <View>
          <Text className="text-ink" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.88} style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body30Tall }}>Your reps</Text>
        </View>
        {allLoggable.length > 0 && (
          <View className="flex-row items-center gap-2">
            <FilterToggleButton isOpen={filtersOpen} activeCount={activeFilterCount} onPress={() => setFiltersOpen(true)} />
          </View>
        )}
      </View>

      {allLoggable.length === 0 ? (
        <RepLogEmptyState />
      ) : (
        <>
          <LogDayBar
            dayView={dayView}
            label={currentSection?.label ?? 'Today'}
            canGoOlder={pinnedDayKey !== null
              ? pinnedOffset! < earliestSessionOffset
              : (typeof dayView === 'number' && offset < LOG_DAY_WINDOW - 1)}
            canGoNewer={pinnedDayKey !== null
              ? pinnedOffset! > 0
              : (typeof dayView === 'number' && offset > 0)}
            onOlder={goOlder}
            onNewer={goNewer}
            onToggleAll={toggleAll}
          />

          {hiddenShortSessionCount > 0 && (
            <View className="mb-4 rounded-xl border border-rule bg-paper-lift p-3">
              <AppText className="text-xs leading-5 text-ink-faint">
                {hiddenShortSessionCount} very short live {hiddenShortSessionCount === 1 ? 'run is' : 'runs are'} hidden from the log.
              </AppText>
            </View>
          )}

          {dayView === 'all' ? (
            nonEmptyDays.length === 0 ? (
              <FilterEmptyState filter={filter} durationFilter={durationFilter} hasActiveFilters={activeFilterCount > 0} onClearFilters={activeFilterCount > 0 ? clearFilters : undefined} />
            ) : (
              nonEmptyDays.map(section => (
                <View key={section.dayKey} className="mb-2">
                  <DaySectionHeader label={section.label} count={section.sessions.length} />
                  {section.sessions.map((session, index) => (
                    <Animated.View
                      key={`${section.dayKey}-${session.id}`}
                      entering={repCardEntering(index)}
                      className="mb-4"
                    >
                      <RepCard session={session} categories={categories} onPress={() => setSelected(session)} />
                    </Animated.View>
                  ))}
                </View>
              ))
            )
          ) : currentSection && currentSection.sessions.length > 0 ? (
            currentSection.sessions.map((session, index) => (
              <Animated.View
                key={`${currentSection.dayKey}-${session.id}`}
                entering={repCardEntering(index)}
                className="mb-4"
              >
                <RepCard session={session} categories={categories} onPress={() => setSelected(session)} />
              </Animated.View>
            ))
          ) : (
            <DayEmptyState filter={filter} dayLabel={currentSection?.label ?? 'Today'} durationFilter={durationFilter} hasActiveFilters={activeFilterCount > 0} onClearFilters={activeFilterCount > 0 ? clearFilters : undefined} />
          )}
        </>
      )}
      <FilterSheet
        visible={filtersOpen}
        activeCount={activeFilterCount}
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

function FilterSheet({
  visible,
  activeCount,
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
  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <View style={styles.sheetRoot}>
        <Pressable
          style={styles.sheetBackdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close filters"
        />
        <View className="rounded-t-2xl border-t border-rule bg-paper px-5 pb-8 pt-4" style={styles.sheetPanel}>
          <View className="mb-4 flex-row items-center justify-between">
            <View>
              <Text className="text-xl font-semibold text-ink">Filters</Text>
              <Text className="mt-0.5 text-xs text-ink-mute">{activeCount > 0 ? `${activeCount} active` : 'Refine the Log view'}</Text>
            </View>
            <MotionPressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close filters"
              className="h-10 w-10 items-center justify-center rounded-full border border-rule bg-paper-lift"
            >
              <X size={18} color={COLORS.ink} />
            </MotionPressable>
          </View>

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

          <View className="mt-2 flex-row gap-3">
            <Button variant="secondary" onPress={onClear} className="flex-1">Clear filters</Button>
            <Button variant="primary" onPress={onClose} className="flex-1">Apply</Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
    ...(Platform.OS === 'web' ? {
      alignSelf: 'center',
      borderRadius: 28,
      height: 844,
      marginTop: 24,
      maxHeight: '100%',
      maxWidth: '100%',
      overflow: 'hidden',
      width: 390,
    } : null),
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(30, 23, 20, 0.25)',
  },
  sheetPanel: {
    maxHeight: '82%',
    shadowOpacity: 0,
    elevation: 0,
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
  return (
    <View className="mb-3 flex-row gap-1.5" accessibilityRole="tablist">
      {LOG_FILTERS.map(filter => {
        const active = value === filter;
        return (
          <MotionPressable
            key={filter}
            onPress={() => onChange(filter)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={LOG_FILTER_LABELS[filter]}
            className={`min-h-10 flex-1 items-center justify-center rounded-full border px-2 py-2 ${active ? 'border-ember bg-ember' : 'border-rule bg-paper-lift'}`}
          >
            <Text className={`text-xs font-bold ${active ? 'text-paper' : 'text-ink-mute'}`}>
              {LOG_FILTER_LABELS[filter]}
            </Text>
          </MotionPressable>
        );
      })}
    </View>
  );
}

function LogOutcomeFilterBar({ value, onChange }: { value: LogOutcomeFilter; onChange: (f: LogOutcomeFilter) => void }) {
  const activeClasses: Record<LogOutcomeFilter, { button: string; text: string }> = {
    any: { button: 'border-rule bg-rule/35', text: 'text-ink-mute' },
    clean: { button: 'border-sage bg-sage/20', text: 'text-sage' },
    returned: { button: 'border-clay bg-clay/20', text: 'text-clay' },
    escaped: { button: 'border-ember bg-ember/15', text: 'text-ember' },
  };

  return (
    <View className="mb-3 flex-row gap-1.5" accessibilityRole="tablist">
      {LOG_OUTCOME_FILTERS.map(f => {
        const active = value === f;
        const activeClass = activeClasses[f];
        return (
          <MotionPressable
            key={f}
            onPress={() => onChange(f)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={LOG_OUTCOME_FILTER_LABELS[f]}
            className={`min-h-9 flex-1 items-center justify-center rounded-full border px-1 py-1 ${active ? activeClass.button : 'border-rule bg-paper-lift'}`}
          >
            <Text className={`text-xs font-bold ${active ? activeClass.text : 'text-ink-faint'}`}>
              {LOG_OUTCOME_FILTER_LABELS[f]}
            </Text>
          </MotionPressable>
        );
      })}
    </View>
  );
}

function LogDurationFilterSlider({ value, onChange }: { value: LogDurationFilter; onChange: (filter: LogDurationFilter) => void }) {
  const sliderIndex = LOG_DURATION_FILTERS.indexOf(value);

  return (
    <View className="mb-3 rounded-[18px] border border-rule bg-paper-lift px-4 py-3">
      <View className="mb-2 flex-row items-start gap-3">
        <View className="min-w-0 flex-1 pr-1">
          <Text className="text-xs font-bold uppercase tracking-[1.5px] text-ink-faint">Rep length</Text>
          <Text className="mt-1 text-sm leading-5 text-ink-mute" numberOfLines={1}>Short, medium, or long reps</Text>
        </View>
        <View className="min-h-10 min-w-[88px] items-center justify-center rounded-full border border-clay/25 bg-paper px-3 py-1.5">
          <Text className="text-center text-sm font-semibold text-clay" numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>
            {formatDurationFilterLabel(value)}
          </Text>
        </View>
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
        minimumTrackTintColor={COLORS.clay}
        maximumTrackTintColor={COLORS.ruleSoft}
        style={{ width: '100%', height: 32 }}
        accessibilityLabel={`Rep length filter, ${formatDurationFilterLabel(value)}`}
      />

      <View className="mt-1 h-4">
        {LOG_DURATION_FILTERS.map((filter, index) => (
          <Text
            key={filter}
            className={`text-xs font-semibold ${value === filter ? 'text-clay' : 'text-ink-faint'}`}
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

function LogDayBar({
  dayView,
  label,
  canGoOlder,
  canGoNewer,
  onOlder,
  onNewer,
  onToggleAll,
}: {
  dayView: LogDayView;
  label: string;
  canGoOlder: boolean;
  canGoNewer: boolean;
  onOlder: () => void;
  onNewer: () => void;
  onToggleAll: () => void;
}) {
  const isAll = dayView === 'all';
  return (
    <View className="mb-4 flex-row gap-2">
      {isAll ? (
        <View className="min-h-11 flex-1 flex-row items-center justify-center rounded-full border border-rule bg-paper-lift px-3">
          <Calendar size={15} color={COLORS.inkSoft} />
          <Text className="ml-2 text-sm font-semibold text-ink">Past week</Text>
        </View>
      ) : (
        <View className="min-h-11 flex-1 flex-row items-center rounded-full border border-rule bg-paper-lift px-1">
          <DayStepButton icon={ChevronLeft} label="Show older day in Log" disabled={!canGoOlder} onPress={onOlder} />
          <Text className="flex-1 text-center text-sm font-semibold text-ink">{label}</Text>
          <DayStepButton icon={ChevronRight} label="Show newer day in Log" disabled={!canGoNewer} onPress={onNewer} />
        </View>
      )}
      <MotionPressable
        onPress={onToggleAll}
        accessibilityRole="button"
        accessibilityState={{ selected: isAll }}
        accessibilityLabel={isAll ? 'Show today in Log' : 'Show past week in Log'}
        className={`min-h-11 items-center justify-center rounded-full border px-4 ${isAll ? 'border-ember bg-ember' : 'border-rule bg-paper-lift'}`}
      >
        <Text className={`text-xs font-bold ${isAll ? 'text-paper' : 'text-ink-mute'}`}>Week</Text>
      </MotionPressable>
    </View>
  );
}

function DayStepButton({ icon: Icon, label, disabled, onPress }: { icon: LucideIcon; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <MotionPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={6}
      className={`h-9 w-9 items-center justify-center rounded-full ${disabled ? 'opacity-25' : ''}`}
    >
      <Icon size={18} color={COLORS.ink} />
    </MotionPressable>
  );
}

function DaySectionHeader({ label, count }: { label: string; count: number }) {
  return (
    <View className="mb-3 mt-1 flex-row items-baseline gap-2">
      <Text className="text-sm font-bold uppercase tracking-wide text-ink">{label}</Text>
      <Text className="text-xs font-semibold text-ink-faint">{count} {count === 1 ? 'entry' : 'entries'}</Text>
    </View>
  );
}

const DAY_EMPTY_NOUN: Record<LogFilter, string> = {
  all: 'sessions',
  reps: 'reps',
  urges: 'urges',
  resets: 'resets',
};

function DayEmptyState({ filter, dayLabel, durationFilter, hasActiveFilters, onClearFilters }: { filter: LogFilter; dayLabel: string; durationFilter: LogDurationFilter; hasActiveFilters: boolean; onClearFilters?: () => void }) {
  const noun = DAY_EMPTY_NOUN[filter];
  const phrase = dayLabel === 'Today' ? 'today' : dayLabel === 'Yesterday' ? 'yesterday' : `on ${dayLabel}`;
  const activeDurationLabel = durationFilter === 'any' ? null : formatDurationFilterLabel(durationFilter);
  const durationOnlyAppliesToReps = activeDurationLabel && filter !== 'all' && filter !== 'reps';
  const activeFilterTitle = hasActiveFilters ? 'No reps match this filter.' : null;

  if (durationOnlyAppliesToReps) {
    return (
      <View className="items-center rounded-2xl border border-rule bg-paper-lift px-5 py-10">
        <View className="mb-4 h-14 w-14 items-center justify-center rounded-full border border-rule bg-paper">
          <Calendar size={24} color={COLORS.inkSoft} />
        </View>
        <Text className="mb-1.5 text-center text-lg font-semibold text-ink">{activeFilterTitle ?? `No matching sessions ${phrase}`}</Text>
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
        <Calendar size={24} color={COLORS.inkSoft} />
      </View>
      <Text className="mb-1.5 text-center text-lg font-semibold text-ink">
        {activeFilterTitle ?? (activeDurationLabel ? `No ${activeDurationLabel} reps ${phrase}` : `No ${noun} ${phrase}`)}
      </Text>
      <AppText className="text-center text-sm leading-5 text-ink-mute">
        {activeDurationLabel ? 'Try another rep-length bucket or check another day.' : 'Use the arrows to check another day, or switch to All 7 days.'}
      </AppText>
      {hasActiveFilters && onClearFilters && (
        <MotionPressable onPress={onClearFilters} accessibilityRole="button" className="mt-4">
          <Text className="text-sm font-semibold text-ember">Clear filters</Text>
        </MotionPressable>
      )}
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

function FilterToggleButton({
  isOpen,
  activeCount,
  onPress,
}: {
  isOpen: boolean;
  activeCount: number;
  onPress: () => void;
}) {
  const hasActive = activeCount > 0;
  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Filters${activeCount > 0 ? `, ${activeCount} active` : ''}`}
      accessibilityState={{ expanded: isOpen }}
      className={`flex-row items-center gap-1.5 rounded-full border px-3 py-2 ${
        hasActive ? 'border-ember bg-ember' : isOpen ? 'border-ink/20 bg-paper-lift' : 'border-rule bg-paper-lift'
      }`}
    >
      <SlidersHorizontal size={13} color={hasActive ? COLORS.paperLift : COLORS.inkFaint} strokeWidth={2.2} />
      <Text className={`text-xs font-bold ${hasActive ? 'text-paper' : 'text-ink-mute'}`}>
        {hasActive ? `Filters (${activeCount})` : 'Filters'}
      </Text>
    </MotionPressable>
  );
}

function LogEffortFilterBar({ value, onChange }: { value: LogEffortFilter; onChange: (f: LogEffortFilter) => void }) {
  return (
    <View className="mb-3 flex-row gap-1.5" accessibilityRole="tablist">
      {LOG_EFFORT_FILTERS.map(f => {
        const active = value === f;
        return (
          <MotionPressable
            key={f}
            onPress={() => onChange(f)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={LOG_EFFORT_FILTER_LABELS[f]}
            className={`min-h-9 flex-1 items-center justify-center rounded-full border px-0.5 py-1.5 ${active ? 'border-sage bg-sage/20' : 'border-rule bg-paper-lift'}`}
          >
            <Text className={`text-xs font-bold ${active ? 'text-sage' : 'text-ink-faint'}`}>
              {LOG_EFFORT_FILTER_LABELS[f]}
            </Text>
          </MotionPressable>
        );
      })}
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
  return (
    <View className="mb-3">
      <Text className="mb-2 text-xs font-bold uppercase tracking-[1.5px] text-ink-faint">Tags</Text>
      <View className="flex-row flex-wrap gap-2">
        {tagList.map(tag => {
          const active = value.includes(tag);
          return (
            <MotionPressable
              key={tag}
              onPress={() => onChange(tag)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: active }}
              accessibilityLabel={tag}
              className={`min-h-9 rounded-full border px-3 py-1.5 ${active ? 'border-clay/50 bg-clay/15' : 'border-rule bg-paper-lift'}`}
            >
              <Text className={`text-xs font-semibold ${active ? 'text-clay' : 'text-ink-faint'}`}>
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
  if (!premium) {
    return (
      <View className="mb-3">
        <Text className="mb-2 text-xs font-bold uppercase tracking-[1.5px] text-ink-faint">Category</Text>
        <MotionPressable
          onPress={onLockedPress}
          accessibilityRole="button"
          accessibilityLabel="Unlock category filter with Premium"
          className="min-h-10 flex-row items-center justify-between rounded-xl border border-rule bg-paper-lift px-3 py-2"
        >
          <Text className="text-sm font-semibold text-ink-mute">Filter by project</Text>
          <Text className="text-xs font-bold uppercase tracking-wide text-ember">Premium</Text>
        </MotionPressable>
      </View>
    );
  }

  return (
    <View className="mb-3">
      <Text className="mb-2 text-xs font-bold uppercase tracking-[1.5px] text-ink-faint">Category</Text>
      <View className="flex-row flex-wrap gap-2">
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
      className={
        'min-h-9 flex-row items-center gap-1.5 rounded-full border px-3 py-1.5 ' +
        (active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')
      }
    >
      {color && <View className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />}
      <Text className={`text-xs font-semibold ${active ? 'text-ember' : 'text-ink-faint'}`}>{label}</Text>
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

      <Text className="mb-3 text-xs font-bold uppercase tracking-widest text-ink-faint">A rep card will look like this</Text>
      <View className="rounded-2xl border border-dashed border-rule bg-paper-lift p-5 opacity-70">
        <View className="mb-3 flex-row items-start justify-between gap-3">
          <View className="flex-1 flex-row items-center gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-full border border-rule bg-paper-lift">
              <Activity size={20} color={COLORS.inkSoft} />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-medium text-ink-mute">10 minutes ago</Text>
              <Text className="mt-1 text-xs font-bold uppercase tracking-wider text-ink-faint">Focus Rep</Text>
            </View>
          </View>
          <Text className="rounded-full border border-sage/40 bg-sage/10 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-sage">complete</Text>
        </View>
        <Text className="mb-3 text-xl font-semibold text-ink-mute">Untangle the auth flow</Text>
        <View className="mb-3 flex-row flex-wrap gap-1.5">
          <View className="min-h-7 justify-center rounded-full border border-rule bg-paper px-2.5 py-1">
            <Text className="text-xs font-semibold text-ink-mute">Clear goal</Text>
          </View>
          <View className="min-h-7 justify-center rounded-full border border-rule bg-paper px-2.5 py-1">
            <Text className="text-xs font-semibold text-ink-mute">Good momentum</Text>
          </View>
        </View>
        <View className="flex-row justify-between border-t border-rule pt-4">
          <LogStat label="Time" value="25m" />
          <LogStat label="Target" value="25m" muted />
          <LogStat label="Urges" value="0" />
        </View>
      </View>
    </View>
  );
}
