import React, { useState } from 'react';
import { Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Bell, CalendarDays, Check, ChevronRight, Clock, Link, Tag, Target, Trash2, Waves } from 'lucide-react-native';
import { format } from 'date-fns';
import { Button, Screen, TextField } from '../components';
import { confirmDestructive } from '../shared/lib/confirmDestructive';
import { CategoryPickerSection } from '../shared/components/CategoryPickerSection';
import { DraggableSheet } from '../shared/components/DraggableSheet';
import { MotionPressable } from '../shared/components/MotionPressable';
import { AppSwitch } from '../shared/components/AppSwitch';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isPremiumUser } from '../shared/lib/premium';
import { UpgradePaywallSheet } from '../shared/components/UpgradePaywallSheet';
import { PaywallPlan } from '../shared/constants/paywall';
import { type RevenueCatPlanDetails, type RevenueCatResult } from '../modules/revenueCat';
import { dayKeyToLocalNoonDate, formatLocalDayKey } from '../shared/lib/calendar';
import { COLORS } from '../shared/lib/colors';
import { DISPLAY_FONT_BOLD } from '../shared/lib/fonts';
import {
  buildPlannedRepFields,
  focusStopFromModeDepth,
  formatPlanTime,
  getDefaultPlanTime,
  getPlanEditorLocks,
  PLAN_DURATION_CHOICES,
  PLAN_GOAL_MAX_LENGTH,
  type PlanDraftError,
  type PlanDraftValues,
  type PlanFocusStop,
  validatePlanDraft,
  getPlanReminderTimingNotice,
} from '../shared/lib/planEditor';
import type { PlannedRepInput } from '../shared/lib/plannedReps';
import type { EscapeRoute, PlannedRep, RepCategory, UserPreferences } from '../shared/types';

const ROUTE_OPTIONS: EscapeRoute[] = ['Phone', 'Short-form content', 'Email', 'Fatigue', 'Anxiety', 'Task switching', 'Other'];
const INTENSITY_OPTIONS: PlanFocusStop[] = ['Light', 'Moderate', 'Deep'];

const PLAN_ERROR_COPY: Record<PlanDraftError, string> = {
  'goal-required': 'Name what you will work on.',
  'goal-too-long': `Keep the goal under ${PLAN_GOAL_MAX_LENGTH} characters.`,
  'invalid-duration': 'Pick a target duration.',
  'invalid-date': 'Pick a valid date.',
  'invalid-time': 'Pick a valid start time.',
  'past-date': 'Pick today or a later date. Past plans cannot move back into the past.',
  'past-time': 'That time has already passed today. Pick a later time or Any time.',
};

// Native date/time pickers have no web equivalent in react-native-web, so the web build uses the browser's own
// date and time inputs (YYYY-MM-DD and HH:mm). The visible label is the sans text from the board. The native input
// sits over that label fully transparent, so taps and keyboard entry still reach the browser control.
const WEB_OVERLAY_INPUT_STYLE = {
  position: 'absolute',
  top: 0,
  left: 0,
  width: '100%',
  height: '100%',
  margin: 0,
  padding: 0,
  border: 'none',
  opacity: 0,
  cursor: 'pointer',
} as const;

function currentMinutes(now: Date = new Date()): number {
  return now.getHours() * 60 + now.getMinutes();
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <Text className="mb-0.5 mt-2 text-sm font-medium text-ink">{children}</Text>;
}

function Chip({ label, active, onPress, accessibilityLabel, disabled = false, grow = false }: {
  label: string;
  active: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  disabled?: boolean;
  grow?: boolean;
}) {
  return (
    <MotionPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      accessibilityLabel={accessibilityLabel ?? label}
      className={`min-h-11 flex-row items-center justify-center rounded-xl border px-4 ${grow ? 'flex-1' : ''} ${
        active ? 'border-ember bg-ember' : 'border-rule bg-paper-lift'
      } ${disabled ? 'opacity-40' : ''}`}
    >
      <Text maxFontSizeMultiplier={1.3} className={`text-sm font-semibold ${active ? 'text-paper' : 'text-ink'}`}>{label}</Text>
    </MotionPressable>
  );
}

