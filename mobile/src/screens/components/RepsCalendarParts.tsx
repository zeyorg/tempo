import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarDays, ChevronLeft, ChevronRight, MoreHorizontal, Pencil, Play, Plus, Repeat, SlidersHorizontal, Trash2, X } from 'lucide-react-native';
import { format } from 'date-fns';
import { MotionPressable } from '../../shared/components/MotionPressable';
import { DraggableSheet } from '../../shared/components/DraggableSheet';
import { AppSwitch } from '../../shared/components/AppSwitch';
import { addCalendarMonths, dayKeyToLocalNoonDate, getMonthGridDayKeys } from '../../shared/lib/calendar';
import { DISPLAY_FONT_BOLD } from '../../shared/lib/fonts';
import { COLORS } from '../../shared/lib/colors';
import { resolveSessionCategoryColor, resolveSessionCategoryLabel } from '../../shared/lib/categories';
import { formatPlanFocusLabel, formatPlanTime, getPlanTiming } from '../../shared/lib/planEditor';
import type { PlanCalendarEntry, RepCalendarMarkers, RepCalendarScope } from '../../shared/lib/repsCalendar';
import { getRepStatus, getUrgeCount } from '../../shared/lib/trainingMetrics';
import type { RepCategory, SessionData } from '../../shared/types';

const SWITCH_TRACK = { false: '#ddd4c4', true: '#5c8567' } as const;

function useCalendarGridBleed() {
  const { width } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const sidePadding = 20;
  const targetWidth = 7 * 44;
  const availableWidth = width - left - right - 2 * sidePadding;
  return Math.min(sidePadding, Math.max(0, (targetWidth - availableWidth) / 2));
}

// Plan meta reads "25 min": a planned target, not a measured time, so it does not use the shared "25m" formatter.
function formatTargetMinutes(minutes: number): string {
  return `${minutes} min`;
}

function IconCircle({ icon: Icon, label, onPress }: { icon: typeof ChevronLeft; label: string; onPress: () => void }) {
  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      className="h-11 w-11 items-center justify-center rounded-full border border-rule bg-paper-lift"
    >
      <Icon size={18} color={COLORS.ink} />
    </MotionPressable>
  );
}

function DayMarkers({ marker }: { marker?: RepCalendarMarkers }) {
  return (
    <View className="mt-1 h-1.5 flex-row items-center justify-center gap-1">
      {marker?.completed ? <View className="h-1.5 w-1.5 rounded-full bg-sage" /> : null}
      {marker?.planned ? <View className="h-1.5 w-1.5 rounded-full bg-clay" /> : null}
    </View>
  );
}

// Month heatmap: sage #5c8567 at 3 strengths for 1, 2-3, and 4+ reps. More steps stop being distinguishable.
const HEAT_FILLS = ['rgba(92, 133, 103, 0.18)', 'rgba(92, 133, 103, 0.42)', '#5c8567'] as const;

function heatLevel(count: number): 0 | 1 | 2 | 3 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  return count <= 3 ? 2 : 3;
}

function markerWords(marker?: RepCalendarMarkers): string {
  const words: string[] = [];
  if (marker?.completed) {
    const count = marker.completedCount;
    words.push(count > 0 ? `${count} completed ${count === 1 ? 'rep' : 'reps'}` : 'completed reps');
  }
  if (marker?.planned) words.push('planned reps');
  return words.length > 0 ? `, ${words.join(', ')}` : '';
}

export function RepsCalendarButton({ onPress }: { onPress: () => void }) {
  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Open month calendar"
      style={styles.headerIconButton}
    >
      <CalendarDays size={24} color={COLORS.ink} strokeWidth={1.8} />
    </MotionPressable>
  );
}

