import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, DevSettings, Linking, Modal, Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, CalendarDays, ChevronRight, CreditCard, Download, FolderKanban, Lightbulb, Pencil, Plus, RotateCcw, Route as RouteIcon, Star, Trash2 } from 'lucide-react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { AppText, Button, Card, IconButton, Screen, StatLabel, TextField } from '../components';
import { ESCAPE_ROUTES } from '../shared/constants/session';
import { EscapeRoute, ScheduledRep, SessionMode, UserPreferences, UserState } from '../shared/types';
import { createId } from '../id';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DISPLAY_FONT } from '../shared/lib/fonts';
import { isPremiumUser } from '../shared/lib/premium';
import { calculateDailyLoad, getDailyCapacityPoints, getLoadFactor } from '../shared/lib/load';
import { UpgradePaywallSheet } from '../shared/components/UpgradePaywallSheet';
import { DurationPickerSheet } from '../shared/components/DurationPickerSheet';
import { PaywallPlan } from '../shared/constants/paywall';
import { CategoryPickerSection } from '../shared/components/CategoryPickerSection';
import { PremiumSignalIcon } from '../shared/components/PremiumSignal';
import { ensureRepCategories, findCategoryByName } from '../shared/lib/categories';
import { formatScheduledRepDays, formatScheduledRepTime, getScheduledRepName, removeScheduledRep, SCHEDULED_REP_DAY_LABELS } from '../shared/lib/scheduledRep';
import { ConfirmSheet } from '../shared/components/ConfirmSheet';
import { buildDefaultEscapeRoutePatch, getDefaultEscapeRoutes } from '../shared/lib/escapeRoutes';
import { handleRateTempoPress, openAppStoreReviewPage, shouldShowRateTempoRow } from '../shared/lib/rating';
import { COLORS } from '../shared/lib/colors';
import { formatDurationLabel, type ClockTime } from '../shared/lib/dateTime';
import { DraggableSheet } from '../shared/components/DraggableSheet';
import {
  WEEKLY_TARGET_OPTIONS,
  effectiveWeeklyTarget,
  formatReminderTime,
  formatWeeklyTarget,
  isValidReminderTimeInput,
  parseReminderTime,
  reminderTimeChanged,
  reminderTimeOrDefault,
  serializeReminderTime,
  weeklyTargetChanged,
} from '../shared/lib/trainingSchedule';
import { Host, Switch } from '@expo/ui';
import { getRevenueCatStatusCopy, type RevenueCatOperationState, type RevenueCatPlanDetails, type RevenueCatResult } from '../modules/revenueCat';
import { ANALYTICS_CONSENT_UI_ENABLED } from '../shared/constants/posthog';
import { FEEDBACK_MAX_LENGTH, feedbackBody, feedbackLength, type FeedbackResult } from '../shared/lib/feedback';
import { isFeaturebaseFeedbackAvailable } from '../shared/lib/featurebase';
import { confirmDestructive } from '../shared/lib/confirmDestructive';
import { cancelAllReminders, cancelTrialReminder } from '../shared/lib/notifications';
import { IS_DEV_BUILD, resetLocalDataForDev } from '../shared/lib/devLocalReset';

// @expo/ui's root import (Host, Switch above) is universal and web-safe, but
// the swift-ui/modifiers subpath is native-only: its module touches a native
// module at import time unconditionally, which throws and blackscreens the
// entire web bundle if statically imported (even though tint() is only ever
// called on iOS). Lazy-require it, same pattern as getAppleAuthModule in
// supabase/auth.ts, so the web bundle never evaluates it.
let _swiftUiModifiersMod: any = undefined; // eslint-disable-line @typescript-eslint/no-explicit-any
function getTintModifier(color: string): any[] | undefined { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (Platform.OS !== 'ios') return undefined;
  if (_swiftUiModifiersMod === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      _swiftUiModifiersMod = require('@expo/ui/swift-ui/modifiers');
    } catch {
      _swiftUiModifiersMod = null;
    }
  }
  return _swiftUiModifiersMod ? [_swiftUiModifiersMod.tint(color)] : undefined;
}

const DAY_LABELS = SCHEDULED_REP_DAY_LABELS;
type ScheduledIntensity = 'Shallow' | 'Light' | 'Moderate' | 'Deep';

const SCHEDULED_INTENSITY_STOPS: {
  stop: ScheduledIntensity;
  mode: SessionMode;
  depth: 'Deep' | 'Shallow';
}[] = [
  { stop: 'Shallow', mode: 'Light', depth: 'Shallow' },
  { stop: 'Light', mode: 'Light', depth: 'Deep' },
  { stop: 'Moderate', mode: 'Moderate', depth: 'Deep' },
  { stop: 'Deep', mode: 'Intense', depth: 'Deep' },
];

function SettingsLabel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <StatLabel className={`text-xs text-ink-mute ${className}`}>{children}</StatLabel>;
}

function Pill<T extends string>({
  value,
  active,
  onPress,
}: {
  value: T;
  active: boolean;
  onPress: (value: T) => void;
}) {
  const box = active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift';
  const text = active ? 'text-ember' : 'text-ink-mute';
  return (
    <MotionPressable onPress={() => onPress(value)} accessibilityRole="button" accessibilityState={{ selected: active }} className={'rounded-lg border px-3 py-2 ' + box}>
      <Text className={'text-sm font-semibold ' + text}>{value}</Text>
    </MotionPressable>
  );
}

