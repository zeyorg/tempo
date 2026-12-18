import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, AppState, Modal, Platform, Pressable, ScrollView, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookmarkPlus, CalendarDays, Check, Minus, Pause, Play, Plus, Square } from 'lucide-react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  AnimatedStyle,
  Easing,
  FadeIn,
  FadeOut,
  SharedValue,
  SlideInDown,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { AppText, Button, IconButton, StatLabel } from '../components';
import { ParkedThought, PauseBlock, RepOutcome, SessionData } from '../shared/types';
import { DEFAULT_URGE_CATEGORIES } from '../shared/constants/session';
import { fireHaptic } from '../shared/lib/haptics';
import { playSound, preloadSound } from '../shared/lib/sounds';
import { formatClock } from '../shared/lib/dateTime';
import { consumePendingLiveActivityAction, onLiveActivityPushToken, startLiveActivity, updateLiveActivity } from '../modules/liveActivity';
import { cancelLiveActivityPush, endRepLiveActivity, registerLiveActivityPushToken } from '../supabase/pushTokens';
import { getSyncUserId } from '../supabase/sync';
import { createIdleWrapUpNudgeCoordinator, createIdleWrapUpNudgeId, scheduleIdleWrapUpNudge, scheduleIdleWrapUpNudgeAt, cancelIdleWrapUpNudge } from '../shared/lib/notifications';
import { recordPendingIdleNudgeCancel } from '../storage/idleNudgeReconciliation';
import { deriveLiveRepOutcome, elapsedSinceClamped, idleWrapUpDueAtMs, IDLE_WRAP_UP_BUFFER_SECONDS, LEAVE_MIRROR_MIN_AWAY_SECONDS } from '../shared/lib/activeRepLifecycle';
import { mergeLiveActivityId } from '../shared/lib/activeRepPersistence';
import { getMinimumReturnSeconds, getUrgeComebackSeconds } from '../shared/lib/trainingMetrics';
import { isDeviceLocked } from '../modules/deviceLockState';
import { MotionPressable } from '../shared/components/MotionPressable';
import { ConfirmSheet } from '../shared/components/ConfirmSheet';
import { TextInputSheet } from '../shared/components/TextInputSheet';
import { PARK_THOUGHT_INPUT } from '../shared/components/textInputSheetInput';
import { DISPLAY_FONT, TYPE_STYLES } from '../shared/lib/fonts';
import { getLayoutScale, scaled } from '../shared/lib/layoutScale';
import { liveElapsedSeconds, urgeSecondsLeft, URGE_SURF_SECONDS } from './timerClock';
import { LeaveMirrorPromptSnapshot, leaveMirrorPromptMessage, liveActivityAfterCorrection, resolveLeaveMirrorCorrection, shouldShowSubSixtyWarning } from '../shared/lib/sessionHelpers';
import { motion, useReducedMotionPreference } from '../shared/lib/motion';
import { COLORS } from '../shared/lib/colors';
import { track } from '../shared/lib/posthog';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const RUNNING_HALO_DURATION_MS = 4000;
const RUNNING_HALO_RESET_MS = 400;
const INTRO_VISIBLE_MS = 900;
const INTRO_DONE_MS = 1200;
const URGE_RESET_MS = 300;
const URGE_BREATH_DURATION_MS = 4000;
const BREATH_LABEL_FADE_MS = 150;
const URGE_COPY_FADE_OUT_MS = 200;
const URGE_COPY_FADE_IN_MS = 240;
const RETURN_PULSE_UP_MS = 360;
const RETURN_PULSE_DOWN_MS = 640;
const TIMER_SECTION_ENTER_MS = 180;
const NEAR_TARGET_REASSURANCE_ENTER_MS = 180;
const SUB_SIXTY_WARNING_ENTER_MS = 150;
const SUB_SIXTY_WARNING_EXIT_MS = 100;
const FINISH_EARLY_SHEET_ENTER_MS = 280;
const FINISH_EARLY_SHEET_EXIT_MS = 130;
const FINISH_EARLY_SHEET_EASING = Easing.bezier(0.22, 1, 0.36, 1);
// TimerProgressRing is a 300px ring with a 9px stroke (radius 145.5), so its
// clear inner diameter is ~282px. 240px leaves a visible margin around the
// deterministic timer sizes, including long overtime strings.
const RING_TEXT_WIDTH = 240;

// Dev-only: lets you instantly end a live rep with a chosen outcome and injected urges.
const ENABLE_DEV_TIMER_CONTROLS = __DEV__;
type DevTimerOutcome = 'clean' | 'returned' | 'escaped';

function formatBankRemaining(seconds: number): string {
  if (seconds <= 60) return 'under a min';
  return `${Math.ceil(seconds / 60)} min`;
}

function getNearTargetWindowSeconds(targetSeconds: number): number {
  return Math.max(10, Math.ceil(targetSeconds * 0.1));
}

function buildPauseBlock({
  type,
  startTime,
  endTime,
  elapsed,
  category,
  returned,
}: {
  type: PauseBlock['type'];
  startTime: number;
  endTime?: number;
  elapsed: number;
  category?: string | null;
  returned?: boolean;
}): PauseBlock {
  return {
    type,
    startTime,
    durationSeconds: Math.floor(elapsedSinceClamped(startTime, endTime) / 1000),
    pausedAtElapsedSeconds: elapsed,
    ...(returned ? { returnedToFocusAtElapsedSeconds: elapsed } : {}),
    ...(type === 'urge' && category ? { category } : {}),
  };
}

// Everything needed to seed TimerView's live in-progress state when AppRoot
// resumes a rep/reset that survived a cold relaunch (TEM-251) -- a superset of
// what sessionConfig alone can carry, since sessionConfig only reflects state
// as of the last finish/leave/cancel, not the live pause/urge/target state a
// running rep otherwise only ever keeps to itself.
export interface TimerResumeState {
  repState: 'running' | 'paused' | 'urge';
  accumulatedMs: number;
  runStartMs: number | null;
  pauseStart: number | null;
  parkedThoughts: ParkedThought[];
  priorLiveActivityId: string | null;
  idleNudgeId: string | null;
  leaveMirrorShown: boolean;
  leaveStart: number | null;
  selectedCategory: string | null;
}

export interface TimerProgressSnapshot {
  repState: 'running' | 'paused' | 'urge';
  accumulatedMs: number;
  runStartMs: number | null;
  pauses: PauseBlock[];
  pauseStart: number | null;
  parkedThoughts: ParkedThought[];
  targetMinutes: number;
  liveActivityId: string | null;
  idleNudgeId: string | null;
  leaveMirrorShown: boolean;
  leaveStart: number | null;
  selectedCategory: string | null;
}