export function RepsFilterButton({ activeCount, expanded, onPress }: { activeCount: number; expanded: boolean; onPress: () => void }) {
  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Filter history${activeCount > 0 ? `, ${activeCount} active` : ''}`}
      accessibilityState={{ expanded }}
      style={styles.headerIconButton}
    >
      <SlidersHorizontal size={22} color={COLORS.ink} strokeWidth={1.8} />
      {activeCount > 0 ? (
        <View className="absolute right-0 top-0 h-5 min-w-5 items-center justify-center rounded-full bg-ember px-1">
          <Text maxFontSizeMultiplier={1.3} className="text-[11px] font-bold text-paper">{activeCount}</Text>
        </View>
      ) : null}
    </MotionPressable>
  );
}

export function RepsWeekStrip({
  weekDayKeys,
  selectedDayKey,
  todayDayKey,
  markers,
  rangeLabel,
  onSelect,
  onPreviousWeek,
  onNextWeek,
  onToday,
}: {
  weekDayKeys: string[];
  selectedDayKey: string;
  todayDayKey: string;
  markers: Map<string, RepCalendarMarkers>;
  rangeLabel: string;
  onSelect: (dayKey: string) => void;
  onPreviousWeek: () => void;
  onNextWeek: () => void;
  onToday: () => void;
}) {
  const gridBleed = useCalendarGridBleed();
  // At large text the range label gets its own line so the arrows and Today pill cannot squeeze it mid-word.
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.5;
  const rangeText = <Text className={`min-w-0 text-center text-sm font-semibold text-ink ${stacked ? 'mb-2' : 'flex-1'}`}>{rangeLabel}</Text>;
  return (
    <View className="mb-4">
      {stacked ? rangeText : null}
      <View className="mb-3 flex-row items-center justify-between gap-2">
        <IconCircle icon={ChevronLeft} label="Previous week" onPress={onPreviousWeek} />
        {stacked ? null : rangeText}
        <MotionPressable
          onPress={onToday}
          accessibilityRole="button"
          accessibilityLabel="Go to today"
          hitSlop={{ top: 4, bottom: 4 }}
          style={{ minWidth: 44, minHeight: 44 }}
          className="min-h-11 min-w-11 items-center justify-center rounded-full border border-rule bg-paper-lift px-3"
        >
          <Text maxFontSizeMultiplier={1.3} className="text-xs font-semibold text-ink">Today</Text>
        </MotionPressable>
        <IconCircle icon={ChevronRight} label="Next week" onPress={onNextWeek} />
      </View>
      <View className="flex-row" style={{ marginHorizontal: -gridBleed }}>
        {weekDayKeys.map(dayKey => {
          const date = dayKeyToLocalNoonDate(dayKey);
          const selected = dayKey === selectedDayKey;
          const isToday = dayKey === todayDayKey;
          const marker = markers.get(dayKey);
          return (
            <MotionPressable
              key={dayKey}
              onPress={() => onSelect(dayKey)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${format(date, 'EEEE, MMMM d')}${markerWords(marker)}`}
              style={{ minHeight: 44 }}
              className="flex-1 items-center py-1"
            >
              <Text maxFontSizeMultiplier={1.5} className={`text-xs font-semibold ${isToday ? 'text-ink' : 'text-ink-mute'}`}>{format(date, 'EEE')}</Text>
              <View className={`mt-1 min-h-8 min-w-8 max-w-full items-center justify-center rounded-full ${selected ? 'bg-ember' : ''}`}>
                <Text
                  maxFontSizeMultiplier={1.5}
                  className={`text-base font-semibold ${selected ? 'text-paper' : 'text-ink'}`}
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  {format(date, 'd')}
                </Text>
              </View>
              <DayMarkers marker={marker} />
            </MotionPressable>
          );
        })}
      </View>
    </View>
  );
}