function Toggle({ value, onChange, label, description, disabled = false }: { value: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  return (
    <View className="flex-row items-center justify-between py-3">
      <View className="flex-1 pr-4">
        <Text className="text-sm font-semibold text-ink">{label}</Text>
        {description && <Text className="mt-0.5 text-xs leading-5 text-ink-mute">{description}</Text>}
      </View>
      <Host matchContents accessibilityLabel={label}>
        <Switch
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          modifiers={getTintModifier(COLORS.sage)}
        />
      </Host>
    </View>
  );
}

const SUPPORT_MAILTO = 'mailto:support@focustempo.app';
// Web renders a real mailto anchor; native hands the address to the mail app.
const supportLinkProps = Platform.OS === 'web'
  ? { href: SUPPORT_MAILTO }
  : { onPress: () => {
    void Linking.openURL(SUPPORT_MAILTO).catch(() => {
      Alert.alert('Could not open email', 'Email support@focustempo.app directly.');
    });
  } };

function SignedOutFeedback() {
  return (
    <Card className="mb-5">
      <Text className="text-sm font-semibold text-ink">Sign in to send feedback</Text>
      <Text className="mt-1 text-xs leading-5 text-ink-mute">
        Or email{' '}
        <Text accessibilityRole="link" className="font-semibold text-ember" {...supportLinkProps}>support@focustempo.app</Text>
      </Text>
    </Card>
  );
}

// Keyed to the permanent owner so an account switch discards the previous account's draft.
function FeedbackForm({ feedbackOwnerId, onSubmitFeedback }: {
  feedbackOwnerId: string;
  onSubmitFeedback: (text: string, expectedOwnerId: string) => Promise<FeedbackResult>;
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<'sent' | 'retry' | 'signed_out' | null>(null);
  // A ref, not state: two taps in one frame must not both send.
  const sendingRef = useRef(false);
  const count = feedbackLength(text.trim());
  const body = feedbackBody(text);
  const tooLong = count > FEEDBACK_MAX_LENGTH;

  const send = async () => {
    if (sendingRef.current || body === null) return;
    sendingRef.current = true;
    const sent = text;
    setSending(true);
    setStatus(null);
    try {
      const result = await onSubmitFeedback(sent, feedbackOwnerId);
      if (result.ok) {
        // Clear only what was sent, so text typed while the request was in flight survives.
        setText(current => (current === sent ? '' : current));
        setStatus('sent');
      } else {
        setStatus(result.reason === 'signed_out' ? 'signed_out' : 'retry');
      }
    } catch {
      setStatus('retry');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  return (
    <Card className="mb-5">
      <Text className="text-xs leading-5 text-ink-mute">Private. Only the Tempo team can read this.</Text>
      <View className="mt-3">
        <TextField
          value={text}
          onChangeText={setText}
          multiline
          placeholder="What would make Tempo work better for you?"
          accessibilityLabel="Private feedback"
        />
      </View>
      <View className="mt-2 flex-row items-center gap-3">
        {tooLong && (
          <Text className="flex-1 text-xs leading-5 text-rust">Keep it to {FEEDBACK_MAX_LENGTH} characters or fewer.</Text>
        )}
        <Text className={`ml-auto text-xs ${tooLong ? 'text-rust' : 'text-ink-mute'}`} style={{ fontVariant: ['tabular-nums'] }}>
          {count}/{FEEDBACK_MAX_LENGTH}
        </Text>
      </View>
      {status === 'sent' && (
        <Text accessibilityRole="alert" className="mt-3 text-sm leading-5 text-sage-deep">Thanks. We got your feedback.</Text>
      )}
      {status === 'retry' && (
        <Text accessibilityRole="alert" className="mt-3 text-sm leading-5 text-rust">Couldn't send that. Your text is still here, so you can try again.</Text>
      )}
      {status === 'signed_out' && (
        <Text accessibilityRole="alert" className="mt-3 text-sm leading-5 text-ink-mute">Sign in to send feedback</Text>
      )}
      <Button variant="secondary" onPress={() => { void send(); }} disabled={body === null || sending} className="mt-3">
        {sending ? 'Sending…' : 'Send feedback'}
      </Button>
    </Card>
  );
}

function clockToDate(time: ClockTime): Date {
  const date = new Date();
  date.setHours(time.hour, time.minute, 0, 0);
  return date;
}

// Native uses the same 15-minute spinner as onboarding. Web types a 24-hour time.
// Saving never requests notification permission; the Notifications toggle owns that.
function ReminderTimeSheet({
  visible,
  value,
  onCancel,
  onSave,
}: {
  visible: boolean;
  value: string | undefined;
  onCancel: () => void;
  onSave: (time: ClockTime) => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 760;
  const isWeb = Platform.OS === 'web';
  const [nativeTime, setNativeTime] = useState(() => clockToDate(reminderTimeOrDefault(value)));
  const [webText, setWebText] = useState(() => serializeReminderTime(reminderTimeOrDefault(value)));

  useEffect(() => {
    if (!visible) return;
    setNativeTime(clockToDate(reminderTimeOrDefault(value)));
    setWebText(serializeReminderTime(reminderTimeOrDefault(value)));
  }, [visible, value]);

  const canSave = !isWeb || isValidReminderTimeInput(webText);

  const save = () => {
    if (!canSave) return;
    const time = isWeb
      ? parseReminderTime(webText)
      : { hour: nativeTime.getHours(), minute: nativeTime.getMinutes() };
    if (time) onSave(time);
  };

  return (
    <DraggableSheet
      visible={visible}
      onClose={onCancel}
      presentInModal
      zIndex={95}
      accessibilityLabel="Dismiss reminder time"
      backdropColor="rgba(20,14,10,0.5)"
      sheetClassName="rounded-t-3xl border border-rule bg-paper-lift px-5"
      sheetStyle={{ paddingHorizontal: 20, paddingBottom: Math.max(20, insets.bottom + 12), backgroundColor: COLORS.paperLift, borderColor: COLORS.rule, borderWidth: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}
      grip={(
        <View className="mb-2 flex-row items-center justify-between">
          <MotionPressable
            testID="reminder-time-cancel"
            onPress={onCancel}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            hitSlop={8}
            className="min-h-11 w-16 justify-center"
          >
            <Text className="text-base font-semibold text-ink-mute">Cancel</Text>
          </MotionPressable>
          <Text className="text-lg font-bold text-ink">Reminder time</Text>
          <MotionPressable
            testID="reminder-time-save"
            onPress={save}
            disabled={!canSave}
            accessibilityRole="button"
            accessibilityLabel="Save reminder time"
            accessibilityState={{ disabled: !canSave }}
            hitSlop={8}
            className="min-h-11 w-16 items-end justify-center"
          >
            <Text className={`text-base font-bold ${canSave ? 'text-ember' : 'text-ink-faint'}`}>Save</Text>
          </MotionPressable>
        </View>
      )}
    >
      <View testID="reminder-time-sheet" className="items-center">
        {isWeb ? (
          <View className="items-center py-4">
            <TextField
              value={webText}
              onChangeText={setWebText}
              placeholder="09:00"
              accessibilityLabel="Reminder time, 24-hour"
              maxLength={5}
              className="w-36 text-center"
            />
            <Text className="mt-2 text-xs text-ink-mute">24-hour time, in 15-minute steps.</Text>
          </View>
        ) : (
          <DateTimePicker
            value={nativeTime}
            mode="time"
            display="spinner"
            minuteInterval={15}
            onChange={(_, next) => {
              if (next) setNativeTime(next);
            }}
            style={{ height: compact ? 144 : 154, alignSelf: 'stretch' }}
          />
        )}
      </View>
    </DraggableSheet>
  );
}

export function SettingsView({
  userState,
  onUpdatePreferences,
  onExportData,
  onClearData,
  onBack,
  onManageCategories,
  onUpgrade,
  onRestorePurchases,
  onManageSubscriptions,
  hasPremiumEntitlement = false,
  revenueCatPlanDetails,
  accountEmail,
  hasVerifiedAccount,
  onDeleteAccount,
  onSignOut,
  notificationsPermissionBlocked,
  analyticsConsent,
  analyticsConsentReady,
  analyticsConsentSaving,
  analyticsConsentError,
  analyticsConsentRetryChoice,
  onLoadAnalyticsConsent,
  onUpdateAnalyticsConsent,
  isSignedIn,
  feedbackOwnerId,
  onSubmitFeedback,
  onOpenProductFeedback,
}: {
  userState: UserState;
  onUpdatePreferences: (next: UserPreferences) => void;
  onExportData: (format: 'csv' | 'json') => void | Promise<void>;
  onClearData: () => void;
  onBack?: () => void;
  onManageCategories?: () => void;
  onUpgrade?: (plan: PaywallPlan) => Promise<RevenueCatResult | void>;
  onRestorePurchases?: () => Promise<RevenueCatResult>;
  onManageSubscriptions?: () => Promise<{ status: 'error'; message: string } | undefined>;
  hasPremiumEntitlement?: boolean;
  revenueCatPlanDetails?: RevenueCatPlanDetails | null;
  accountEmail?: string | null;
  hasVerifiedAccount: boolean;
  onDeleteAccount?: () => void | Promise<void>;
  onSignOut?: () => void;
  /** True when the user wants notifications on but the OS is currently blocking delivery (F-014) -- a runtime observation, not the saved preference itself. */
  notificationsPermissionBlocked?: boolean;
  // AppRoot loads and saves analytics consent; these props only render that state.
  analyticsConsent: boolean;
  analyticsConsentReady: boolean;
  analyticsConsentSaving: boolean;
  analyticsConsentError: string | null;
  analyticsConsentRetryChoice: boolean | null;
  onLoadAnalyticsConsent: () => void | Promise<void>;
  onUpdateAnalyticsConsent: (next: boolean) => void | Promise<void>;
  isSignedIn: boolean;
  feedbackOwnerId: string | null;
  onSubmitFeedback: (text: string, expectedOwnerId: string) => Promise<FeedbackResult>;
  onOpenProductFeedback?: () => void;
}) {
  const prefs = userState.preferences || {};
  const premium = isPremiumUser(prefs, hasPremiumEntitlement);
  const accountStatusCopy = accountEmail ? `Signed in as ${accountEmail}` : 'Signed in to your Tempo account';
  const accountDeletionTarget = accountEmail || 'your Tempo account';
  const insets = useSafeAreaInsets();
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallContext, setPaywallContext] = useState<'categories' | 'schedule' | 'export'>('categories');
  const [exportLoading, setExportLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [billingStatus, setBillingStatus] = useState<RevenueCatOperationState>(null);
  const [manageError, setManageError] = useState<string | null>(null);
  const billingActionInProgressRef = useRef(false);
  const [draft, setDraft] = useState<ScheduledRep>({
    id: '',
    hour: 9,
    minute: 0,
    daysOfWeek: [1, 2, 3, 4, 5],
    durationMinutes: 25,
    label: '',
    enabled: true,
  });
  const [showAdd, setShowAdd] = useState(false);
  const [customDurationOpen, setCustomDurationOpen] = useState(false);
  const [editingRepId, setEditingRepId] = useState<string | null>(null);
  const [pendingDeleteRepId, setPendingDeleteRepId] = useState<string | null>(null);
  const [customRoute, setCustomRoute] = useState(prefs.customDefaultEscapeRoute || '');
  const customRouteDirtyRef = useRef(false);
  const [savedVisible, setSavedVisible] = useState(false);
  const [scheduledStop, setScheduledStop] = useState<ScheduledIntensity>('Moderate');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [reminderTimeOpen, setReminderTimeOpen] = useState(false);

  const scheduledReps = prefs.scheduledReps || [];
  const categories = ensureRepCategories(userState);
  const usualRoutes = getDefaultEscapeRoutes(prefs);
  const activeSelectedCategory = selectedCategory && categories.some(category => category.name === selectedCategory)
    ? selectedCategory
    : null;

  const showSaved = () => setSavedVisible(true);

  useEffect(() => {
    if (!savedVisible) return;
    const timer = setTimeout(() => setSavedVisible(false), 2000);
    return () => clearTimeout(timer);
  }, [savedVisible]);

  useEffect(() => {
    if (!customRouteDirtyRef.current) {
      setCustomRoute(prefs.customDefaultEscapeRoute || '');
    }
  }, [prefs.customDefaultEscapeRoute]);

  const updatePref = (patch: Partial<UserPreferences>) => {
    onUpdatePreferences({ ...prefs, ...patch });
    showSaved();
  };

  const saveCustomRoute = () => {
    const trimmed = customRoute.trim();
    if (trimmed === (prefs.customDefaultEscapeRoute || '').trim() && usualRoutes.includes('Other') === Boolean(trimmed)) {
      customRouteDirtyRef.current = false;
      return;
    }
    const withoutOther = usualRoutes.filter(route => route !== 'Other');
    updatePref({
      ...buildDefaultEscapeRoutePatch(trimmed ? [...withoutOther, 'Other'] : withoutOther),
      customDefaultEscapeRoute: trimmed || undefined,
    });
    customRouteDirtyRef.current = false;
  };

  // Unset training days = every day trains; show that as all-selected.
  const trainingDays = prefs.trainingDays && prefs.trainingDays.length > 0 ? prefs.trainingDays : [0, 1, 2, 3, 4, 5, 6];
  const trainingDaysLabel = trainingDays.length === 7
    ? 'Every day'
    : trainingDays.length === 5 && trainingDays.every(d => d >= 1 && d <= 5)
      ? 'Weekdays'
      : trainingDays.map(d => DAY_LABELS[d]).join(' · ');

  const toggleTrainingDay = (day: number) => {
    if (trainingDays.length === 1 && trainingDays.includes(day)) {
      Alert.alert('Pick at least one day', 'Tempo needs at least one training day to schedule reminders.');
      return;
    }
    const next = trainingDays.includes(day)
      ? trainingDays.filter(d => d !== day)
      : [...trainingDays, day].sort((a, b) => a - b);
    updatePref({ trainingDays: next });
  };

  const weeklyTarget = effectiveWeeklyTarget(prefs.trainingFrequency);
  const setWeeklyTarget = (days: number) => {
    // Changes only the weekly target. The reminder days stay as chosen, and
    // handleUpdatePreferences records the change for the current week.
    if (!weeklyTargetChanged(prefs.trainingFrequency, days)) return;
    updatePref({ trainingFrequency: days });
  };

  const saveReminderTime = (time: ClockTime) => {
    setReminderTimeOpen(false);
    // The Notifications toggle owns permission, so saving a time never prompts.
    // The reminder reconcile effect rebuilds the morning nudge after this write.
    if (prefs.morningReminderEnabled !== false && !reminderTimeChanged(prefs.trainingTime, time)) return;
    updatePref({ trainingTime: serializeReminderTime(time), morningReminderEnabled: true });
  };

  const toggleDay = (day: number) => {
    setDraft(prev => ({
      ...prev,
      daysOfWeek: prev.daysOfWeek.includes(day)
        ? prev.daysOfWeek.filter(d => d !== day)
        : [...prev.daysOfWeek, day].sort((a, b) => a - b),
    }));
  };

  const adjustTime = (hourDelta: number, minuteDelta: number) => {
    setDraft(prev => {
      let m = prev.minute + minuteDelta;
      let h = prev.hour + hourDelta;
      if (m >= 60) { h += 1; m -= 60; }
      if (m < 0) { h -= 1; m += 60; }
      h = ((h % 24) + 24) % 24;
      return { ...prev, hour: h, minute: m };
    });
  };

  const resetDraftState = () => {
    setDraft({ id: '', hour: 9, minute: 0, daysOfWeek: [1, 2, 3, 4, 5], durationMinutes: 25, label: '', enabled: true });
    setScheduledStop('Moderate');
    setSelectedCategory(null);
    setEditingRepId(null);
  };

  const openEdit = (rep: ScheduledRep) => {
    setDraft({ ...rep });
    const intensity = SCHEDULED_INTENSITY_STOPS.find(s => s.mode === rep.mode && s.depth === rep.depth) || SCHEDULED_INTENSITY_STOPS[2];
    setScheduledStop(intensity.stop);
    setSelectedCategory(rep.category || null);
    setEditingRepId(rep.id);
    setShowAdd(true);
  };

  const addRep = () => {
    if (draft.daysOfWeek.length === 0) {
      Alert.alert('Pick at least one day', 'A schedule needs a day to fire on.');
      return;
    }
    const intensity = SCHEDULED_INTENSITY_STOPS.find(item => item.stop === scheduledStop) || SCHEDULED_INTENSITY_STOPS[2];
    const saved: ScheduledRep = {
      ...draft,
      id: editingRepId || createId(),
      mode: intensity.mode,
      depth: intensity.depth,
      category: activeSelectedCategory || undefined,
      escapeRoute: undefined,
    };
    updatePref({
      scheduledReps: editingRepId
        ? scheduledReps.map(r => r.id === editingRepId ? saved : r)
        : [...scheduledReps, saved],
    });
    setShowAdd(false);
    resetDraftState();
  };

  const draftIntensity = SCHEDULED_INTENSITY_STOPS.find(s => s.stop === scheduledStop) || SCHEDULED_INTENSITY_STOPS[2];
  const draftCost = Math.round(draft.durationMinutes * getLoadFactor(draftIntensity.mode, draftIntensity.depth));
  const totalPts = getDailyCapacityPoints(userState.sessions, premium);
  const usedPts = Math.max(0, Math.round(calculateDailyLoad(userState.sessions)));
  const currentPts = Math.max(0, totalPts - usedPts);
  const drainPct = totalPts > 0 ? Math.round((Math.min(draftCost, currentPts) / totalPts) * 100) : 0;

  const openCustomDuration = () => setCustomDurationOpen(true);

  const applyCustomDuration = (minutes: number) => {
    setDraft(prev => ({ ...prev, durationMinutes: minutes }));
  };

  const repPendingDelete = scheduledReps.find(r => r.id === pendingDeleteRepId) || null;

  const requestRemoveRep = (id: string) => {
    // Only ever track one pending deletion, so repeat taps cannot stack
    // confirmations or leave a stale id pointing at a different rep.
    setPendingDeleteRepId(prev => (prev === null ? id : prev));
  };

  const cancelRemoveRep = () => setPendingDeleteRepId(null);

  const confirmRemoveRep = () => {
    const id = pendingDeleteRepId;
    setPendingDeleteRepId(null);
    if (!id) return;
    const next = removeScheduledRep(scheduledReps, id);
    if (next === scheduledReps) return;
    // updatePref persists prefs, and the scheduled-rep notification requests are
    // rebuilt from prefs.scheduledReps, so the removed rep's reminders go too.
    updatePref({ scheduledReps: next });
  };

  const toggleRepEnabled = (id: string) => {
    updatePref({
      scheduledReps: scheduledReps.map(r => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
    });
  };

  const toggleUsualRoute = (route: EscapeRoute) => {
    const next = usualRoutes.includes(route)
      ? usualRoutes.filter(item => item !== route)
      : [...usualRoutes, route];
    if (route === 'Other' && !next.includes('Other')) {
      setCustomRoute('');
      updatePref({
        ...buildDefaultEscapeRoutePatch(next),
        customDefaultEscapeRoute: undefined,
      });
      return;
    }
    updatePref({
      ...buildDefaultEscapeRoutePatch(next),
      customDefaultEscapeRoute: route === 'Other' ? (customRoute.trim() || undefined) : prefs.customDefaultEscapeRoute,
    });
  };

  const runExport = (format: 'csv' | 'json') => {
    setExportLoading(true);
    Promise.resolve(onExportData(format))
      .catch(() => {
        Alert.alert('Export failed', 'Something went wrong while exporting. Please try again.');
      })
      .finally(() => setExportLoading(false));
  };

  const handleManageSubscriptions = async () => {
    if (!onManageSubscriptions) return;
    setManageError(null);
    const failure = await onManageSubscriptions();
    if (failure) setManageError(failure.message);
  };

  const handleRestorePurchases = async () => {
    if (!onRestorePurchases || billingActionInProgressRef.current) return;
    billingActionInProgressRef.current = true;
    setBillingStatus({ status: 'restoring' });
    try {
      setBillingStatus(await onRestorePurchases());
    } catch {
      setBillingStatus({ status: 'error', message: 'We could not restore purchases. Please try again.' });
    } finally {
      billingActionInProgressRef.current = false;
    }
  };

  return (
    <View className="flex-1">
      <Screen>
      {onBack && (
        <View className="mb-4">
          <IconButton icon={ArrowLeft} label="Back to You" onPress={onBack} />
        </View>
      )}
      <View className="mb-5">
        <Text className="text-3xl font-semibold text-ink">How you train</Text>
        <AppText className="text-ink-mute">Tune Tempo to fit your actual day.</AppText>
      </View>

      <SettingsLabel>Rep categories</SettingsLabel>
      <Card className="mb-5">
        <MotionPressable
          onPress={() => {
            if (premium) {
              onManageCategories?.();
            } else {
              setPaywallContext('categories');
              setPaywallOpen(true);
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={premium ? 'Manage rep categories' : 'Rep categories, Premium feature'}
          className="flex-row items-center justify-between py-1"
        >
          <View className="flex-1 flex-row items-center gap-3">
            {premium ? (
              <View className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper">
                <FolderKanban size={16} color="#a33028" />
              </View>
            ) : (
              <PremiumSignalIcon size={16} />
            )}
            <View className="flex-1">
              <Text className="text-sm font-semibold text-ink">Categories</Text>
              <Text className="mt-0.5 text-xs text-ink-mute">
                {premium ? 'Tag reps and see return rate by category.' : 'Unlock return patterns by category.'}
              </Text>
            </View>
          </View>
          <Text className={`text-xs font-semibold ${premium ? 'text-ink-mute' : 'text-ember'}`}>{premium ? 'Manage' : 'Unlock pattern'}</Text>
        </MotionPressable>
      </Card>

      <SettingsLabel>Training days</SettingsLabel>
      <Card className="mb-5">
        <View className="mb-3 flex-row items-center gap-3">
          <View className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper">
            <CalendarDays size={16} color="#5c8567" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-semibold text-ink">{trainingDaysLabel}</Text>
            <Text className="mt-0.5 text-xs text-ink-mute">Recovery is part of training. Pick the days you want Tempo to nudge.</Text>
          </View>
        </View>
        <View className="flex-row gap-1.5">
          {DAY_LABELS.map((label, day) => {
            const active = trainingDays.includes(day);
            return (
              <MotionPressable
                key={day}
                onPress={() => toggleTrainingDay(day)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                className={'flex-1 items-center rounded-lg border py-2 ' + (active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')}
              >
                <Text className={'text-xs font-bold ' + (active ? 'text-ember' : 'text-ink-faint')}>{label}</Text>
              </MotionPressable>
            );
          })}
        </View>
        <View className="my-4 h-px bg-rule" />
        <View className="flex-row items-center justify-between">
          <Text className="text-sm font-semibold text-ink">Weekly target</Text>
          <Text className="text-sm font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{formatWeeklyTarget(weeklyTarget)}</Text>
        </View>
        <Text className="mt-0.5 text-xs leading-5 text-ink-mute">
          Days you aim to train each week. Changes apply this week. Reminder days stay as selected above.
        </Text>
        <View className="mt-3 flex-row gap-1.5">
          {WEEKLY_TARGET_OPTIONS.map(days => {
            const selected = days === weeklyTarget;
            return (
              <MotionPressable
                key={days}
                testID={`weekly-target-option-${days}`}
                onPress={() => setWeeklyTarget(days)}
                accessibilityRole="button"
                accessibilityLabel={`${days}× / week`}
                accessibilityState={{ selected }}
                className={'min-h-11 flex-1 items-center justify-center rounded-lg border ' + (selected ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')}
              >
                <Text className={'text-xs font-bold ' + (selected ? 'text-ember' : 'text-ink-faint')}>{days}</Text>
              </MotionPressable>
            );
          })}
        </View>
        <View className="my-4 h-px bg-rule" />
        <MotionPressable
          testID="reminder-time-row"
          onPress={() => setReminderTimeOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={prefs.morningReminderEnabled === false ? 'Morning training reminder off' : `Morning training reminder time ${formatReminderTime(prefs.trainingTime)}`}
          accessibilityHint="Choose when your morning nudge arrives on training days."
          className="min-h-12 flex-row items-center gap-3"
        >
          <View className="flex-1">
            <Text className="text-sm font-semibold text-ink">Reminder time</Text>
            <Text className="mt-0.5 text-xs text-ink-mute">
              {prefs.morningReminderEnabled === false ? 'Morning nudge off. Choose a time to turn it on.' : prefs.trainingTime ? 'Morning nudge on each training day.' : 'Default. Morning nudge on each training day.'}
            </Text>
          </View>
          <Text className="text-sm font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{prefs.morningReminderEnabled === false ? 'Off' : formatReminderTime(prefs.trainingTime)}</Text>
          <ChevronRight size={18} color={COLORS.inkSoft} />
        </MotionPressable>
        <Toggle
          label="Morning training reminder"
          description="Other nudges are unaffected."
          value={prefs.morningReminderEnabled !== false}
          onChange={value => updatePref({ morningReminderEnabled: value })}
        />
      </Card>

      <SettingsLabel>Usual escape routes</SettingsLabel>
      <Card className="mb-5">
        <View className="mb-3 flex-row items-center gap-3">
          <View className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper">
            <RouteIcon size={16} color={COLORS.rust} />
          </View>
          <View className="flex-1">
            {usualRoutes.length > 0 ? (
              <Text className="text-sm font-semibold text-ink">
                {usualRoutes.map(route => route === 'Other' && prefs.customDefaultEscapeRoute ? prefs.customDefaultEscapeRoute : route).join(', ')}
              </Text>
            ) : (
              <Text className="text-sm italic text-ink-mute">Tap to set what usually pulls you out</Text>
            )}
            <Text className="mt-0.5 text-xs leading-5 text-ink-mute">Shown first when you log what actually pulled you.</Text>
          </View>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {ESCAPE_ROUTES.filter(item => item !== 'None').map(item => (
            <Pill
              key={item}
              value={item as EscapeRoute}
              active={usualRoutes.includes(item)}
              onPress={toggleUsualRoute}
            />
          ))}
        </View>
        <View className="mt-3">
          <TextField
            value={customRoute}
            onChangeText={value => {
              customRouteDirtyRef.current = true;
              setCustomRoute(value);
            }}
            onBlur={saveCustomRoute}
            placeholder="Custom escape route"
          />
        </View>
      </Card>

      <SettingsLabel>Feedback</SettingsLabel>
      <Card className="mb-5">
        <Toggle
          label="Sound on rep complete"
          description="A soft chime when the timer hits zero."
          value={prefs.soundEnabled !== false}
          onChange={v => updatePref({ soundEnabled: v })}
        />
        <View className="h-px bg-rule" />
        <Toggle
          label="Haptics"
          description="Vibration feedback for rep milestones and urges."
          value={prefs.hapticsEnabled !== false}
          onChange={v => updatePref({ hapticsEnabled: v })}
        />
        <View className="h-px bg-rule" />
        <Toggle
          label="Notifications"
          // Truthfully explains blocked delivery (F-014) without touching the
          // saved preference itself -- the toggle keeps reflecting the user's
          // actual intent even while the OS is currently blocking delivery.
          description={
            notificationsPermissionBlocked
              ? 'Blocked in system Settings -- enable notifications there for reminders to work.'
              : 'Daily nudges + scheduled reps. Mobile only.'
          }
          value={prefs.notificationsEnabled === true}
          onChange={v => updatePref({ notificationsEnabled: v, notificationsAsked: true })}
        />
        <View className="h-px bg-rule" />
        <Toggle
          label="Idle rep reminder"
          description="One gentle nudge if a rep is still running long after its target. Off by default."
          value={prefs.idleReminderEnabled === true}
          onChange={v => updatePref({ idleReminderEnabled: v })}
        />
        <View className="h-px bg-rule" />
        <Toggle
          label="Urge check on return"
          description="If you leave the app and come back, a quick optional check: did an urge pull you away? Never affects a rep's score."
          value={prefs.leaveMirrorEnabled !== false}
          onChange={v => updatePref({ leaveMirrorEnabled: v })}
        />
      </Card>

      {isFeaturebaseFeedbackAvailable() && onOpenProductFeedback && (
        <>
          <SettingsLabel>Product feedback</SettingsLabel>
          <Card className="mb-5">
            <MotionPressable
              onPress={onOpenProductFeedback}
              accessibilityRole="button"
              accessibilityLabel="Share product feedback"
              className="flex-row items-center gap-3 py-3"
            >
              <View className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper">
                <Lightbulb size={16} color={COLORS.ember} />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-ink">Share product feedback</Text>
                <Text className="mt-0.5 text-xs text-ink-mute">Suggest an idea for Tempo. Ideas may be visible to other portal visitors.</Text>
              </View>
              <ChevronRight size={18} color={COLORS.inkSoft} />
            </MotionPressable>
          </Card>
        </>
      )}

      <SettingsLabel>Scheduled reps</SettingsLabel>
      <Card className="mb-3">
        {scheduledReps.length === 0 && (
          <Text className="mb-3 text-sm text-ink-mute">No scheduled reps yet. Add one to plan the exact rep before it starts.</Text>
        )}
        {scheduledReps.map((rep, idx) => {
          const repCategory = findCategoryByName(categories, rep.category);
          return (
            <View key={rep.id} className={`py-3 ${idx === scheduledReps.length - 1 ? '' : 'border-b border-rule'}`}>
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-1">
                  <View className="flex-row items-center gap-1.5">
                    <Text className="text-sm font-bold text-ink" numberOfLines={1}>
                      {getScheduledRepName(rep)}
                    </Text>
                    {repCategory && (
                      <View
                        className="flex-row items-center gap-1 self-start rounded-full border px-1.5 py-0.5"
                        style={{ borderColor: `${repCategory.color}66`, backgroundColor: `${repCategory.color}1A` }}
                      >
                        <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: repCategory.color }} />
                        <Text className="text-xs font-semibold text-ink-mute" numberOfLines={1}>{repCategory.name}</Text>
                      </View>
                    )}
                  </View>
                  <Text className="mt-0.5 text-xs text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                    {formatScheduledRepTime(rep)} · {formatDurationLabel(rep.durationMinutes)} · {formatScheduledRepDays(rep, ' · ')}
                  </Text>
                </View>
                <View className="flex-row items-center gap-3">
                  <MotionPressable onPress={() => toggleRepEnabled(rep.id)} accessibilityRole="switch" accessibilityState={{ checked: rep.enabled }}>
                    <View className={'h-6 w-10 rounded-full p-0.5 ' + (rep.enabled ? 'bg-sage' : 'bg-rule')}>
                      <View className={'h-5 w-5 rounded-full bg-paper ' + (rep.enabled ? 'self-end' : 'self-start')} />
                    </View>
                  </MotionPressable>
                  <MotionPressable
                    onPress={() => openEdit(rep)}
                    accessibilityRole="button"
                    accessibilityLabel="Edit scheduled rep"
                    className="h-8 w-8 items-center justify-center"
                  >
                    <Pencil size={16} color={COLORS.inkSoft} />
                  </MotionPressable>
                  <MotionPressable
                    onPress={() => requestRemoveRep(rep.id)}
                    accessibilityRole="button"
                    accessibilityLabel="Delete scheduled rep"
                    className="h-8 w-8 items-center justify-center"
                  >
                    <Trash2 size={16} color={COLORS.rust} />
                  </MotionPressable>
                </View>
              </View>
            </View>
          );
        })}
        <MotionPressable
          onPress={() => {
            if (premium) {
              setShowAdd(true);
            } else {
              setPaywallContext('schedule');
              setPaywallOpen(true);
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={premium ? 'Add scheduled rep' : 'Scheduled reps, Premium feature'}
          className={`mt-3 flex-row items-center justify-center gap-2 rounded-xl border py-3 ${premium ? 'border-dashed border-rule' : 'border-ember/30 bg-ember/8'}`}
        >
          {premium ? <Plus size={16} color={COLORS.ink} /> : <PremiumSignalIcon size={14} />}
          <Text className={`text-sm font-bold ${premium ? 'text-ink' : 'text-ember'}`}>{premium ? 'Add scheduled rep' : 'Train with scheduled reps'}</Text>
        </MotionPressable>

        <Modal
          visible={showAdd}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => { setShowAdd(false); resetDraftState(); }}
          // `onRequestClose` only covers the Android back button. iOS's own
          // swipe-to-dismiss gesture on a pageSheet modal doesn't fire it,
          // so it left `showAdd` stuck true with the sheet permanently
          // unopenable again until unrelated state changed (F-084).
          onDismiss={() => { setShowAdd(false); resetDraftState(); }}
        >
          <View className="flex-1 bg-paper" style={{ paddingTop: insets.top }}>
            <View className="flex-row items-center gap-3 border-b border-rule px-4 py-3">
              <MotionPressable onPress={() => { setShowAdd(false); resetDraftState(); }} accessibilityRole="button" accessibilityLabel="Back" className="h-9 w-9 items-center justify-center">
                <ArrowLeft size={20} color={COLORS.ink} />
              </MotionPressable>
              <Text className="text-base font-bold text-ink">{editingRepId ? 'Edit scheduled rep' : 'Add scheduled rep'}</Text>
            </View>

            <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
              <SettingsLabel>Name</SettingsLabel>
              <View className="mb-5">
                <TextField
                  value={draft.label || ''}
                  onChangeText={value => setDraft(prev => ({ ...prev, label: value }))}
                  placeholder="What are you working on?"
                  multiline
                />
              </View>

              <SettingsLabel>Time</SettingsLabel>
              {Platform.OS === 'web' ? (
                <View className="mb-5 flex-row items-center justify-center gap-3">
                  <MotionPressable onPress={() => adjustTime(-1, 0)} className="h-10 w-10 items-center justify-center rounded-lg border border-rule bg-paper-lift" accessibilityRole="button">
                    <Text className="text-lg text-ink">−h</Text>
                  </MotionPressable>
                  <Text className="text-2xl font-bold text-ink" style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], lineHeight: 32, paddingBottom: 4 }}>
                    {String(draft.hour).padStart(2, '0')}:{String(draft.minute).padStart(2, '0')}
                  </Text>
                  <MotionPressable onPress={() => adjustTime(1, 0)} className="h-10 w-10 items-center justify-center rounded-lg border border-rule bg-paper-lift" accessibilityRole="button">
                    <Text className="text-lg text-ink">+h</Text>
                  </MotionPressable>
                  <MotionPressable onPress={() => adjustTime(0, -5)} className="h-10 w-10 items-center justify-center rounded-lg border border-rule bg-paper-lift" accessibilityRole="button">
                    <Text className="text-lg text-ink">−5</Text>
                  </MotionPressable>
                  <MotionPressable onPress={() => adjustTime(0, 5)} className="h-10 w-10 items-center justify-center rounded-lg border border-rule bg-paper-lift" accessibilityRole="button">
                    <Text className="text-lg text-ink">+5</Text>
                  </MotionPressable>
                </View>
              ) : (
                <DateTimePicker
                  value={(() => { const d = new Date(); d.setHours(draft.hour, draft.minute, 0, 0); return d; })()}
                  mode="time"
                  display="spinner"
                  minuteInterval={5}
                  onChange={(_, d) => {
                    if (!d) return;
                    setDraft(prev => ({ ...prev, hour: d.getHours(), minute: d.getMinutes() }));
                  }}
                />
              )}

              <SettingsLabel>Days</SettingsLabel>
              <View className="mb-5 flex-row gap-1.5">
                {DAY_LABELS.map((label, day) => (
                  <MotionPressable
                    key={day}
                    onPress={() => toggleDay(day)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: draft.daysOfWeek.includes(day) }}
                    className={'flex-1 items-center rounded-lg border py-2 ' + (draft.daysOfWeek.includes(day) ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')}
                  >
                    <Text className={'text-xs font-bold ' + (draft.daysOfWeek.includes(day) ? 'text-ember' : 'text-ink-mute')}>{label}</Text>
                  </MotionPressable>
                ))}
              </View>

              <SettingsLabel>Duration</SettingsLabel>
              <View className="mb-5 flex-row flex-wrap gap-2">
                {[10, 15, 25, 45, 60].map(item => (
                  <MotionPressable
                    key={item}
                    onPress={() => setDraft(prev => ({ ...prev, durationMinutes: item }))}
                    accessibilityRole="button"
                    accessibilityState={{ selected: draft.durationMinutes === item }}
                    className={'rounded-lg border px-3 py-2 ' + (draft.durationMinutes === item ? 'border-ember bg-ember' : 'border-rule bg-paper-lift')}
                  >
                    <Text className={draft.durationMinutes === item ? 'font-semibold text-paper' : 'font-semibold text-ink-mute'} style={{ fontVariant: ['tabular-nums'] }}>
                      {formatDurationLabel(item)}
                    </Text>
                  </MotionPressable>
                ))}
                {![10, 15, 25, 45, 60].includes(draft.durationMinutes) && (
                  <View className="rounded-lg border border-ember bg-ember px-3 py-2">
                    <Text className="font-semibold text-paper" style={{ fontVariant: ['tabular-nums'] }}>{formatDurationLabel(draft.durationMinutes)}</Text>
                  </View>
                )}
                <MotionPressable onPress={openCustomDuration} accessibilityRole="button" className="rounded-lg border border-rule bg-paper-lift px-3 py-2">
                  <Text className="font-semibold text-ink-mute">Custom…</Text>
                </MotionPressable>
              </View>

              <Text className="mb-5 -mt-2 text-xs text-ink-mute">
                ~{draftCost} Focus Tank pts · {drainPct}% of daily capacity
              </Text>

              <SettingsLabel>Depth mode</SettingsLabel>
              <View className="mb-5 flex-row gap-1.5">
                {SCHEDULED_INTENSITY_STOPS.map(item => {
                  const active = scheduledStop === item.stop;
                  return (
                    <MotionPressable
                      key={item.stop}
                      onPress={() => setScheduledStop(item.stop)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      className={'flex-1 items-center rounded-lg border px-1 py-2 ' + (active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')}
                    >
                      <Text className={'text-xs font-bold ' + (active ? 'text-ember' : 'text-ink-mute')}>{item.stop}</Text>
                    </MotionPressable>
                  );
                })}
              </View>

              <CategoryPickerSection
                categories={categories}
                selectedName={activeSelectedCategory}
                onSelect={setSelectedCategory}
                preferences={userState.preferences}
                hasPremiumEntitlement={hasPremiumEntitlement}
                onLockedPress={() => {
                  setPaywallContext('categories');
                  setPaywallOpen(true);
                }}
              />

              <View className="mt-2 flex-row gap-3">
                <Button variant="teal" onPress={addRep} className="flex-1">{editingRepId ? 'Save' : 'Add'}</Button>
                <Button variant="secondary" onPress={() => { setShowAdd(false); resetDraftState(); }} className="flex-1">Cancel</Button>
              </View>
            </ScrollView>
          </View>
        </Modal>
      </Card>
      {Platform.OS === 'web' && (
        <AppText className="mb-5 px-1 text-xs leading-5 text-ink-mute">
          Note: reminders only fire on the iOS/Android app. The web preview is for layout.
        </AppText>
      )}

      <AppText className="mb-5 px-1 text-xs leading-5 text-ink-mute">
        More settings below. Scroll for data export and reset.
      </AppText>

      {hasVerifiedAccount && (onSignOut || onDeleteAccount) && (
        <>
          <SettingsLabel>Account</SettingsLabel>
          <Card className="mb-5">
            {onSignOut && (
              <MotionPressable
                onPress={() => {
                  Alert.alert(
                    'Sign out?',
                    premium
                      ? 'Premium turns off on this phone. Your plan stays on your account.'
                      : "You'll need to sign in again to sync your data.",
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Sign out', style: 'destructive', onPress: onSignOut },
                    ],
                  );
                }}
                accessibilityRole="button"
                accessibilityLabel="Sign out"
                className="py-3"
              >
                <Text className="text-sm font-semibold text-ink">Sign out</Text>
                <Text className="mt-0.5 text-xs text-ink-mute">{accountStatusCopy}</Text>
              </MotionPressable>
            )}
            {onDeleteAccount && (
              <MotionPressable
                onPress={() => {
                  if (deleteLoading) return;
                  Alert.alert(
                    'Delete your account?',
                    `This permanently deletes ${accountDeletionTarget} and everything synced to it: reps, urges, reflections, challenges, and settings. This cannot be undone.`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Continue',
                        style: 'destructive',
                        onPress: () => {
                          Alert.alert(
                            'Are you sure?',
                            'Your account and all its data will be permanently deleted. There is no way to recover it.',
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Delete account',
                                style: 'destructive',
                                onPress: async () => {
                                  setDeleteLoading(true);
                                  try {
                                    await onDeleteAccount();
                                  } finally {
                                    setDeleteLoading(false);
                                  }
                                },
                              },
                            ],
                          );
                        },
                      },
                    ],
                  );
                }}
                disabled={deleteLoading}
                accessibilityRole="button"
                accessibilityLabel="Delete account"
                className="flex-row items-center gap-3 py-3"
              >
                <View className="h-9 w-9 items-center justify-center rounded-lg border border-rust/40 bg-rust/10">
                  {deleteLoading ? (
                    <ActivityIndicator size="small" color={COLORS.rust} />
                  ) : (
                    <Trash2 size={16} color={COLORS.rust} />
                  )}
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-rust">Delete account</Text>
                  <Text className="mt-0.5 text-xs text-ink-mute">Permanently deletes {accountDeletionTarget} and all synced data.</Text>
                </View>
              </MotionPressable>
            )}
          </Card>
        </>
      )}

      {hasPremiumEntitlement && onManageSubscriptions && (
        <>
          <SettingsLabel>Subscription</SettingsLabel>
          <Card className="mb-5">
            <MotionPressable
              onPress={handleManageSubscriptions}
              accessibilityRole="button"
              accessibilityLabel="Manage subscription"
              accessibilityHint="Opens Apple's subscription settings, where you can cancel or change your plan"
              className="min-h-12 flex-row items-center gap-3 py-3"
            >
              <View className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper">
                <CreditCard size={16} color="#a33028" />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-ink">Manage subscription</Text>
                <Text className="mt-0.5 text-xs leading-4 text-ink-mute">Cancel or change your plan</Text>
                {manageError && (
                  <Text accessibilityLiveRegion="polite" className="mt-1 text-xs leading-4 text-rust">{manageError}</Text>
                )}
              </View>
              <ChevronRight size={16} color={COLORS.inkSoft} />
            </MotionPressable>
          </Card>
        </>
      )}

      <SettingsLabel>Your data</SettingsLabel>
      <Card className="mb-5">
        {ANALYTICS_CONSENT_UI_ENABLED && (
          <>
            {analyticsConsentReady ? (
              <Toggle
                value={analyticsConsent}
                onChange={next => { void onUpdateAnalyticsConsent(next); }}
                label="Share app analytics"
                disabled={analyticsConsentSaving}
              />
            ) : analyticsConsentError ? (
              <View className="py-3">
                <Text accessibilityRole="alert" className="text-sm leading-5 text-rust">{analyticsConsentError}</Text>
                <Button variant="secondary" onPress={() => { void onLoadAnalyticsConsent(); }} className="mt-2">Retry</Button>
              </View>
            ) : (
              <View className="flex-row items-center gap-2 py-3">
                <ActivityIndicator size="small" color={COLORS.inkSoft} />
                <Text className="text-sm text-ink-mute">Loading saved analytics choice…</Text>
              </View>
            )}
            <View className="mb-4 gap-2">
              {/* Only a signed-in account reaches PostHog: AppRoot sets it as the analytics owner. */}
              {isSignedIn ? (
                <>
                  <Text className="text-sm leading-5 text-ink-mute">When this is on, PostHog receives a random analytics ID, screen names, onboarding steps, basic app-use events, app error types but not their messages, and limited events about reps, urges, and returns.</Text>
                  <Text className="text-sm leading-5 text-ink-mute">Events use broad duration and outcome categories, plus app version and device platform.</Text>
                  <Text className="text-sm leading-5 text-ink-mute">Our server keeps a private record linking your account to this random analytics ID so we can find it if you delete your account.</Text>
                  <Text className="text-sm leading-5 text-ink-mute">Your goals, notes, escape routes, account IDs, emails, and free text are not sent. You can turn this off any time in Settings.</Text>
                </>
              ) : (
                <Text className="text-sm leading-5 text-ink-mute">Sign in to share analytics. Until you do, PostHog receives nothing, even when this is on. You can turn this off any time in Settings.</Text>
              )}
            </View>
            {analyticsConsentReady && analyticsConsentError && (
              <View className="mb-3">
                <Text accessibilityRole="alert" className="text-sm leading-5 text-rust">{analyticsConsentError}</Text>
                {analyticsConsentRetryChoice !== null && (
                  <Button
                    variant="secondary"
                    disabled={analyticsConsentSaving}
                    onPress={() => { void onUpdateAnalyticsConsent(analyticsConsentRetryChoice); }}
                    className="mt-2"
                  >
                    Retry
                  </Button>
                )}
              </View>
            )}
            <View className="h-px bg-rule" />
          </>
        )}
        <MotionPressable
          onPress={() => {
            if (exportLoading) return;
            if (!premium) {
              setPaywallContext('export');
              setPaywallOpen(true);
              return;
            }
            if (Platform.OS === 'web') {
              // Web: show simple picker via window.confirm since Alert.prompt is iOS-only
              const useCSV = (globalThis as any)?.confirm?.('Export as CSV?\n\nPress OK for CSV, Cancel for JSON.');
              const format = useCSV ? 'csv' : 'json';
              runExport(format);
            } else {
              Alert.alert(
                'Export rep history',
                'Choose a format',
                [
                  {
                    text: 'CSV',
                    onPress: () => runExport('csv'),
                  },
                  {
                    text: 'JSON',
                    onPress: () => runExport('json'),
                  },
                  { text: 'Cancel', style: 'cancel' },
                ],
              );
            }
          }}
          disabled={exportLoading}
          accessibilityRole="button"
          accessibilityLabel={premium ? 'Export rep history' : 'Export rep history. Premium only'}
          className="flex-row items-start justify-between py-3"
        >
          <View className="flex-1 flex-row items-start gap-3">
            {exportLoading ? (
              <View className="mt-0.5 h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper">
                <ActivityIndicator size="small" color="#a37a4f" />
              </View>
            ) : premium ? (
              <View className="mt-0.5 h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper">
                <Download size={16} color={COLORS.ink} />
              </View>
            ) : (
              <PremiumSignalIcon size={14} />
            )}
            <View className="flex-1">
              <Text className={`text-sm font-semibold ${premium ? 'text-ink' : 'text-ink'}`}>Export rep history</Text>
              <Text className="mt-0.5 text-xs text-ink-mute">
                {premium ? 'Download your reps as CSV or JSON.' : 'Unlock portable CSV and JSON history for deeper review.'}
              </Text>
            </View>
          </View>
        </MotionPressable>
        <View className="h-px bg-rule" />
        <MotionPressable
          onPress={() => {
            Alert.alert(
              'Reset training history?',
              'This removes every rep, urge, reflection, and challenge. Onboarding stays in place. This cannot be undone.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Reset history', style: 'destructive', onPress: onClearData },
              ],
            );
          }}
          accessibilityRole="button"
          className="flex-row items-center gap-3 py-3"
        >
          <View className="h-9 w-9 items-center justify-center rounded-lg border border-rust/40 bg-rust/10">
            <Trash2 size={16} color={COLORS.rust} />
          </View>
          <View>
            <Text className="text-sm font-semibold text-rust">Reset training history</Text>
            <Text className="mt-0.5 text-xs text-ink-mute">Removes reps, urges, reflections, and challenges.</Text>
          </View>
        </MotionPressable>
      </Card>

      <SettingsLabel>Send feedback</SettingsLabel>
      {isSignedIn && feedbackOwnerId
        ? <FeedbackForm key={feedbackOwnerId} feedbackOwnerId={feedbackOwnerId} onSubmitFeedback={onSubmitFeedback} />
        : <SignedOutFeedback />}

      <SettingsLabel>About</SettingsLabel>
      <Card className="mb-5">
        {shouldShowRateTempoRow(Platform.OS) && (
          <MotionPressable
            onPress={() => {
              handleRateTempoPress(openAppStoreReviewPage, (title, message) => Alert.alert(title, message));
            }}
            accessibilityRole="button"
            accessibilityLabel="Rate Tempo on the App Store"
            className="flex-row items-center gap-3 py-3"
          >
            <View className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper">
              <Star size={16} color="#a37a4f" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-ink">Rate Tempo</Text>
              <Text className="mt-0.5 text-xs text-ink-mute">Leave a review on the App Store.</Text>
            </View>
          </MotionPressable>
        )}
        {onRestorePurchases && (
          <>
            {shouldShowRateTempoRow(Platform.OS) && <View className="my-1 h-px bg-rule" />}
            <MotionPressable
              onPress={handleRestorePurchases}
              disabled={billingStatus?.status === 'restoring'}
              accessibilityRole="button"
              accessibilityState={{ busy: billingStatus?.status === 'restoring' }}
              className="min-h-12 flex-row items-center gap-3 py-3"
            >
              <View className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper">
                <RotateCcw size={16} color="#a33028" />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-ink">{billingStatus?.status === 'restoring' ? 'Restoring purchases…' : 'Restore purchases'}</Text>
                <Text className="mt-0.5 text-xs text-ink-mute">Check purchases made with your Apple ID.</Text>
                {billingStatus && (
                  <Text accessibilityLiveRegion="polite" className="mt-1 text-xs leading-4 text-ink-mute">
                    {getRevenueCatStatusCopy(billingStatus.status, billingStatus.message)}
                  </Text>
                )}
              </View>
            </MotionPressable>
          </>
        )}
      </Card>

      {IS_DEV_BUILD && Platform.OS !== 'web' && (
        <>
          <SettingsLabel>Developer</SettingsLabel>
          <Card className="mb-5">
            <MotionPressable
              onPress={() => {
                confirmDestructive({
                  title: 'Reset local data?',
                  message: 'Clears all Tempo data saved on this phone and reloads the app. If you are signed in, your account data can sync back.',
                  confirmLabel: 'Reset',
                  onConfirm: () => {
                    void resetLocalDataForDev({
                      isDevBuild: IS_DEV_BUILD,
                      isWeb: Platform.OS === 'web',
                      cancelScheduledReminders: async () => {
                        await cancelAllReminders();
                        await cancelTrialReminder();
                      },
                      listStorageKeys: () => AsyncStorage.getAllKeys(),
                      removeStorageKeys: keys => AsyncStorage.multiRemove([...keys]),
                      reloadApp: () => DevSettings.reload(),
                      onWarning: (message, error) => console.warn(message, error),
                    }).catch((error: unknown) => {
                      const message = error instanceof Error ? error.message : 'Unknown error';
                      Alert.alert('Reset failed', message);
                    });
                  },
                });
              }}
              accessibilityRole="button"
              accessibilityLabel="Reset local data"
              className="min-h-12 flex-row items-center gap-3 py-3"
            >
              <View className="h-9 w-9 items-center justify-center rounded-lg border border-rust/40 bg-rust/10">
                <RotateCcw size={16} color={COLORS.rust} />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-rust">Reset local data</Text>
                <Text className="mt-0.5 text-xs text-ink-mute">Dev builds only. Clears Tempo data on this phone and restarts onboarding.</Text>
              </View>
            </MotionPressable>
          </Card>
        </>
      )}
      </Screen>
      <ReminderTimeSheet
        visible={reminderTimeOpen}
        value={prefs.trainingTime}
        onCancel={() => setReminderTimeOpen(false)}
        onSave={saveReminderTime}
      />
      <DurationPickerSheet
        visible={customDurationOpen}
        initialMinutes={draft.durationMinutes}
        onConfirm={minutes => {
          applyCustomDuration(minutes);
          setCustomDurationOpen(false);
        }}
        onCancel={() => setCustomDurationOpen(false)}
      />
      {savedVisible && (
        <View className="absolute bottom-6 self-center rounded-full border border-sage/30 bg-sage/15 px-4 py-2">
          <Text className="text-xs font-bold text-sage">Saved</Text>
        </View>
      )}
      <UpgradePaywallSheet
        surface="settings"
        visible={paywallOpen}
        hasPremiumEntitlement={hasPremiumEntitlement}
        onClose={() => setPaywallOpen(false)}
        onPurchase={onUpgrade}
        onRestorePurchases={onRestorePurchases}
        revenueCatPlanDetails={revenueCatPlanDetails}
      />

      <ConfirmSheet
        visible={Boolean(repPendingDelete)}
        title={repPendingDelete ? `Delete "${getScheduledRepName(repPendingDelete)}"?` : 'Delete scheduled rep?'}
        description="This scheduled rep and its reminders will be removed."
        confirmLabel="Delete"
        cancelLabel="Keep it"
        onConfirm={confirmRemoveRep}
        onCancel={cancelRemoveRep}
        destructive
      />
    </View>
  );
}
