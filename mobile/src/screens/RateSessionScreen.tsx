import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Text, View } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { ArrowLeft, BookmarkPlus, Check, Minus, Pencil, Plus } from 'lucide-react-native';
import { Button, Card, IconButton, Screen, StatLabel, TextField } from '../components';
import { DEFAULT_URGE_CATEGORIES, REFLECTION_TAGS } from '../shared/constants/session';
import { formatDuration } from '../shared/lib/format';
import {
  EarlyEndReason,
  EscapeRoute,
  PauseBlock,
  ReflectionTag,
  RepCategory,
  RepOutcome,
  SessionData,
  SessionRating,
  UnloggedEscape,
  UserPreferences,
} from '../shared/types';
import { didSessionGoOverTarget, escapeRouteToUnloggedEscape } from '../shared/lib/sessionHelpers';
import { MotionPressable } from '../shared/components/MotionPressable';
import { ConfirmSheet } from '../shared/components/ConfirmSheet';
import { canSaveAsClean, canSelectClean, getRateComebackLine, hasRateReturn, refusedCleanFallback } from '../shared/lib/trainingMetrics';
import { buildRecoveredReturnPauses } from '../shared/lib/activeRepPersistence';
import { deriveLiveRepOutcome } from '../shared/lib/activeRepLifecycle';
import { orderEscapeRoutesForPicker } from '../shared/lib/escapeRoutes';
import { motion, useReducedMotionPreference } from '../shared/lib/motion';
import { COLORS } from '../shared/lib/colors';
import { canDiscardRateRep } from '../shared/lib/rateDiscard';

function Pill<T extends string>({ value, label, active, onPress }: { value: T; label?: string; active: boolean; onPress: (value: T) => void }) {
  const reduceMotion = useReducedMotionPreference();
  const selScale = useSharedValue(1);
  useEffect(() => {
    if (active) {
      if (reduceMotion) {
        selScale.value = 1;
        return;
      }
      selScale.value = withSequence(
        withSpring(1.04, { damping: 10, stiffness: 300 }),
        withTiming(1, { duration: motion.duration.standard }),
      );
    }
  }, [active, reduceMotion, selScale]);
  const selStyle = useAnimatedStyle(() => ({ transform: [{ scale: selScale.value }] }));
  const box = active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift';
  const text = active ? 'text-ember' : 'text-ink-mute';
  return (
    <Animated.View style={selStyle}>
      <MotionPressable onPress={() => onPress(value)} accessibilityRole="button" accessibilityState={{ selected: active }} className={'rounded-lg border px-3 py-2 ' + box}>
        <Text className={'text-sm font-semibold ' + text}>{label || value}</Text>
      </MotionPressable>
    </Animated.View>
  );
}