export function TimerView({
  sessionConfig,
  onFinish,
  onLeaveEarly,
  onCancel,
  startBadge,
  urgeCategories,
  idleReminderEnabled,
  leaveMirrorEnabled,
  soundEnabled,
  resumeState,
  onProgressChange,
}: {
  sessionConfig: Partial<SessionData>;
  onFinish: (durationSeconds: number, pauses: PauseBlock[], parkedThoughts: ParkedThought[], targetDurationMinutes: number) => void;
  onLeaveEarly?: (durationSeconds: number, pauses: PauseBlock[], outcome?: RepOutcome, parkedThoughts?: ParkedThought[], targetDurationMinutes?: number) => void;
  onCancel: () => void;
  startBadge?: { repNumber: number; consistencyLabel: string };
  urgeCategories?: string[];
  idleReminderEnabled?: boolean;
  leaveMirrorEnabled?: boolean;
  soundEnabled?: boolean;
  // Present only when AppRoot is resuming a rep that survived a cold relaunch.
  resumeState?: TimerResumeState;
  // Fired whenever live in-progress state changes, so AppRoot (the storage
  // coordinator) can persist it (TEM-251). Absent is fine -- persistence is
  // additive, not required for the timer to function.
  onProgressChange?: (snapshot: TimerProgressSnapshot) => void;
}) {
  const effectiveCategories = urgeCategories?.length ? urgeCategories : DEFAULT_URGE_CATEGORIES;
  const categoryRows = (() => {
    const mid = Math.ceil(effectiveCategories.length / 2);
    return [effectiveCategories.slice(0, mid), effectiveCategories.slice(mid)].filter(r => r.length > 0);
  })();
  // Seeded from sessionConfig.durationSeconds when returning to a rep that was
  // already in progress (e.g. the user backed out of the rate screen) -- 0 for
  // a fresh rep, since durationSeconds is only ever set once a rep has ended.
  const [elapsed, setElapsed] = useState(() => sessionConfig.durationSeconds ?? 0);
  const [state, setState] = useState<'running' | 'urge' | 'paused' | 'leave'>(resumeState?.repState ?? 'running');
  // Seeded directly from sessionConfig.pauses (not left to the merge effect
  // below alone) so a resumed rep's pause history is already correct on the
  // very first render -- the progress-persistence effect can otherwise fire
  // with pauses: [] before that effect's setPauses call takes effect on the
  // next commit, and since saveActiveRep is fire-and-forget, that empty
  // snapshot could transiently overwrite the just-restored history
  // (CodeRabbit, TEM-251 review).
  const [pauses, setPauses] = useState<PauseBlock[]>(() => sessionConfig.pauses ?? []);
  const [pauseStart, setPauseStart] = useState<number | null>(resumeState?.pauseStart ?? null);
  // Seeded from resumeState so force-quitting mid-urge-surf, after the
  // category was already picked but before Return commits it, doesn't lose
  // that choice on cold-resume (F-043).
  const [selectedCategory, setSelectedCategory] = useState<string | null>(resumeState?.selectedCategory ?? null);
  // Resuming mid urge-surf after a kill (TEM-251) should continue the real
  // countdown, not restart the full 30s -- seed from how long the urge pause
  // had already been open when the app died.
  const [, setUrgeTick] = useState(0);
  // Cold-resuming into an urge surf whose 30s window already elapsed while
  // the app was dead must not replay the surf-complete haptic as if it just
  // finished live -- mirrors targetReached's identical already-fired guard for
  // the same class of cold-resume replay bug (F-040 there, F-067 here).
  const [surfCompleteFired, setSurfCompleteFired] = useState(() => state === 'urge' && urgeSecondsLeft(pauseStart) === 0);
  // Derived from pauseStart on every render (the 1s tick below only forces a
  // re-render), so a backgrounded interval can't freeze the countdown. Once the
  // surf has completed, keep it at 0 so a backward clock step cannot restart it.
  const urgeLeft = state === 'urge'
    ? (surfCompleteFired ? 0 : urgeSecondsLeft(pauseStart))
    : URGE_SURF_SECONDS;
  // Only for a genuinely new rep -- durationSeconds is only ever nonzero when
  // resuming one already in progress (e.g. backing out of Rate Session), and
  // that resume should land straight on the running timer, not replay the intro.
  const [introVisible, setIntroVisible] = useState(Boolean(startBadge) && !sessionConfig.durationSeconds);
  // Seeded from the same initial elapsed/target sessionConfig already uses to
  // seed `elapsed` above -- a rep resumed already past target (cold or warm)
  // must not replay the completion sound/haptic as if it just crossed (F-040).
  const [targetReached, setTargetReached] = useState(() => {
    const initialTarget = (sessionConfig.targetDurationMinutes || 0) * 60;
    return initialTarget > 0 && (sessionConfig.durationSeconds ?? 0) >= initialTarget;
  });
  // Cold-resume (resumeState) and warm resume (sessionConfig, e.g. backing out
  // of Rate Session) are two different restore paths -- fall back to whichever
  // is present, same as elapsed/pauses above, or a note parked before the
  // first finish is silently dropped once a warm-resumed rep parks another (F-032).
  const [parkedThoughts, setParkedThoughts] = useState<ParkedThought[]>(
    resumeState?.parkedThoughts ?? sessionConfig.parkedThoughts ?? [],
  );
  const [parkThoughtOpen, setParkThoughtOpen] = useState(false);
  const [targetMinutes, setTargetMinutes] = useState(sessionConfig.targetDurationMinutes || 0);
  const [awayTimeCorrectionRevision, setAwayTimeCorrectionRevision] = useState(0);
  const [finishEarlyVisible, setFinishEarlyVisible] = useState(false);
  // VoiceOver lands on the sheet title when it opens and back on the trigger when it closes. Finish rep normally leaves the timer, so there is usually no trigger to return to.
  const finishEarlyTitleRef = useRef<Text>(null);
  const finishEarlyTriggerRef = useRef<View>(null);
  const finishEarlyConfirmRef = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || !finishEarlyVisible) return;
    const id = setTimeout(() => {
      // Do not move focus if the user has already reached a control in the modal.
      if (typeof document !== 'undefined' && !document.activeElement?.closest('[role="dialog"]')) finishEarlyConfirmRef.current?.focus();
    }, FINISH_EARLY_SHEET_ENTER_MS);
    return () => clearTimeout(id);
  }, [finishEarlyVisible]);
  const finishEarlyWasOpenRef = useRef(false);
  useEffect(() => {
    if (Platform.OS === 'web') return; // The web Modal owns keyboard focus; native assistive technology uses AccessibilityInfo.
    if (finishEarlyWasOpenRef.current === finishEarlyVisible) return;
    finishEarlyWasOpenRef.current = finishEarlyVisible;
    // shortcut: fixed delay matches the sheet's animation instead of its completion, and reduced motion waits it too, upgrade to a Reanimated animation callback if the device check misses focus.
    const id = setTimeout(() => {
      const node = finishEarlyVisible ? finishEarlyTitleRef.current : finishEarlyTriggerRef.current;
      if (node) AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
    }, finishEarlyVisible ? FINISH_EARLY_SHEET_ENTER_MS : FINISH_EARLY_SHEET_EXIT_MS);
    return () => clearTimeout(id);
  }, [finishEarlyVisible]);
  const [leaveConfirmVisible, setLeaveConfirmVisible] = useState(false);
  const [showSubSixtyWarning, setShowSubSixtyWarning] = useState(false);
  const [showNearTargetReassurance, setShowNearTargetReassurance] = useState(false);
  const nearTargetReassuranceShownRef = useRef(false);
  const [devUrges, setDevUrges] = useState(2);
  const [devOutcome, setDevOutcome] = useState<DevTimerOutcome>('returned');
  // Dev panel stays unmounted until a long press on the finish button, so the timer keeps its real layout.
  const [devPanelOpen, setDevPanelOpen] = useState(false);
  const openDevPanel = ENABLE_DEV_TIMER_CONTROLS ? () => setDevPanelOpen(true) : undefined;
  const target = targetMinutes * 60;
  const isRecovery = sessionConfig.mode === 'Recovery';
  const reduceMotion = useReducedMotionPreference();

  const pulse = useSharedValue(1);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const haloPhase = useSharedValue(0);
  const introOpacity = useSharedValue(0);
  const introScale = useSharedValue(0.8);
  const introBackdropStyle = useAnimatedStyle(() => ({
    opacity: introOpacity.value,
  }));
  const introContentStyle = useAnimatedStyle(() => ({
    opacity: introOpacity.value,
    transform: [{ scale: introScale.value }],
  }));

  // Urge surf breathing
  const urgeBreath = useSharedValue(1);
  const urgeBreathStyle = useAnimatedStyle(() => ({ transform: [{ scale: urgeBreath.value }] }));
  const breathLabelOpacity = useSharedValue(1);
  const breathLabelStyle = useAnimatedStyle(() => ({ opacity: breathLabelOpacity.value }));
  const urgeCopyOpacity = useSharedValue(1);
  const urgeCopyStyle = useAnimatedStyle(() => ({ opacity: urgeCopyOpacity.value }));
  const [breathPhase, setBreathPhase] = useState<'in' | 'out'>('in');
  const prevUrgePhaseRef = useRef(-1);

  useEffect(() => {
    const incomingPauses = sessionConfig.pauses || [];
    if (incomingPauses.length === 0) return;
    setPauses(prev => {
      const incomingByKey = new Map(incomingPauses.map(p => [`${p.type}:${p.startTime}`, p]));
      const merged = prev.map(p => incomingByKey.get(`${p.type}:${p.startTime}`) || p);
      const existingKeys = new Set(prev.map(p => `${p.type}:${p.startTime}`));
      const missing = incomingPauses.filter(p => !existingKeys.has(`${p.type}:${p.startTime}`));
      if (missing.length === 0 && merged.every((pause, index) => pause === prev[index])) return prev;
      return missing.length > 0 ? [...merged, ...missing] : merged;
    });
  }, [sessionConfig.pauses]);

  useEffect(() => {
    if (state === 'running' && !introVisible) {
      if (reduceMotion) {
        haloPhase.value = 1;
        return;
      }
      haloPhase.value = withRepeat(
        withTiming(1, { duration: RUNNING_HALO_DURATION_MS, easing: Easing.inOut(Easing.quad) }),
        -1,
        true,
      );
    } else {
      haloPhase.value = withTiming(0, { duration: reduceMotion ? motion.duration.instant : RUNNING_HALO_RESET_MS });
    }
  }, [state, introVisible, reduceMotion, haloPhase]);

  useEffect(() => {
    if (!introVisible) return;
    // Appears instantly (no fade/scale-in) -- it should just be there the
    // moment the rep starts. Only the timed dismissal below still animates.
    introOpacity.value = 1;
    introScale.value = 1;
    const out = setTimeout(() => {
      introOpacity.value = withTiming(0, { duration: reduceMotion ? motion.duration.instant : motion.duration.standard }, () => undefined);
    }, INTRO_VISIBLE_MS);
    const done = setTimeout(() => setIntroVisible(false), INTRO_DONE_MS);
    return () => {
      clearTimeout(out);
      clearTimeout(done);
    };
  }, [introVisible, reduceMotion, introOpacity, introScale]);

  // Warm the target-reached chime as soon as the timer mounts, well ahead of
  // when elapsed can hit target -- playSound() at that exact moment must be a
  // synchronous seekTo+play, not pay for expo-audio's async import + player
  // construction right when it matters.
  useEffect(() => {
    preloadSound('targetReached');
  }, []);

  // Wall-clock elapsed: the running segment is timestamped, so focus time keeps
  // advancing while the app is backgrounded (JS timers suspend, but we recompute
  // from the timestamp on every foreground) and stays in lock-step with the
  // Live Activity's native tick. Paused/urge time is excluded — banked into
  // accumulatedMs when a running segment ends.
  const runStartRef = useRef<number | null>(resumeState ? resumeState.runStartMs : null);
  const accumulatedMsRef = useRef(resumeState ? resumeState.accumulatedMs : (sessionConfig.durationSeconds ?? 0) * 1000);
  // A lock-screen action carries the time it was tapped. These refs carry that
  // timestamp across the state change so the wall-clock effect banks and starts
  // segments at the tap, not at whichever foreground frame React happens to run.
  const segmentEndRef = useRef<number | null>(null);
  const resumeAtRef = useRef<number | null>(null);
  useEffect(() => {
    if (introVisible) return;
    if (state !== 'running') {
      // Leaving a running segment: bank the elapsed wall-clock into the total.
      if (runStartRef.current !== null) {
        const end = segmentEndRef.current ?? Date.now();
        accumulatedMsRef.current += elapsedSinceClamped(runStartRef.current, end);
        runStartRef.current = null;
        setElapsed(Math.floor(accumulatedMsRef.current / 1000));
      }
      segmentEndRef.current = null;
      return;
    }
    if (runStartRef.current === null) {
      runStartRef.current = resumeAtRef.current ?? Date.now();
      resumeAtRef.current = null;
    }
    segmentEndRef.current = null;
    const tick = () => {
      const start = runStartRef.current ?? Date.now();
      setElapsed(Math.floor((accumulatedMsRef.current + elapsedSinceClamped(start)) / 1000));
    };
    tick();
    const id = setInterval(tick, 1000);
    // The foreground Live Activity resync used to live here as its own
    // AppState listener (registered only while running), racing the pending
    // lock-screen-action listener below on the same 'active' event with no
    // defined ordering (TEM-253) -- e.g. a lock-screen Pause tap could be
    // silently overwritten by this resync's stale isPaused:false a beat
    // later. It's now folded into that single listener (see
    // latestActionsRef.current.resyncOnForeground below), invoked only when
    // no pending action applied this tick, so there's exactly one handler
    // and a defined order instead of two racing ones.
    return () => {
      clearInterval(id);
    };
  }, [state, introVisible]);

  // Live Activity: lock screen + Dynamic Island timer while rep is active (iOS only)
  const liveActivityIdRef = useRef<string | null>(null);
  // Cached so a mid-rep target edit (+/-1 min) can re-register the server-side
  // Live Activity push (TEM-252) without waiting for onLiveActivityPushToken to
  // fire again -- otherwise the server keeps polling against the ORIGINAL
  // target_at and can flip the widget to "+overtime" before the user's new,
  // larger target is actually reached.
  const pushTokenRef = useRef<string | null>(null);
  // Log it can cancel before ActivityKit delivers a buffered push token.
  const pushRegistrationSuppressedRef = useRef(false);
  const virtualStartDateRef = useRef<Date | null>(null);
  // The rep's owner when its Live Activity started. A push token that arrives after an account switch must not register under the new account.
  const liveActivityOwnerRef = useRef<Promise<string | null> | null>(null);
  const elapsedRef = useRef(elapsed);
  const stateRef = useRef(state);
  const targetMinutesRef = useRef(targetMinutes);
  useEffect(() => { elapsedRef.current = elapsed; }, [elapsed]);
  useEffect(() => { stateRef.current = state; }, [state]);
  useEffect(() => { targetMinutesRef.current = targetMinutes; }, [targetMinutes]);

  // Always-latest ref for action functions read from event listeners
  // (AppState changes, lock-screen pending actions) that must never close
  // over a stale pauseStart/elapsed from the render that registered them.
  const latestActionsRef = useRef<{ resumeFromPause: (atMs?: number) => void; returnFocus: (atMs?: number) => void; triggerUrgeSurf: (atMs?: number) => void; startPause: (atMs?: number) => void; logPastUrge: (prompt: LeaveMirrorPromptSnapshot) => void; resyncOnForeground: () => void }>({
    resumeFromPause: () => {},
    returnFocus: () => {},
    triggerUrgeSurf: () => {},
    startPause: () => {},
    logPastUrge: () => {},
    resyncOnForeground: () => {},
  });

  // Reports the current live in-progress snapshot to AppRoot (TEM-251), which
  // owns actually persisting it -- see the class-level comment on
  // TimerProgressSnapshot. Computed the same way the wall-clock effect and the
  // Live Activity push effect already compute freshElapsed, so this can be
  // called from anywhere (including right after startActivity resolves)
  // without waiting for a render to catch up.
  // The latest complete snapshot, kept in a ref so async work that resolves
  // later (Live Activity startup) can persist CURRENT state rather than the
  // values its first-render closure captured (TEM-254).
  const latestSnapshotRef = useRef<TimerProgressSnapshot | null>(null);
  const onProgressChangeRef = useRef(onProgressChange);
  useEffect(() => { onProgressChangeRef.current = onProgressChange; }, [onProgressChange]);

  const buildProgressSnapshot = (): TimerProgressSnapshot => {
    const running = state === 'running';
    // accumulatedMs must stay the BANKED total only (never fold in the live
    // running slice) -- AppRoot's resume math already adds now - runStartMs
    // on top of it (recomputeResumedElapsedSeconds). Adding the live slice
    // here too double-counted it on resume (CodeRabbit, TEM-251 review):
    // any reportProgress call partway through a running segment (e.g. a
    // mid-rep target edit) would snapshot accumulatedMs as the full
    // elapsed-so-far while runStartMs still pointed at the same segment's
    // start, so resuming added that same span in a second time.
    return {
      // 'leave' is a transient UI-only step on the way to onLeaveEarly firing
      // (see triggerLeave) -- never a state a resume needs to reconstruct.
      repState: state === 'leave' ? 'paused' : state,
      accumulatedMs: accumulatedMsRef.current,
      runStartMs: running ? runStartRef.current ?? Date.now() : null,
      pauses,
      pauseStart,
      parkedThoughts,
      targetMinutes,
      liveActivityId: liveActivityIdRef.current,
      idleNudgeId: idleNudgeIdRef.current,
      leaveMirrorShown: leaveMirrorShownRef.current,
      leaveStart: leaveStartRef.current,
      selectedCategory,
    };
  };

  const reportProgress = () => {
    const snapshot = buildProgressSnapshot();
    latestSnapshotRef.current = snapshot;
    onProgressChangeRef.current?.(snapshot);
  };

  // For ref-only mutations (idleNudgeId, leaveStart, leaveMirrorShown) that
  // don't otherwise trigger a re-render/effect -- without an explicit persist
  // right when they change, a kill before any OTHER state change would leave
  // storage holding the pre-mutation value (F-038/F-039/F-042). Mirrors the
  // merge-into-latest-snapshot pattern already used for the Live Activity id.
  const persistLatestSnapshot = (patch: Partial<TimerProgressSnapshot>) => {
    const merged = { ...(latestSnapshotRef.current ?? buildProgressSnapshot()), ...patch };
    latestSnapshotRef.current = merged;
    onProgressChangeRef.current?.(merged);
  };

  // Every state change refreshes the ref, so a late Live Activity resolution
  // always has the newest pause/urge/target/parked-thought data to merge into.
  useEffect(() => {
    latestSnapshotRef.current = buildProgressSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, pauses, pauseStart, parkedThoughts, targetMinutes, selectedCategory]);

  // Seeded from resumeState so a still-scheduled nudge from before a kill can
  // be cancelled before its replacement is scheduled below (F-038).
  const idleNudgeIdRef = useRef<string | null>(resumeState?.idleNudgeId ?? null);
  const idleNudgeCoordinatorRef = useRef<ReturnType<typeof createIdleWrapUpNudgeCoordinator> | null>(null);
  if (!idleNudgeCoordinatorRef.current) {
    idleNudgeCoordinatorRef.current = createIdleWrapUpNudgeCoordinator({
      initialId: idleNudgeIdRef.current,
      schedule: scheduleIdleWrapUpNudge,
      scheduleAt: scheduleIdleWrapUpNudgeAt,
      // Reserve and durably record the request identity before the OS call so
      // finish, leave, discard, stale recovery, and account boundaries can
      // name a schedule that has not resolved yet (TEM-328). The identifier is
      // passed through the existing schedule callbacks.
      createId: createIdleWrapUpNudgeId,
      recordPending: recordPendingIdleNudgeCancel,
      cancel: cancelIdleWrapUpNudge,
      onIdChange: id => {
        idleNudgeIdRef.current = id;
        persistLatestSnapshot({ idleNudgeId: id });
      },
    });
  }
  useEffect(() => {
    const coordinator = idleNudgeCoordinatorRef.current;
    if (!coordinator) return;
    void coordinator.setMounted(true);
    return () => { void coordinator.setMounted(false); };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;

    let cancelled = false;
    // A resumed rep (TEM-251) already had its own Live Activity before the app
    // was killed -- ActivityKit keeps it alive independent of our process, so
    // it's still showing stale content on the lock screen right now. End it
    // before starting its replacement below, or the user would see two
    // concurrent Live Activities for what's conceptually one rep.
    if (resumeState?.priorLiveActivityId) {
      void endRepLiveActivity(resumeState.priorLiveActivityId);
    }
    const initialElapsed = sessionConfig.durationSeconds ?? 0;
    // Seeded from the same targetMinutes state the screen itself uses (which
    // falls back to 0 for an untargeted rep, not a default duration) so the
    // widget's countdown/overtime mode matches the in-app ring from the start.
    // initialElapsed is passed straight into startActivity's own initial
    // ContentState instead of seeding at elapsed 0 and correcting with a
    // second, separately-raced updateActivity call afterward -- when
    // resuming a rep already in progress, that used to leave a real window
    // where the widget ticked from the wrong starting point until whichever
    // of the two native pushes happened to land second (not guaranteed to
    // be the correct one).
    // Registers the push token with the server the moment it's ready (TEM-252)
    // so send-live-activity-push can flip countdown -> overtime even while
    // locked. Filtered on liveActivityIdRef so a token for an already-ended
    // activity (rare race on rapid start/stop) can't register against it.
    const virtualStartDate = new Date(Date.now() - initialElapsed * 1000);
    virtualStartDateRef.current = virtualStartDate;
    // The owner when this rep started. Token events can arrive after an account switch.
    const ownerAtStart = getSyncUserId().catch(() => null);
    liveActivityOwnerRef.current = ownerAtStart;
    const pendingPushTokens: Array<{ activityId: string; token: string }> = [];
    const registerPushToken = (event: { activityId: string; token: string }) => {
      if (event.activityId !== liveActivityIdRef.current) return;
      pushTokenRef.current = event.token;
      // Pausing or reaching the target via Log it can cancel the server push;
      // do not let a late token refresh re-arm it. Resume/target corrections
      // explicitly re-arm through rescheduleLiveActivityPush.
      if (stateRef.current !== 'running' || pushRegistrationSuppressedRef.current) return;
      // Read the ref because pause/resume may rebase it before token delivery.
      void registerLiveActivityPushToken({
        activityId: event.activityId,
        token: event.token,
        virtualStartDate: virtualStartDateRef.current ?? virtualStartDate,
        targetMinutes: targetMinutesRef.current,
        expectedUserId: ownerAtStart,
        isStillCurrent: () => stateRef.current === 'running'
          && liveActivityIdRef.current === event.activityId
          && !pushRegistrationSuppressedRef.current,
      });
    };
    const unsubscribePushToken = onLiveActivityPushToken(event => {
      if (liveActivityIdRef.current === null) {
        if (!pendingPushTokens.some(token => token.activityId === event.activityId && token.token === event.token)) {
          pendingPushTokens.push(event);
        }
        return;
      }
      registerPushToken(event);
    });

    startLiveActivity(
      sessionConfig.goal || (isRecovery ? 'Recovery reset' : 'Focus rep'),
      startBadge?.repNumber ?? 1,
      targetMinutes,
      isRecovery,
      initialElapsed,
      IDLE_WRAP_UP_BUFFER_SECONDS,
      state !== 'running',
    ).then(id => {
      // The effect may have already cleaned up (fast start-then-discard) by
      // the time this resolves -- assigning to the ref here would orphan a
      // real Activity that cleanup already had its one chance to end.
      if (cancelled) {
        pendingPushTokens.length = 0;
        if (id) void endRepLiveActivity(id);
        return;
      }
      liveActivityIdRef.current = id;
      if (id) {
        const isPaused = stateRef.current !== 'running';
        const freshElapsed = isPaused
          ? Math.floor(accumulatedMsRef.current / 1000)
          : Math.floor((accumulatedMsRef.current + elapsedSinceClamped(runStartRef.current ?? Date.now())) / 1000);
        // Rebase before draining early tokens: a paused restore can resume
        // while ActivityKit creation is pending, so the mount-time deadline is
        // no longer authoritative when the matching token becomes available.
        if (!isPaused) virtualStartDateRef.current = new Date(Date.now() - freshElapsed * 1000);
        for (const event of pendingPushTokens.splice(0)) {
          if (event.activityId === id) registerPushToken(event);
        }
        updateLiveActivity(id, freshElapsed, isPaused, targetMinutesRef.current, IDLE_WRAP_UP_BUFFER_SECONDS);
      } else {
        pendingPushTokens.length = 0;
      }
      // Reports the freshly-started activity's ID right away (TEM-251) so a
      // kill moments later still has something to reconcile against, rather
      // than waiting for the next unrelated state/pause/target change.
      //
      // Merges into the LATEST snapshot rather than calling this effect's
      // first-render reportProgress closure (TEM-254): the user may have
      // paused, surfed an urge, parked a thought, or edited the target while
      // startup was in flight, and re-persisting mount-time values would
      // silently roll all of that back on the next resume.
      const latest = latestSnapshotRef.current;
      if (!latest) return;
      const merged = mergeLiveActivityId(latest, id);
      latestSnapshotRef.current = merged;
      onProgressChangeRef.current?.(merged);
    }).catch(() => {
      pendingPushTokens.length = 0;
      if (cancelled) return;
      // Only a genuine startActivity rejection reaches here now. Treat it
      // the same as the existing null-result case (disabled/unsupported
      // Live Activities) -- the rep still runs fine without one.
      liveActivityIdRef.current = null;
    });

    return () => {
      cancelled = true;
      unsubscribePushToken();
      pendingPushTokens.length = 0;
      if (liveActivityIdRef.current) {
        void endRepLiveActivity(liveActivityIdRef.current);
        liveActivityIdRef.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Optional, opt-in: one neutral nudge if the rep is still running well past
  // its target. The coordinator owns cancellation and replacement across async
  // effect generations; this effect only declares the current absolute deadline.
  useEffect(() => {
    const dueAt = idleWrapUpDueAtMs({
      enabled: !isRecovery && !!idleReminderEnabled,
      running: state === 'running',
      targetMinutes,
      elapsedSeconds: elapsedRef.current,
      nowMs: Date.now(),
    });
    void idleNudgeCoordinatorRef.current?.setDesiredDueAt(dueAt);
  }, [awayTimeCorrectionRevision, idleReminderEnabled, isRecovery, state, targetMinutes]);

  // The Live Activity ticks its countdown natively (Text(timerInterval:)) once
  // started, so it only needs a push when the rep's running/paused state
  // actually changes, or the target is edited (the +/-1 min controls) --
  // not on a timer.
  //
  // Computed directly from the wall-clock refs rather than elapsedRef: the
  // wall-clock effect above banks accumulatedMsRef synchronously the instant
  // `state` changes, but elapsedRef only catches up via its own effect on the
  // *next* commit (once `elapsed` state has re-rendered). Reading elapsedRef
  // here would push a value that's one transition stale, which is exactly
  // the drift the widget showed after a few pause/urge/resume cycles.
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const id = liveActivityIdRef.current;
    if (!id) return;
    const isPaused = state !== 'running';
    const freshElapsed = isPaused
      ? Math.floor(accumulatedMsRef.current / 1000)
      : Math.floor((accumulatedMsRef.current + elapsedSinceClamped(runStartRef.current ?? Date.now())) / 1000);
    updateLiveActivity(id, freshElapsed, isPaused, targetMinutes, IDLE_WRAP_UP_BUFFER_SECONDS);
    // F-144: the server-side push (send-live-activity-push) only knows the
    // ORIGINAL virtual_start_date/target_at registered at mount (or the last
    // target edit) -- without this, pausing never moves that deadline, so a
    // still-paused rep can have the server flip its widget to running/
    // overtime once the stale original target_at arrives. Deactivate the
    // pending push while paused; rebase and re-arm it against the CURRENT
    // elapsed the moment focus actually resumes.
    if (isPaused) {
      cancelLiveActivityPush(id);
    } else {
      virtualStartDateRef.current = new Date(Date.now() - freshElapsed * 1000);
      rescheduleLiveActivityPush(targetMinutes);
    }
  }, [state, targetMinutes]);

  // Push once when the rep crosses its target so the Live Activity flips from
  // countdown to "+overtime" immediately while foregrounded. (When backgrounded,
  // the activity's staleDate handles the same flip natively.)
  const laPastTargetRef = useRef(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const past = target > 0 && elapsed >= target;
    if (past === laPastTargetRef.current) return;
    laPastTargetRef.current = past;
    const id = liveActivityIdRef.current;
    if (id) updateLiveActivity(id, elapsed, state !== 'running', targetMinutes, IDLE_WRAP_UP_BUFFER_SECONDS);
  }, [elapsed, target, state, targetMinutes]);

  // Persists the live in-progress snapshot (TEM-251) whenever anything a
  // resume would need to reconstruct changes. Deliberately excludes `elapsed`
  // itself -- it ticks every second while running, and accumulatedMs/runStartMs
  // (read fresh inside reportProgress) already recompute it from wall-clock
  // timestamps on resume, so persisting on every tick would be pure waste.
  useEffect(() => {
    reportProgress();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, pauses, pauseStart, parkedThoughts, targetMinutes, selectedCategory]);

  // Leave-mirror: a non-scoring "did an urge pull you away?" check when the
  // user returns from backgrounding the app while UNLOCKED (they actively
  // tapped away). Locking the phone never fires this -- that's still
  // focusing. Fires at most once per rep, and only proposes logging an urge;
  // it can never fail or downgrade the rep itself.
  // isDeviceLocked() is backed by a native module on both iOS and Android
  // (F-002); only web has no lock-screen concept and always reports unlocked.
  // Seeded from resumeState: leaveStart survives a kill mid-leave so it can be
  // reconciled once on resume (F-039); leaveMirrorShown survives so the
  // "once per rep" guard holds across a resume too, not just one mount (F-042).
  const leaveStartRef = useRef<number | null>(resumeState?.leaveStart ?? null);
  const leaveMirrorShownRef = useRef(resumeState?.leaveMirrorShown ?? false);
  // One reconciliation for both the live foreground event and a cold resume
  // after a kill mid-leave (F-039): clear the evidence, then offer the
  // once-per-rep "did an urge pull you away?" prompt if it still applies.
  const reconcileLeave = (leaveStartMs: number, canPrompt: boolean) => {
    const returnedAt = Date.now();
    const awaySeconds = Math.floor(elapsedSinceClamped(leaveStartMs, returnedAt) / 1000);
    leaveStartRef.current = null;
    persistLatestSnapshot({ leaveStart: null });
    if (!canPrompt) return;
    if (awaySeconds < LEAVE_MIRROR_MIN_AWAY_SECONDS) return;
    if (leaveMirrorShownRef.current) return;
    leaveMirrorShownRef.current = true;
    // Persisted immediately (F-042): the "once per rep" guard must survive
    // a resume, not just this mount.
    persistLatestSnapshot({ leaveMirrorShown: true });
    const elapsedAtReturn = Math.floor(
      (accumulatedMsRef.current + elapsedSinceClamped(runStartRef.current ?? returnedAt, returnedAt)) / 1000,
    );
    const prompt: LeaveMirrorPromptSnapshot = {
      leaveStartMs,
      awaySeconds,
      elapsedAtReturn,
      consumed: false,
    };
    Alert.alert(
      'You returned to the rep',
      leaveMirrorPromptMessage(awaySeconds, elapsedAtReturn, targetMinutesRef.current * 60),
      [
        { text: 'Not now', style: 'cancel' },
        { text: 'Log it', onPress: () => latestActionsRef.current.logPastUrge(prompt) },
      ],
    );
  };
  useEffect(() => {
    // Web's Alert.alert with multiple buttons is unreliable (the "Log it"
    // callback may never fire), and isDeviceLocked() always reports false
    // there anyway, so this whole flow is native-only. Lock-screen pending
    // action consumption below still applies to recovery (it now gets the
    // same Live Activity); only the leave-mirror tracking/prompt further
    // down is gated to non-recovery, since "did an urge pull you away?"
    // doesn't apply to a reset.
    if (Platform.OS === 'web') return;

    const onChange = (next: string) => {
      if (next === 'background') {
        // Only while actually running -- a manual pause or urge-surf already
        // has its own open pause block; layering a leave-mirror urge on top
        // of that would create overlapping pause data on return.
        if (!isRecovery && leaveMirrorEnabled !== false && stateRef.current === 'running' && !isDeviceLocked()) {
          leaveStartRef.current = Date.now();
          // Persisted immediately (F-039): a kill anywhere during the away
          // window must not lose the only evidence needed to reconcile it.
          persistLatestSnapshot({ leaveStart: leaveStartRef.current });
        }
        return;
      }
      if (next !== 'active') return;

      // A lock-screen button tap (Resume / Pause / "I want to escape") always
      // takes priority over the leave-mirror's own guess about what happened
      // -- the user already told us explicitly. The Live Activity shows
      // "Resume" whenever isPaused is true, which covers BOTH the manual
      // 'paused' state and 'urge' (isPaused = state !== 'running') -- resume
      // needs to handle both, routing to the matching in-app action for each.
      const pending = liveActivityIdRef.current
        ? consumePendingLiveActivityAction(liveActivityIdRef.current)
        : null;
      // The native action carries its own tap time. Clamp a future-skewed value
      // to the foreground instant, same as the cold-relaunch path, so a bad
      // device clock can never bank time that has not happened yet.
      const actionAt = pending ? Math.min(pending.atMs, Date.now()) : 0;
      let handledByPendingAction = false;
      if (pending?.action === 'resume' && stateRef.current === 'paused') {
        latestActionsRef.current.resumeFromPause(actionAt);
        handledByPendingAction = true;
      } else if (pending?.action === 'resume' && stateRef.current === 'urge') {
        latestActionsRef.current.returnFocus(actionAt);
        handledByPendingAction = true;
      } else if (pending?.action === 'urge' && stateRef.current === 'running') {
        latestActionsRef.current.triggerUrgeSurf(actionAt);
        handledByPendingAction = true;
      } else if (pending?.action === 'pause' && stateRef.current === 'running') {
        latestActionsRef.current.startPause(actionAt);
        handledByPendingAction = true;
      }

      // The wall-clock resync's own Live Activity push only runs when no
      // pending lock-screen action just applied (TEM-253) -- otherwise its
      // unconditional isPaused:false could race the action's own correct
      // push on this exact same 'active' event, with no guaranteed order
      // between the two. Consolidating into this one listener (instead of a
      // second, separately-registered AppState listener) makes the ordering
      // explicit: resolve any pending action first, only resync if nothing
      // else already handled this tick.
      if (!handledByPendingAction) {
        latestActionsRef.current.resyncOnForeground();
      }

      // Everything below is the leave-mirror's own guess -- urge-specific,
      // recovery-exempt.
      if (isRecovery) return;
      const leaveStartMs = leaveStartRef.current;
      if (leaveStartMs === null) return;
      reconcileLeave(
        leaveStartMs,
        !handledByPendingAction && stateRef.current !== 'urge' && stateRef.current !== 'leave',
      );
    };

    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [isRecovery, leaveMirrorEnabled]);

  // F-039: a genuine unlocked leave whose matching foreground event never
  // arrived (the app was killed while away) leaves leaveStart's evidence only
  // in-memory under the live path above. resumeState.leaveStart is that same
  // evidence surviving the kill (see the ref seeding above) -- run the exact
  // same reconciliation once here, as if the foreground event had just
  // arrived, instead of silently keeping the away interval as focus time.
  useEffect(() => {
    if (Platform.OS === 'web' || isRecovery) return;
    const leaveStart = resumeState?.leaveStart;
    if (leaveStart == null) return;
    reconcileLeave(leaveStart, resumeState?.repState === 'running');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (state !== 'urge') return;
    const id = setInterval(() => setUrgeTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, [state]);

  useEffect(() => {
    if (state === 'urge' && urgeLeft === 0 && !surfCompleteFired) {
      setSurfCompleteFired(true);
      fireHaptic('surfComplete');
      track('urge_surf_completed');
    }
  }, [state, urgeLeft, surfCompleteFired]);

  // Drive urge breathing circle animation
  useEffect(() => {
    if (state !== 'urge') {
      urgeBreath.value = withTiming(1, { duration: reduceMotion ? motion.duration.instant : URGE_RESET_MS });
      return;
    }
    if (reduceMotion) {
      urgeBreath.value = 1;
      return;
    }
    urgeBreath.value = withRepeat(
      withSequence(
        withTiming(1.18, { duration: URGE_BREATH_DURATION_MS, easing: Easing.inOut(Easing.cubic) }),
        withTiming(1.0, { duration: URGE_BREATH_DURATION_MS, easing: Easing.inOut(Easing.cubic) }),
      ),
      -1,
      false,
    );
  }, [state, reduceMotion, urgeBreath]);

  // Sync breath phase label with the 4s breathing cycle
  useEffect(() => {
    if (state !== 'urge') return;
    setBreathPhase('in');
    breathLabelOpacity.value = 1;
    prevUrgePhaseRef.current = -1;
    urgeCopyOpacity.value = 1;
    const id = setInterval(() => {
      if (reduceMotion) {
        breathLabelOpacity.value = 1;
        setBreathPhase(p => (p === 'in' ? 'out' : 'in'));
        return;
      }
      breathLabelOpacity.value = withSequence(
        withTiming(0, { duration: BREATH_LABEL_FADE_MS }),
        withTiming(1, { duration: BREATH_LABEL_FADE_MS }),
      );
      setBreathPhase(p => (p === 'in' ? 'out' : 'in'));
    }, URGE_BREATH_DURATION_MS);
    return () => clearInterval(id);
  }, [state, reduceMotion, breathLabelOpacity, urgeCopyOpacity]);

  // Fade micro-copy when the phase bucket changes
  useEffect(() => {
    if (state !== 'urge') return;
    const phase = urgeLeft > 20 ? 0 : urgeLeft > 7 ? 1 : 2;
    if (prevUrgePhaseRef.current === -1) {
      prevUrgePhaseRef.current = phase;
      return;
    }
    if (phase !== prevUrgePhaseRef.current) {
      urgeCopyOpacity.value = withSequence(
        withTiming(0, { duration: reduceMotion ? motion.duration.instant : URGE_COPY_FADE_OUT_MS }),
        withTiming(1, { duration: reduceMotion ? motion.duration.instant : URGE_COPY_FADE_IN_MS, easing: Easing.out(Easing.cubic) }),
      );
      prevUrgePhaseRef.current = phase;
    }
  }, [urgeLeft, state, urgeCopyOpacity]);

  useEffect(() => {
    if (target > 0 && !targetReached && elapsed >= target) {
      fireHaptic('complete');
      playSound('targetReached', soundEnabled !== false);
      setTargetReached(true);
    }
  }, [elapsed, target, targetReached, soundEnabled]);

  useEffect(() => {
    if (isRecovery || nearTargetReassuranceShownRef.current || state !== 'running' || target <= 0) return;
    const remaining = target - elapsed;
    const nearTargetWindowSeconds = getNearTargetWindowSeconds(target);
    if (remaining > 0 && remaining <= nearTargetWindowSeconds) {
      nearTargetReassuranceShownRef.current = true;
      setShowNearTargetReassurance(true);
    }
  }, [elapsed, isRecovery, state, target]);

  const finish = () => {
    void idleNudgeCoordinatorRef.current?.setMounted(false);
    fireHaptic('complete');
    const isUrge = state === 'urge';
    // `elapsed` lags up to 1s behind the clock; a 60.7s rep must save as 60.
    const finalElapsed = liveElapsedSeconds(accumulatedMsRef.current, runStartRef.current);
    onFinish(
      finalElapsed,
      pauseStart
        ? [
            ...pauses,
            buildPauseBlock({
              type: isUrge ? 'urge' : 'valid',
              startTime: pauseStart,
              elapsed: finalElapsed,
              category: selectedCategory,
            }),
          ]
        : pauses,
      parkedThoughts,
      targetMinutes,
    );
  };

  // Dev-only: synthesize an ended rep with N urges and a chosen outcome, then route it
  // through the normal completion/rating path (escaped uses the leave-early failure path).
  const devFinish = (outcome: DevTimerOutcome) => {
    void idleNudgeCoordinatorRef.current?.setMounted(false);
    const targetSeconds = target > 0 ? target : 25 * 60;
    const syntheticElapsed = outcome === 'escaped' ? Math.max(60, Math.floor(targetSeconds * 0.4)) : targetSeconds;
    const now = Date.now();
    const urgeBlocks: PauseBlock[] = [];
    for (let u = 1; u <= devUrges; u++) {
      const pausedAt = Math.max(1, Math.floor((syntheticElapsed * u) / (devUrges + 1)));
      const isEscapeUrge = outcome === 'escaped' && u === devUrges;
      urgeBlocks.push({
        type: 'urge',
        startTime: now - (syntheticElapsed - pausedAt) * 1000,
        durationSeconds: 30,
        pausedAtElapsedSeconds: pausedAt,
        category: 'Phone',
        ...(isEscapeUrge ? {} : { returnedToFocusAtElapsedSeconds: Math.min(syntheticElapsed, pausedAt + 30) }),
      });
    }
    const allPauses = [...pauses, ...urgeBlocks];
    fireHaptic('complete');
    if (outcome === 'escaped' && onLeaveEarly) {
      onLeaveEarly(syntheticElapsed, allPauses, 'failed', parkedThoughts, targetMinutes);
    } else {
      onFinish(syntheticElapsed, allPauses, parkedThoughts, targetMinutes);
    }
  };

  const parkThought = () => setParkThoughtOpen(true);

  const captureParkedThought = (text: string) => {
    setParkedThoughts(prev => [...prev, { text, capturedAtSeconds: elapsed }]);
    fireHaptic('start');
  };

  // Reentrancy guard for returnFocus/resumeFromPause (TEM-254): reset every
  // time a new pause/urge segment starts (startPause/triggerUrgeSurf below),
  // consumed the first time either function actually pushes a pause block for
  // it. A genuine same-tick double-invocation of one of these -- not just a
  // fast physical double-tap, which React's render-then-dispatch cycle
  // already protects against -- would otherwise read the same non-null
  // pauseStart twice and push two pause blocks for a single resume.
  const pauseConsumedRef = useRef(false);

  const returnFocus = (atMs?: number) => {
    if (pauseStart && !pauseConsumedRef.current) {
      pauseConsumedRef.current = true;
      setPauses(prev => [
        ...prev,
        buildPauseBlock({
          type: 'urge',
          startTime: pauseStart,
          endTime: atMs,
          elapsed,
          category: selectedCategory,
          returned: true,
        }),
      ]);
      track('rep_returned');
    }
    resumeAtRef.current = atMs ?? null;
    setState('running');
    setPauseStart(null);
    setSelectedCategory(null);
    fireHaptic('return');
    if (reduceMotion) {
      pulse.value = 1;
      return;
    }
    pulse.value = withSequence(
      withTiming(1.04, { duration: RETURN_PULSE_UP_MS, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: RETURN_PULSE_DOWN_MS, easing: Easing.out(Easing.quad) }),
    );
  };

  const startPause = (atMs?: number) => {
    segmentEndRef.current = atMs ?? null;
    setState('paused');
    setPauseStart(atMs ?? Date.now());
    pauseConsumedRef.current = false;
    fireHaptic('urge');
  };

  const resumeFromPause = (atMs?: number) => {
    if (pauseStart && !pauseConsumedRef.current) {
      pauseConsumedRef.current = true;
      setPauses(prev => [
        ...prev,
        buildPauseBlock({
          type: 'valid',
          startTime: pauseStart,
          endTime: atMs,
          elapsed,
          returned: true,
        }),
      ]);
    }
    resumeAtRef.current = atMs ?? null;
    setPauseStart(null);
    setState('running');
    fireHaptic('return');
  };

  // Shared by the manual "I want to escape" button and a lock-screen button
  // tap -- one accurate urge-surf entry point.
  const triggerUrgeSurf = (atMs?: number) => {
    fireHaptic('urge');
    segmentEndRef.current = atMs ?? null;
    setPauseStart(atMs ?? Date.now());
    pauseConsumedRef.current = false;
    setSelectedCategory(null);
    setSurfCompleteFired(false);
    setState('urge');
    track('urge_surf_started');
    track('urge_logged', { context: 'during_rep' });
  };

  // Moved out of the wall-clock effect (TEM-253) so it can be invoked from
  // the single consolidated AppState listener only when no pending
  // lock-screen action already handled this foreground tick -- see the
  // comment where it's called for why two separately-registered listeners
  // used to race here.
  const resyncOnForeground = () => {
    if (stateRef.current !== 'running') return;
    const start = runStartRef.current ?? Date.now();
    const freshElapsed = Math.floor((accumulatedMsRef.current + elapsedSinceClamped(start)) / 1000);
    setElapsed(freshElapsed);
    const laId = liveActivityIdRef.current;
    if (Platform.OS === 'ios' && laId) {
      updateLiveActivity(laId, freshElapsed, false, targetMinutesRef.current, IDLE_WRAP_UP_BUFFER_SECONDS);
    }
  };

  const logPastUrge = (prompt: LeaveMirrorPromptSnapshot) => {
    // Consume the prompt on the first response even if another action already
    // changed timer state; a stale alert must not apply later after a resume.
    if (prompt.consumed) return;
    const now = Date.now();
    const runStart = runStartRef.current;
    const currentElapsed = Math.floor(
      (accumulatedMsRef.current + (runStart === null ? 0 : elapsedSinceClamped(runStart, now))) / 1000,
    );
    const correction = resolveLeaveMirrorCorrection(prompt, currentElapsed, target);
    if (!correction || stateRef.current !== 'running') return;
    accumulatedMsRef.current = correction.elapsedSeconds * 1000;
    runStartRef.current = now;
    elapsedRef.current = correction.elapsedSeconds;
    setElapsed(correction.elapsedSeconds);
    setAwayTimeCorrectionRevision(revision => revision + 1);
    setPauses(prev => [...prev, correction.pause]);
    // The server push carries its own virtual start, so it is re-based or cancelled together with the widget (TEM-289).
    const liveActivityId = liveActivityIdRef.current;
    virtualStartDateRef.current = new Date(now - correction.elapsedSeconds * 1000);
    if (liveActivityId) updateLiveActivity(liveActivityId, correction.elapsedSeconds, false, targetMinutesRef.current, IDLE_WRAP_UP_BUFFER_SECONDS);
    if (liveActivityAfterCorrection(correction.elapsedSeconds, target) === 'rearm') {
      setTargetReached(false);
      rescheduleLiveActivityPush(targetMinutesRef.current);
    } else {
      pushRegistrationSuppressedRef.current = true;
      if (liveActivityId) void cancelLiveActivityPush(liveActivityId);
    }
    track('urge_logged', { context: 'during_rep' });
    track('rep_returned');
    fireHaptic('return');
    if (reduceMotion) {
      pulse.value = 1;
      return;
    }
    pulse.value = withSequence(
      withTiming(1.04, { duration: 360, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 640, easing: Easing.out(Easing.quad) }),
    );
  };

  latestActionsRef.current = { resumeFromPause, returnFocus, triggerUrgeSurf, startPause, logPastUrge, resyncOnForeground };

  // Leaving mid-urge means Return to task was never pressed, so it saves as Escaped unless an earlier comeback already counted.
  const leftMidUrgeRef = useRef(false);

  const triggerLeave = () => {
    leftMidUrgeRef.current = state === 'urge'
      && deriveLiveRepOutcome({ pauses, durationSeconds: elapsed, targetDurationMinutes: targetMinutes }) !== 'returned';
    // An open Pause is a valid pause; only an open urge surf is recorded as an urge (same rule as finish()).
    if (pauseStart) {
      setPauses(prev => [
        ...prev,
        buildPauseBlock({
          type: state === 'urge' ? 'urge' : 'valid',
          startTime: pauseStart,
          elapsed,
          category: selectedCategory,
        }),
      ]);
      setPauseStart(null);
    }
    setState('leave');
  };

  // TEM-141: clear sub-60s warning when rep state transitions (user resumed via urge surf, etc.)
  useEffect(() => { setShowSubSixtyWarning(false); }, [state]);

  // TEM-54: replaced window.confirm with in-app sheet
  // TEM-141: first tap at <60s shows inline warning; second tap (or ≥60s) opens the sheet
  const confirmEarlyFinish = () => {
    // Use live time here too, or the warning can say "under 60s" for a rep
    // that finish() saves as exactly 60.
    const liveElapsed = liveElapsedSeconds(accumulatedMsRef.current, runStartRef.current);
    if (shouldShowSubSixtyWarning(liveElapsed, isRecovery, showSubSixtyWarning)) {
      setShowSubSixtyWarning(true);
    } else {
      setShowSubSixtyWarning(false);
      setFinishEarlyVisible(true);
    }
  };

  const leaveEarly = (choice: 'hadToGo' | 'gaveIn') => {
    void idleNudgeCoordinatorRef.current?.setMounted(false);
    fireHaptic('complete');
    const outcome: RepOutcome | undefined = choice === 'gaveIn' || leftMidUrgeRef.current ? 'failed' : undefined;
    if (onLeaveEarly) {
      onLeaveEarly(elapsed, pauses, outcome, parkedThoughts, targetMinutes);
    } else {
      onFinish(elapsed, pauses, parkedThoughts, targetMinutes);
    }
  };

  // Re-registers the server-side Live Activity push (TEM-252) against the new
  // target, keyed on the same activityId -- registerLiveActivityPushToken is
  // an upsert, so this simply overwrites the stale target_at/target_minutes
  // rather than creating a duplicate row.
  const rescheduleLiveActivityPush = (newTargetMinutes: number) => {
    pushRegistrationSuppressedRef.current = false;
    const activityId = liveActivityIdRef.current;
    const token = pushTokenRef.current;
    const virtualStartDate = virtualStartDateRef.current;
    if (!activityId || !token || !virtualStartDate) return;
    const expectedUserId = liveActivityOwnerRef.current;
    if (!expectedUserId) return;
    void registerLiveActivityPushToken({
      activityId,
      token,
      virtualStartDate,
      targetMinutes: newTargetMinutes,
      expectedUserId,
      isStillCurrent: () => stateRef.current === 'running'
        && liveActivityIdRef.current === activityId
        && !pushRegistrationSuppressedRef.current,
    });
  };

  const addMinute = () => {
    const next = targetMinutes + 1;
    setTargetMinutes(next);
    fireHaptic('start');
    rescheduleLiveActivityPush(next);
  };

  const subtractMinute = () => {
    if (targetMinutes <= 1) return;
    const next = targetMinutes - 1;
    setTargetMinutes(next);
    fireHaptic('start');
    // If the cut means we've already passed the new target, mark reached.
    if (elapsed >= next * 60) {
      setTargetReached(true);
    }
    rescheduleLiveActivityPush(next);
  };

  const insets = useSafeAreaInsets();
  // AX sizes: let the timer body scroll instead of overlapping. No-op at default text size.
  const { fontScale, height: windowHeight, width: viewportWidth } = useWindowDimensions();
  const largeText = fontScale > 1.3;
  // Short screens (e.g. iPhone SE at 667pt) with enlarged text overflow the fixed clock block into the
  // pinned controls. Shrink the ring/orb and trim spacing there so everything still fits without scrolling.
  const compactClock = windowHeight < 700 && fontScale > 1.15;
  // Scale hero clock metrics with device width (design width = Max 430pt) so
  // narrower phones keep the same proportions instead of filling the screen.
  const layoutScale = getLayoutScale(viewportWidth);
  const ringSize = compactClock ? scaled(216, layoutScale) : scaled(300, layoutScale);
  const orbSize = compactClock ? scaled(192, layoutScale) : scaled(220, layoutScale);
  const orbBoxSize = compactClock ? scaled(232, layoutScale) : scaled(264, layoutScale);
  const urgeReadyToReturn = state === 'urge' && urgeLeft === 0;

  // After returning from an urge, show whether the comeback has "banked" yet.
  // Mirrors hasMeaningfulReturn: a return counts once you reach target OR focus
  // for minimumReturnSeconds more — so a quick escape-then-bail never counts,
  // and the bar is no longer invisible. Once ANY return has banked, stay banked
  // even if a later urge's return hasn't caught up yet (F-147) — final scoring
  // (hasMeaningfulReturn) agrees any one banked return is enough.
  const returnBank = useMemo(() => {
    const returnedUrges = pauses.filter(
      p => p.type === 'urge' && typeof p.returnedToFocusAtElapsedSeconds === 'number',
    );
    if (returnedUrges.length === 0) return null;
    const minimumReturnSeconds = getMinimumReturnSeconds(target);
    const reachedTarget = target > 0 && elapsed >= target;
    // getUrgeComebackSeconds (trainingMetrics.ts) treats elapsed as the rep's duration, so the live bar matches final scoring.
    const liveRep = { durationSeconds: elapsed };
    const longestComebackSeconds = Math.max(...returnedUrges.map(urge => getUrgeComebackSeconds(urge, liveRep)));
    const banked = reachedTarget || longestComebackSeconds >= minimumReturnSeconds;
    return { banked, remainingSeconds: Math.max(0, minimumReturnSeconds - longestComebackSeconds) };
  }, [pauses, elapsed, target]);

  const subline = isRecovery
    ? 'Breathe in. Breathe out. Nothing else.'
    : elapsed === 0 ? 'One block. One thing. Begin.' : 'Stay in it.';
  const timerGoal = sessionConfig.goal || (isRecovery ? 'Recovery reset' : 'Focus rep');
  const timerRemaining = target - elapsed;
  const timerPastTarget = target > 0 && timerRemaining < 0;
  const nearTargetWindowSeconds = target > 0 ? getNearTargetWindowSeconds(target) : 0;
  const shouldDisplayNearTargetReassurance =
    showNearTargetReassurance && timerRemaining > 0 && timerRemaining <= nearTargetWindowSeconds;
  const timerMeta = target > 0
    ? `${timerPastTarget ? (isRecovery ? 'Reset complete' : 'Target hit') : isRecovery ? 'Reset in' : ''} ${formatClock(elapsed)}`.trim()
    : isRecovery ? 'Reset time' : 'Rep time';
  const finishEarlySheetContent = (
    <View
      pointerEvents="box-none"
      // Native VoiceOver/TalkBack ignores the timer behind the sheet; web uses Modal's dialog semantics.
      accessibilityViewIsModal={Platform.OS !== 'web'}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 80 }}
    >
      {Platform.OS === 'web' ? (
        <View
          onPointerUp={() => setFinishEarlyVisible(false)}
          // Keep the web scrim out of keyboard focus while preserving pointer-release region semantics.
          accessible={false}
          style={{ flex: 1, backgroundColor: 'rgba(247,244,240,0.85)' }}
        />
      ) : (
        <Pressable
          onPress={() => setFinishEarlyVisible(false)}
          // Keep going is the labeled dismiss; the native backdrop only handles taps, not drag releases.
          accessible={false}
          style={{ flex: 1, backgroundColor: 'rgba(247,244,240,0.85)' }}
        />
      )}
      <Animated.View
        entering={SlideInDown.duration(reduceMotion ? motion.duration.instant : FINISH_EARLY_SHEET_ENTER_MS).easing(FINISH_EARLY_SHEET_EASING)}
        exiting={FadeOut.duration(reduceMotion ? motion.duration.instant : FINISH_EARLY_SHEET_EXIT_MS)}
        className="rounded-t-2xl border border-rule bg-paper-lift px-5 pb-9 pt-5"
      >
        <Text
          ref={finishEarlyTitleRef}
          accessibilityRole="header"
          className="mb-1 text-lg font-bold text-ink"
        >
          {isRecovery ? 'End this reset early?' : 'Finish this rep early?'}
        </Text>
        <Text className="mb-5 text-sm leading-5 text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
          Elapsed {formatClock(elapsed)} · {isRecovery
            ? 'Ends the reset now.'
            : pauses.some(p => p.type === 'urge' && typeof p.returnedToFocusAtElapsedSeconds === 'number')
              ? 'You handled an urge and came back. Logs as Returned.'
              : pauses.some(p => p.type === 'urge')
                ? 'You had an urge with no return recorded. Logs as Escaped.'
                : 'Task complete, no urges. Logs as a clean rep.'}
        </Text>
        <MotionPressable
          ref={finishEarlyConfirmRef}
          onPress={() => { setFinishEarlyVisible(false); finish(); }}
          accessibilityRole="button"
          className="mb-3 min-h-[52px] items-center justify-center rounded-[14px] bg-sage"
        >
          <Text className="text-base font-bold text-paper">{isRecovery ? 'End reset' : 'Finish rep'}</Text>
        </MotionPressable>
        <MotionPressable
          onPress={() => setFinishEarlyVisible(false)}
          accessibilityRole="button"
          className="min-h-[52px] items-center justify-center rounded-[14px] border border-rule bg-paper"
        >
          <Text className="text-base font-semibold text-ink-mute">Keep going</Text>
        </MotionPressable>
      </Animated.View>
    </View>
  );

  return (
    <SafeAreaView className="flex-1 bg-paper">
      {introVisible && startBadge && !finishEarlyVisible && (
        <Animated.View
          pointerEvents="none"
          style={[
            { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 90, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.paper },
            introBackdropStyle,
          ]}
        >
          <Animated.View style={introContentStyle}>
            <Text maxFontSizeMultiplier={1.3} className="mb-3 text-center text-xs font-semibold uppercase tracking-wide text-ink-mute">Now training</Text>
            <Text
              maxFontSizeMultiplier={1.2}
              className="mb-6 text-center font-extrabold text-ink"
              style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.display54, paddingBottom: 4 }}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
            >
              Rep {startBadge.repNumber}
            </Text>
            <View className="flex-row items-center gap-2 rounded-full border border-clay/40 bg-clay/10 px-4 py-2">
              <CalendarDays size={18} color="#a37a4f" />
              <Text maxFontSizeMultiplier={1.3} className="text-base font-bold text-clay-deep">{startBadge.consistencyLabel}</Text>
            </View>
          </Animated.View>
        </Animated.View>
      )}

      {!isRecovery && (
        <View
          accessibilityElementsHidden={finishEarlyVisible}
          importantForAccessibility={finishEarlyVisible ? 'no-hide-descendants' : 'auto'}
          style={{ position: 'absolute', left: 24, top: insets.top + 8, zIndex: 10 }}
        >
          <IconButton
            icon={Square}
            label="Leave early"
            onPress={() => setLeaveConfirmVisible(true)}
          />
        </View>
      )}

      <View
        accessibilityElementsHidden={finishEarlyVisible}
        importantForAccessibility={finishEarlyVisible ? 'no-hide-descendants' : 'auto'}
        style={{ flex: 1, paddingHorizontal: 28, paddingTop: compactClock ? 56 : 80, paddingBottom: compactClock ? 12 : 28 }}
      >
        <ScrollIf enabled={largeText}>
        {/* Clock zone — fully swaps between timer, urge surf, and leave question */}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>

          {state === 'leave' ? (
            <Animated.View key="leave" entering={FadeIn.duration(reduceMotion ? motion.duration.instant : motion.duration.fast)} style={{ width: '100%', alignItems: 'center' }}>
              <Text maxFontSizeMultiplier={1.3} className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-mute">
                Leaving early
              </Text>
              <Text
                style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.display32, fontWeight: '300', color: COLORS.ink, marginBottom: 8, textAlign: 'center' }}
              >
                What happened?
              </Text>
              <Text className="text-sm text-ink-mute text-center mb-10" style={{ maxWidth: 260, lineHeight: 22 }}>
                The rep ends either way. Just be honest.
              </Text>

              <View className="w-full gap-3">
                <MotionPressable
                  onPress={() => leaveEarly('hadToGo')}
                  accessibilityRole="button"
                  accessibilityLabel="Had to go, life stuff. Escaped if you had an urge and didn't come back."
                  className="w-full min-h-24 items-center justify-center rounded-2xl border border-rule bg-paper-lift px-5 py-4"
                >
                  <Text className="text-base font-semibold text-ink text-center leading-5">Had to go. Life stuff.</Text>
                  <Text className="text-xs text-ink-faint text-center mt-1">Escaped if you had an urge and didn't come back.</Text>
                </MotionPressable>

                <MotionPressable
                  onPress={() => leaveEarly('gaveIn')}
                  accessibilityRole="button"
                  accessibilityLabel="Gave in to the urge. Logged as Escaped."
                  className="w-full min-h-24 items-center justify-center rounded-2xl border border-clay bg-paper-lift px-5 py-4"
                >
                  <Text className="text-base font-semibold text-clay-deep text-center leading-5">Gave in to the urge</Text>
                  <Text className="text-xs text-clay-deep text-center mt-1">Logged as Escaped.</Text>
                </MotionPressable>
              </View>
            </Animated.View>
          ) : state === 'urge' ? (
            <Animated.View key="urge" entering={FadeIn.duration(reduceMotion ? motion.duration.instant : motion.duration.fast)} style={{ width: '100%', alignItems: 'center' }}>
              <Text
                maxFontSizeMultiplier={1.3}
                style={{ fontSize: 14, letterSpacing: 3.5, marginBottom: 16, color: urgeReadyToReturn ? '#3d6648' : '#7a5533' }}
                className="font-bold uppercase"
              >
                {urgeReadyToReturn ? 'Return moment' : 'Urge surf'}
              </Text>

              {/* Fixed-size container reserves space for the orb's 1.18 scale (220 -> ~260) */}
              <View style={{ width: orbBoxSize, height: orbBoxSize, alignItems: 'center', justifyContent: 'center' }}>
                <Animated.View
                  style={[
                    urgeBreathStyle,
                    { width: orbSize, height: orbSize, borderRadius: orbSize / 2, backgroundColor: 'rgba(163, 122, 79, 0.12)', alignItems: 'center', justifyContent: 'center' },
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={1.15}
                    style={{
                      fontFamily: DISPLAY_FONT,
                      fontVariant: ['tabular-nums'],
                      ...TYPE_STYLES.display80Tight,
                      fontWeight: '300',
                      color: urgeLeft === 0 ? '#5c8567' : COLORS.ink,
                    }}
                  >
                    {urgeLeft}s
                  </Text>
                </Animated.View>
              </View>

              <Animated.Text
                maxFontSizeMultiplier={1.3}
                style={[breathLabelStyle, { marginTop: compactClock ? 8 : 16, fontSize: 16, letterSpacing: 3, color: COLORS.inkSoftStrong }]}
                className="font-bold uppercase"
              >
                {urgeReadyToReturn ? 'Come back' : breathPhase === 'in' ? 'Breathe in' : 'Breathe out'}
              </Animated.Text>
              <Animated.Text
                style={[urgeCopyStyle, { maxWidth: 280, marginTop: compactClock ? 6 : 12, textAlign: 'center', fontSize: 16, lineHeight: 23, color: COLORS.inkSoftStrong, minHeight: compactClock ? 56 : 72 }]}
              >
                {urgeLeft > 20
                  ? "Notice it. Don't fight it."
                  : urgeLeft > 7
                    ? "Urges peak and pass. You're through the hard part."
                    : urgeLeft > 0
                      ? 'Almost gone. Let it break.'
                      : 'The comeback is the rep. Return to the task and count the win.'}
              </Animated.Text>
            </Animated.View>
          ) : (
            <Animated.View key="running" entering={FadeIn.duration(reduceMotion ? motion.duration.instant : motion.duration.fast)} style={{ width: '100%', alignItems: 'center' }}>
              <View style={{ width: ringSize, height: ringSize, alignItems: 'center', justifyContent: 'center' }}>
                <TimerProgressRing
                  elapsed={elapsed}
                  targetSeconds={target}
                  isRecovery={isRecovery}
                  haloPhase={haloPhase}
                  size={ringSize}
                />
                {target > 0 ? (
                  <CountdownDisplay remaining={timerRemaining} pulseStyle={pulseStyle} ringSize={ringSize} />
                ) : (
                  <Animated.View style={pulseStyle}>
                    <Text
                      maxFontSizeMultiplier={1.15}
                      style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], ...TYPE_STYLES.display80, paddingBottom: 6, fontWeight: '300', width: RING_TEXT_WIDTH, textAlign: 'center' }}
                      className="text-ink"
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.5}
                    >
                      {formatClock(elapsed)}
                    </Text>
                  </Animated.View>
                )}
              </View>
              <View style={{ minHeight: compactClock ? 84 : 96, maxWidth: 340, alignItems: 'center', justifyContent: 'flex-start', marginTop: compactClock ? 0 : 12 }}>
                <Text maxFontSizeMultiplier={1.3} className={`${compactClock ? 'mt-1' : 'mt-3'} text-center text-sm font-semibold text-ink-mute`} style={{ fontVariant: ['tabular-nums'] }}>
                  {timerMeta}
                </Text>
                <Text className={`${compactClock ? 'mt-1' : 'mt-2'} text-center text-2xl font-medium ${compactClock ? 'leading-6' : 'leading-7'} text-ink`} numberOfLines={largeText ? 4 : 2} adjustsFontSizeToFit minimumFontScale={0.82}>
                  {timerGoal}
                </Text>
                {shouldDisplayNearTargetReassurance && (
                  <Animated.Text
                    entering={FadeIn.duration(reduceMotion ? motion.duration.instant : NEAR_TARGET_REASSURANCE_ENTER_MS)}
                    className="mt-2 px-4 text-center text-sm leading-6 text-ink-mute"
                    numberOfLines={largeText ? undefined : 2}
                  >
                    No rush. Going over just keeps counting.
                  </Animated.Text>
                )}
                {returnBank ? (
                  <Animated.View
                    entering={FadeIn.duration(reduceMotion ? motion.duration.instant : TIMER_SECTION_ENTER_MS)}
                    className={
                      `${compactClock ? 'mt-1' : 'mt-3'} flex-row items-center gap-1.5 rounded-full border px-3 py-1.5 ` +
                      (returnBank.banked ? 'border-sage/40 bg-sage/10' : 'border-clay/40 bg-clay/10')
                    }
                  >
                    {returnBank.banked && <Check size={13} color="#5c8567" strokeWidth={2.6} />}
                    {/* shortcut: adjustsFontSizeToFit is typed iOS-only in RN 0.86.2 and Android ignores minimumFontScale, so the 12px floor holds on iOS at default text size only; upgrade after the device check. */}
                    <Text
                      className={'text-sm font-semibold ' + (returnBank.banked ? 'text-sage-deep' : 'text-clay-deep')}
                      numberOfLines={largeText ? undefined : 1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.86}
                      maxFontSizeMultiplier={1.3}
                      style={{ fontVariant: ['tabular-nums'], ...(largeText ? { flexShrink: 1, textAlign: 'center' } : {}) }}
                    >
                      {returnBank.banked
                        ? 'Return banked · the comeback counts'
                        : `Stay focused ${formatBankRemaining(returnBank.remainingSeconds)} more · return in progress`}
                    </Text>
                  </Animated.View>
                ) : !shouldDisplayNearTargetReassurance ? (
                  <Text className={`${compactClock ? 'mt-1' : 'mt-2'} px-4 text-center text-sm ${compactClock ? 'leading-5' : 'leading-6'} text-ink-mute`} numberOfLines={largeText ? undefined : 2}>
                    {subline}
                  </Text>
                ) : null}
              </View>
            </Animated.View>
          )}

        </View>

        {/* Controls zone — pinned to bottom */}
        <View style={{ paddingTop: compactClock ? 12 : 24 }}>
          {state === 'running' && (
            <View>
              {/* TEM-56/TEM-248: Timer management zone - goal adjustment stays secondary to Pause. */}
              {target > 0 && (
                <Text maxFontSizeMultiplier={1.3} className={`${compactClock ? 'mb-1' : 'mb-2'} text-center text-[11px] font-semibold uppercase tracking-wide text-ink-faint`}>
                  Adjust goal
                </Text>
              )}
              <View className={`${compactClock ? 'mb-2' : 'mb-3'} flex-row items-center gap-3`}>
                {target > 0 && (
                  <MotionPressable
                    onPress={subtractMinute}
                    accessibilityRole="button"
                    accessibilityLabel="Shorten target by 1 minute"
                    disabled={targetMinutes <= 1}
                    className={
                      'min-h-[40px] flex-1 flex-row items-center justify-center gap-1 rounded-full border border-rule/50 bg-paper/70 py-2 ' +
                      (targetMinutes <= 1 ? 'opacity-40' : '')
                    }
                  >
                    <Minus size={12} color={COLORS.inkFaint} />
                    <Text maxFontSizeMultiplier={1.3} className="text-xs font-medium tracking-wide text-ink-faint">1 min</Text>
                  </MotionPressable>
                )}
                <MotionPressable
                  onPress={() => startPause()}
                  accessibilityRole="button"
                  accessibilityLabel="Pause"
                  className="h-[44px] flex-1 items-center justify-center rounded-2xl border border-rule bg-paper-lift"
                >
                  <Pause size={20} color={COLORS.ink} />
                </MotionPressable>
                {target > 0 && (
                  <MotionPressable
                    onPress={addMinute}
                    accessibilityRole="button"
                    accessibilityLabel="Extend target by 1 minute"
                    className="min-h-[40px] flex-1 flex-row items-center justify-center gap-1 rounded-full border border-rule/50 bg-paper/70 py-2"
                  >
                    <Plus size={12} color={COLORS.inkFaint} />
                    <Text maxFontSizeMultiplier={1.3} className="text-xs font-medium tracking-wide text-ink-faint">1 min</Text>
                  </MotionPressable>
                )}
              </View>

              {/* TEM-55: Urge zone — hidden during recovery (no urge mechanic applies) */}
              {!isRecovery && (
                <MotionPressable
                  onPress={() => triggerUrgeSurf()}
                  accessibilityRole="button"
                  accessibilityLabel="I want to escape. Start an urge surf"
                  accessibilityHint="Timer pauses; no focus time comes off."
                  className="mb-3 min-h-[56px] w-full items-center justify-center rounded-2xl bg-ember px-4 py-3"
                >
                  <Text className="text-center text-base font-bold text-paper">I want to escape</Text>
                </MotionPressable>
              )}

              {/* Park + early finish */}
              <View style={{ borderTopWidth: 1, borderTopColor: 'rgba(209,202,191,0.4)', marginTop: 4 }}>
                <MotionPressable
                  onPress={parkThought}
                  accessibilityRole="button"
                  accessibilityLabel="Park a thought. Save a thought without stopping the timer"
                  hitSlop={{ top: 8, bottom: 8, left: 16, right: 16 }}
                  className="flex-row items-center justify-center gap-1.5 py-3"
                >
                  <BookmarkPlus size={14} color={COLORS.inkSoft} />
                  <Text className="text-xs font-medium text-ink-faint">
                    {parkedThoughts.length > 0
                      ? `Park a thought · ${parkedThoughts.length} parked`
                      : 'Park a thought'}
                  </Text>
                </MotionPressable>
                {/* TEM-54: Before target — early-finish path opens sheet (not window.confirm) */}
                {/* TEM-141: inline sub-60s warning on first tap when elapsed < 60 */}
                {/* Target reached replaces the lower early-finish slot so the controls don't jump vertically. */}
                <View style={{ borderTopWidth: 1, borderTopColor: 'rgba(209,202,191,0.25)', marginTop: 4, paddingTop: 10 }}>
                  {/* target === 0 (untargeted) alone doesn't mean "done" -- guard it with the
                      same sub-60s threshold as confirmEarlyFinish, or an untargeted rep finished
                      seconds in would skip both the warning and the confirmation sheet. */}
                  {!isRecovery && (targetReached || (target === 0 && elapsed >= 60)) ? (
                    <MotionPressable
                      ref={finishEarlyTriggerRef}
                      onPress={finish}
                      onLongPress={openDevPanel}
                      accessibilityRole="button"
                      accessibilityLabel="Finish rep"
                      className="min-h-[48px] w-full items-center justify-center rounded-xl border border-sage/40 bg-sage/10 px-4"
                    >
                      <Text className="text-sm font-semibold text-sage-deep">Finish rep</Text>
                    </MotionPressable>
                  ) : (
                    <MotionPressable
                      ref={finishEarlyTriggerRef}
                      onPress={confirmEarlyFinish}
                      onLongPress={openDevPanel}
                      accessibilityRole="button"
                      accessibilityLabel={isRecovery ? "I'm done early. End the reset now" : "I'm done early. Finish the rep now"}
                      className="min-h-[48px] w-full items-center justify-center rounded-xl border border-rule bg-paper-lift px-4"
                    >
                      <Text className="text-sm font-semibold text-ink-mute">I'm done early</Text>
                    </MotionPressable>
                  )}
                  {showSubSixtyWarning && !targetReached && (
                    <Animated.View entering={FadeIn.duration(reduceMotion ? motion.duration.instant : SUB_SIXTY_WARNING_ENTER_MS)} exiting={FadeOut.duration(reduceMotion ? motion.duration.instant : SUB_SIXTY_WARNING_EXIT_MS)}>
                      <Text className="mt-2 text-center text-xs text-clay-deep">
                        Under 60 s. This rep won't count toward your tally.
                      </Text>
                    </Animated.View>
                  )}
                </View>
              </View>

              {ENABLE_DEV_TIMER_CONTROLS && devPanelOpen && (
                <View className="mt-4 rounded-xl border border-dashed border-rule/70 bg-paper-lift p-3">
                  <Text className="mb-2 text-xs font-bold uppercase tracking-widest text-ink-faint">Dev · finish now</Text>
                  <View className="mb-2 flex-row gap-2">
                    {(['clean', 'returned', 'escaped'] as DevTimerOutcome[]).map(o => {
                      const active = devOutcome === o;
                      return (
                        <MotionPressable
                          key={o}
                          onPress={() => setDevOutcome(o)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          className={'flex-1 items-center rounded-lg border py-1.5 ' + (active ? 'border-ember bg-ember/15' : 'border-rule bg-paper')}
                        >
                          <Text className={'text-xs font-semibold ' + (active ? 'text-ember' : 'text-ink-mute')}>
                            {o === 'clean' ? 'Clean' : o === 'returned' ? 'Returned' : 'Escaped'}
                          </Text>
                        </MotionPressable>
                      );
                    })}
                  </View>
                  <View className="flex-row items-center gap-3">
                    <MotionPressable
                      onPress={() => setDevUrges(v => Math.max(0, v - 1))}
                      accessibilityRole="button"
                      accessibilityLabel="Fewer urges"
                      className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper"
                    >
                      <Minus size={14} color={COLORS.ink} />
                    </MotionPressable>
                    <Text className="min-w-[64px] text-center text-xs font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                      {devUrges} urge{devUrges === 1 ? '' : 's'}
                    </Text>
                    <MotionPressable
                      onPress={() => setDevUrges(v => Math.min(10, v + 1))}
                      accessibilityRole="button"
                      accessibilityLabel="More urges"
                      className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper"
                    >
                      <Plus size={14} color={COLORS.ink} />
                    </MotionPressable>
                    <MotionPressable
                      onPress={() => devFinish(devOutcome)}
                      accessibilityRole="button"
                      accessibilityLabel="Dev finish rep now"
                      className="flex-1 items-center justify-center rounded-lg bg-sage py-2"
                    >
                      <Text className="text-xs font-bold text-paper">Finish now</Text>
                    </MotionPressable>
                  </View>
                </View>
              )}
            </View>
          )}

          {state === 'urge' && (
            <View>
              <View className="mb-4" style={{ paddingTop: 4 }}>
                <Text maxFontSizeMultiplier={1.3} className="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  Escape route
                </Text>
                <View className="gap-2">
                  {categoryRows.map((row, rowIdx) => (
                    <View key={rowIdx} className="flex-row flex-wrap justify-center gap-2">
                      {row.map(cat => {
                        const active = selectedCategory === cat;
                        return (
                          <MotionPressable
                            key={cat}
                            onPress={() => setSelectedCategory(active ? null : cat)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            className={
                              'items-center rounded-lg border px-4 py-2 ' +
                              (active ? 'border-clay bg-clay/15' : 'border-rule bg-paper/60')
                            }
                          >
                            <Text
                              maxFontSizeMultiplier={1.3}
                              className={
                                'text-sm font-semibold ' +
                                (active ? 'text-clay-deep' : 'text-ink-faint')
                              }
                            >
                              {cat}
                            </Text>
                          </MotionPressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
              </View>
              {/* Show Return to task only when surf completes; skip button during countdown so it doesn't look like an action to tap */}
              {urgeLeft === 0 ? (
                <Button variant="teal" onPress={() => returnFocus()}>
                  Return to task
                </Button>
              ) : (
                /* TEM-58: ghost button to skip surf early with proper 44pt hit area */
                <MotionPressable
                  onPress={() => returnFocus()}
                  accessibilityRole="button"
                  className="min-h-[44px] w-full items-center justify-center rounded-xl border border-sage/40 bg-sage/10 px-4"
                >
                  <Text className="text-sm font-medium text-sage-deep">I'm good. Back to work.</Text>
                </MotionPressable>
              )}
              <View style={{ borderTopWidth: 1, borderTopColor: 'rgba(209, 202, 191, 0.5)', marginTop: 12, paddingTop: 12 }}>
                <MotionPressable
                  onPress={() => setLeaveConfirmVisible(true)}
                  accessibilityRole="button"
                  accessibilityLabel="I need to leave. End the rep"
                  className="items-center py-2"
                >
                  <Text className="text-sm font-medium text-ink-faint">I need to leave</Text>
                </MotionPressable>
              </View>
            </View>
          )}

          {state === 'paused' && (
            <View>
              <Text maxFontSizeMultiplier={1.3} className="mb-6 text-center text-xs font-bold uppercase tracking-widest text-ink-mute">
                Paused
              </Text>
              <MotionPressable
                onPress={() => resumeFromPause()}
                accessibilityRole="button"
                accessibilityLabel="Resume timer"
                className="min-h-[56px] flex-row items-center justify-center gap-2 rounded-2xl bg-ember px-4 py-3"
              >
                <Play size={18} color={COLORS.paper} />
                <Text className="text-base font-bold text-paper">Resume</Text>
              </MotionPressable>
            </View>
          )}
        </View>
        </ScrollIf>
      </View>

      {/* TEM-54: In-app sheet replaces window.confirm for "I'm done early" */}
      {finishEarlyVisible && (
        Platform.OS === 'web' ? (
          <Modal
            visible={true}
            transparent={true}
            animationType="none"
            accessibilityLabel={isRecovery ? 'End this reset early?' : 'Finish this rep early?'}
            onRequestClose={() => setFinishEarlyVisible(false)}
          >
            {finishEarlySheetContent}
          </Modal>
        ) : finishEarlySheetContent
      )}

      <ConfirmSheet
        visible={leaveConfirmVisible}
        title="Leave this rep?"
        description="Use this if something came up or you gave in. Not just because you finished."
        confirmLabel="Leave rep"
        cancelLabel="Stay in rep"
        destructive
        onConfirm={() => { setLeaveConfirmVisible(false); triggerLeave(); }}
        onCancel={() => setLeaveConfirmVisible(false)}
      />

      <TextInputSheet
        visible={parkThoughtOpen}
        config={PARK_THOUGHT_INPUT}
        onSubmit={captureParkedThought}
        onCancel={() => setParkThoughtOpen(false)}
      />

    </SafeAreaView>
  );
}

// At AX text sizes the timer body can exceed the screen; scroll it there, plain passthrough otherwise.
function ScrollIf({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  if (!enabled) return <>{children}</>;
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingTop: 12 }} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

function TimerProgressRing({
  elapsed,
  targetSeconds,
  isRecovery,
  haloPhase,
  size = 300,
}: {
  elapsed: number;
  targetSeconds: number;
  isRecovery: boolean;
  haloPhase: SharedValue<number>;
  size?: number;
}) {
  const stroke = 9;
  const radius = (size - stroke) / 2;       // 145.5 — center-line of track ring
  const circumference = 2 * Math.PI * radius;
  const hasTarget = targetSeconds > 0;
  const progress = hasTarget ? Math.min(1, Math.max(0, elapsed / targetSeconds)) : 0;
  const accent = isRecovery ? '#5c8567' : '#a33028';
  const track = isRecovery ? 'rgba(92,133,103,0.16)' : 'rgba(163,48,40,0.14)';
  const haloColor = isRecovery ? '#5c8567' : '#a33028';
  const indeterminateArc = circumference * 0.24;
  const showStartMarker = hasTarget && progress < 0.015;

  // Halo ring: inner edge is always pinned to the outer edge of the track stroke.
  // trackOuterEdge = radius + stroke/2 = 145.5 + 4.5 = 150
  // As haloPhase goes 0→1→0 (breathing), strokeWidth grows 3→11→3 px and
  // the ring's center-line steps outward to keep the inner edge fixed.
  const ripplePad = 24;
  const svgSize = size + ripplePad * 2;      // 348
  const cx = svgSize / 2;
  const cy = svgSize / 2;
  const trackOuterEdge = radius + stroke / 2; // 150

  const haloProps = useAnimatedProps(() => {
    const sw = 3 + haloPhase.value * 8;                      // 3px → 11px
    const outerEdge = trackOuterEdge + haloPhase.value * 11;  // outer edge: 150 → 161
    return {
      r: outerEdge - sw / 2,   // phase=0: outer edge=150, sits fully inside track (invisible under it)
      strokeWidth: sw,          // phase=1: inner edge=150, track outer edge, fully emerged
      opacity: haloPhase.value * 0.08,                        // 0 → 0.08 (peak is ~half the track's 0.14 — always clearly lighter)
    };
  });

  return (
    <View
      testID="timer-progress-ring"
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: svgSize,
        height: svgSize,
        top: -ripplePad,
        left: -ripplePad,
      }}
    >
      <Svg width={svgSize} height={svgSize} viewBox={`0 0 ${svgSize} ${svgSize}`}>
        {/* Halo ring — thick, connected to track outer edge, breathes outward */}
        <AnimatedCircle
          cx={cx}
          cy={cy}
          stroke={haloColor}
          fill="none"
          animatedProps={haloProps}
        />
        {/* Track ring */}
        <Circle
          cx={cx}
          cy={cy}
          r={radius}
          stroke={track}
          strokeWidth={stroke}
          fill="none"
        />
        {/* Progress arc */}
        <Circle
          cx={cx}
          cy={cy}
          r={radius}
          stroke={accent}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={hasTarget ? `${circumference} ${circumference}` : `${indeterminateArc} ${circumference}`}
          strokeDashoffset={hasTarget ? circumference * (1 - progress) : circumference * 0.18}
          opacity={hasTarget ? 0.94 : 0.58}
          rotation="-90"
          originX={cx}
          originY={cy}
        />
        {showStartMarker && (
          <Circle
            cx={cx}
            cy={cy - radius}
            r={stroke * 0.46}
            fill={accent}
            opacity={0.72}
          />
        )}
      </Svg>
    </View>
  );
}

function CountdownDisplay({
  remaining,
  pulseStyle,
  ringSize = 300,
}: {
  remaining: number;
  pulseStyle: AnimatedStyle<ViewStyle>;
  ringSize?: number;
}) {
  // Digit size derives from the ring so the clock fits at every ring size:
  // 80pt at the 300pt design ring, scaling down proportionally on compact /
  // narrow devices instead of clipping past the ring.
  const clockFontSize = Math.round((TYPE_STYLES.display80.fontSize * ringSize) / 300);
  const clockTextWidth = Math.round((RING_TEXT_WIDTH * ringSize) / 300);
  const past = remaining < 0;
  // '+' folds into the same numberOfLines={1}/adjustsFontSizeToFit text run as
  // the digits, so an hour-plus overtime shrinks as one unit instead of the
  // digits wrapping/overflowing past the ring on their own. That shrink only
  // actually engages with a bounded width (RING_TEXT_WIDTH) -- without one,
  // adjustsFontSizeToFit has nothing to shrink against and the text just
  // renders at full size, clipping past the ring for a long string like
  // "+1:47:57".
  const overText = `+${formatClock(Math.abs(remaining))}`;
  const text = past ? overText : formatClock(Math.max(0, remaining));

  // formatClock only ever produces "MM:SS" (5 chars, "+MM:SS" is 6) while
  // remaining/overtime stays under an hour -- true on every rep start,
  // exactly the case that was rendering tiny. iOS's adjustsFontSizeToFit
  // sometimes measures this Text against the ring's not-yet-settled parent
  // frame (it mounts inside an entering={FadeIn} Animated.View one level up)
  // and shrinks it toward minimumFontScale for the first couple of seconds.
  // Forcing an early remount via onLayout (previous attempt here) did NOT
  // fix it -- the mistimed measurement is inside iOS's own pass, not
  // React's render timing, so remounting just repeats it. We already know
  // these short strings fit the ring fine at full size, because that's what
  // they render as once the bad measurement corrects itself -- so skip
  // adjustsFontSizeToFit for them entirely and render at a fixed size from
  // the first frame. The width-bounded, auto-shrinking Text stays,
  // unchanged, for the rare long string ("+1:47:57") it was built for.
  const short = text.length <= 6;

  return (
    <Animated.View style={pulseStyle}>
      {short ? (
        <Text
          maxFontSizeMultiplier={1.15}
          style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], ...TYPE_STYLES.display80, fontSize: clockFontSize, paddingBottom: 6, fontWeight: '300', color: past ? COLORS.sage : COLORS.ink, textAlign: 'center' }}
          numberOfLines={1}
        >
          {text}
        </Text>
      ) : (
        <Text
          maxFontSizeMultiplier={1.15}
          // No lineHeight/paddingBottom here (unlike the short branch above)
          // -- those were tuned to visually center the FULL 80pt render, but
          // adjustsFontSizeToFit only shrinks the glyphs, not an explicit
          // lineHeight box or padding, so a long shrunk string (hours-plus
          // overtime) sat off-center inside a box still sized for 80pt.
          // Leaving lineHeight unset lets iOS size the line box to whatever
          // the actually-rendered (possibly shrunk) font size is, so the
          // parent's own centering (alignItems/justifyContent on the 300x300
          // box in TimerScreen) centers it correctly at any scale.
          // minimumFontScale lowered from 0.5 -- the old floor (40pt) forced
          // very long strings ("+3:00:00", "+13:45:22") to shrink no further
          // than that, leaving them pressed close to RING_TEXT_WIDTH's edge;
          // 0.35 (28pt) gives multi-hour overtime room to shrink with margin.
          //
          // CodeRabbit suggested extracting a shared baseTextStyle across
          // both branches (trivial/low-value nitpick). Tried it -- breaks
          // the type-check: fontVariant's literal array type only narrows
          // correctly against TextStyle when it's inline inside the style
          // prop's own contextual position; pulled out into a separate
          // object, TS infers `string[]` and rejects it against
          // `FontVariant[]`, and `as const` there instead produces a
          // readonly tuple that fails the same assignability check. Not
          // worth fighting the type system for a nitpick CodeRabbit itself
          // rated low-value -- skipped, duplication kept as-is.
          style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], fontSize: clockFontSize, fontWeight: '300', color: past ? COLORS.sage : COLORS.ink, width: clockTextWidth, textAlign: 'center' }}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.35}
        >
          {text}
        </Text>
      )}
    </Animated.View>
  );
}
