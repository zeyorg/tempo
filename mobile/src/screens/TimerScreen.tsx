import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, Text, View, ViewStyle } from 'react-native';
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
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { AppText, Button, IconButton, StatLabel } from '../components';
import { ParkedThought, PauseBlock, RepOutcome, SessionData } from '../shared/types';
import { DEFAULT_URGE_CATEGORIES } from '../shared/constants/session';
import { fireHaptic } from '../shared/lib/haptics';
import { formatClock } from '../shared/lib/dateTime';
import { endLiveActivity, startLiveActivity, updateLiveActivity } from '../modules/liveActivity';
import { MotionPressable } from '../shared/components/MotionPressable';
import { ConfirmSheet } from '../shared/components/ConfirmSheet';
import { DISPLAY_FONT } from '../shared/lib/fonts';
import { shouldShowSubSixtyWarning } from '../shared/lib/sessionHelpers';
import { getBackgroundReturnZone } from '../shared/lib/activeRepLifecycle';
import { motion, useReducedMotionPreference } from '../shared/lib/motion';
import { COLORS } from '../shared/lib/colors';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const RUNNING_HALO_DURATION_MS = 4000;
const RUNNING_HALO_RESET_MS = 400;
const INTRO_FADE_IN_MS = 180;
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
const SUB_SIXTY_WARNING_ENTER_MS = 150;
const SUB_SIXTY_WARNING_EXIT_MS = 100;
const FINISH_EARLY_SHEET_ENTER_MS = 280;
const FINISH_EARLY_SHEET_EXIT_MS = 130;
const FINISH_EARLY_SHEET_EASING = Easing.bezier(0.22, 1, 0.36, 1);

// Dev-only: lets you instantly end a live rep with a chosen outcome and injected urges.
const ENABLE_DEV_TIMER_CONTROLS = __DEV__;
type DevTimerOutcome = 'clean' | 'returned' | 'escaped';

function formatBankRemaining(seconds: number): string {
  if (seconds <= 60) return 'under a min';
  return `${Math.ceil(seconds / 60)} min`;
}