export function RateSession({
  activeSession,
  onSave,
  onBack,
  onDiscardRep,
  urgeCategories,
  preferences,
  onAddCustomTag,
  repCategories,
}: {
  activeSession: Partial<SessionData>;
  onSave: (
    rating: SessionRating,
    extras?: {
      earlyEndReason?: EarlyEndReason;
      reflectionTags?: ReflectionTag[];
      reflectionNote?: string;
      unloggedEscape?: UnloggedEscape;
      actualEscapeRoute?: EscapeRoute;
      actualEscapeRoutes?: EscapeRoute[];
      outcome?: RepOutcome;
      updatedPauses?: PauseBlock[];
      goal?: string;
      durationSeconds?: number;
      targetDurationMinutes?: number;
      category?: string;
    },
  ) => void | boolean | 'blocked' | Promise<void | boolean | 'blocked'>;
  onBack: () => void;
  onDiscardRep: () => void;
  urgeCategories?: string[];
  preferences?: UserPreferences;
  // Persists a newly typed tag to the user's saved tag set (TEM-249). Optional
  // so existing call sites without the wiring still compile and behave as before.
  onAddCustomTag?: (tag: string) => void;
  repCategories?: RepCategory[];
}) {
  const effectiveCategories = urgeCategories?.length ? urgeCategories : DEFAULT_URGE_CATEGORIES;
  const isRecovery = activeSession.mode === 'Recovery';
  const isRecoveredRep = activeSession.recoveredFromStaleRep === true;
  const durationSeconds = activeSession.durationSeconds || 0;
  const initialUrgePauses = useMemo(
    () => (activeSession.pauses || []).filter(p => p.type === 'urge'),
    [activeSession.pauses],
  );
  const [recoveredUrgePauses, setRecoveredUrgePauses] = useState<PauseBlock[]>(initialUrgePauses);
  const urgePauses = isRecoveredRep ? recoveredUrgePauses : initialUrgePauses;
  const hadUrge = urgePauses.length > 0;
  const canDiscard = canDiscardRateRep(activeSession, hadUrge);
  const [confirmBackVisible, setConfirmBackVisible] = useState(false);
  const [confirmDiscardVisible, setConfirmDiscardVisible] = useState(false);

  // Edit-on-return: duration defaults to the measured wall-clock time; the user
  // can optionally trim a drifted/forgotten tail. Non-destructive.
  const [durationEditing, setDurationEditing] = useState(false);
  const [editMin, setEditMin] = useState(String(Math.floor(durationSeconds / 60)));
  const [editSec, setEditSec] = useState(String(durationSeconds % 60));
  const [targetHours, setTargetHours] = useState(String(Math.floor((activeSession.targetDurationMinutes || 0) / 60)));
  const [targetMinutes, setTargetMinutes] = useState(String((activeSession.targetDurationMinutes || 0) % 60));
  const [selectedCategory, setSelectedCategory] = useState(activeSession.category || '');
  const editedDurationSeconds = Math.max(
    0,
    (parseInt(editMin, 10) || 0) * 60 + (parseInt(editSec, 10) || 0),
  );
  const editedTargetMinutes = Math.max(
    0,
    (parseInt(targetHours, 10) || 0) * 60 + (parseInt(targetMinutes, 10) || 0),
  );
  const recoveredPausesWithReturn = buildRecoveredReturnPauses(
    recoveredUrgePauses,
    editedDurationSeconds,
    editedTargetMinutes,
    activeSession.startTime,
  );
  const wentOvertime = didSessionGoOverTarget({ ...activeSession, durationSeconds: editedDurationSeconds });
  const shouldShowOvertimeReassurance = wentOvertime && !preferences?.hasSeenOvertimeReassurance;
  // Post-rep acknowledgment (TEM-109): neutral observation, not a lecture, when
  // this rep was started while the Focus Tank was already low.
  const shouldShowLowTankAcknowledgment = !isRecovery && !!activeSession.wasLowFocusTankAtStart;
  // The session as it will actually be saved -- outcome derivation and the
  // "meaningful return" guard must both read the edited duration, not the
  // original measured one, or trimming the tail after the outcome was first
  // derived leaves a stale outcome saved against the new duration.
  // Only a recovered rep lacks a saved end time; its synthesized urge timing needs one for the wall-clock fallback.
  // Live reps keep the end time they saved on finish or leave until the duration is edited; then the end follows the edit.
  // Compare values, not text: retyping an unchanged "06" for "6" is not an edit.
  const durationEdited = editedDurationSeconds !== durationSeconds;
  const sessionForOutcome = {
    ...activeSession,
    durationSeconds: editedDurationSeconds,
    ...(isRecoveredRep || durationEdited
      ? { endTime: (activeSession.startTime || Date.now()) + editedDurationSeconds * 1000 }
      : {}),
  } as SessionData;
  const recoveredSessionForOutcome = {
    ...sessionForOutcome,
    targetDurationMinutes: editedTargetMinutes || undefined,
    pauses: recoveredPausesWithReturn,
  } as SessionData;

  const [routes, setRoutes] = useState<EscapeRoute[]>([]);
  // A blocker edit retires the implicit Clean default; the user's Clean tap restores it (TEM-318).
  const [cleanRetired, setCleanRetired] = useState(false);
  // Clean needs no urge and no named escape route (TEM-318). Live, so removing
  // the route or a recovered-rep urge makes Clean allowed again.
  const cleanAllowed = canSaveAsClean(urgePauses.length, routes.length);
  // The chosen outcome before the Clean rule: a manual pick, or the derived default.
  const [pickedOutcome, setPickedOutcome] = useState<RepOutcome>(
    isRecovery ? 'completed' : activeSession.outcome || deriveLiveRepOutcome(sessionForOutcome, hasRateReturn),
  );
  const outcomeManuallySetRef = useRef(false);
  // True when the user picked Returned without a recorded return (R2-Q57 override).
  const [returnOverridden, setReturnOverridden] = useState(false);
  // A refused Clean keeps a stored non-Clean outcome; scoring keeps the existing wall-clock fallback.
  // Recovered timing is display/selection context only and is never saved as a recorded return.
  // Removing a blocker does not restore the Clean pick: cleanRetired stays set until the user taps Clean.
  const cleanFallbackRep = isRecoveredRep
    ? { ...recoveredSessionForOutcome, pauses: recoveredUrgePauses }
    : sessionForOutcome;
  const cleanFallbackOutcome = refusedCleanFallback(activeSession.outcome, cleanFallbackRep);
  const selectedOutcome: RepOutcome =
    !isRecovery && pickedOutcome === 'completed' && !canSelectClean(urgePauses.length, routes.length, cleanRetired)
      ? cleanFallbackOutcome
      : pickedOutcome;

  // Only use synthesized timing for an estimated display; a Returned rep without a saved return uses the no-recorded-return copy.
  const comebackRep = isRecoveredRep
    ? { ...recoveredSessionForOutcome, pauses: selectedOutcome === 'returned' ? recoveredUrgePauses : recoveredPausesWithReturn }
    : sessionForOutcome;

  // Re-derive the outcome whenever the edited duration changes, unless the
  // user has already made an explicit choice via handleOutcomeSelect.
  useEffect(() => {
    if (isRecovery || isRecoveredRep || outcomeManuallySetRef.current) return;
    setPickedOutcome(deriveLiveRepOutcome(sessionForOutcome, hasRateReturn));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editedDurationSeconds, isRecovery, isRecoveredRep]);

  // A manually-picked "Returned" can go stale if the user trims the duration
  // afterward -- re-validate it against the edited duration even past the
  // manual-set point, since only 'returned' has a duration-dependent guard.
  // Scoped to manual picks only (outcomeManuallySetRef.current): a 'returned'
  // that arrived here as a trusted preset from the deliberate Finish/"I'm done
  // early" flow (deriveLiveRepOutcome already exempts that case, same as a
  // pre-set 'failed') must never be silently downgraded just because this
  // effect re-runs on a duration edit -- the effect above already re-derives
  // (and correctly re-validates) any non-manual, non-preset 'returned' via
  // deriveLiveRepOutcome itself. An override is the user's own Returned without a recorded
  // return, so trimming never downgrades it.
  useEffect(() => {
    if (isRecovery || selectedOutcome !== 'returned' || !outcomeManuallySetRef.current || returnOverridden) return;
    const candidate = isRecoveredRep ? recoveredSessionForOutcome : sessionForOutcome;
    if (!hasRateReturn(candidate)) setPickedOutcome('failed');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editedDurationSeconds, editedTargetMinutes, isRecovery, isRecoveredRep, recoveredUrgePauses, selectedOutcome, returnOverridden]);

  const handleOutcomeSelect = (o: RepOutcome) => {
    outcomeManuallySetRef.current = true;
    if (o === 'completed') setCleanRetired(false);
    // Returned without a recorded return is kept as the user's override (R2-Q57), not reset to Escaped.
    const candidate = isRecoveredRep ? recoveredSessionForOutcome : sessionForOutcome;
    setReturnOverridden(o === 'returned' && !hasRateReturn(candidate));
    setPickedOutcome(o);
  };

  const [energyAfter, setEnergyAfter] = useState<'Drained' | 'Stable' | 'Energized'>('Stable');
  const [showMoreRoutes, setShowMoreRoutes] = useState(false);
  const [repTitle, setRepTitle] = useState(activeSession.goal || '');
  const [note, setNote] = useState(activeSession.reflectionNote || '');
  const [tags, setTags] = useState<ReflectionTag[]>(activeSession.reflectionTags || []);
  const [addingTag, setAddingTag] = useState(false);
  const [newTagText, setNewTagText] = useState('');
  const [showReflection, setShowReflection] = useState(false);
  // Auto-prompting this when the rep already has live-tagged urge categories
  // is redundant (the rep detail Timeline derives "what pulled you away" from
  // the last urge's category). Leave it manually reachable via "Add an escape
  // route" for the case with no live pause data at all.
  const [showEscape, setShowEscape] = useState(false);
  const [pauseEdits, setPauseEdits] = useState<Record<number, { category?: string; note?: string }>>(() => {
    const init: Record<number, { category?: string; note?: string }> = {};
    urgePauses.forEach(p => { init[p.startTime] = { category: p.category, note: p.note }; });
    return init;
  });
  const [showUrgeDetail, setShowUrgeDetail] = useState(false);

  const saveLabel = isRecovery ? 'Save Reset' : isRecoveredRep ? 'Save to history' : 'Save Rep';
  const routeOptions = orderEscapeRoutesForPicker(preferences);
  const primaryRoutes = routeOptions.usual.length > 0 ? routeOptions.usual : routeOptions.more;
  const hiddenRoutes = routeOptions.usual.length > 0 ? routeOptions.more : [];
  const customOtherLabel = preferences?.customDefaultEscapeRoute?.trim() || 'Other';

  const toggleTag = (tag: ReflectionTag) =>
    setTags(prev => (prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]));

  // Built-in suggestions plus whatever this user has typed in before (TEM-249),
  // deduped case-insensitively so a custom tag that matches a built-in by name
  // doesn't render twice.
  const tagOptions = useMemo(() => {
    const custom = (preferences?.customReflectionTags || []).filter(
      t => !REFLECTION_TAGS.some(builtIn => builtIn.toLowerCase() === t.toLowerCase()),
    );
    return [...REFLECTION_TAGS, ...custom];
  }, [preferences?.customReflectionTags]);

  const submitNewTag = () => {
    const trimmed = newTagText.trim();
    if (!trimmed) {
      setAddingTag(false);
      setNewTagText('');
      return;
    }
    const existingMatch = tagOptions.find(t => t.toLowerCase() === trimmed.toLowerCase());
    const canonical = existingMatch ?? trimmed;
    if (!existingMatch) onAddCustomTag?.(trimmed);
    setTags(prev => (prev.some(t => t.toLowerCase() === canonical.toLowerCase()) ? prev : [...prev, canonical]));
    setNewTagText('');
    setAddingTag(false);
  };

  const toggleRoute = (r: EscapeRoute) => {
    setCleanRetired(true);
    setRoutes(prev => (prev.includes(r) ? prev.filter(x => x !== r) : [...prev, r]));
  };

  const changeRecoveredUrgeCount = (delta: number) => {
    setCleanRetired(true);
    setRecoveredUrgePauses(prev => {
      if (delta < 0) return prev.slice(0, Math.max(0, prev.length - 1));
      const elapsed = Math.max(0, Math.min(editedDurationSeconds, Math.round(editedDurationSeconds / (prev.length + 2))));
      return [
        ...prev,
        {
          type: 'urge',
          startTime: (activeSession.startTime || Date.now()) + prev.length + 1,
          durationSeconds: 0,
          pausedAtElapsedSeconds: elapsed,
          // startTime/durationSeconds above are synthesized placeholders, not a
          // measured event -- mark it so Log/RepTimeline never presents this
          // fabricated timing as an exact recorded fact (F-046).
          recalled: true,
        },
      ];
    });
  };

  const rating: SessionRating = {
    focus: selectedOutcome === 'failed' ? 'Poor' : 'Strong',
    energyAfter: isRecovery ? 'Energized' : energyAfter,
    distraction: selectedOutcome === 'failed' ? 'High' : 'Low',
  };

  // A fast double-tap can fire both presses before onSave's screen change
  // commits, re-running this whole handler against the same pre-update
  // closure -- haptics/sound/notification-scheduling calls inside onSave
  // aren't idempotent, so a second run double-fires them (F-089).
  const submittedRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [saveBlocked, setSaveBlocked] = useState(false);
  const submit = () => {
    if (submittedRef.current || saveBlocked) return;
    submittedRef.current = true;
    setSubmitting(true);
    Keyboard.dismiss();
    const primary = routes[0] ?? 'None';
    const pauseSource = isRecoveredRep
      ? [
          ...(activeSession.pauses || []).filter(p => p.type !== 'urge'),
          ...recoveredUrgePauses,
        ]
      : activeSession.pauses;
    const updatedPauses = pauseSource?.map(p => {
      if (p.type !== 'urge') return p;
      const edit = pauseEdits[p.startTime];
      // Trim before the truthiness check, matching reflectionNote/goal below
      // (F-088) -- otherwise whitespace-only text saved as a meaningful note.
      const trimmedNote = edit?.note?.trim();
      const edited = edit
        ? { ...p, ...(edit.category ? { category: edit.category } : {}), ...(trimmedNote ? { note: trimmedNote } : {}) }
        : p;
      return edited;
    });
    const result = onSave(rating, {
      outcome: selectedOutcome,
      actualEscapeRoute: primary,
      actualEscapeRoutes: routes.length > 0 ? routes : undefined,
      // A named route is only "what pulled me away" — it is not itself an
      // escape. Only an explicitly Escaped rep records an unlogged escape, so
      // rating a rep Clean/Returned with a route stays Clean/Returned.
      unloggedEscape: selectedOutcome === 'failed' ? escapeRouteToUnloggedEscape(primary) : 'No',
      reflectionTags: tags,
      reflectionNote: note.trim() || undefined,
      updatedPauses,
      goal: repTitle.trim() || activeSession.goal || (isRecovery ? 'Recovery reset' : 'Focus rep'),
      durationSeconds: editedDurationSeconds,
      ...(isRecoveredRep
        ? {
            targetDurationMinutes: editedTargetMinutes || undefined,
            category: selectedCategory || undefined,
          }
        : {}),
    });
    void Promise.resolve(result).then(saved => {
      if (saved === 'blocked') {
        setSaveBlocked(true);
        setSubmitting(false);
        return;
      }
      if (saved !== false) return;
      submittedRef.current = false;
      setSubmitting(false);
    }, () => {
      submittedRef.current = false;
      setSubmitting(false);
    });
  };

  return (
    <Screen>
      {submitting && <Text accessibilityLiveRegion="polite" className="mb-4 text-sm text-ink-mute">Saving rep. Retrying if needed. Editing is unavailable until the save completes.</Text>}
      {saveBlocked && (
        <View className="mb-4">
          <Text className="text-sm text-ink-mute">Your changes on this screen are not saved. Keep this screen open if you need them.</Text>
          <Text selectable className="mt-2 text-sm text-ink-mute">Do not reset or reinstall Tempo. Contact support@focustempo.app for help.</Text>
        </View>
      )}
      <View pointerEvents={submitting || saveBlocked ? 'none' : 'auto'} accessibilityElementsHidden={submitting || saveBlocked} importantForAccessibility={submitting || saveBlocked ? 'no-hide-descendants' : 'auto'}>
      <View className="mb-6 flex-row items-center justify-between">
        <IconButton icon={ArrowLeft} label="Back" disabled={submitting || saveBlocked} onPress={() => { if (!submittedRef.current) activeSession.isManual ? setConfirmBackVisible(true) : onBack(); }} />
        <Text className="text-lg font-bold text-ink">{saveLabel}</Text>
        <View className="h-10 w-10" />
      </View>

      {/* Outcome selector — defaults to derived value, user can correct */}
      {!isRecovery && (
        <View className="mb-5">
          <Text className="mb-2 text-xs font-bold uppercase tracking-widest text-ink-faint">Outcome</Text>
          <View className="flex-row gap-2">
            {(['completed', 'returned', 'failed'] as RepOutcome[]).map(o => {
              const active = selectedOutcome === o;
              const blocked = o === 'completed' && !cleanAllowed;
              const styles: Record<RepOutcome, { box: string; text: string }> = {
                completed: { box: 'border-sage bg-sage/10', text: 'text-sage' },
                returned: { box: 'border-clay bg-clay/10', text: 'text-clay' },
                failed: { box: 'border-ember bg-ember/15', text: 'text-ember' },
              };
              const labels: Record<RepOutcome, string> = {
                completed: 'Clean',
                returned: 'Returned',
                failed: 'Escaped',
              };
              return (
                <MotionPressable
                  key={o}
                  onPress={() => handleOutcomeSelect(o)}
                  disabled={blocked}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active, disabled: blocked }}
                  className={`flex-1 items-center rounded-xl border py-3 ${active ? styles[o].box : 'border-rule bg-paper-lift'}`}
                >
                  <Text className={`text-sm font-semibold ${active ? styles[o].text : 'text-ink-faint'}`}>
                    {labels[o]}
                  </Text>
                </MotionPressable>
              );
            })}
          </View>
          {!cleanAllowed && (
            <Text className="mt-2 text-xs text-ink-faint">Clean needs no urges or escape routes.</Text>
          )}
          <Text className="mt-2 text-sm text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
            {getRateComebackLine({ ...comebackRep, outcome: selectedOutcome })}
          </Text>
        </View>
      )}

      {shouldShowOvertimeReassurance && (
        <View className="mb-5 rounded-xl border border-sage/30 bg-sage/10 px-4 py-3">
          <Text className="text-sm font-semibold text-sage">Past target is okay.</Text>
          <Text className="mt-1 text-xs leading-4 text-ink-mute">
            Tempo kept counting until you chose to finish.
          </Text>
        </View>
      )}

      {shouldShowLowTankAcknowledgment && (
        <View className="mb-5 rounded-xl border border-rule bg-paper-lift px-4 py-3">
          <Text className="text-sm leading-5 text-ink-mute">
            You were running on low today — the pattern shows up over time.
          </Text>
        </View>
      )}

      {/* Energy After */}
      {!isRecovery && (
        <View className="mb-5">
          <Text className="mb-2 text-xs font-bold uppercase tracking-widest text-ink-faint">How do you feel?</Text>
          <View className="flex-row gap-2">
            {(['Drained', 'Stable', 'Energized'] as const).map(e => {
              const active = energyAfter === e;
              const activeStyle =
                e === 'Drained'
                  ? 'border-ember bg-ember/15'
                  : e === 'Energized'
                  ? 'border-sage bg-sage/10'
                  : 'border-clay/30 bg-clay/5';
              const activeText =
                e === 'Drained' ? 'text-ember' : e === 'Energized' ? 'text-sage' : 'text-ink';
              return (
                <MotionPressable
                  key={e}
                  onPress={() => setEnergyAfter(e)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  className={`flex-1 items-center rounded-xl border py-3 ${active ? activeStyle : 'border-rule bg-paper-lift'}`}
                >
                  <Text className={`text-sm font-semibold ${active ? activeText : 'text-ink-faint'}`}>{e}</Text>
                </MotionPressable>
              );
            })}
          </View>
        </View>
      )}

      {isRecovery && (
        <Text className="mb-4 text-sm text-ink-mute">Nice reset. You're ready for the next rep.</Text>
      )}

      {/* Save */}
      <Button
        onPress={submit}
        variant={isRecovery ? 'teal' : 'primary'}
        disabled={submitting || saveBlocked}
        className="mb-4"
        style={isRecoveredRep ? { backgroundColor: COLORS.ember } : undefined}
      >
        {saveLabel}
      </Button>
      {canDiscard && (
        <MotionPressable
          onPress={() => { if (!submittedRef.current) setConfirmDiscardVisible(true); }}
          disabled={submitting || saveBlocked}
          accessibilityState={{ disabled: submitting || saveBlocked }}
          accessibilityRole="button"
          accessibilityLabel="Discard rep"
          className="mb-4 items-center justify-center py-3"
        >
          <Text className="text-sm font-semibold text-rust">Discard rep</Text>
        </MotionPressable>
      )}

      {/* Duration — measured wall-clock, optionally editable */}
      <Card className="mb-4">
        <View className="flex-row items-center justify-between">
          <StatLabel>Duration</StatLabel>
          <MotionPressable
            onPress={() => setDurationEditing(v => !v)}
            accessibilityRole="button"
            accessibilityLabel={durationEditing ? 'Done editing duration' : 'Edit duration'}
            hitSlop={8}
          >
            {durationEditing ? <Check size={16} color="#a33028" /> : <Pencil size={14} color="#a33028" />}
          </MotionPressable>
        </View>
        {durationEditing ? (
          <View className="mt-1 flex-row items-end gap-2">
            <View className="flex-1">
              <TextField
                value={editMin}
                onChangeText={t => setEditMin(t.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
                accessibilityLabel="Actual duration minutes"
                placeholder="0"
              />
              <Text className="mt-1 text-center text-[11px] text-ink-faint">min</Text>
            </View>
            <Text className="pb-3 text-2xl font-bold text-ink-faint">:</Text>
            <View className="flex-1">
              <TextField
                value={editSec}
                onChangeText={t => {
                  const n = t.replace(/[^0-9]/g, '');
                  setEditSec(n === '' ? '' : String(Math.min(59, parseInt(n, 10) || 0)));
                }}
                keyboardType="numeric"
                accessibilityLabel="Actual duration seconds"
                placeholder="0"
              />
              <Text className="mt-1 text-center text-[11px] text-ink-faint">sec</Text>
            </View>
          </View>
        ) : (
          <Text className="text-3xl font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
            {formatDuration(editedDurationSeconds)}
          </Text>
        )}
      </Card>

      {!isRecovery && (
        <View className="mb-4">
          <StatLabel>Name this rep</StatLabel>
          <TextField
            value={repTitle}
            onChangeText={setRepTitle}
            placeholder="Focus rep"
            accessibilityLabel="Rep name"
            multiline
          />
        </View>
      )}

      {isRecoveredRep && (
        <>
          <Card className="mb-4">
            <StatLabel>Target</StatLabel>
            <Text className="mb-3 text-xs leading-4 text-ink-faint">Set both to 0 for no target.</Text>
            <View className="flex-row gap-3">
              <View className="flex-1">
                <TextField
                  value={targetHours}
                  onChangeText={value => setTargetHours(value.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  accessibilityLabel="Target hours"
                  placeholder="0"
                />
                <Text className="mt-1 text-center text-[11px] text-ink-faint">hours</Text>
              </View>
              <View className="flex-1">
                <TextField
                  value={targetMinutes}
                  onChangeText={value => setTargetMinutes(value.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  accessibilityLabel="Target minutes"
                  placeholder="0"
                />
                <Text className="mt-1 text-center text-[11px] text-ink-faint">minutes</Text>
              </View>
            </View>
          </Card>

          <Card className="mb-4">
            <StatLabel>Category</StatLabel>
            <View className="flex-row flex-wrap gap-2">
              <Pill value="" label="None" active={!selectedCategory} onPress={setSelectedCategory} />
              {(repCategories || []).map(category => (
                <Pill
                  key={category.id}
                  value={category.name}
                  active={selectedCategory === category.name}
                  onPress={setSelectedCategory}
                />
              ))}
            </View>
          </Card>

          <Card className="mb-4">
            <View className="flex-row items-center justify-between">
              <View className="min-w-0 flex-1 pr-4">
                <StatLabel>Urges</StatLabel>
                <Text className="text-xs leading-4 text-ink-faint">Adjust the number you remember.</Text>
              </View>
              <View className="flex-row items-center gap-3">
                <MotionPressable
                  onPress={() => changeRecoveredUrgeCount(-1)}
                  accessibilityRole="button"
                  accessibilityLabel="Remove an urge"
                  disabled={recoveredUrgePauses.length === 0}
                  className={`h-11 w-11 items-center justify-center rounded-full border border-rule bg-paper ${recoveredUrgePauses.length === 0 ? 'opacity-40' : ''}`}
                >
                  <Minus size={17} color={COLORS.ink} />
                </MotionPressable>
                <Text className="w-8 text-center text-xl font-semibold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
                  {recoveredUrgePauses.length}
                </Text>
                <MotionPressable
                  onPress={() => changeRecoveredUrgeCount(1)}
                  accessibilityRole="button"
                  accessibilityLabel="Add an urge"
                  className="h-11 w-11 items-center justify-center rounded-full border border-rule bg-paper"
                >
                  <Plus size={17} color={COLORS.ink} />
                </MotionPressable>
              </View>
            </View>
          </Card>
        </>
      )}

      {/* Escape route */}
      {!isRecovery && (
        <View className="mb-4">
          {!showEscape ? (
            <MotionPressable
              onPress={() => setShowEscape(true)}
              accessibilityRole="button"
              className="flex-row items-center gap-2 self-start rounded-full border border-clay/40 bg-clay/10 px-4 py-2"
            >
              <Plus size={13} color="#a37a4f" />
              <Text className="text-sm font-semibold text-clay">Add an escape route</Text>
            </MotionPressable>
          ) : (
            <View>
              <View className="mb-2 flex-row items-center justify-between">
                <View>
                  <StatLabel>Escape route</StatLabel>
                  <Text className="text-xs text-ink-faint">Pick all that applied</Text>
                </View>
                {routes.length > 0 && (
                  <MotionPressable onPress={() => { setCleanRetired(true); setRoutes([]); setShowEscape(false); }} accessibilityRole="button">
                    <Text className="text-xs text-ink-faint">Clear</Text>
                  </MotionPressable>
                )}
              </View>
              <View className="flex-row flex-wrap gap-2">
                {primaryRoutes.map(item => (
                  <Pill key={item} value={item} label={item === 'Other' ? customOtherLabel : item} active={routes.includes(item)} onPress={toggleRoute} />
                ))}
              </View>
              {hiddenRoutes.length > 0 && (
                <MotionPressable
                  onPress={() => setShowMoreRoutes(prev => !prev)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showMoreRoutes }}
                  className="mt-3 flex-row items-center gap-2 self-start rounded-full border border-rule bg-paper-lift px-4 py-2"
                >
                  <Plus size={13} color={COLORS.inkSoft} />
                  <Text className="text-sm font-semibold text-ink-mute">{showMoreRoutes ? 'Hide routes' : 'More routes'}</Text>
                </MotionPressable>
              )}
              {showMoreRoutes && hiddenRoutes.length > 0 && (
                <View className="mt-3 flex-row flex-wrap gap-2">
                  {hiddenRoutes.map(item => (
                    <Pill key={item} value={item} label={item === 'Other' ? customOtherLabel : item} active={routes.includes(item)} onPress={toggleRoute} />
                  ))}
                </View>
              )}
            </View>
          )}
        </View>
      )}

      {/* Per-urge breakdown */}
      {!isRecovery && hadUrge && (
        <View className="mb-4">
          {!showUrgeDetail ? (
            <MotionPressable
              onPress={() => setShowUrgeDetail(true)}
              accessibilityRole="button"
              className="flex-row items-center gap-2 self-start rounded-full border border-clay/40 bg-clay/10 px-4 py-2"
            >
              <Plus size={13} color="#a37a4f" />
              <Text className="text-sm font-semibold text-clay">
                Label {urgePauses.length} urge{urgePauses.length === 1 ? '' : 's'}
              </Text>
            </MotionPressable>
          ) : (
            <View>
              <View className="mb-3 flex-row items-center justify-between">
                <StatLabel>Urges this rep</StatLabel>
                <Text className="text-xs text-ink-faint">{urgePauses.length} logged</Text>
              </View>
              {urgePauses.map((p, idx) => {
                const elapsed = p.pausedAtElapsedSeconds ?? 0;
                const m = Math.floor(elapsed / 60);
                const s = elapsed % 60;
                const label = m > 0 ? `${m}m ${s}s` : `${s}s`;
                const edit = pauseEdits[p.startTime] || {};
                return (
                  <View
                    key={p.startTime}
                    className={`py-3 ${idx < urgePauses.length - 1 ? 'border-b border-rule' : ''}`}
                  >
                    <Text className="mb-2 text-xs font-bold uppercase tracking-widest text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
                      At {label}
                    </Text>
                    <View className="mb-2 flex-row flex-wrap gap-2">
                      {effectiveCategories.map(cat => {
                        const active = edit.category === cat;
                        return (
                          <MotionPressable
                            key={cat}
                            onPress={() =>
                              setPauseEdits(prev => ({
                                ...prev,
                                [p.startTime]: { ...prev[p.startTime], category: active ? undefined : cat },
                              }))
                            }
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            className={
                              'rounded-lg border px-3 py-2 ' +
                              (active ? 'border-clay bg-clay/15' : 'border-rule bg-paper-lift')
                            }
                          >
                            <Text className={'text-sm font-semibold ' + (active ? 'text-clay' : 'text-ink-mute')}>
                              {cat}
                            </Text>
                          </MotionPressable>
                        );
                      })}
                    </View>
                    <TextField
                      value={edit.note || ''}
                      onChangeText={text =>
                        setPauseEdits(prev => ({
                          ...prev,
                          [p.startTime]: { ...prev[p.startTime], note: text },
                        }))
                      }
                      placeholder="Optional note…"
                    />
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Tags */}
      {!isRecovery && (
        <View className="mb-5">
          <StatLabel>Tag this rep</StatLabel>
          <View className="flex-row flex-wrap gap-2">
            {tagOptions.map(item => (
              <MotionPressable
                key={item}
                onPress={() => toggleTag(item)}
                accessibilityRole="button"
                accessibilityState={{ selected: tags.includes(item) }}
                className={'rounded-lg border px-3 py-2 ' + (tags.includes(item) ? 'border-sage bg-sage/10' : 'border-rule bg-paper-lift')}
              >
                <Text className={'text-sm ' + (tags.includes(item) ? 'font-semibold text-sage' : 'text-ink-mute')}>{item}</Text>
              </MotionPressable>
            ))}
            {!addingTag && (
              <MotionPressable
                onPress={() => setAddingTag(true)}
                accessibilityRole="button"
                accessibilityLabel="Add a custom tag"
                className="flex-row items-center gap-1 rounded-lg border border-dashed border-rule bg-paper-lift px-3 py-2"
              >
                <Plus size={14} color={COLORS.inkSoft} />
                <Text className="text-sm font-semibold text-ink-mute">Add tag</Text>
              </MotionPressable>
            )}
          </View>
          {addingTag && (
            <View className="mt-2 rounded-2xl border border-ember/25 bg-ember/5 p-4">
              <TextField value={newTagText} onChangeText={setNewTagText} placeholder="e.g. Deep work" className="mb-3" />
              <View className="flex-row gap-3">
                <Button
                  variant="ghost"
                  onPress={() => {
                    setAddingTag(false);
                    setNewTagText('');
                  }}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button variant="primary" onPress={submitNewTag} disabled={!newTagText.trim()} className="flex-1">
                  Add
                </Button>
              </View>
            </View>
          )}
        </View>
      )}

      {/* Parked thoughts */}
      {!isRecovery && activeSession.parkedThoughts && activeSession.parkedThoughts.length > 0 && (
        <View className="mb-5">
          <View className="mb-2 flex-row items-center gap-1.5">
            <BookmarkPlus size={13} color={COLORS.inkSoft} />
            <Text className="text-xs font-bold uppercase tracking-widest text-ink-faint">
              Parked thoughts · {activeSession.parkedThoughts.length}
            </Text>
          </View>
          <View className="rounded-lg border border-rule bg-paper-lift px-3 py-1">
            {activeSession.parkedThoughts.map((pt, idx) => {
              const m = Math.floor(pt.capturedAtSeconds / 60);
              const s = pt.capturedAtSeconds % 60;
              const timeLabel = m > 0 ? `${m}m ${s}s` : `${s}s`;
              const last = idx === activeSession.parkedThoughts!.length - 1;
              return (
                <View key={idx} className={`py-3 ${last ? '' : 'border-b border-rule'}`}>
                  <Text className="text-sm leading-5 text-ink">{pt.text}</Text>
                  <Text className="mt-0.5 text-xs text-ink-faint">at {timeLabel}</Text>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* Reflection */}
      {!isRecovery && (
        <MotionPressable
          onPress={() => setShowReflection(prev => !prev)}
          accessibilityRole="button"
          className="mb-3 flex-row items-center justify-center gap-2 self-center rounded-full border border-rule bg-paper-lift px-4 py-2"
        >
          <Plus size={13} color={COLORS.inkSoft} />
          <Text className="text-xs font-semibold text-ink-mute">Add reflection</Text>
        </MotionPressable>
      )}

      {showReflection && !isRecovery && (
        <TextField value={note} onChangeText={setNote} placeholder="Optional note..." accessibilityLabel="Reflection note" multiline />
      )}
      <ConfirmSheet
        visible={confirmBackVisible}
        title="Discard this entry?"
        description="Your unsaved entry will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={() => { setConfirmBackVisible(false); if (!submittedRef.current) onBack(); }}
        onCancel={() => setConfirmBackVisible(false)}
      />
      <ConfirmSheet
        visible={confirmDiscardVisible}
        title="Discard this rep?"
        description="Nothing will be saved, so it won't count toward your reps or streak."
        confirmLabel="Discard rep"
        cancelLabel="Keep rep"
        destructive
        onConfirm={() => { setConfirmDiscardVisible(false); if (!submittedRef.current) onDiscardRep(); }}
        onCancel={() => setConfirmDiscardVisible(false)}
      />
      </View>
    </Screen>
  );
}
