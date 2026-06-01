import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Flame, Pause, Play, Route as RouteIcon, Square } from 'lucide-react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { AppText, Button, IconButton, StatLabel } from '../components';
import { PauseBlock, RepOutcome, SessionData } from '../shared/types';
import { DEFAULT_URGE_CATEGORIES } from '../shared/constants/session';
import { fireHaptic } from '../shared/lib/haptics';
import { formatClock } from '../shared/lib/dateTime';
import { getEscapePrep } from '../shared/lib/sessionHelpers';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DISPLAY_FONT } from '../shared/lib/fonts';

const PAUSE_BUDGET_SECONDS = 120;

export function TimerView({
  sessionConfig,
  onFinish,
  onCancel,
  startBadge,
  urgeCategories,
}: {
  sessionConfig: Partial<SessionData>;
  onFinish: (durationSeconds: number, pauses: PauseBlock[], parkingLot?: string[], outcome?: RepOutcome, returnIntent?: string) => void;
  onCancel: () => void;
  startBadge?: { repNumber: number; streak: number };
  urgeCategories?: string[];
}) {
  const effectiveCategories = urgeCategories?.length ? urgeCategories : DEFAULT_URGE_CATEGORIES;
  const [elapsed, setElapsed] = useState(0);
  const [state, setState] = useState<'running' | 'urge' | 'paused'>('running');
  const [pauses, setPauses] = useState<PauseBlock[]>([]);
  const [pauseStart, setPauseStart] = useState<number | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [pauseUsedSeconds, setPauseUsedSeconds] = useState(0);
  const [urgeLeft, setUrgeLeft] = useState(30);
  const [introVisible, setIntroVisible] = useState(Boolean(startBadge));
  const [targetReached, setTargetReached] = useState(false);
  const [targetMinutes, setTargetMinutes] = useState(sessionConfig.targetDurationMinutes || 0);
  const [parkingLot, setParkingLot] = useState<string[]>(sessionConfig.parkingLot || []);
  const [lastReturnIntent, setLastReturnIntent] = useState(sessionConfig.returnIntent || '');
  const target = targetMinutes * 60;
  const isRecovery = sessionConfig.mode === 'Recovery';
  const route = sessionConfig.predictedEscapeRoute && sessionConfig.predictedEscapeRoute !== 'None'
    ? sessionConfig.predictedEscapeRoute
    : undefined;

  const pulse = useSharedValue(1);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const breath = useSharedValue(1);
  const breathStyle = useAnimatedStyle(() => ({
    transform: [{ scale: breath.value }],
    opacity: 0.55 + (breath.value - 1) * 1.5,
  }));
  const introOpacity = useSharedValue(0);
  const introScale = useSharedValue(0.8);
  const introStyle = useAnimatedStyle(() => ({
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

  // Looping breath whenever the timer is running.
  useEffect(() => {
    if (state === 'running' && !introVisible) {
      breath.value = withRepeat(
        withTiming(1.22, { duration: 4000, easing: Easing.inOut(Easing.quad) }),
        -1,
        true,
      );
    } else {
      breath.value = withTiming(1, { duration: 240 });
    }
  }, [state, introVisible, breath]);

  useEffect(() => {
    if (!introVisible) return;
    introOpacity.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) });
    introScale.value = withSpring(1, { damping: 8, stiffness: 160 });
    const out = setTimeout(() => {
      introOpacity.value = withTiming(0, { duration: 220 }, () => undefined);
    }, 900);
    const done = setTimeout(() => setIntroVisible(false), 1200);
    return () => {
      clearTimeout(out);
      clearTimeout(done);
    };
  }, [introVisible, introOpacity, introScale]);

  useEffect(() => {
    if (state !== 'running' || introVisible) return;
    const id = setInterval(() => setElapsed(v => v + 1), 1000);
    return () => clearInterval(id);
  }, [state, introVisible]);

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
      urgeBreath.value = withTiming(1, { duration: 300 });
      return;
    }
    urgeBreath.value = withRepeat(
      withSequence(
        withTiming(1.18, { duration: 4000, easing: Easing.inOut(Easing.cubic) }),
        withTiming(1.0, { duration: 4000, easing: Easing.inOut(Easing.cubic) }),
      ),
      -1,
      false,
    );
  }, [state, urgeBreath]);

  // Sync breath phase label with the 4s breathing cycle
  useEffect(() => {
    if (state !== 'urge') return;
    setBreathPhase('in');
    breathLabelOpacity.value = 1;
    prevUrgePhaseRef.current = -1;
    urgeCopyOpacity.value = 1;
    const id = setInterval(() => {
      breathLabelOpacity.value = withSequence(
        withTiming(0, { duration: 150 }),
        withTiming(1, { duration: 150 }),
      );
      setBreathPhase(p => (p === 'in' ? 'out' : 'in'));
    }, 4000);
    return () => clearInterval(id);
  }, [state, breathLabelOpacity, urgeCopyOpacity]);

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
        withTiming(0, { duration: 200 }),
        withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) }),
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

  // Tick pause-budget when paused.
  useEffect(() => {
    if (state !== 'paused') return;
    const id = setInterval(() => setPauseUsedSeconds(v => v + 1), 1000);
    return () => clearInterval(id);
  }, [state]);

  // Auto-resume if pause budget is exhausted.
  useEffect(() => {
    if (state === 'paused' && pauseUsedSeconds >= PAUSE_BUDGET_SECONDS) {
      resumeFromPause();
    }
  }, [state, pauseUsedSeconds]);

  const finish = (outcome?: RepOutcome) => {
    fireHaptic('complete');
    const isUrge = state === 'urge';
    onFinish(
      elapsed,
      pauseStart
        ? [
            ...pauses,
            {
              type: isUrge ? 'urge' : 'valid',
              startTime: pauseStart,
              durationSeconds: Math.floor((Date.now() - pauseStart) / 1000),
              pausedAtElapsedSeconds: elapsed,
              ...(isUrge && selectedCategory ? { category: selectedCategory } : {}),
            },
          ]
        : pauses,
      parkingLot,
      outcome,
      lastReturnIntent || undefined,
    );
  };

  const returnFocus = () => {
    let intent = '';
    if (typeof window !== 'undefined' && Platform.OS === 'web') {
      intent = window.prompt('What exact thing are you returning to?', sessionConfig.goal || '') || '';
    }
    setLastReturnIntent(intent.trim());
    if (pauseStart) {
      setPauses(prev => [
        ...prev,
        {
          type: 'urge',
          startTime: pauseStart,
          durationSeconds: Math.floor((Date.now() - pauseStart) / 1000),
          pausedAtElapsedSeconds: elapsed,
          returnedToFocusAtElapsedSeconds: elapsed,
          ...(selectedCategory ? { category: selectedCategory } : {}),
          ...(intent.trim() ? { returnIntent: intent.trim(), note: intent.trim() } : {}),
        },
      ]);
    }
    setState('running');
    setPauseStart(null);
    setUrgeLeft(30);
    setSelectedCategory(null);
    fireHaptic('return');
    pulse.value = withSequence(
      withTiming(1.04, { duration: 360, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 640, easing: Easing.out(Easing.quad) }),
    );
  };

  const escapeNow = () => {
    const nextPauses = pauseStart
      ? [
          ...pauses,
          {
            type: 'urge' as const,
            startTime: pauseStart,
            durationSeconds: Math.floor((Date.now() - pauseStart) / 1000),
            pausedAtElapsedSeconds: elapsed,
            ...(selectedCategory ? { category: selectedCategory } : {}),
          },
        ]
      : pauses;
    fireHaptic('urge');
    onFinish(elapsed, nextPauses, parkingLot, 'failed', lastReturnIntent || undefined);
  };

  const parkThought = () => {
    const save = (input?: string | null) => {
      const text = (input || '').trim();
      if (!text) return;
      setParkingLot(prev => [...prev, text]);
      fireHaptic('start');
    };
    if (Alert.prompt) {
      Alert.prompt('Park thought', 'Save it here instead of switching tasks.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Park', onPress: save },
      ]);
      return;
    }
    if (typeof window !== 'undefined') {
      save(window.prompt('Park thought instead of switching tasks'));
    }
  };

  const startPause = () => {
    if (pauseUsedSeconds >= PAUSE_BUDGET_SECONDS) return;
    setState('paused');
    setPauseStart(Date.now());
    fireHaptic('urge');
  };

  const resumeFromPause = () => {
    if (pauseStart) {
      setPauses(prev => [
        ...prev,
        {
          type: 'valid',
          startTime: pauseStart,
          durationSeconds: Math.floor((Date.now() - pauseStart) / 1000),
          pausedAtElapsedSeconds: elapsed,
          returnedToFocusAtElapsedSeconds: elapsed,
        },
      ]);
    }
    setPauseStart(null);
    setState('running');
    fireHaptic('return');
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

  const pauseRemaining = Math.max(0, PAUSE_BUDGET_SECONDS - pauseUsedSeconds);

  const subline = isRecovery
    ? 'Breathe in. Breathe out. Nothing else.'
    : route
      ? `Likely escape: ${route}. The plan is to ignore it.`
      : 'One block. One thing. Begin.';
  const timerGoal = sessionConfig.goal || (isRecovery ? 'Recovery reset' : 'Focus rep');

  return (
    <SafeAreaView className="flex-1 bg-paper">
      {introVisible && startBadge && (
        <Animated.View
          pointerEvents="none"
          style={[
            { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 90, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f7f4f0' },
            introStyle,
          ]}
        >
          <Text className="mb-3 text-xs font-bold uppercase tracking-widest text-ink-faint">Now training</Text>
          <Text
            className="mb-6 text-5xl font-extrabold text-ink"
            style={{ fontFamily: DISPLAY_FONT, lineHeight: 60, paddingBottom: 4 }}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.72}
          >
            Rep {startBadge.repNumber}
          </Text>
          <View className="flex-row items-center gap-2 rounded-full border border-clay/40 bg-clay/10 px-4 py-2">
            <Flame size={18} color="#a37a4f" fill="#a37a4f" />
            <Text className="text-base font-bold text-clay">{startBadge.streak}d streak</Text>
          </View>
        </Animated.View>
      )}

      <View className="absolute left-6 top-6 z-10">
        <IconButton
          icon={Square}
          label="Stop"
          onPress={() => {
            if (Platform.OS === 'web') {
              const end = window.confirm('End this timer? OK = End and Log, Cancel = keep going.');
              if (end) finish();
            } else {
              Alert.alert('End this timer?', 'Discard this run, or end now and log what happened.', [
                { text: 'Keep Going', style: 'cancel' },
                { text: 'End and Log', onPress: () => finish() },
                { text: 'Discard', style: 'destructive', onPress: onCancel },
              ]);
            }
          }}
        />
      </View>

      <View style={{ flex: 1, paddingHorizontal: 28, paddingTop: 80, paddingBottom: 28 }}>
        {/* Clock zone — fully swaps between timer and urge surf */}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>

          {state === 'urge' ? (
            <>
              <Text
                style={{ fontSize: 14, letterSpacing: 3.5, marginBottom: 32, color: '#a37a4f' }}
                className="font-bold uppercase"
              >
                Urge surf
              </Text>

              {/* Fixed-size container reserves space for the orb's 1.18 scale (280 -> ~330) */}
              <View style={{ width: 340, height: 340, alignItems: 'center', justifyContent: 'center' }}>
                <Animated.View
                  style={[
                    urgeBreathStyle,
                    { width: 280, height: 280, borderRadius: 140, backgroundColor: 'rgba(163, 122, 79, 0.12)', alignItems: 'center', justifyContent: 'center' },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: DISPLAY_FONT,
                      fontVariant: ['tabular-nums'],
                      fontSize: 88,
                      fontWeight: '300',
                      lineHeight: 96,
                      color: urgeLeft === 0 ? '#5c8567' : '#2a2521',
                    }}
                  >
                    {urgeLeft}s
                  </Text>
                </Animated.View>
              </View>

              <Animated.Text
                style={[breathLabelStyle, { marginTop: 28, fontSize: 15, letterSpacing: 3, color: '#6a635d' }]}
                className="font-bold uppercase"
              >
                {breathPhase === 'in' ? 'Breathe in' : 'Breathe out'}
              </Animated.Text>
              <Animated.Text
                style={[urgeCopyStyle, { maxWidth: 280, marginTop: 20, textAlign: 'center', fontSize: 18, lineHeight: 26, color: '#6a635d' }]}
              >
                {urgeLeft > 20
                  ? "Notice it. Don't fight it."
                  : urgeLeft > 7
                    ? "Urges peak and pass. You're through the hard part."
                    : urgeLeft > 0
                      ? 'Almost gone. Let it break.'
                      : 'You rode it out. The comeback is the rep.'}
              </Animated.Text>
            </>
          ) : (
            <View style={{ width: '100%', minHeight: 390, alignItems: 'center', justifyContent: 'center' }}>
              <Animated.View
                pointerEvents="none"
                style={[
                  breathStyle,
                  { position: 'absolute', width: 300, height: 300, borderRadius: 150, backgroundColor: isRecovery ? 'rgba(92,133,103,0.10)' : 'rgba(199,90,44,0.08)' },
                ]}
              />
              <View style={{ minHeight: 152, alignItems: 'center', justifyContent: 'center' }}>
                {target > 0 ? (
                  <CountdownDisplay remaining={target - elapsed} elapsed={elapsed} isRecovery={isRecovery} pulseStyle={pulseStyle} />
                ) : (
                  <>
                    <StatLabel>{isRecovery ? 'Reset time' : 'Rep time'}</StatLabel>
                    <Animated.View style={pulseStyle}>
                      <Text
                        style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], lineHeight: 96, paddingBottom: 6, fontSize: 80, fontWeight: '300' }}
                        className="mb-2 text-ink"
                        numberOfLines={1}
                      >
                        {formatClock(elapsed)}
                      </Text>
                    </Animated.View>
                  </>
                )}
              </View>
              <View style={{ minHeight: 104, maxWidth: 320, alignItems: 'center', justifyContent: 'flex-start' }}>
                <Text className="mt-5 text-center text-2xl font-medium leading-8 text-ink" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.82}>
                  {timerGoal}
                </Text>
                <Text className="mt-3 px-4 text-center text-sm leading-6 text-ink-mute" numberOfLines={2}>
                  {subline}
                </Text>
              </View>
              {route && state === 'running' && (
                <View className="mt-5 max-w-[300px] flex-row items-center gap-2 rounded-full border border-clay/40 bg-clay/10 px-4 py-2">
                  <RouteIcon size={13} color="#a37a4f" />
                  <Text className="text-xs font-semibold text-clay" numberOfLines={1}>
                    {getEscapePrep(route)}
                  </Text>
                </View>
              )}
            </View>
          )}

        </View>

        {/* Controls zone — pinned to bottom */}
        <View style={{ paddingTop: 24 }}>
          {state === 'running' && (
            <View>
              <View className="mb-3 flex-row gap-3">
                <MotionPressable
                  onPress={() => {
                    fireHaptic('urge');
                    setPauseStart(Date.now());
                    setSelectedCategory(null);
                    setState('urge');
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="I want to escape — start an urge surf"
                  className="min-h-[56px] flex-1 items-center justify-center rounded-2xl border border-clay/40 bg-clay/10 px-4 py-3"
                  pressScale={0.985}
                >
                  <Text className="text-center text-base font-semibold text-clay">I want to escape</Text>
                </MotionPressable>
                <MotionPressable
                  onPress={startPause}
                  accessibilityRole="button"
                  accessibilityLabel="Pause"
                  disabled={pauseUsedSeconds >= PAUSE_BUDGET_SECONDS}
                  className={
                    'h-[56px] w-[56px] items-center justify-center rounded-2xl border ' +
                    (pauseUsedSeconds >= PAUSE_BUDGET_SECONDS
                      ? 'border-rule bg-paper-lift opacity-50'
                      : 'border-rule bg-paper-lift')
                  }
                >
                  <Pause size={22} color="#2a2521" />
                </MotionPressable>
              </View>
              <MotionPressable
                onPress={parkThought}
                accessibilityRole="button"
                accessibilityLabel="Park a task switching thought"
                className="mb-3 items-center rounded-xl border border-rule bg-paper-lift py-3"
              >
                <Text className="text-xs font-bold uppercase tracking-wide text-ink">Park thought{parkingLot.length > 0 ? ` (${parkingLot.length})` : ''}</Text>
              </MotionPressable>
            </View>
          )}

          {state === 'urge' && (
            <View>
              <View className="mb-4">
                <Text className="mb-2 text-center text-[10px] font-bold uppercase tracking-widest text-ink-faint">
                  Name the urge
                </Text>
                <View className="flex-row flex-wrap justify-center gap-2">
                  {effectiveCategories.map(cat => {
                    const active = selectedCategory === cat;
                    return (
                      <MotionPressable
                        key={cat}
                        onPress={() => setSelectedCategory(active ? null : cat)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        className={
                          'rounded-lg border px-3 py-2 ' +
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
              </View>
              {urgeLeft === 0 ? (
                <View className="gap-3">
                  <Button variant="teal" onPress={returnFocus}>Return to task</Button>
                  <Button variant="danger" onPress={escapeNow}>I escaped</Button>
                </View>
              ) : (
                <MotionPressable onPress={returnFocus} accessibilityRole="button" className="mt-3 items-center py-2">
                  <Text className="text-sm font-medium text-ink-mute">I'm good. Back to work.</Text>
                </MotionPressable>
              )}
            </View>
          )}

          {state === 'paused' && (
            <View>
              <Text className="mb-2 text-center text-xs font-bold uppercase tracking-widest text-ink-mute">
                Paused
              </Text>
              <Text
                className="mb-3 text-center text-3xl text-ink"
                style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], lineHeight: 40, paddingBottom: 4 }}
              >
                {formatClock(pauseRemaining)}
              </Text>
              <Text className="mb-4 text-center text-xs leading-5 text-ink-mute">
                Pause budget left. The timer auto-resumes at 00:00 to keep you honest.
              </Text>
              <MotionPressable
                onPress={resumeFromPause}
                accessibilityRole="button"
                accessibilityLabel="Resume timer"
                className="min-h-[56px] flex-row items-center justify-center gap-2 rounded-2xl bg-ember px-4 py-3"
                pressScale={0.985}
              >
                <Play size={18} color="#f7f4f0" />
                <Text className="text-base font-bold text-paper">Resume</Text>
              </MotionPressable>
            </View>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

function CountdownDisplay({
  remaining,
  elapsed,
  isRecovery,
  pulseStyle,
}: {
  remaining: number;
  elapsed: number;
  isRecovery: boolean;
  pulseStyle: any;
}) {
  const past = remaining < 0;
  const overSec = Math.abs(remaining);
  const overMinutes = Math.floor(overSec / 60);
  const overSeconds = overSec % 60;
  const overText = `+${overMinutes}:${String(overSeconds).padStart(2, '0')}`;

  return (
    <>
      <Text className="mb-4 text-xs font-bold uppercase tracking-widest text-ink-faint">
        {past ? (isRecovery ? 'Reset complete' : 'Target hit') : isRecovery ? 'Reset in' : 'Time left'}
      </Text>
      <Animated.View style={pulseStyle}>
        <Text
          style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], lineHeight: 96, paddingBottom: 6, fontSize: 80, fontWeight: '300', color: past ? '#4a7c59' : '#2a2521' }}
          className="mb-3"
          numberOfLines={1}
        >
          {past ? overText : formatClock(Math.max(0, remaining))}
        </Text>
      </Animated.View>
      {past && <Text className="mb-2 text-sm font-semibold text-sage">past target</Text>}
      <AppText className="text-sm text-ink-mute">
        <Text style={{ fontVariant: ['tabular-nums'] }}>Elapsed {formatClock(elapsed)}</Text>
      </AppText>
    </>
  );
}