// Full-width Day | Week control: flat segments, no inset pill. The visual track is 36pt; each segment's hit area is 44pt.
export function RepsScopeToggle({ scope, onChange }: { scope: RepCalendarScope; onChange: (scope: RepCalendarScope) => void }) {
  return (
    <View className="mb-3 min-h-11 flex-row overflow-hidden rounded-lg bg-rule/35" accessibilityRole="radiogroup">
      {(['day', 'week'] as const).map(option => {
        const active = scope === option;
        return (
          <MotionPressable
            key={option}
            onPress={() => onChange(option)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active, checked: active }}
            accessibilityLabel={option === 'day' ? 'Day view' : 'Week view'}
            style={{ minWidth: 44, minHeight: 44 }}
            hitSlop={{ top: 4, bottom: 4 }}
            className={`flex-1 items-center justify-center ${active ? 'bg-ember' : ''}`}
          >
            <Text className={`text-sm font-semibold ${active ? 'text-paper' : 'text-ink'}`}>{option === 'day' ? 'Day' : 'Week'}</Text>
          </MotionPressable>
        );
      })}
    </View>
  );
}

// The native switch is about 51x31pt and outweighs the 15pt label in its row. Scaling keeps it proportionate.
const SHOW_PLANNED_SWITCH_SCALE = 0.8;

export function ShowPlannedToggle({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  return (
    <View className="mb-4 min-h-11 flex-row items-center justify-between rounded-xl border border-rule bg-paper-lift px-4">
      <Text className="shrink text-[15px] font-normal text-ink">Show planned reps</Text>
      <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityLabel="Show planned reps" accessibilityState={{ checked: value }} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <AppSwitch value={value} onValueChange={onChange} trackColor={SWITCH_TRACK} thumbColor={COLORS.paperLift} style={{ transform: [{ scale: SHOW_PLANNED_SWITCH_SCALE }] }} />
        </View>
      </Pressable>
    </View>
  );
}

function LegendDot({ className, label }: { className: string; label: string }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <View className={`h-2 w-2 rounded-full ${className}`} />
      <Text className="text-xs text-ink-mute">{label}</Text>
    </View>
  );
}