function formatAwayDuration(seconds: number): string {
  if (seconds >= 60) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins} min ${secs} sec`;
  }
  return `${seconds} sec`;
}

function getBackgroundReturnCopy(durationSeconds: number) {
  const zone = getBackgroundReturnZone(durationSeconds);
  if (zone === 'likelyEscape') {
    return {
      zone,
      eyebrow: 'LONG DRIFT',
      title: 'Did the rep break?',
      body: `You were away for ${formatAwayDuration(durationSeconds)}. Be honest. This is how Tempo learns.`,
      primaryLabel: 'I returned',
      primarySub: 'Continue the rep',
      surfSub: 'Still feel pulled away',
      endLabel: 'Log as escaped',
    };
  }
  if (zone === 'autoEnded') {
    return {
      zone,
      eyebrow: 'REP ENDED',
      title: 'This rep already ended.',
      body: `You were away for ${formatAwayDuration(durationSeconds)}. Log it honestly, then start the next return.`,
      primaryLabel: 'Log as escaped',
      primarySub: 'Close this ended rep',
      surfSub: undefined,
      endLabel: 'Review dashboard',
    };
  }
  if (zone === 'strong') {
    return {
      zone,
      eyebrow: 'RETURN GATE',
      title: 'Caught the drift.',
      body: `You were away for ${formatAwayDuration(durationSeconds)}. Choose the honest return.`,
      primaryLabel: 'Continue rep',
      primarySub: "I'm back",
      surfSub: 'Still pulled away',
      endLabel: 'I gave in',
    };
  }
  return {
    zone,
    eyebrow: 'QUICK DRIFT',
    title: "You're back.",
    body: `Away for ${formatAwayDuration(durationSeconds)}. If you already returned, keep the rep moving.`,
    primaryLabel: 'Continue rep',
    primarySub: "I'm back",
    surfSub: 'Need help staying back',
    endLabel: 'End rep',
  };
}

function buildPauseBlock({
  type,
  startTime,
  elapsed,
  category,
  returned,
}: {
  type: PauseBlock['type'];
  startTime: number;
  elapsed: number;
  category?: string | null;
  returned?: boolean;
}): PauseBlock {
  return {
    type,
    startTime,
    durationSeconds: Math.floor((Date.now() - startTime) / 1000),
    pausedAtElapsedSeconds: elapsed,
    ...(returned ? { returnedToFocusAtElapsedSeconds: elapsed } : {}),
    ...(type === 'urge' && category ? { category } : {}),
  };
}

export function TimerView({
  sessionConfig,
  onFinish,
  onLeaveEarly,
  onCancel,
  startBadge,
  urgeCategories,
  pendingBackgroundCheck,
  onDismissBackgroundCheck,
  onLeaveFromBackground,
}: {
  sessionConfig: Partial<SessionData>;
  onFinish: (durationSeconds: number, pauses: PauseBlock[], parkedThoughts: ParkedThought[], targetDurationMinutes: number) => void;
  onLeaveEarly?: (durationSeconds: number, pauses: PauseBlock[], outcome?: RepOutcome, parkedThoughts?: ParkedThought[], targetDurationMinutes?: number) => void;
  onCancel: () => void;
  startBadge?: { repNumber: number; consistencyLabel: string };
  urgeCategories?: string[];
  pendingBackgroundCheck?: { durationSeconds: number; startTime: number } | null;
  onDismissBackgroundCheck?: () => void;
  onLeaveFromBackground?: () => void;
}) {
  const effectiveCategories = urgeCategories?.length ? urgeCategories : DEFAULT_URGE_CATEGORIES;
  const categoryRows = (() => {
    const mid = Math.ceil(effectiveCategories.length / 2);
    return [effectiveCategories.slice(0, mid), effectiveCategories.slice(mid)].filter(r => r.length > 0);
  })();
  const [elapsed, setElapsed] = useState(0);
  const [state, setState] = useState<'running' | 'urge' | 'paused' | 'leave'>('running');
  const [pauses, setPauses] = useState<PauseBlock[]>([]);
  const [pauseStart, setPauseStart] = useState<number | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [urgeLeft, setUrgeLeft] = useState(30);
  const [introVisible, setIntroVisible] = useState(Boolean(startBadge));
  const [targetReached, setTargetReached] = useState(false);
  const [parkedThoughts, setParkedThoughts] = useState<ParkedThought[]>([]);
  const [targetMinutes, setTargetMinutes] = useState(sessionConfig.targetDurationMinutes || 0);
  const [finishEarlyVisible, setFinishEarlyVisible] = useState(false);
  const [leaveConfirmVisible, setLeaveConfirmVisible] = useState(false);
  const [showSubSixtyWarning, setShowSubSixtyWarning] = useState(false);
  const [devUrges, setDevUrges] = useState(2);
  const [devOutcome, setDevOutcome] = useState<DevTimerOutcome>('returned');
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
    introOpacity.value = withTiming(1, { duration: reduceMotion ? motion.duration.instant : INTRO_FADE_IN_MS, easing: Easing.out(Easing.cubic) });
    introScale.value = reduceMotion ? 1 : withSpring(1, { damping: 8, stiffness: 160 });
    const out = setTimeout(() => {
      introOpacity.value = withTiming(0, { duration: reduceMotion ? motion.duration.instant : motion.duration.standard }, () => undefined);
    }, INTRO_VISIBLE_MS);
    const done = setTimeout(() => setIntroVisible(false), INTRO_DONE_MS);
    return () => {
      clearTimeout(out);
      clearTimeout(done);
    };
  }, [introVisible, reduceMotion, introOpacity, introScale]);

  useEffect(() => {
    if (state !== 'running' || introVisible) return;
    const id = setInterval(() => setElapsed(v => v + 1), 1000);
    return () => clearInterval(id);
  }, [state, introVisible]);

  // Live Activity: lock screen + Dynamic Island timer while rep is active (iOS only)
  const liveActivityIdRef = useRef<string | null>(null);
  const elapsedRef = useRef(elapsed);
  const stateRef = useRef(state);
  useEffect(() => { elapsedRef.current = elapsed; }, [elapsed]);
  useEffect(() => { stateRef.current = state; }, [state]);

  useEffect(() => {
    if (Platform.OS !== 'ios' || isRecovery) return;

    let updateTimer: ReturnType<typeof setInterval> | null = null;

    startLiveActivity(
      sessionConfig.goal || 'Focus rep',
      startBadge?.repNumber ?? 1,
      sessionConfig.targetDurationMinutes ?? 25,
    ).then(id => {
      if (!id) return;
      liveActivityIdRef.current = id;
      // Push elapsed update every 30 s (ActivityKit throttles more frequent pushes)
      updateTimer = setInterval(() => {
        updateLiveActivity(id, elapsedRef.current, stateRef.current !== 'running');
      }, 30_000);
    });

    return () => {
      if (updateTimer) clearInterval(updateTimer);
      if (liveActivityIdRef.current) {
        endLiveActivity(liveActivityIdRef.current);
        liveActivityIdRef.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (state !== 'urge' || urgeLeft <= 0) return;
    const id = setInterval(() => setUrgeLeft(v => v - 1), 1000);
    return () => clearInterval(id);
  }, [state, urgeLeft]);

  useEffect(() => {
    if (state === 'urge' && urgeLeft === 0) fireHaptic('surfComplete');
  }, [state, urgeLeft]);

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
      setTargetReached(true);
    }
  }, [elapsed, target, targetReached]);


  const finish = () => {
    fireHaptic('complete');
    const isUrge = state === 'urge';
    onFinish(
      elapsed,
      pauseStart
        ? [
            ...pauses,
            buildPauseBlock({
              type: isUrge ? 'urge' : 'valid',
              startTime: pauseStart,
              elapsed,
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

  const parkThought = () => {
    const capture = (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      setParkedThoughts(prev => [...prev, { text: trimmed, capturedAtSeconds: elapsed }]);
      fireHaptic('start');
    };
    if (Platform.OS === 'web') {
      const text = window.prompt('Park a thought. Come back to it after the rep:');
      if (text) capture(text);
    } else {
      Alert.prompt(
        'Park a thought',
        'Come back to it after the rep.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Park', onPress: (text?: string) => { if (text) capture(text); } },
        ],
        'plain-text',
      );
    }
  };

  const returnFocus = () => {
    if (pauseStart) {
      setPauses(prev => [
        ...prev,
        buildPauseBlock({
          type: 'urge',
          startTime: pauseStart,
          elapsed,
          category: selectedCategory,
          returned: true,
        }),
      ]);
    }
    setState('running');
    setPauseStart(null);
    setUrgeLeft(30);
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

  const startPause = () => {
    setState('paused');
    setPauseStart(Date.now());
    fireHaptic('urge');
  };

  const resumeFromPause = () => {
    if (pauseStart) {
      setPauses(prev => [
        ...prev,
        buildPauseBlock({
          type: 'valid',
          startTime: pauseStart,
          elapsed,
          returned: true,
        }),
      ]);
    }
    setPauseStart(null);
    setState('running');
    fireHaptic('return');
  };

  const triggerLeave = () => {
    if (pauseStart) {
      setPauses(prev => [
        ...prev,
        buildPauseBlock({
          type: 'urge',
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
    if (shouldShowSubSixtyWarning(elapsed, isRecovery, showSubSixtyWarning)) {
      setShowSubSixtyWarning(true);
    } else {
      setShowSubSixtyWarning(false);
      setFinishEarlyVisible(true);
    }
  };

  const leaveEarly = (choice: 'hadToGo' | 'gaveIn') => {
    fireHaptic('complete');
    const outcome: RepOutcome | undefined = choice === 'gaveIn' ? 'failed' : undefined;
    if (onLeaveEarly) {
      onLeaveEarly(elapsed, pauses, outcome, parkedThoughts, targetMinutes);
    } else {
      onFinish(elapsed, pauses, parkedThoughts, targetMinutes);
    }
  };

  const markBackgroundCheck = (reason: 'valid' | 'distraction') => {
    if (!pendingBackgroundCheck) return pauses;
    const hasPause = pauses.some(p => p.type === 'background' && p.startTime === pendingBackgroundCheck.startTime);
    const marked = hasPause
      ? pauses.map(p =>
          p.type === 'background' && p.startTime === pendingBackgroundCheck.startTime
            ? { ...p, durationSeconds: pendingBackgroundCheck.durationSeconds, reason }
            : p,
        )
      : [
          ...pauses,
          {
            type: 'background' as const,
            startTime: pendingBackgroundCheck.startTime,
            durationSeconds: pendingBackgroundCheck.durationSeconds,
            reason,
          },
        ];
    setPauses(marked);
    return marked;
  };

  const continueAfterBackground = () => {
    markBackgroundCheck('valid');
    onDismissBackgroundCheck?.();
    fireHaptic('return');
  };

  const surfAfterBackground = () => {
    markBackgroundCheck('distraction');
    onDismissBackgroundCheck?.();
    setPauseStart(Date.now());
    setSelectedCategory(null);
    setUrgeLeft(30);
    setState('urge');
    fireHaptic('urge');
  };

  const endAfterBackground = () => {
    const finalPauses = markBackgroundCheck('distraction');
    onLeaveFromBackground?.();
    fireHaptic('complete');
    if (onLeaveEarly) {
      onLeaveEarly(elapsed, finalPauses, 'failed', parkedThoughts, targetMinutes);
    } else {
      onFinish(elapsed, finalPauses, parkedThoughts, targetMinutes);
    }
  };

  const addMinute = () => {
    setTargetMinutes(prev => prev + 1);
    setTargetReached(false);
    fireHaptic('start');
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
  };

  const insets = useSafeAreaInsets();
  const urgeReadyToReturn = state === 'urge' && urgeLeft === 0;

  // After returning from an urge, show whether the comeback has "banked" yet.
  // Mirrors hasMeaningfulReturn: a return counts once you reach target OR focus
  // for minimumReturnSeconds more — so a quick escape-then-bail never counts,
  // and the bar is no longer invisible.
  const returnBank = useMemo(() => {
    const returnedUrges = pauses.filter(
      p => p.type === 'urge' && typeof p.returnedToFocusAtElapsedSeconds === 'number',
    );
    if (returnedUrges.length === 0) return null;
    const lastReturnElapsed = returnedUrges[returnedUrges.length - 1].returnedToFocusAtElapsedSeconds as number;
    const minimumReturnSeconds = 180;
    const sinceReturn = Math.max(0, elapsed - lastReturnElapsed);
    const reachedTarget = target > 0 && elapsed >= target;
    const banked = reachedTarget || sinceReturn >= minimumReturnSeconds;
    return { banked, remainingSeconds: Math.max(0, minimumReturnSeconds - sinceReturn) };
  }, [pauses, elapsed, target]);

  const subline = isRecovery
    ? 'Breathe in. Breathe out. Nothing else.'
    : elapsed === 0 ? 'One block. One thing. Begin.' : 'Stay in it.';
  const timerGoal = sessionConfig.goal || (isRecovery ? 'Recovery reset' : 'Focus rep');
  const timerRemaining = target - elapsed;
  const timerPastTarget = target > 0 && timerRemaining < 0;
  const timerMeta = target > 0
    ? `${timerPastTarget ? (isRecovery ? 'Reset complete' : 'Target hit') : isRecovery ? 'Reset in' : ''} ${formatClock(elapsed)}`.trim()
    : isRecovery ? 'Reset time' : 'Rep time';
  const backgroundReturnCopy = pendingBackgroundCheck
    ? getBackgroundReturnCopy(pendingBackgroundCheck.durationSeconds)
    : null;

  return (
    <SafeAreaView className="flex-1 bg-paper">
      {introVisible && startBadge && (
        <Animated.View
          pointerEvents="none"
          style={[
            { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 90, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.paper },
            introBackdropStyle,
          ]}
        >
          <Animated.View style={introContentStyle}>
            <Text className="mb-3 text-center text-[12px] font-semibold uppercase tracking-wide text-ink-mute">Now training</Text>
            <Text
              className="mb-6 text-center text-5xl font-extrabold text-ink"
              style={{ fontFamily: DISPLAY_FONT, lineHeight: 60, paddingBottom: 4 }}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
            >
              Rep {startBadge.repNumber}
            </Text>
            <View className="flex-row items-center gap-2 rounded-full border border-clay/40 bg-clay/10 px-4 py-2">
              <CalendarDays size={18} color="#a37a4f" />
              <Text className="text-base font-bold text-clay">{startBadge.consistencyLabel}</Text>
            </View>
          </Animated.View>
        </Animated.View>
      )}

      <View style={{ position: 'absolute', left: 24, top: insets.top + 8, zIndex: 10 }}>
        <IconButton
          icon={Square}
          label="Leave early"
          onPress={() => setLeaveConfirmVisible(true)}
        />
      </View>

      <View style={{ flex: 1, paddingHorizontal: 28, paddingTop: 80, paddingBottom: 28 }}>
        {/* Clock zone — fully swaps between timer, urge surf, and leave question */}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>

          {state === 'leave' ? (
            <Animated.View key="leave" entering={FadeIn.duration(reduceMotion ? motion.duration.instant : motion.duration.fast)} style={{ width: '100%', alignItems: 'center' }}>
              <Text className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-ink-mute">
                Leaving early
              </Text>
              <Text
                style={{ fontFamily: DISPLAY_FONT, fontSize: 32, fontWeight: '300', color: COLORS.ink, marginBottom: 8, textAlign: 'center', lineHeight: 40 }}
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
                  accessibilityLabel="Had to go, life stuff. Rep saved, not Escaped."
                  className="w-full min-h-24 items-center justify-center rounded-2xl border border-rule bg-paper-lift px-5 py-4"
                >
                  <Text className="text-[15px] font-semibold text-ink text-center leading-5">Had to go. Life stuff.</Text>
                  <Text className="text-xs text-ink-faint text-center mt-1">Saved, not Escaped.</Text>
                </MotionPressable>

                <MotionPressable
                  onPress={() => leaveEarly('gaveIn')}
                  accessibilityRole="button"
                  accessibilityLabel="Gave in to the urge. Logged as Escaped."
                  className="w-full min-h-24 items-center justify-center rounded-2xl border border-clay bg-paper-lift px-5 py-4"
                >
                  <Text className="text-[15px] font-semibold text-clay text-center leading-5">Gave in to the urge</Text>
                  <Text className="text-xs text-clay/60 text-center mt-1">Logged as Escaped.</Text>
                </MotionPressable>
              </View>
            </Animated.View>
          ) : state === 'urge' ? (
            <Animated.View key="urge" entering={FadeIn.duration(reduceMotion ? motion.duration.instant : motion.duration.fast)} style={{ width: '100%', alignItems: 'center' }}>
              <Text
                style={{ fontSize: 14, letterSpacing: 3.5, marginBottom: 16, color: urgeReadyToReturn ? '#5c8567' : '#a37a4f' }}
                className="font-bold uppercase"
              >
                {urgeReadyToReturn ? 'Return moment' : 'Urge surf'}
              </Text>

              {/* Fixed-size container reserves space for the orb's 1.18 scale (220 -> ~260) */}
              <View style={{ width: 264, height: 264, alignItems: 'center', justifyContent: 'center' }}>
                <Animated.View
                  style={[
                    urgeBreathStyle,
                    { width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(163, 122, 79, 0.12)', alignItems: 'center', justifyContent: 'center' },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: DISPLAY_FONT,
                      fontVariant: ['tabular-nums'],
                      fontSize: 72,
                      fontWeight: '300',
                      lineHeight: 80,
                      color: urgeLeft === 0 ? '#5c8567' : COLORS.ink,
                    }}
                  >
                    {urgeLeft}s
                  </Text>
                </Animated.View>
              </View>

              <Animated.Text
                style={[breathLabelStyle, { marginTop: 16, fontSize: 15, letterSpacing: 3, color: COLORS.inkSoft }]}
                className="font-bold uppercase"
              >
                {urgeReadyToReturn ? 'Come back' : breathPhase === 'in' ? 'Breathe in' : 'Breathe out'}
              </Animated.Text>
              <Animated.Text
                style={[urgeCopyStyle, { maxWidth: 280, marginTop: 12, textAlign: 'center', fontSize: 15, lineHeight: 23, color: COLORS.inkSoft, minHeight: 72 }]}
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
              <View style={{ width: 300, height: 300, alignItems: 'center', justifyContent: 'center' }}>
                <TimerProgressRing
                  elapsed={elapsed}
                  targetSeconds={target}
                  isRecovery={isRecovery}
                  haloPhase={haloPhase}
                />
                {target > 0 ? (
                  <CountdownDisplay remaining={timerRemaining} pulseStyle={pulseStyle} />
                ) : (
                  <Animated.View style={pulseStyle}>
                    <Text
                      style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], lineHeight: 96, paddingBottom: 6, fontSize: 80, fontWeight: '300' }}
                      className="text-ink"
                      numberOfLines={1}
                    >
                      {formatClock(elapsed)}
                    </Text>
                  </Animated.View>
                )}
              </View>
              <View style={{ minHeight: 96, maxWidth: 320, alignItems: 'center', justifyContent: 'flex-start', marginTop: 12 }}>
                <Text className="mt-3 text-center text-[13px] font-semibold text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>
                  {timerMeta}
                </Text>
                <Text className="mt-2 text-center text-[22px] font-medium leading-7 text-ink" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.82}>
                  {timerGoal}
                </Text>
                {returnBank ? (
                  <Animated.View
                    entering={FadeIn.duration(reduceMotion ? motion.duration.instant : TIMER_SECTION_ENTER_MS)}
                    className={
                      'mt-3 flex-row items-center gap-1.5 rounded-full border px-3 py-1.5 ' +
                      (returnBank.banked ? 'border-sage/40 bg-sage/10' : 'border-clay/40 bg-clay/10')
                    }
                  >
                    {returnBank.banked && <Check size={13} color="#5c8567" strokeWidth={2.6} />}
                    <Text className={'text-xs font-semibold ' + (returnBank.banked ? 'text-sage' : 'text-clay')}>
                      {returnBank.banked
                        ? 'Return banked · the comeback counts'
                        : `Stay focused ${formatBankRemaining(returnBank.remainingSeconds)} more · return in progress`}
                    </Text>
                  </Animated.View>
                ) : (
                  <Text className="mt-2 px-4 text-center text-sm leading-6 text-ink-mute" numberOfLines={2}>
                    {subline}
                  </Text>
                )}
              </View>
            </Animated.View>
          )}

        </View>

        {/* Controls zone — pinned to bottom */}
        <View style={{ paddingTop: 24 }}>
          {state === 'running' && (
            <View>
              {/* Finish rep — prominent once target hit */}
              {!isRecovery && (targetReached || target === 0) && (
                <MotionPressable
                  onPress={finish}
                  accessibilityRole="button"
                  accessibilityLabel="Finish rep"
                  className="mb-3 min-h-[56px] items-center justify-center rounded-2xl bg-sage px-4 py-3"
                  pressScale={0.985}
                >
                  <Text className="text-base font-bold text-paper">Finish rep</Text>
                </MotionPressable>
              )}

              {/* TEM-56: Timer management zone — [– 1m] [Pause] [+ 1m] */}
              <View className="mb-3 flex-row items-center gap-3">
                {target > 0 && (
                  <MotionPressable
                    onPress={subtractMinute}
                    accessibilityRole="button"
                    accessibilityLabel="Shorten target by 1 minute"
                    disabled={targetMinutes <= 1}
                    className={
                      'min-h-[44px] flex-1 flex-row items-center justify-center gap-1 rounded-lg border border-rule/60 bg-paper py-2 ' +
                      (targetMinutes <= 1 ? 'opacity-40' : '')
                    }
                  >
                    <Minus size={13} color={COLORS.inkSoft} />
                    <Text className="text-xs font-medium tracking-wide text-ink-mute">1 min</Text>
                  </MotionPressable>
                )}
                <MotionPressable
                  onPress={startPause}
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
                    className="min-h-[44px] flex-1 flex-row items-center justify-center gap-1 rounded-lg border border-rule/60 bg-paper py-2"
                  >
                    <Plus size={13} color={COLORS.inkSoft} />
                    <Text className="text-xs font-medium tracking-wide text-ink-mute">1 min</Text>
                  </MotionPressable>
                )}
              </View>

              {/* TEM-55: Urge zone — hidden during recovery (no urge mechanic applies) */}
              {!isRecovery && (
                <MotionPressable
                  onPress={() => {
                    fireHaptic('urge');
                    setPauseStart(Date.now());
                    setSelectedCategory(null);
                    setState('urge');
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="I want to escape. Start an urge surf"
                  className="mb-3 min-h-[48px] w-full items-center justify-center rounded-2xl border border-ember/25 bg-paper-lift px-4 py-3"
                  pressScale={0.985}
                >
                  <Text className="text-center text-sm font-semibold text-ember">I want to escape</Text>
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
                {!isRecovery && target > 0 && !targetReached && (
                  <View style={{ borderTopWidth: 1, borderTopColor: 'rgba(209,202,191,0.25)', marginTop: 4, paddingTop: 10 }}>
                    <MotionPressable
                      onPress={confirmEarlyFinish}
                      accessibilityRole="button"
                      accessibilityLabel="I'm done early. Finish the rep now"
                      className="min-h-[48px] w-full items-center justify-center rounded-xl border border-rule bg-paper-lift px-4"
                      pressScale={0.985}
                    >
                      <Text className="text-sm font-semibold text-ink-mute">I'm done early</Text>
                    </MotionPressable>
                    {showSubSixtyWarning && (
                      <Animated.View entering={FadeIn.duration(reduceMotion ? motion.duration.instant : SUB_SIXTY_WARNING_ENTER_MS)} exiting={FadeOut.duration(reduceMotion ? motion.duration.instant : SUB_SIXTY_WARNING_EXIT_MS)}>
                        <Text className="mt-2 text-center text-xs text-clay">
                          Under 60 s. This rep won't count toward your tally.
                        </Text>
                      </Animated.View>
                    )}
                  </View>
                )}
              </View>

              {ENABLE_DEV_TIMER_CONTROLS && (
                <View className="mt-4 rounded-xl border border-dashed border-rule/70 bg-paper-lift p-3">
                  <Text className="mb-2 text-[11px] font-bold uppercase tracking-widest text-ink-faint">Dev · finish now</Text>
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
                <Text className="mb-2 text-center text-[12px] font-semibold uppercase tracking-wide text-ink-mute">
                  Escape route
                </Text>
                <View className="gap-2">
                  {categoryRows.map((row, rowIdx) => (
                    <View key={rowIdx} className="flex-row justify-center gap-2">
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
                              className={
                                'text-sm font-semibold ' +
                                (active ? 'text-clay' : 'text-ink-faint')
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
                <Button variant="teal" onPress={returnFocus}>
                  Return to task
                </Button>
              ) : (
                /* TEM-58: ghost button to skip surf early with proper 44pt hit area */
                <MotionPressable
                  onPress={returnFocus}
                  accessibilityRole="button"
                  className="min-h-[44px] w-full items-center justify-center rounded-xl border border-rule bg-paper-lift px-4"
                >
                  <Text className="text-sm font-medium text-ink-mute">I'm good. Back to work.</Text>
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
              <Text className="mb-6 text-center text-xs font-bold uppercase tracking-widest text-ink-mute">
                Paused
              </Text>
              <MotionPressable
                onPress={resumeFromPause}
                accessibilityRole="button"
                accessibilityLabel="Resume timer"
                className="min-h-[56px] flex-row items-center justify-center gap-2 rounded-2xl bg-ember px-4 py-3"
                pressScale={0.985}
              >
                <Play size={18} color={COLORS.paper} />
                <Text className="text-base font-bold text-paper">Resume</Text>
              </MotionPressable>
            </View>
          )}
        </View>
      </View>

      {/* TEM-54: In-app sheet replaces window.confirm for "I'm done early" */}
      {finishEarlyVisible && (
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 80 }}
        >
          <Pressable
            onPress={() => setFinishEarlyVisible(false)}
            style={{ flex: 1, backgroundColor: 'rgba(247,244,240,0.85)' }}
          />
          <Animated.View
            entering={SlideInDown.duration(reduceMotion ? motion.duration.instant : FINISH_EARLY_SHEET_ENTER_MS).easing(FINISH_EARLY_SHEET_EASING)}
            exiting={FadeOut.duration(reduceMotion ? motion.duration.instant : FINISH_EARLY_SHEET_EXIT_MS)}
            className="rounded-t-2xl border border-rule bg-paper-lift px-5 pb-9 pt-5"
          >
            <Text className="mb-1 text-lg font-bold text-ink">Finish this rep early?</Text>
            <Text className="mb-5 text-sm leading-5 text-ink-mute">
              Elapsed {formatClock(elapsed)} · Task complete, no urges. Logs as a clean rep.
            </Text>
            <MotionPressable
              onPress={() => { setFinishEarlyVisible(false); finish(); }}
              accessibilityRole="button"
              className="mb-3 min-h-[52px] items-center justify-center rounded-[14px] bg-sage"
              pressScale={0.985}
            >
              <Text className="text-base font-bold text-paper">Finish rep</Text>
            </MotionPressable>
            <MotionPressable
              onPress={() => setFinishEarlyVisible(false)}
              accessibilityRole="button"
              className="min-h-[52px] items-center justify-center rounded-[14px] border border-rule bg-paper"
              pressScale={0.985}
            >
              <Text className="text-base font-semibold text-ink-mute">Keep going</Text>
            </MotionPressable>
          </Animated.View>
        </View>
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

      {backgroundReturnCopy != null && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 100,
            paddingTop: insets.top + 24,
            paddingBottom: insets.bottom + 24,
          }}
          className="bg-paper items-center justify-center px-7"
        >
          <View className="mb-8 items-center">
            <Text className="mb-3 text-[12px] font-semibold uppercase tracking-[3px] text-clay text-center">
              {backgroundReturnCopy.eyebrow}
            </Text>
            <Text className="mb-3 text-3xl font-bold text-ink text-center" style={{ fontFamily: DISPLAY_FONT, lineHeight: 38 }}>
              {backgroundReturnCopy.title}
            </Text>
            <Text className="max-w-[300px] text-sm leading-6 text-ink-mute text-center">
              {backgroundReturnCopy.body}
            </Text>
          </View>
          <View className="w-full gap-3">
            <MotionPressable
              onPress={backgroundReturnCopy.zone === 'autoEnded' ? endAfterBackground : continueAfterBackground}
              accessibilityRole="button"
              accessibilityLabel={backgroundReturnCopy.primaryLabel}
              className="min-h-[72px] rounded-2xl bg-sage px-5 py-4 items-center justify-center w-full"
              pressScale={0.985}
            >
              <Text className="text-base font-bold text-paper text-center leading-5">
                {backgroundReturnCopy.primaryLabel}
              </Text>
              <Text className="mt-1 text-xs font-semibold text-paper/80 text-center">
                {backgroundReturnCopy.primarySub}
              </Text>
            </MotionPressable>
            {backgroundReturnCopy.zone !== 'autoEnded' && (
              <MotionPressable
                onPress={surfAfterBackground}
                accessibilityRole="button"
                accessibilityLabel="Surf the urge"
                className="min-h-[68px] rounded-2xl border border-clay/50 bg-clay/10 px-5 py-4 items-center justify-center w-full"
                pressScale={0.985}
              >
                <Text className="text-[15px] font-bold text-clay text-center leading-5">
                  Surf urge
                </Text>
                <Text className="mt-1 text-xs font-semibold text-clay/80 text-center">
                  {backgroundReturnCopy.surfSub}
                </Text>
              </MotionPressable>
            )}
            <MotionPressable
              onPress={endAfterBackground}
              accessibilityRole="button"
              accessibilityLabel={backgroundReturnCopy.endLabel}
              className="min-h-[56px] rounded-2xl border border-rule bg-paper-lift px-5 py-4 items-center justify-center w-full"
              pressScale={0.985}
            >
              <Text className="text-[15px] font-semibold text-ember text-center leading-5">
                {backgroundReturnCopy.endLabel}
              </Text>
            </MotionPressable>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

function TimerProgressRing({
  elapsed,
  targetSeconds,
  isRecovery,
  haloPhase,
}: {
  elapsed: number;
  targetSeconds: number;
  isRecovery: boolean;
  haloPhase: SharedValue<number>;
}) {
  const size = 300;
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
}: {
  remaining: number;
  pulseStyle: AnimatedStyle<ViewStyle>;
}) {
  const past = remaining < 0;
  const overSec = Math.abs(remaining);
  const overMinutes = Math.floor(overSec / 60);
  const overSeconds = overSec % 60;
  const overText = `+${overMinutes}:${String(overSeconds).padStart(2, '0')}`;

  return (
    <>
      <Animated.View style={pulseStyle}>
        <Text
          style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], lineHeight: 96, paddingBottom: 6, fontSize: 80, fontWeight: '300', color: past ? COLORS.sage : COLORS.ink }}
          numberOfLines={1}
        >
          {past ? overText : formatClock(Math.max(0, remaining))}
        </Text>
      </Animated.View>
    </>
  );
}