function FieldRow({ icon: Icon, children }: { icon: typeof Clock; children: React.ReactNode }) {
  return (
    <View className="min-h-11 flex-row items-center gap-3 rounded-xl border border-rule bg-paper-lift px-4">
      <Icon size={18} color={COLORS.ink} />
      {children}
    </View>
  );
}

type PickerOption = { label: string; value: string | null };

function PickerRow({
  icon: Icon,
  label,
  value,
  accessibilityLabel,
  onPress,
  disabled = false,
  grouped = false,
}: {
  icon: typeof Target;
  label: string;
  value: string;
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
  grouped?: boolean;
}) {
  // At large text the label sits above the value so neither column is squeezed to a letter per line.
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.3;
  const labelText = <Text className={`${stacked ? '' : 'flex-1 '}text-sm font-semibold text-ink-mute`}>{label}</Text>;
  const valueText = <Text className="text-sm font-semibold text-ink">{value}</Text>;
  return (
    <MotionPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={accessibilityLabel}
      className={`min-h-11 flex-row items-center gap-3 px-4 ${stacked ? 'py-2' : ''} ${grouped ? '' : 'rounded-xl border border-rule bg-paper-lift'} ${disabled ? 'opacity-50' : ''}`}
    >
      <Icon size={18} color={COLORS.ink} />
      {stacked ? <View className="flex-1">{labelText}{valueText}</View> : <>{labelText}{valueText}</>}
      <ChevronRight size={18} color={COLORS.inkSoft} />
    </MotionPressable>
  );
}