export function RepsMonthSheet({
  visible,
  anchorDayKey,
  selectedDayKey,
  todayDayKey,
  markersFor,
  onAnchorChange,
  onToday,
  onSelectDay,
  onClose,
}: {
  visible: boolean;
  anchorDayKey: string;
  selectedDayKey: string;
  todayDayKey: string;
  markersFor: (fromDayKey: string, throughDayKey: string) => Map<string, RepCalendarMarkers>;
  onAnchorChange: React.Dispatch<React.SetStateAction<string>>;
  onToday: () => void;
  onSelectDay: (dayKey: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const gridBleed = useCalendarGridBleed();
  const gridDayKeys = getMonthGridDayKeys(anchorDayKey);
  const markers = visible ? markersFor(gridDayKeys[0], gridDayKeys[gridDayKeys.length - 1]) : new Map();
  const anchorMonth = anchorDayKey.slice(0, 7);
  const monthTitle = format(dayKeyToLocalNoonDate(anchorDayKey), 'MMMM yyyy');

  return (
    <DraggableSheet
      visible={visible}
      onClose={onClose}
      presentInModal
      accessibilityLabel="Dismiss calendar backdrop"
      backdropColor="rgba(30, 23, 20, 0.25)"
      sheetClassName="rounded-t-3xl border-t border-rule bg-paper"
      sheetStyle={styles.sheetPanel}
      grip={
        <View className="px-5">
          <View className="mb-4 flex-row items-center justify-between gap-2">
            <Text maxFontSizeMultiplier={2} className="min-w-0 flex-1 text-2xl text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD }}>{monthTitle}</Text>
            <MotionPressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close calendar"
              style={{ width: 44, height: 44 }}
              hitSlop={2}
              className="h-11 w-11 shrink-0 items-center justify-center rounded-full border border-rule bg-paper-lift"
            >
              <X size={18} color={COLORS.ink} />
            </MotionPressable>
          </View>
        </View>
      }
    >
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: Math.max(32, insets.bottom) }}>
          <View className="mb-4 flex-row items-center justify-between gap-3">
            <IconCircle icon={ChevronLeft} label="Previous month" onPress={() => onAnchorChange(previous => addCalendarMonths(previous, -1))} />
            <MotionPressable
              onPress={onToday}
              accessibilityRole="button"
              accessibilityLabel="Go to today in calendar"
              style={{ minWidth: 44, minHeight: 44 }}
              hitSlop={{ top: 2, bottom: 2 }}
              className="min-h-11 min-w-11 items-center justify-center rounded-full border border-rule bg-paper-lift px-5"
            >
              <Text className="text-sm font-semibold text-ink">Today</Text>
            </MotionPressable>
            <IconCircle icon={ChevronRight} label="Next month" onPress={() => onAnchorChange(previous => addCalendarMonths(previous, 1))} />
          </View>

          <View style={{ marginHorizontal: -gridBleed }}>
          <View className="mb-1 flex-row">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter, index) => (
              <Text key={`${letter}-${index}`} maxFontSizeMultiplier={1.5} className="flex-1 text-center text-[11px] font-medium text-ink-soft-strong">{letter}</Text>
            ))}
          </View>
          <View className="flex-row flex-wrap">
            {gridDayKeys.map(dayKey => {
              const date = dayKeyToLocalNoonDate(dayKey);
              const inMonth = dayKey.slice(0, 7) === anchorMonth;
              const selected = dayKey === selectedDayKey;
              const marker = markers.get(dayKey);
              const isToday = dayKey === todayDayKey;
              const heat = !selected && inMonth ? heatLevel(marker?.completedCount ?? 0) : 0;
              return (
                <MotionPressable
                  key={dayKey}
                  onPress={() => onSelectDay(dayKey)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${format(date, 'EEEE, MMMM d, yyyy')}${markerWords(marker)}`}
                  className="min-h-11 items-center justify-center"
                  style={{ width: `${100 / 7}%` }}
                >
                  <View
                    className={`min-h-8 min-w-8 max-w-full items-center justify-center rounded-full ${selected ? 'bg-ember' : ''}`}
                    style={[
                      heat > 0 && { backgroundColor: HEAT_FILLS[heat - 1] },
                      isToday && !selected && styles.todayRing,
                    ]}
                  >
                    <Text
                      maxFontSizeMultiplier={1.5}
                      className={`text-base ${selected || heat === 3 ? 'font-semibold text-paper' : inMonth ? 'font-semibold text-ink' : 'font-normal text-ink-soft-strong'}`}
                      style={{ fontVariant: ['tabular-nums'] }}
                    >
                      {format(date, 'd')}
                    </Text>
                  </View>
                  <DayMarkers marker={marker} />
                </MotionPressable>
              );
            })}
          </View>

          </View>
          <View className="mt-3 flex-row flex-wrap justify-center gap-x-5 gap-y-2">
            <LegendDot className="bg-sage" label="Completed reps" />
            <LegendDot className="bg-clay" label="Planned reps" />
          </View>
          <View className="mt-4 border-t border-rule pt-3">
            <Text className="text-center text-sm text-ink-mute">Choose a date to open Day view.</Text>
          </View>
        </ScrollView>
    </DraggableSheet>
  );
}

export function RepSectionHeading({ label, compact = false }: { label: string; compact?: boolean }) {
  return (
    <View className="mb-2 mt-1 flex-row items-center gap-3">
      <Text
        className={compact ? 'text-sm font-semibold text-ink-mute' : 'text-base text-ink'}
        style={compact ? undefined : { fontFamily: DISPLAY_FONT_BOLD }}
      >
        {label}
      </Text>
      <View className="h-px flex-1 bg-rule" />
    </View>
  );
}

export function RepsSectionNote({ children, action }: { children: React.ReactNode; action?: { label: string; onPress: () => void } }) {
  return (
    <View className="mb-4">
      <Text className="text-sm leading-5 text-ink-mute">{children}</Text>
      {action ? (
        <MotionPressable onPress={action.onPress} accessibilityRole="button" style={{ minWidth: 44, minHeight: 44 }} className="mt-2 min-h-11 min-w-11 justify-center self-start">
          <Text className="text-sm font-semibold text-ember">{action.label}</Text>
        </MotionPressable>
      ) : null}
    </View>
  );
}

function RecurringChip() {
  return (
    <View className="flex-row items-center gap-1 rounded-full border border-rule bg-paper px-1.5 py-0.5">
      <Repeat size={16} color={COLORS.inkMute} />
      <Text maxFontSizeMultiplier={1.3} className="text-[11px] font-semibold text-ink-mute">Recurring</Text>
    </View>
  );
}

// Day rows: 68pt time column, category pill and overflow on the top-right tag row, Start below it.
// Week rows (compact): 80pt time column, category as meta text, one line of content, and no Start.
export function PlanRow({
  entry,
  todayDayKey,
  categories,
  compact = false,
  onStart,
  onOpenActions,
}: {
  entry: PlanCalendarEntry;
  todayDayKey: string;
  categories: RepCategory[];
  compact?: boolean;
  onStart: () => void;
  onOpenActions: () => void;
}) {
  const timing = getPlanTiming(entry.dayKey, todayDayKey);
  const isPast = timing === 'past';
  const isToday = timing === 'today';
  const goal = entry.goal.trim() || 'Focus rep';
  const categoryColor = categories.find(item => item.name === entry.category)?.color ?? null;
  const meta = `${formatTargetMinutes(entry.durationMinutes)} · ${formatPlanFocusLabel(entry.mode, entry.depth)}`;
  // At large text the fixed time column takes a full line so "10:00 AM" does not split.
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.5;
  return (
    <View
      className={`mb-2 flex-row gap-2 rounded-xl border border-rule bg-paper-lift px-3 ${compact ? 'items-center py-px' : 'items-start py-2'}${stacked ? ' flex-wrap' : ''}`}
      accessibilityLabel={`Planned rep ${goal}`}
    >
      <View className={`${stacked ? 'w-full' : compact ? 'w-[80px]' : 'w-[68px]'} shrink-0`}>
        <Text className="text-xs font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
          {entry.time ? formatPlanTime(entry.time) : 'Any time'}
        </Text>
        <Text className={`mt-0.5 text-[11px] ${isPast ? 'font-semibold text-ink-mute' : 'text-ink-mute'}`}>
          {isPast ? 'Not completed' : 'Planned'}
        </Text>
      </View>
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-1.5">
          <Text className="shrink text-base leading-5 text-ink" numberOfLines={1} style={{ fontFamily: DISPLAY_FONT_BOLD }}>{goal}</Text>
          {entry.kind === 'recurring' ? <RecurringChip /> : null}
        </View>
        <Text className={`${compact ? '' : 'mt-0.5 '}text-xs leading-4 text-ink-mute`} numberOfLines={1}>
          {compact && entry.category ? `${meta} · ${entry.category}` : meta}
        </Text>
      </View>
      <View className="items-end gap-1">
        <View className="flex-row items-center gap-1">
          {!compact && entry.category ? (
            <View className="max-w-[128px] flex-row items-center gap-1.5 rounded-full border border-rule bg-paper px-2 py-0.5">
              {categoryColor ? <View className="h-2 w-2 rounded-full" style={{ backgroundColor: categoryColor }} /> : null}
              <Text numberOfLines={1} maxFontSizeMultiplier={1.3} className="shrink text-[11px] font-semibold text-ink-mute">{entry.category}</Text>
            </View>
          ) : null}
          <MotionPressable
            onPress={onOpenActions}
            accessibilityRole="button"
            accessibilityLabel={`More actions for ${goal}`}
            style={{ width: 44, height: 44 }}
            hitSlop={6}
            className="h-11 w-11 items-center justify-center"
          >
            <MoreHorizontal size={18} color={COLORS.inkSoft} />
          </MotionPressable>
        </View>
        {!compact && isToday ? (
          <MotionPressable
            onPress={onStart}
            accessibilityRole="button"
            accessibilityLabel={`Start ${goal}`}
            style={{ minWidth: 44, minHeight: 44 }}
            hitSlop={4}
            className="h-11 min-w-11 flex-row items-center gap-1 rounded-lg bg-ember px-3"
          >
            <Play size={16} color={COLORS.paper} fill={COLORS.paper} />
            <Text maxFontSizeMultiplier={1.5} className="text-xs font-bold text-paper">Start</Text>
          </MotionPressable>
        ) : null}
      </View>
    </View>
  );
}

// Outcome pills: text uses the -deep tokens where the plain tints fail AA on paper (sage 3.8:1, clay 3.5:1).
function completedStatus(session: SessionData): { label: string; className: string } {
  if (session.isManual) return { label: 'Manual', className: 'border-rule text-ink-mute' };
  const status = getRepStatus(session);
  if (status === 'completed') return { label: 'Clean', className: 'border-sage/50 text-sage-deep' };
  if (status === 'returned') return { label: 'Returned', className: 'border-sage/50 text-sage-deep' };
  if (status === 'recovery') return { label: 'Reset', className: 'border-clay/50 text-clay-deep' };
  return { label: 'Escaped', className: 'border-ember/50 text-ember' };
}

export function CompletedRow({
  session,
  categories,
  compact = false,
  interactive = true,
  onOpen,
}: {
  session: SessionData;
  categories: RepCategory[];
  compact?: boolean;
  interactive?: boolean;
  onOpen: () => void;
}) {
  const status = completedStatus(session);
  const minutes = Math.max(1, Math.round((session.durationSeconds || 0) / 60));
  const urges = getUrgeCount(session);
  const fromPlan = Boolean(session.planReference || session.scheduledRepId);
  const categoryLabel = session.category ? resolveSessionCategoryLabel(session, categories) : null;
  const categoryColor = session.category ? resolveSessionCategoryColor(session, categories) : null;
  const goal = session.goal.trim() || 'Focus rep';
  const startLabel = format(new Date(session.startTime), 'h:mm a');
  const Row = interactive ? MotionPressable : View;
  // At large text the time column stops being a fixed-width side column so the time and outcome pill do not split.
  // Below the stacked threshold the column widens with the font scale (capped like the pill text at 1.3)
  // so a long outcome label such as "Returned" stays on one line instead of breaking mid-word.
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.5;
  const cappedScale = Math.min(Math.max(fontScale, 1), 1.3);
  const detailLabel = compact
    ? `${minutes} minutes${categoryLabel ? `, ${categoryLabel}` : ''}, ${status.label}${fromPlan ? ', View rep' : ''}`
    : `${status.label}${categoryLabel ? `, ${categoryLabel}` : ''}, Time ${minutes} minutes, ${session.targetDurationMinutes ? `Target ${session.targetDurationMinutes} minutes` : 'No target'}, Urges ${urges}${fromPlan ? ', Completed from a plan, View rep' : ''}`;
  const rowAccessibility = interactive ? { onPress: onOpen, accessibilityRole: 'button' as const, accessibilityLabel: `Completed rep ${goal}, ${startLabel}, ${detailLabel}` } : {};

  if (compact) {
    return (
      <Row
        {...rowAccessibility}
        style={{ minHeight: 44 }}
        hitSlop={{ top: 4, bottom: 4 }}
        className={`mb-2 flex-row items-center gap-2 rounded-xl border border-rule bg-paper-lift px-3 py-px${stacked ? ' flex-wrap' : ''}`}
      >
        <View className={`${stacked ? 'w-full' : 'w-[80px]'} shrink-0`}>
          <Text className="text-xs font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{startLabel}</Text>
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-base leading-5 text-ink" numberOfLines={1} style={{ fontFamily: DISPLAY_FONT_BOLD }}>{goal}</Text>
          <Text className="text-xs leading-4 text-ink-mute" numberOfLines={1}>
            {categoryLabel ? `${minutes} min · ${categoryLabel}` : `${minutes} min`}
          </Text>
        </View>
        <View className="items-end">
          <Text maxFontSizeMultiplier={1.3} className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${status.className}`}>{status.label}</Text>
          {fromPlan ? <Text className="text-xs font-semibold text-sage-deep">View rep ›</Text> : null}
        </View>
        <View importantForAccessibility="no" accessibilityElementsHidden>
          <MoreHorizontal size={18} color={COLORS.inkSoft} />
        </View>
      </Row>
    );
  }

  const target = session.targetDurationMinutes;
  return (
    <Row
      {...rowAccessibility}
      className="mb-3 rounded-xl border border-rule bg-paper-lift px-3 py-3"
    >
      <View className={stacked ? 'gap-2' : 'flex-row gap-2'}>
        <View className={stacked ? 'flex-row flex-wrap items-center gap-2' : 'shrink-0'} style={stacked ? undefined : { width: Math.round(68 * cappedScale) }}>
          <Text className="text-xs font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{startLabel}</Text>
          <Text maxFontSizeMultiplier={1.3} className={`${stacked ? '' : 'mt-1.5 '}self-start rounded-full border px-2 py-0.5 text-[11px] font-bold ${status.className}`}>{status.label}</Text>
        </View>
        <View className={stacked ? '' : 'flex-1'}>
          <View className="flex-row items-center justify-between gap-2">
            <Text className="shrink text-base leading-5 text-ink" numberOfLines={1} style={{ fontFamily: DISPLAY_FONT_BOLD }}>{goal}</Text>
            <View className="flex-row items-center gap-1">
              {categoryLabel ? (
                <View className="max-w-[128px] flex-row items-center gap-1.5 rounded-full border border-rule bg-paper px-2 py-0.5">
                  {categoryColor ? <View className="h-2 w-2 rounded-full" style={{ backgroundColor: categoryColor }} /> : null}
                  <Text numberOfLines={1} maxFontSizeMultiplier={1.3} className="shrink text-[11px] font-semibold text-ink-mute">{categoryLabel}</Text>
                </View>
              ) : null}
              <View importantForAccessibility="no" accessibilityElementsHidden>
                <MoreHorizontal size={18} color={COLORS.inkSoft} />
              </View>
            </View>
          </View>
          <Text className="mt-1 text-xs text-ink-mute">
            {'Time '}
            <Text className="font-bold text-ink">{`${minutes}m`}</Text>
            {' · '}
            {target ? (
              <>
                {'Target '}
                <Text className="font-bold text-ink">{`${target}m`}</Text>
              </>
            ) : 'No target'}
            {' · Urges '}
            <Text className="font-bold text-ink">{`${urges}`}</Text>
          </Text>
          {fromPlan ? (
            <View className="mt-2 flex-row flex-wrap items-center justify-between gap-x-2">
              <Text className="text-xs text-ink-mute">Completed from a plan</Text>
              <Text className="text-sm font-semibold text-sage-deep">View rep ›</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Row>
  );
}

export function PlanRepButton({ onPress }: { onPress: () => void }) {
  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Plan rep"
      className="mt-1 min-h-12 flex-row items-center justify-center gap-2 rounded-xl bg-ember"
    >
      <Plus size={18} color={COLORS.paper} strokeWidth={2.2} />
      <Text className="text-base font-bold text-paper">Plan rep</Text>
    </MotionPressable>
  );
}

// Primary is the solid CTA. Secondary is a tinted fill with no border. Danger keeps ink text with an ember icon.
function ActionButton({
  icon: Icon,
  label,
  tone,
  onPress,
}: {
  icon: typeof Play;
  label: string;
  tone: 'primary' | 'secondary' | 'danger';
  onPress: () => void;
}) {
  const toneClass = tone === 'primary' ? 'bg-ember' : 'bg-rule/35';
  const textClass = tone === 'primary' ? 'text-paper' : 'text-ink';
  const iconColor = tone === 'primary' ? COLORS.paper : tone === 'danger' ? COLORS.ember : COLORS.ink;
  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`min-h-12 flex-row items-center justify-center gap-2 rounded-xl ${toneClass}`}
    >
      <Icon size={18} color={iconColor} />
      <Text className={`text-base font-semibold ${textClass}`}>{label}</Text>
    </MotionPressable>
  );
}