export function PlanRepEditor({
  rep,
  initialValues,
  initialDayKey,
  todayDayKey,
  categories,
  preferences,
  hasPremiumEntitlement,
  reminderNotice,
  onSave,
  onRemove,
  onCancel,
  onManageCategories,
  onUpgrade,
  onRestorePurchases,
  revenueCatPlanDetails,
}: {
  rep: PlannedRep | null;
  /** Unsaved form state restored after a short trip to Manage categories. */
  initialValues?: PlanDraftValues;
  initialDayKey: string;
  todayDayKey: string;
  categories: RepCategory[];
  preferences: UserPreferences | undefined;
  hasPremiumEntitlement: boolean;
  /** Honest status for why a reminder will not fire, or null when it can. */
  reminderNotice: string | null;
  onSave: (fields: Omit<PlannedRepInput, 'id'>, existingId: string | null) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
  onCancel: () => void;
  onManageCategories?: (values: PlanDraftValues) => void;
  onUpgrade?: (plan: PaywallPlan) => Promise<RevenueCatResult | void>;
  onRestorePurchases?: () => Promise<RevenueCatResult>;
  revenueCatPlanDetails?: RevenueCatPlanDetails | null;
}) {
  const initialStop = rep ? focusStopFromModeDepth(rep.mode, rep.depth) : 'Moderate';
  const [goal, setGoal] = useState(() => initialValues?.goal ?? rep?.goal ?? '');
  const [dayKey, setDayKey] = useState(() => initialValues?.dayKey ?? rep?.dayKey ?? (initialDayKey >= todayDayKey ? initialDayKey : todayDayKey));
  const [time, setTime] = useState<string | null>(() => initialValues ? initialValues.time : rep?.time ?? null);
  const [duration, setDuration] = useState(() => initialValues?.durationMinutes ?? rep?.durationMinutes ?? 25);
  const [stop, setStop] = useState<PlanFocusStop>(() => initialValues?.stop ?? initialStop);
  const [category, setCategory] = useState<string | null>(() => initialValues ? initialValues.category : rep?.category ?? null);
  const [route, setRoute] = useState<EscapeRoute | null>(() => initialValues ? initialValues.predictedEscapeRoute : rep?.predictedEscapeRoute ?? null);
  const [reminder, setReminder] = useState<boolean>(() => initialValues?.reminderEnabled ?? (rep ? rep.reminderEnabled === true : true));
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const [openPicker, setOpenPicker] = useState<'intensity' | 'category' | 'route' | null>(null);
  const [lastPicker, setLastPicker] = useState<'intensity' | 'category' | 'route' | null>(null);
  const openPickerSheet = (kind: 'intensity' | 'category' | 'route') => {
    setLastPicker(kind);
    setOpenPicker(kind);
  };
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Every mutating control reads this one decision, so nothing can change after a Save snapshot is taken.
  const locks = getPlanEditorLocks(saving);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const isWeb = Platform.OS === 'web';
  const canChooseCategory = isPremiumUser(preferences, hasPremiumEntitlement);
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.3;
  const durationChoices = [...new Set([...PLAN_DURATION_CHOICES, duration])].sort((a, b) => a - b);
  const depthShallow = stop === 'Shallow';

  const values: PlanDraftValues = {
    goal,
    dayKey,
    time,
    durationMinutes: duration,
    stop,
    category,
    predictedEscapeRoute: route,
    reminderEnabled: reminder,
  };
  const effectiveReminderNotice = getPlanReminderTimingNotice(dayKey, time, todayDayKey, currentMinutes()) ?? reminderNotice;
  const activePicker = lastPicker ?? openPicker;
  const pickerTitle = activePicker === 'intensity'
    ? 'Intensity / mode'
    : activePicker === 'category'
      ? 'Category'
      : 'Predicted escape route';
  const pickerOptions: PickerOption[] = activePicker === 'intensity'
    ? INTENSITY_OPTIONS.map(option => ({ label: option, value: option }))
    : activePicker === 'category'
      ? [{ label: 'None', value: null }, ...categories.map(item => ({ label: item.name, value: item.name }))]
      : [{ label: 'Not set', value: null }, ...ROUTE_OPTIONS.map(option => ({ label: option, value: option }))];
  const pickerSelectedValue = activePicker === 'intensity' ? (depthShallow ? 'Shallow' : stop) : activePicker === 'category' ? category : route;

  // Turning a start time on arms its one reminder; Any time never keeps one.
  const chooseTime = (next: string | null) => {
    setTime(next);
    setReminder(next !== null);
  };

  const save = async () => {
    if (saving) return;
    const problem = validatePlanDraft(values, {
      todayDayKey,
      nowMinutes: currentMinutes(),
      original: rep ? { dayKey: rep.dayKey, time: rep.time } : undefined,
    });
    if (problem) {
      setError(PLAN_ERROR_COPY[problem]);
      return;
    }
    // Close any open picker before the snapshot is in flight, so no picker can change a value mid-save.
    setPicker(null);
    setOpenPicker(null);
    setSaving(true);
    setError(null);
    try {
      const saved = await onSave(buildPlannedRepFields(values), rep?.id ?? null);
      if (saved) return;
      setSaving(false);
      setError('Plan not saved yet. Your details are still here, so try Save again.');
    } catch {
      setSaving(false);
      setError('Plan not saved yet. Your details are still here, so try Save again.');
    }
  };

  const confirmRemove = () => {
    if (!rep || saving) return;
    confirmDestructive({
      title: 'Remove this plan?',
      message: 'The planned rep and its reminder are removed. Reps you already completed stay in your history.',
      confirmLabel: 'Remove',
      cancelLabel: 'Keep plan',
      onConfirm: () => {
        void (async () => {
          setSaving(true);
          setError(null);
          try {
            if (await onRemove(rep.id)) return;
          } catch {
            // Same recovery as a false result below.
          }
          setSaving(false);
          setError('Plan not removed yet. Try again.');
        })();
      },
    });
  };

  const dateValue = (() => {
    try { return dayKeyToLocalNoonDate(dayKey); } catch { return null; }
  })();
  const timeValue = (() => {
    const [hour, minute] = (time ?? getDefaultPlanTime(dayKey, todayDayKey, currentMinutes())).split(':').map(Number);
    const value = new Date();
    value.setHours(hour, minute, 0, 0);
    return value;
  })();

  return (
    <>
      <Screen
        contentPaddingHorizontal={20}
        footer={(
          <View className="bg-paper px-5 pb-3 pt-2" style={{ paddingBottom: Math.max(12, insets.bottom) }}>
            <Button variant="primary" onPress={save} disabled={locks.save}>{saving ? 'Saving…' : 'Save plan'}</Button>
          </View>
        )}
      >
        <View className={stacked ? 'mb-2 items-start' : 'mb-2 flex-row items-center justify-between'}>
          <View className={stacked ? 'items-start' : 'flex-1 items-start'}>
            <MotionPressable onPress={onCancel} disabled={locks.cancel} accessibilityRole="button" accessibilityLabel="Cancel plan" className="min-h-11 justify-center">
              <Text maxFontSizeMultiplier={1.3} className="text-base font-semibold text-ember">Cancel</Text>
            </MotionPressable>
          </View>
          <Text className="text-xl text-ink" style={{ fontFamily: DISPLAY_FONT_BOLD }}>Plan rep</Text>
          {stacked ? null : <View className="flex-1" />}
        </View>

        <FieldLabel>What will you work on?</FieldLabel>
        <TextField
          value={goal}
          onChangeText={setGoal}
          placeholder="Read chapter 4"
          accessibilityLabel="Plan goal"
          maxLength={PLAN_GOAL_MAX_LENGTH}
          editable={!locks.goal}
          textSize="base"
        />

        <FieldLabel>Date</FieldLabel>
        {isWeb ? (
          <FieldRow icon={CalendarDays}>
            <Text className="flex-1 text-base font-semibold text-ink">{dateValue ? format(dateValue, 'EEE, MMMM d') : 'Choose a date'}</Text>
            <Text className="text-lg text-ink-mute">›</Text>
            <input
              type="date"
              aria-label="Plan date"
              value={dayKey}
              disabled={locks.date}
              onChange={event => setDayKey(event.target.value)}
              style={WEB_OVERLAY_INPUT_STYLE}
            />
          </FieldRow>
        ) : (
          <MotionPressable
            onPress={() => setPicker(picker === 'date' ? null : 'date')}
            disabled={locks.date}
            accessibilityRole="button"
            accessibilityLabel={`Plan date, ${dateValue ? format(dateValue, 'EEEE, MMMM d') : 'Choose a date'}`}
            className="min-h-14"
          >
            <FieldRow icon={CalendarDays}>
              <Text className="flex-1 text-base font-semibold text-ink">{dateValue ? format(dateValue, 'EEE, MMMM d') : 'Choose a date'}</Text>
              <Text className="text-lg text-ink-mute">›</Text>
            </FieldRow>
          </MotionPressable>
        )}
        {!isWeb && picker === 'date' ? (
          <View className="mt-2 items-center rounded-xl border border-rule bg-paper-lift py-2">
            <DateTimePicker
              value={dateValue ?? dayKeyToLocalNoonDate(todayDayKey)}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={(event: { type: string }, selected?: Date) => {
                if (Platform.OS !== 'ios') setPicker(null);
                if (event.type === 'dismissed' || !selected) return;
                setDayKey(formatLocalDayKey(selected));
              }}
            />
          </View>
        ) : null}

        <FieldLabel>Time</FieldLabel>
        <FieldRow icon={Clock}>
          {time === null ? (
            <Text className="flex-1 text-base font-semibold text-ink">Any time</Text>
          ) : isWeb ? (
            <View className="min-h-11 flex-1 justify-center">
              <Text className="text-base font-semibold text-ink">{formatPlanTime(time)}</Text>
              <input
                type="time"
                aria-label="Plan start time"
                value={time}
                disabled={locks.time}
                onChange={event => setTime(event.target.value || null)}
                style={WEB_OVERLAY_INPUT_STYLE}
              />
            </View>
          ) : (
            <MotionPressable
              onPress={() => setPicker(picker === 'time' ? null : 'time')}
              disabled={locks.time}
              accessibilityRole="button"
              accessibilityLabel={`Plan start time, ${formatPlanTime(time)}`}
              className="flex-1"
            >
              <Text className="text-base font-semibold text-ink">{formatPlanTime(time)}</Text>
            </MotionPressable>
          )}
          <AppSwitch
            value={time !== null}
            disabled={locks.time}
            onValueChange={on => chooseTime(on ? (getDefaultPlanTime(dayKey, todayDayKey, currentMinutes())) : null)}
            trackColor={{ false: '#ddd4c4', true: '#5c8567' }}
            thumbColor={COLORS.paperLift}
            accessibilityLabel="Set a start time"
            accessibilityRole="switch"
          />
        </FieldRow>
        {!isWeb && picker === 'time' && time !== null ? (
          <View className="mt-2 items-center rounded-xl border border-rule bg-paper-lift py-2">
            <DateTimePicker
              value={timeValue}
              mode="time"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              minuteInterval={5}
              onChange={(event: { type: string }, selected?: Date) => {
                if (Platform.OS !== 'ios') setPicker(null);
                if (event.type === 'dismissed' || !selected) return;
                setTime(`${String(selected.getHours()).padStart(2, '0')}:${String(selected.getMinutes()).padStart(2, '0')}`);
              }}
            />
          </View>
        ) : null}
        <Text className="mt-1 text-xs leading-5 text-ink-mute">Time is optional. Leave it off for Any time.</Text>

        <FieldLabel>Target duration</FieldLabel>
        <View className="flex-row gap-2">
          {durationChoices.map(minutes => (
            <Chip
              key={minutes}
              label={`${minutes} min`}
              active={duration === minutes}
              disabled={locks.duration}
              grow
              onPress={() => setDuration(minutes)}
              accessibilityLabel={`${minutes} minutes`}
            />
          ))}
        </View>

        <View className="mt-3 overflow-hidden rounded-xl border border-rule bg-paper-lift">
          <PickerRow
            grouped
            icon={Target}
            label="Intensity / mode"
            value={depthShallow ? 'Shallow' : stop}
            accessibilityLabel={`Intensity ${depthShallow ? 'Shallow' : stop}`}
            disabled={depthShallow || locks.intensity}
            onPress={() => openPickerSheet('intensity')}
          />
          <View className="mx-4 h-px bg-rule" />
          <View className={`flex-row items-center gap-3 px-4 py-2${stacked ? ' flex-wrap' : ''}`}>
            <Waves size={18} color={COLORS.ink} />
            <Text className="flex-1 text-sm font-semibold text-ink-mute">Depth</Text>
            <View className={`flex-row gap-2${stacked ? ' w-full' : ''}`}>
              <Chip label="Shallow" active={depthShallow} disabled={locks.depth} onPress={() => setStop('Shallow')} accessibilityLabel="Depth Shallow" />
              <Chip
                label="Deep"
                active={!depthShallow}
                disabled={locks.depth}
                onPress={() => setStop(prev => (prev === 'Shallow' ? 'Light' : prev))}
                accessibilityLabel="Depth Deep"
              />
            </View>
          </View>
        </View>
        {depthShallow ? (
          <Text className="mt-2 text-xs leading-5 text-ink-mute">Shallow reps are admin work and always count as Light.</Text>
        ) : null}

        {canChooseCategory ? (
          <PickerRow
            icon={Tag}
            label="Category"
            value={category ?? 'None'}
            accessibilityLabel={`Category ${category ?? 'None'}`}
            disabled={locks.category}
            onPress={() => openPickerSheet('category')}
          />
        ) : (
          <View className="mt-5">
            <CategoryPickerSection
              compact
              detailLayout={stacked}
              categories={categories}
              selectedName={category}
              onSelect={setCategory}
              preferences={preferences}
              hasPremiumEntitlement={hasPremiumEntitlement}
              disabled={locks.category}
              onManage={!locks.manageCategories && onManageCategories ? () => onManageCategories(values) : undefined}
              onLockedPress={() => {
                if (!locks.category) setPaywallOpen(true);
              }}
            />
          </View>
        )}

        <PickerRow
          icon={Link}
          label="Predicted escape route"
          value={route ?? 'Not set'}
          accessibilityLabel={`Predicted escape route ${route ?? 'Not set'}`}
          disabled={locks.route}
          onPress={() => openPickerSheet('route')}
        />

        {time !== null ? (
          <View className="mt-2 rounded-xl border border-rule bg-paper-lift px-3 py-1">
            <View className="flex-row items-center gap-3">
              <Bell size={18} color={COLORS.ink} />
              <View className="flex-1">
                <Text className="text-sm font-semibold text-ink">Remind me at start time</Text>
                <Text className="mt-0.5 text-xs text-ink-mute">One reminder for this rep.</Text>
              </View>
              <AppSwitch
                value={reminder}
                disabled={locks.reminder}
                onValueChange={setReminder}
                trackColor={{ false: '#ddd4c4', true: '#5c8567' }}
                thumbColor={COLORS.paperLift}
                accessibilityLabel="Remind me at start time"
                accessibilityRole="switch"
              />
            </View>
            {reminder && effectiveReminderNotice ? (
              <Text className="mt-2 text-xs leading-5 text-ink-mute">{effectiveReminderNotice}</Text>
            ) : null}
          </View>
        ) : null}

        {error ? <Text className="mt-4 text-sm leading-5 text-ember" accessibilityLiveRegion="polite">{error}</Text> : null}

        {rep ? (
          <MotionPressable
            onPress={confirmRemove}
            disabled={locks.remove}
            accessibilityRole="button"
            accessibilityLabel="Remove plan"
            className="mt-4 min-h-12 flex-row items-center justify-center gap-2"
          >
            <Trash2 size={16} color={COLORS.ember} />
            <Text className="text-base font-semibold text-ember">Remove plan</Text>
          </MotionPressable>
        ) : null}
      </Screen>
      <DraggableSheet
        visible={openPicker !== null}
        onClose={() => setOpenPicker(null)}
        presentInModal
        zIndex={95}
        accessibilityLabel="Dismiss picker"
        sheetClassName="rounded-t-3xl border-t border-rule bg-paper-lift px-5"
        sheetStyle={{ paddingBottom: Math.max(insets.bottom, 16) }}
        grip={(
          <View className="mb-2 flex-row items-center">
            <View className="flex-1" />
            <Text className="shrink text-center text-base font-semibold text-ink">{pickerTitle}</Text>
            <View className="flex-1 items-end">
              <MotionPressable onPress={() => setOpenPicker(null)} accessibilityRole="button" accessibilityLabel="Close picker" className="min-h-11 justify-center">
                <Text maxFontSizeMultiplier={1.3} className="text-sm font-semibold text-ember">Close</Text>
              </MotionPressable>
            </View>
          </View>
        )}
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 8 }} style={{ maxHeight: height * 0.6 }}>
          {pickerOptions.map(option => {
            const selected = pickerSelectedValue === option.value;
            return (
              <MotionPressable
                key={option.value ?? 'none'}
                onPress={() => {
                  const value = option.value;
                  if (activePicker === 'intensity' && value && INTENSITY_OPTIONS.includes(value as PlanFocusStop)) {
                    setStop(value as PlanFocusStop);
                  } else if (activePicker === 'category') {
                    setCategory(value);
                  } else if (activePicker === 'route' && (value === null || ROUTE_OPTIONS.includes(value as EscapeRoute))) {
                    setRoute(value as EscapeRoute | null);
                  }
                  setOpenPicker(null);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={option.label}
                className={`min-h-12 flex-row items-center justify-between rounded-xl border px-4 ${selected ? 'border-ember bg-ember' : 'border-rule bg-paper-lift'}`}
              >
                <Text className={`shrink text-sm font-semibold ${selected ? 'text-paper' : 'text-ink'}`}>{option.label}</Text>
                {selected ? <Check size={18} color={COLORS.paperLift} /> : null}
              </MotionPressable>
            );
          })}
        </ScrollView>
        {activePicker === 'category' && !locks.manageCategories && onManageCategories ? (
          <MotionPressable onPress={() => { setOpenPicker(null); onManageCategories(values); }} accessibilityRole="button" accessibilityLabel="Manage categories" className="mt-3 min-h-11 items-center justify-center">
            <Text className="text-sm font-semibold text-ember">Manage categories</Text>
          </MotionPressable>
        ) : null}
      </DraggableSheet>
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