export function PlanActionSheet({
  entry,
  todayDayKey,
  onClose,
  onStart,
  onReschedule,
  onRemove,
  onEditSeries,
}: {
  entry: PlanCalendarEntry | null;
  todayDayKey: string;
  onClose: () => void;
  onStart: () => void;
  onReschedule: () => void;
  onRemove: () => void;
  onEditSeries: () => void;
}) {
  const insets = useSafeAreaInsets();
  const timing = entry ? getPlanTiming(entry.dayKey, todayDayKey) : 'future';
  const isPast = timing === 'past';
  const goal = entry?.goal.trim() || 'Focus rep';
  const isRecurring = entry?.kind === 'recurring';
  const dateLabel = entry ? format(dayKeyToLocalNoonDate(entry.dayKey), 'MMMM d') : '';
  return (
    <DraggableSheet
      visible={entry !== null}
      onClose={onClose}
      presentInModal
      accessibilityLabel="Close plan actions"
      containerStyle={Platform.OS === 'web' ? { paddingBottom: 66 } : undefined}
      backdropColor="rgba(30, 23, 20, 0.25)"
      sheetClassName="rounded-t-3xl border-t border-rule bg-paper"
      sheetStyle={styles.sheetPanel}
    >
        <View className="px-5" style={{ paddingBottom: Math.max(12, insets.bottom) }}>
          <View className="mb-2 flex-row items-start justify-between gap-3">
            <View className="flex-1">
              <Text className="text-2xl text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD }} numberOfLines={2}>{goal}</Text>
              {entry ? (
                <Text className="mt-1 text-sm text-ink-mute">
                  {isRecurring ? `Recurring · ${dateLabel}` : `Planned for ${dateLabel}`}
                </Text>
              ) : null}
            </View>
            {isPast ? (
              <Text maxFontSizeMultiplier={1.3} className="rounded-full border border-rule bg-paper-lift px-3 py-1 text-xs font-semibold text-ink-mute">Not completed</Text>
            ) : null}
          </View>
          <Text className="mb-3 text-sm text-ink-mute">
            {isPast ? 'You can still start or move this rep.' : 'Start it now, move it, or remove it.'}
          </Text>
          <View className="gap-2">
            <ActionButton icon={Play} label="Start now" tone="primary" onPress={onStart} />
            {isRecurring ? (
              <ActionButton icon={Pencil} label="Edit series" tone="secondary" onPress={onEditSeries} />
            ) : (
              <>
                <ActionButton icon={CalendarDays} label="Reschedule" tone="secondary" onPress={onReschedule} />
                <ActionButton icon={Trash2} label="Remove" tone="danger" onPress={onRemove} />
              </>
            )}
          </View>
        </View>
    </DraggableSheet>
  );
}

const styles = StyleSheet.create({
  todayRing: {
    borderWidth: 1.5,
    borderColor: COLORS.ember,
  },
  // 44pt hit area set through style, not className: MotionPressable drops className on web.
  headerIconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetPanel: {
    maxHeight: '86%',
    shadowOpacity: 0,
    elevation: 0,
  },
});
