import '../../global.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, AppStateStatus, Dimensions, Platform, ScrollView, Share, StyleSheet, View } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withSequence, withTiming, Easing } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { BottomNav } from '../components';
import { createId } from '../id';
import { SessionRecommendation } from '../shared/lib/recommendation';
import { getFocusRepMetrics, getRepStatus } from '../shared/lib/trainingMetrics';
import { getStaminaTracking, buildLevelUpPayload, LevelUpPayload } from '../shared/lib/stamina';
import { getTodaySummary } from '../shared/lib/todaySummary';
import { getWeeklyConsistency } from '../shared/lib/weeklyConsistency';
import { syncChallengeProgress, startChallenge, getSuggestedChallenge } from '../shared/lib/challenges';
import { cancelActiveRepReturnNudge, cancelAllReminders, checkNotificationPermissionGranted, requestNotificationPermission, scheduleActiveRepReturnNudge, scheduleDailyReminders, scheduleRepReminders } from '../shared/lib/notifications';
import { playSound } from '../shared/lib/sounds';
import { requestAppStoreRating, shouldRequestAppStoreRating } from '../shared/lib/rating';
import { serializeToCSV, serializeToJSON } from '../shared/lib/exportHistory';
import {
  BACKGROUND_AUTO_END_SECONDS,
  BACKGROUND_RETURN_NOTIFICATION_SECONDS,
  shouldScheduleBackgroundReturnNudge,
  shouldShowBackgroundCheck,
  shouldStartAwayTracking,
} from '../shared/lib/activeRepLifecycle';
import {
  EarlyEndReason,
  EscapeRoute,
  PauseBlock,
  ReflectionTag,
  RepOutcome,
  RitualState,
  SessionData,
  SessionMode,
  SessionRating,
  SessionType,
  UnloggedEscape,
  UserPreferences,
  UserState,
} from '../shared/types';
import { loadUserState, saveUserState } from '../storage';
import { useCloudSync } from '../supabase/useCloudSync';
import { supabase, isSupabaseConfigured } from '../supabase/client';
import { pullState, pushState } from '../supabase/sync';
import { mergeState } from '../supabase/merge';
import { establishSessionFromUrl, isResetPasswordLink, signOut as authSignOut } from '../supabase/auth';
import * as Linking from 'expo-linking';
import { appendReps, buildLoggedRep, buildSeededReps, buildStateAtLevel, SeedRepOpts } from '../shared/lib/devTools';
import {
  AnalyticsView,
  AppScreen,
  buildDevEmptyState,
  buildDevThreeDayState,
  Dashboard,
  DevToolsView,
  escapeRouteToUnloggedEscape,
  fireHaptic,
  LastSavedReward,
  LogView,
  Onboarding,
  PlanSession,
  PushPermissionScreen,
  RateSession,
  RecoveryView,
  RitualView,
  SettingsView,
  SignUpView,
  SignInView,
  ResetPasswordView,
  ShutdownRitual,
  TimerView,
  todayKey,
} from '../screens/AppScreens';
import { RepCompleteCelebration, CelebrationOutcome } from '../shared/components/RepCompleteCelebration';
import { NotificationPrimer } from '../shared/components/NotificationPrimer';
import { LevelUpCelebration } from '../shared/components/LevelUpCelebration';
import { LevelUpSheet } from '../shared/components/LevelUpSheet';
import { detectPersonalBest, PersonalBest } from '../shared/lib/personalBests';
import { EmergencyUrgeSheet } from '../shared/components/EmergencyUrgeSheet';
import { createDefaultCategories } from '../shared/constants/categories';
import { ensureRepCategories } from '../shared/lib/categories';
import { CategoryManagementView } from '../screens/CategoryManagementScreen';
import { buildDefaultEscapeRoutePatch, getDefaultEscapeRoutes } from '../shared/lib/escapeRoutes';
import { ScreenTransition, TransitionType } from '../shared/components/ScreenTransition';

const IPHONE_12_CSS_WIDTH = 390;
const IPHONE_12_CSS_HEIGHT = 844;

const EMPTY_STATE: UserState = {
  sessions: [],
  shutdownNotes: [],
  onboardingComplete: false,
};

function getSavedDurationMinutes(session: SessionData): number {
  return session.targetDurationMinutes || Math.max(5, Math.round((session.durationSeconds || 0) / 60));
}

function buildLastSavedReward(session: SessionData, outcome: LastSavedReward['outcome']): LastSavedReward {
  return {
    outcome,
    goal: session.goal,
    durationMinutes: getSavedDurationMinutes(session),
    type: session.type,
    mode: session.mode,
    depth: session.depth,
    predictedEscapeRoute: session.predictedEscapeRoute,
    actualEscapeRoute: session.actualEscapeRoute,
  };
}

function getCelebrationOutcome(session: SessionData, status: LastSavedReward['outcome']): CelebrationOutcome {
  if (session.mode === 'Recovery') return 'recovery';
  if (status === 'returned') return 'returned';
  if (status === 'completed') return 'completed';
  return 'logged';
}

function getCompletionStats(session: SessionData, todayFocusCount: number) {
  const totalSeconds = session.durationSeconds || 0;
  const minutes = Math.max(1, Math.round(totalSeconds / 60));
  const subMinute = totalSeconds < 60 && session.mode !== 'Recovery' && !session.isEmergencyUrge;
  const urgesHandled = (session.pauses || []).filter(p => p.type === 'urge').length;

  return {
    subMinute,
    durationLabel: subMinute
      ? `Logged in ${totalSeconds}s — too short to count as a rep`
      : `Duration: ${minutes}m`,
    urgesHandledLabel: urgesHandled > 0
      ? `${urgesHandled} urge${urgesHandled === 1 ? '' : 's'} ridden out`
      : undefined,
    todayCountLabel: subMinute
      ? `Today: ${todayFocusCount} rep${todayFocusCount === 1 ? '' : 's'} · try ≥ 1 minute next time`
      : `Today: ${todayFocusCount} rep${todayFocusCount === 1 ? '' : 's'}`,
  };
}

function TempoApp() {
  const [fontsLoaded] = useFonts({
    'SourceSerif4-Regular': require('../../assets/fonts/SourceSerif4-Regular.ttf'),
    'SourceSerif4-Bold': require('../../assets/fonts/SourceSerif4-Bold.ttf'),
  });
  const [loading, setLoading] = useState(true);
  const [screen, setScreen] = useState<AppScreen>('dashboard');
  const [userState, setUserState] = useState<UserState>(EMPTY_STATE);
  const [activeSession, setActiveSession] = useState<Partial<SessionData> | null>(null);
  const [pendingSession, setPendingSession] = useState<Partial<SessionData> | null>(null);
  const [lastSavedReward, setLastSavedReward] = useState<LastSavedReward | undefined>();
  const [celebration, setCelebration] = useState<{ outcome: CelebrationOutcome; session?: SessionData; personalBest?: PersonalBest | null; stats?: { durationLabel?: string; urgesHandledLabel?: string; todayCountLabel?: string; staminaLabel?: string } } | null>(null);
  const [levelUp, setLevelUp] = useState<LevelUpPayload | null>(null);
  const [levelUpPhase, setLevelUpPhase] = useState<'none' | 'glow' | 'milestone'>('none');
  const [openLadderSignal, setOpenLadderSignal] = useState(0);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [showPostRecoveryNudge, setShowPostRecoveryNudge] = useState(false);
  const [pendingBackgroundCheck, setPendingBackgroundCheck] = useState<{ durationSeconds: number; startTime: number } | null>(null);
  const [autoEndTriggered, setAutoEndTriggered] = useState(false);
  const [autoEndMessage, setAutoEndMessage] = useState<string | null>(null);
  const [logInitialDayView, setLogInitialDayView] = useState(0);
  const [categoryReturnScreen, setCategoryReturnScreen] = useState<AppScreen>('settings');
  const [planDraft, setPlanDraft] = useState<{ goal: string; category: string | null } | null>(null);
  const [notifPrimerPending, setNotifPrimerPending] = useState(false);
  const [showNotificationPrimer, setShowNotificationPrimer] = useState(false);
  const [ratingPromptPending, setRatingPromptPending] = useState(false);
  const [transitionType, setTransitionType] = useState<TransitionType>('forward');
  // Email of the current permanent account, or null when anonymous/signed-out.
  const [accountEmail, setAccountEmail] = useState<string | null>(null);

  const navigate = useCallback((to: AppScreen, type: TransitionType = 'forward') => {
    setTransitionType(type);
    setScreen(to);
  }, []);

  const navigateTab = useCallback((to: AppScreen) => { setScreen(to); }, []);

  const TAB_SCREENS: AppScreen[] = ['dashboard', 'log', 'recovery', 'profile'];
  const [pagerWidth, setPagerWidth] = useState(0);
  const tabOffsetX = useSharedValue(0);
  const tabGhostOpacity = useSharedValue(0);

  useEffect(() => {
    const idx = TAB_SCREENS.indexOf(screen);
    if (idx >= 0) {
      // Subtle opacity dip — motion blur simulation, no external blur lib needed
      tabGhostOpacity.value = withSequence(
        withTiming(0.1, { duration: 60 }),
        withTiming(0, { duration: 180 }),
      );
      tabOffsetX.value = withTiming(idx * pagerWidth, { duration: 280, easing: Easing.bezier(0.22, 1, 0.36, 1) });
    }
  }, [screen, pagerWidth]);

  const tabTrackStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -tabOffsetX.value }],
    opacity: 1 - tabGhostOpacity.value,
  }));
  const bgStartRef = useRef<number | null>(null);
  const bgAutoEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bgReturnNudgeIdRef = useRef<string | null>(null);
  const bgReturnNudgeGenRef = useRef(0);


  useEffect(() => {
    loadUserState().then(saved => {
      const base = saved || EMPTY_STATE;
      const repCategories = base.repCategories ?? createDefaultCategories();
      setUserState({ ...base, repCategories });
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!loading) saveUserState(userState);
  }, [loading, userState]);

  // Background cloud sync (Supabase). Additive: AsyncStorage stays source of truth.
  useCloudSync(userState, setUserState, loading);

  // Track the signed-in identity so Profile can show account email vs. anon CTAs.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const emailIfPermanent = (user: { email?: string | null; is_anonymous?: boolean } | null | undefined) =>
      user && !user.is_anonymous ? user.email ?? null : null;
    supabase.auth.getUser().then(({ data }) => setAccountEmail(emailIfPermanent(data.user)));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccountEmail(emailIfPermanent(session?.user));
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // After a successful sign-in: pull cloud → merge (local wins) → save → push merged.
  const handleSignedIn = useCallback(async () => {
    const remote = await pullState();
    setUserState(prev => {
      const merged = remote ? mergeState(prev, remote) : prev;
      saveUserState(merged);
      // Push the merged union (never empty/default) back so cloud reflects local reps.
      pushState(merged).catch(err => console.warn('[tempo] post-signin push failed:', err?.message ?? err));
      return merged;
    });
    navigate('profile', 'back');
  }, [navigate]);

  const handleSignOut = useCallback(async () => {
    await authSignOut();
    setAccountEmail(null);
    // Local userState is intentionally preserved; anon sync resumes next launch.
  }, []);

  // Deep-link handler: route Supabase password-reset links to the Reset Password
  // screen. detectSessionInUrl is off in our client, so establish the recovery
  // session from the URL token first. Only adds a listener — no other screen logic.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const handleUrl = async (url: string | null) => {
      if (!isResetPasswordLink(url)) return;
      await establishSessionFromUrl(url as string);
      setScreen('resetPassword');
    };
    Linking.getInitialURL().then(handleUrl).catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => { handleUrl(url).catch(() => {}); });

    // Dev/web hook so Playwright can exercise the routing without a real deep link.
    const win = globalThis as any;
    const onSimulated = (e: any) => { handleUrl(String(e?.detail?.url ?? '')).catch(() => {}); };
    if (__DEV__ && Platform.OS === 'web' && win?.addEventListener) {
      win.addEventListener('tempo:simulate-deeplink', onSimulated);
    }
    return () => {
      sub.remove();
      if (__DEV__ && Platform.OS === 'web' && win?.removeEventListener) {
        win.removeEventListener('tempo:simulate-deeplink', onSimulated);
      }
    };
  }, []);

  useEffect(() => {
    if (!loading && !userState.onboardingComplete && screen !== 'resetPassword') {
      setScreen('onboarding');
    } else if (screen === 'onboarding' && userState.onboardingComplete) {
      // v4: skip push-permission screen — notification primer fires post-first-rep (TEM-111)
      setScreen('dashboard');
    }
  }, [loading, userState.onboardingComplete, screen]);

  // AppState listener: detect true backgrounding during an active rep.
  // iOS can emit transient "inactive" states while the app is still visible.
  useEffect(() => {
    if (Platform.OS === 'web' || screen !== 'timer') return;

    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (shouldStartAwayTracking(nextState)) {
        if (bgStartRef.current !== null) return;
        bgStartRef.current = Date.now();
        bgAutoEndTimerRef.current = setTimeout(() => setAutoEndTriggered(true), BACKGROUND_AUTO_END_SECONDS * 1000);
        if (shouldScheduleBackgroundReturnNudge(userState.preferences)) {
          const nudgeGen = ++bgReturnNudgeGenRef.current;
          scheduleActiveRepReturnNudge(BACKGROUND_RETURN_NOTIFICATION_SECONDS).then(id => {
            if (nudgeGen !== bgReturnNudgeGenRef.current) {
              cancelActiveRepReturnNudge(id);
            } else {
              bgReturnNudgeIdRef.current = id;
            }
          });
        }
      } else if (nextState === 'active' && bgStartRef.current !== null) {
        if (bgAutoEndTimerRef.current) {
          clearTimeout(bgAutoEndTimerRef.current);
          bgAutoEndTimerRef.current = null;
        }
        bgReturnNudgeGenRef.current++;
        const pendingNudgeId = bgReturnNudgeIdRef.current;
        bgReturnNudgeIdRef.current = null;
        cancelActiveRepReturnNudge(pendingNudgeId);
        const bgStart = bgStartRef.current;
        const durationSeconds = Math.floor((Date.now() - bgStart) / 1000);
        bgStartRef.current = null;

        if (!shouldShowBackgroundCheck(durationSeconds)) return;

        setActiveSession(prev =>
          prev
            ? {
                ...prev,
                pauses: [
                  ...(prev.pauses || []),
                  { type: 'background', startTime: bgStart, durationSeconds, reason: null },
                ],
              }
            : prev,
        );
        setPendingBackgroundCheck({ durationSeconds, startTime: bgStart });
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      subscription.remove();
      bgReturnNudgeGenRef.current++;
      if (bgAutoEndTimerRef.current) {
        clearTimeout(bgAutoEndTimerRef.current);
        bgAutoEndTimerRef.current = null;
      }
      const pendingNudgeId = bgReturnNudgeIdRef.current;
      bgReturnNudgeIdRef.current = null;
      cancelActiveRepReturnNudge(pendingNudgeId);
      bgStartRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  // Dev/web-only hook so Playwright can visualize the native AppState return gate.
  useEffect(() => {
    if (!__DEV__ || Platform.OS !== 'web' || screen !== 'timer') return;
    const win = globalThis as any;
    if (!win?.addEventListener) return;

    const handleSimulatedBackgroundCheck = (event: any) => {
      const rawDuration = Number(event?.detail?.durationSeconds);
      const durationSeconds = Number.isFinite(rawDuration) && rawDuration > 0 ? Math.floor(rawDuration) : 4 * 60;
      const startTime = Date.now() - durationSeconds * 1000;
      setActiveSession(prev =>
        prev
          ? {
              ...prev,
              pauses: [
                ...(prev.pauses || []),
                { type: 'background', startTime, durationSeconds, reason: null },
              ],
            }
          : prev,
      );
      setPendingBackgroundCheck({ durationSeconds, startTime });
    };

    win.addEventListener('tempo:simulate-background-check', handleSimulatedBackgroundCheck);
    return () => win.removeEventListener('tempo:simulate-background-check', handleSimulatedBackgroundCheck);
  }, [screen]);

  // Auto-end rep when backgrounded for >30 minutes
  useEffect(() => {
    if (!autoEndTriggered) return;
    setAutoEndTriggered(false);
    bgReturnNudgeGenRef.current++;
    const pendingNudgeId = bgReturnNudgeIdRef.current;
    bgReturnNudgeIdRef.current = null;
    cancelActiveRepReturnNudge(pendingNudgeId);
    if (!activeSession) return;

    const bgStart = bgStartRef.current ?? Date.now();
    const repDurationSeconds = Math.max(0, Math.floor((bgStart - (activeSession.startTime ?? bgStart)) / 1000));
    const bgDurationSeconds = Math.floor((Date.now() - bgStart) / 1000);

    const savedSession: SessionData = {
      ...(activeSession as SessionData),
      endTime: bgStart,
      durationSeconds: repDurationSeconds,
      outcome: 'failed',
      wasAutoEnded: true,
      pauses: [
        ...(activeSession.pauses || []),
        { type: 'background', startTime: bgStart, durationSeconds: bgDurationSeconds, reason: null },
      ],
    };

    const repMinutes = Math.max(1, Math.round(repDurationSeconds / 60));
    const minuteLabel = repMinutes === 1 ? '1 min' : `${repMinutes} min`;
    setAutoEndMessage(`Away for ${minuteLabel} — rep ended. Starting the next one is the return.`);

    setUserState(prev => ({ ...prev, sessions: [...prev.sessions, savedSession] }));
    setActiveSession(null);
    setPendingBackgroundCheck(null);
    bgStartRef.current = null;
    setScreen('dashboard');
  }, [autoEndTriggered, activeSession]);

  // Reset log day filter when user navigates away from the log tab, so returning
  // to REPS manually always starts at today rather than a chart-tapped day.
  useEffect(() => {
    if (screen !== 'log') setLogInitialDayView(0);
  }, [screen]);

  // Seed first challenge if user has no challenges yet
  useEffect(() => {
    if (loading) return;
    const noActive = !userState.activeChallenges || userState.activeChallenges.length === 0;
    const noCompleted = !userState.completedChallenges || userState.completedChallenges.length === 0;
    if (userState.onboardingComplete && noActive && noCompleted) {
      const suggestion = getSuggestedChallenge(userState);
      if (suggestion) setUserState(prev => startChallenge(prev, suggestion.id));
    }
  }, [loading, userState.onboardingComplete, userState.activeChallenges, userState.completedChallenges]);

  const handleStartSession = (
    goal: string,
    type: SessionType,
    mode: SessionMode,
    depth: 'Deep' | 'Shallow',
    targetDurationMinutes: number,
    isManual?: boolean,
    manualDurationMins?: number,
    ritual?: RitualState,
    predictedEscapeRoute?: EscapeRoute,
    skipRitual?: boolean,
    category?: string,
  ) => {
    const now = Date.now();
    if (!isManual) fireHaptic('start');
    setLastSavedReward(undefined);
    setAutoEndMessage(null);
    const sessionBase = {
      id: createId(),
      startTime: isManual ? now - (manualDurationMins || 0) * 60 * 1000 : now,
      goal,
      type,
      mode,
      depth,
      targetDurationMinutes,
      isManual,
      ritual,
      predictedEscapeRoute,
      pauses: [],
      ...(category ? { category } : {}),
      ...(isManual ? { durationSeconds: (manualDurationMins || 0) * 60, endTime: now } : {}),
    };
    if (isManual || skipRitual) {
      setActiveSession(sessionBase);
      setScreen(isManual ? 'rate' : 'timer');
    } else {
      setPendingSession(sessionBase);
      setScreen('ritual');
    }
  };

  const handleStartRecommended = (rec: SessionRecommendation) => {
    if (rec.kind === 'recovery') {
      setScreen('recovery');
      return;
    }
    handleStartSession(
      rec.goal || 'Focus rep',
      rec.type,
      rec.mode,
      rec.depth,
      rec.durationMinutes,
      false,
      undefined,
      undefined,
      undefined,
      false,
    );
  };

  const handleResumeTomorrowsTask = () => {
    const task = userState.tomorrowsTask;
    if (!task) return;
    const stamina = getStaminaTracking(userState.sessions);
    setUserState(prev => ({ ...prev, tomorrowsTask: undefined }));
    handleStartSession(task.text, 'Focus', 'Moderate', 'Deep', stamina.currentDurationTarget, false, undefined, undefined, undefined, false);
  };

  const handleSaveRating = (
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
    },
  ) => {
    if (activeSession) {
      const { updatedPauses, ...restExtras } = extras || {};
      const savedSession = {
        ...activeSession,
        rating,
        ...restExtras,
        pauses: updatedPauses || activeSession.pauses,
      } as SessionData;
      const status = getRepStatus(savedSession);
      if (status === 'returned') fireHaptic('return');
      if (status === 'completed' || status === 'recovery') fireHaptic('complete');
      const prevConsistency = getWeeklyConsistency(userState.sessions).daysTrainedThisWeek;
      const nextConsistency = getWeeklyConsistency([...userState.sessions, savedSession]).daysTrainedThisWeek;
      if (nextConsistency > prevConsistency) {
        setTimeout(() => fireHaptic('return'), 220);
      }
      // Detect first qualifying rep (≥60s, not emergency, not recovery, hasFirstRealReturn not yet set)
      const isFirstQualifyingRep =
        !userState.preferences?.hasFirstRealReturn &&
        userState.sessions.filter(s => !s.isEmergencyUrge && s.mode !== 'Recovery' && (s.durationSeconds || 0) >= 60).length === 0 &&
        !savedSession.isEmergencyUrge &&
        savedSession.mode !== 'Recovery' &&
        (savedSession.durationSeconds || 0) >= 60;

      setLastSavedReward(buildLastSavedReward(savedSession, status));
      setUserState(prev => {
        const withSession: UserState = { ...prev, sessions: [...prev.sessions, savedSession] };
        const { state: synced, newlyCompleted } = syncChallengeProgress(withSession);
        if (newlyCompleted.length > 0) {
          setTimeout(() => {
            fireHaptic('return');
            playSound('repComplete', prev.preferences?.soundEnabled !== false);
            setCelebration({ outcome: 'challenge', stats: { durationLabel: `Challenge: ${newlyCompleted[0].name}` } });
          }, 2500);
        }
        if (isFirstQualifyingRep) {
          return { ...synced, preferences: { ...(synced.preferences || {}), hasFirstRealReturn: true } };
        }
        return synced;
      });

      const summary = getTodaySummary([...userState.sessions, savedSession]);
      const stats = getCompletionStats(savedSession, summary.focusCount);
      const outcome = getCelebrationOutcome(savedSession, status);
      const personalBest = stats.subMinute ? null : detectPersonalBest(userState.sessions, savedSession);
      if (personalBest) setTimeout(() => fireHaptic('return'), 360);

      // Compute stamina progress label to show post-rep feedback.
      // Only for Deep, non-Recovery sessions that aren't sub-minute.
      let staminaLabel: string | undefined;
      if (!stats.subMinute && savedSession.depth === 'Deep' && savedSession.mode !== 'Recovery') {
        const prevStamina = getStaminaTracking(userState.sessions);
        const nextStamina = getStaminaTracking([...userState.sessions, savedSession]);
        const levelUpPayload = buildLevelUpPayload(prevStamina, nextStamina);
        if (levelUpPayload) {
          // Level up — queue the dedicated celebration to play after the rep celebration dismisses.
          // Haptics fire from LevelUpCelebration on mount; no inline label (the screen carries the win).
          setLevelUp(levelUpPayload);
        } else if (
          !savedSession.isManual &&
          (savedSession.targetDurationMinutes || 0) >= prevStamina.currentDurationTarget &&
          !prevStamina.isMaxLvl &&
          (status === 'completed' || status === 'returned')
        ) {
          // Rep counted toward current level (completed and returned both = +1 pip)
          staminaLabel = `+1 rep toward Level ${prevStamina.level + 1} · ${prevStamina.reachTarget}m`;
        }
      }

      setCelebration({
        outcome,
        session: savedSession,
        personalBest,
        stats: {
          durationLabel: stats.durationLabel,
          urgesHandledLabel: stats.urgesHandledLabel,
          todayCountLabel: stats.todayCountLabel,
          staminaLabel,
        },
      });
      playSound('repComplete', userState.preferences?.soundEnabled !== false);

      // Post-first-rep notification primer (TEM-111): queue after celebration dismisses
      if (isFirstQualifyingRep) {
        const updatedSessions = [...userState.sessions, savedSession];
        checkNotificationPermissionGranted().then(alreadyGranted => {
          if (alreadyGranted) {
            // Already granted — schedule silently, no primer needed
            const stamina = getStaminaTracking(updatedSessions);
            scheduleDailyReminders(stamina.currentDurationTarget);
            setUserState(prev => ({
              ...prev,
              preferences: { ...(prev.preferences || {}), notificationsEnabled: true },
            }));
          } else if (Platform.OS !== 'web' && !userState.preferences?.notificationsDeferred && !userState.preferences?.notificationsEnabled) {
            setNotifPrimerPending(true);
          }
        });

        // App Store rating prompt (TEM-132): same first-qualifying-rep trigger as the
        // notification primer above; queued so it never fires in the same moment as that primer.
        if (shouldRequestAppStoreRating(userState.preferences)) {
          setRatingPromptPending(true);
        }
      }
    }
    setActiveSession(null);
    navigate('dashboard', 'back');
  };

  const handleCompleteShutdown = (firstTask: string, openLoops: string) => {
    const date = todayKey();
    const trimmedFirstTask = firstTask.trim();
    const trimmedLoops = openLoops.trim();
    setUserState(prev => ({
      ...prev,
      lastShutdownDate: date,
      tomorrowsTask: trimmedFirstTask ? { text: trimmedFirstTask, shutdownDate: date, createdAt: Date.now() } : prev.tomorrowsTask,
      shutdownNotes:
        trimmedFirstTask || trimmedLoops
          ? [
              ...(prev.shutdownNotes || []).filter(note => note.date !== date),
              { id: createId(), date, firstTask: trimmedFirstTask, openLoops: trimmedLoops, createdAt: Date.now() },
            ]
          : prev.shutdownNotes || [],
    }));
    navigate('dashboard', 'back');
  };

  const handleCompleteEmergencyUrge = (route: EscapeRoute) => {
    const now = Date.now();
    const session: SessionData = {
      id: createId(),
      startTime: now - 30 * 1000,
      endTime: now,
      durationSeconds: 30,
      goal: 'Emergency urge surf',
      type: 'Focus',
      mode: 'Light',
      depth: 'Shallow',
      targetDurationMinutes: 0,
      isEmergencyUrge: true,
      actualEscapeRoute: route,
      unloggedEscape: escapeRouteToUnloggedEscape(route),
      outcome: 'completed',
      rating: { focus: 'Okay', energyAfter: 'Stable', distraction: 'Low' },
      pauses: [{ type: 'urge', startTime: now - 30 * 1000, durationSeconds: 30, pausedAtElapsedSeconds: 0, returnedToFocusAtElapsedSeconds: 30 }],
    };
    fireHaptic('surfComplete');
    playSound('repComplete', userState.preferences?.soundEnabled !== false);
    setEmergencyOpen(false);
    setLastSavedReward({
      outcome: 'completed',
      goal: session.goal,
      durationMinutes: 5,
      type: session.type,
      mode: session.mode,
      depth: session.depth,
      actualEscapeRoute: route,
    });
    setUserState(prev => {
      const withSession: UserState = { ...prev, sessions: [...prev.sessions, session] };
      const { state: synced } = syncChallengeProgress(withSession);
      return synced;
    });
    setCelebration({
      outcome: 'returned',
      stats: {
        durationLabel: `You waited out a ${route} urge for 30s. Nice.`,
        urgesHandledLabel: 'That counts toward your urge-surf practice.',
      },
    });
  };

  const shellScreens: AppScreen[] = ['dashboard', 'log', 'profile', 'recovery'];

  const handleUpdatePreferences = (next: UserPreferences) => {
    setUserState(prev => ({ ...prev, preferences: next }));
    const enabled = next.notificationsEnabled === true;
    if (enabled) {
      requestNotificationPermission().then(granted => {
        if (!granted) {
          setUserState(prev => ({
            ...prev,
            preferences: { ...(prev.preferences || {}), notificationsEnabled: false, notificationsAsked: true },
          }));
          return;
        }
        scheduleRepReminders(next.scheduledReps || [], getStaminaTracking(userState.sessions).currentDurationTarget);
      });
    } else {
      cancelAllReminders();
    }
  };

  const handleExportData = async (format: 'csv' | 'json') => {
    const sessions = userState.sessions;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const isCSV = format === 'csv';
    const payload = isCSV ? serializeToCSV(sessions) : serializeToJSON(sessions);
    const mimeType = isCSV ? 'text/csv' : 'application/json';
    const fileName = isCSV
      ? `tempo-reps-${dateStamp}.csv`
      : `tempo-reps-${dateStamp}.json`;
    try {
      if (Platform.OS === 'web') {
        const win = globalThis as any;
        if (win?.document && win?.URL) {
          const blob = new (win.Blob as any)([payload], { type: mimeType });
          const url = win.URL.createObjectURL(blob);
          const a = win.document.createElement('a');
          a.href = url;
          a.download = fileName;
          win.document.body.appendChild(a);
          a.click();
          win.document.body.removeChild(a);
          win.URL.revokeObjectURL(url);
          return;
        }
        // Web but no DOM (unlikely) — show message
        Alert.alert('Export', 'Open this app in a browser to download your data.');
        return;
      }
      await Share.share({ message: payload, title: `Tempo rep history (${format.toUpperCase()})` });
    } catch {
      Alert.alert('Export failed', 'Could not export data. Please try again.');
    }
  };

  const handleClearData = () => {
    setLastSavedReward(undefined);
    setUserState(prev => ({
      ...prev,
      sessions: [],
      activeChallenges: [],
      completedChallenges: [],
    }));
  };

  const content = useMemo(() => {
    if (loading || !fontsLoaded) {
      return (
        <View className="flex-1 items-center justify-center bg-paper">
          <ActivityIndicator color="#c75a2c" />
        </View>
      );
    }

    if (screen === 'onboarding') {
      return (
        <Onboarding
          onComplete={(trainingFrequency, defaultRoutes, paywallChoice, trainingTime, focusGoal, focusArchetypeLabel, hasCompletedWarmup) => setUserState(prev => ({
            ...prev,
            onboardingComplete: true,
            preferences: {
              ...(prev.preferences || {}),
              trainingFrequency,
              ...(defaultRoutes ? buildDefaultEscapeRoutePatch(defaultRoutes) : {}),
              ...(paywallChoice ? { onboardingPaywallChoice: paywallChoice } : {}),
              ...(trainingTime ? { trainingTime } : {}),
              ...(focusGoal ? { focusGoal } : {}),
              ...(focusArchetypeLabel ? { focusArchetype: focusArchetypeLabel } : {}),
              ...(hasCompletedWarmup ? { hasCompletedWarmup: true } : {}),
            },
          }))}
        />
      );
    }

    if (screen === 'push-permission') {
      return (
        <PushPermissionScreen
          trainingFrequency={userState.preferences?.trainingFrequency}
          onDone={(didRequest, granted) => setUserState(prev => ({
            ...prev,
            preferences: {
              ...(prev.preferences || {}),
              pushPermissionAsked: true,
              ...(didRequest ? { notificationsAsked: true } : {}),
              ...(granted !== undefined ? { notificationsEnabled: granted } : {}),
            },
          }))}
        />
      );
    }

    if (screen === 'customize') {
      return (
        <PlanSession
          userState={userState}
          initialGoal={planDraft?.goal}
          initialCategory={planDraft?.category}
          onStart={(goal, type, mode, depth, duration, isManual, manualDurationMins, category) => {
            setPlanDraft(null);
            setLastSavedReward(undefined);
            handleStartSession(goal, type, mode, depth, duration, isManual, manualDurationMins, undefined, undefined, false, category);
          }}
          onCancel={() => { setPlanDraft(null); navigate('dashboard', 'back'); }}
          onManageCategories={(goal, category) => {
            setPlanDraft({ goal, category });
            setCategoryReturnScreen('customize');
            setScreen('categoryManagement');
          }}
          onUpgrade={plan => setUserState(prev => ({
            ...prev,
            preferences: { ...(prev.preferences || {}), onboardingPaywallChoice: plan },
          }))}
          onLadderSeen={lvl =>
            setUserState(prev => {
              const preferences = prev.preferences || {};
              // Monotonic: never lower the seen level (e.g. after a demotion) or chips re-flag as NEW.
              return {
                ...prev,
                preferences: { ...preferences, seenLadderLevel: Math.max(preferences.seenLadderLevel ?? 0, lvl) },
              };
            })
          }
          onScheduleRep={rep =>
            setUserState(prev => {
              const preferences = prev.preferences || {};
              return {
                ...prev,
                preferences: {
                  ...preferences,
                  scheduledReps: [...(preferences.scheduledReps || []), rep],
                },
              };
            })
          }
        />
      );
    }

    if (screen === 'ritual') {
      return (
        <RitualView
          isRecovery={pendingSession?.mode === 'Recovery'}
          countableRepCount={getFocusRepMetrics(userState.sessions).totalReps}
          onStart={ritual => {
            if (!pendingSession) { setScreen('dashboard'); return; }
            const now = Date.now();
            setActiveSession({ ...pendingSession, ritual, startTime: now });
            setPendingSession(null);
            navigate('timer');
          }}
          onBack={() => {
            const backToRecovery = pendingSession?.mode === 'Recovery';
            setPendingSession(null);
            navigate(backToRecovery ? 'recovery' : 'customize', 'back');
          }}
        />
      );
    }

    if (screen === 'settings') {
      return (
        <SettingsView
          userState={userState}
          onUpdatePreferences={handleUpdatePreferences}
          onExportData={handleExportData}
          onClearData={handleClearData}
          onManageCategories={() => {
            setCategoryReturnScreen('settings');
            setScreen('categoryManagement');
          }}
          onUpgrade={plan => setUserState(prev => ({
            ...prev,
            preferences: { ...(prev.preferences || {}), onboardingPaywallChoice: plan },
          }))}
          onBack={() => setScreen('profile')}
        />
      );
    }
    if (screen === 'signUp') {
      return (
        <SignUpView
          onBack={() => navigate('profile', 'back')}
          onSignIn={() => navigate('signIn')}
          // Same pull→merge(local wins)→push as sign-in: uploads the user's local
          // reps to their brand-new account (or preserves data on anon upgrade).
          onSuccess={handleSignedIn}
        />
      );
    }
    if (screen === 'signIn') {
      return (
        <SignInView
          onBack={() => navigate('profile', 'back')}
          onCreateAccount={() => navigate('signUp')}
          onSuccess={handleSignedIn}
        />
      );
    }
    if (screen === 'resetPassword') {
      return (
        <ResetPasswordView
          onBack={() => navigate('profile', 'back')}
          onSuccess={() => navigate('profile', 'back')}
        />
      );
    }

    if (screen === 'categoryManagement') {
      return (
        <CategoryManagementView
          categories={ensureRepCategories(userState)}
          onSave={categories => setUserState(prev => ({ ...prev, repCategories: categories }))}
          onBack={() => setScreen(categoryReturnScreen)}
        />
      );
    }
    if (screen === 'devtools') {
      return (
        <DevToolsView
          userState={userState}
          onSeedReps={(opts: SeedRepOpts) => setUserState(prev => syncChallengeProgress(appendReps(prev, buildSeededReps(opts))).state)}
          onLogRep={(opts: Omit<SeedRepOpts, 'count'>) => setUserState(prev => syncChallengeProgress(appendReps(prev, [buildLoggedRep(opts)])).state)}
          onSetLevel={(level: number) => setUserState(prev => syncChallengeProgress(buildStateAtLevel(prev, level)).state)}
          onSeedThreeDay={() => setUserState(prev => syncChallengeProgress(buildDevThreeDayState(prev)).state)}
          onClearData={() => { setLastSavedReward(undefined); setUserState(buildDevEmptyState()); }}
          onResetOnboarding={() => setUserState(prev => ({
            ...prev,
            onboardingComplete: false,
            preferences: {
              ...(prev.preferences || {}),
              pushPermissionAsked: false,
              notificationsAsked: false,
              notificationsEnabled: false,
              trainingTime: undefined,
              focusGoal: undefined,
              focusArchetype: undefined,
              hasCompletedWarmup: undefined,
              hasFirstRealReturn: undefined,
              notificationsDeferred: undefined,
              ratingPrompted: undefined,
              ratingPromptedAt: undefined,
            },
          }))}
          onBack={() => setScreen('dashboard')}
        />
      );
    }
    if (screen === 'shutdown') return <ShutdownRitual onComplete={handleCompleteShutdown} onCancel={() => setScreen('dashboard')} />;
    if (screen === 'timer' && activeSession) {
      const today = getTodaySummary(userState.sessions);
      const consistency = getWeeklyConsistency(userState.sessions);
      return (
        <TimerView
          sessionConfig={activeSession}
          startBadge={activeSession.mode === 'Recovery' ? undefined : { repNumber: today.focusCount + 1, consistencyLabel: consistency.label }}
          urgeCategories={userState.preferences?.urgeCategories}
          onFinish={(durationSeconds, pauses, parkedThoughts, targetDurationMinutes) => {
            setActiveSession({ ...activeSession, endTime: Date.now(), durationSeconds, pauses, targetDurationMinutes, ...(parkedThoughts.length > 0 ? { parkedThoughts } : {}) });
            navigate('rate');
          }}
          onLeaveEarly={(durationSeconds, pauses, outcome, parkedThoughts, targetDurationMinutes) => {
            setActiveSession({ ...activeSession, endTime: Date.now(), durationSeconds, pauses, ...(targetDurationMinutes !== undefined ? { targetDurationMinutes } : {}), ...(outcome !== undefined ? { outcome } : {}), ...(parkedThoughts && parkedThoughts.length > 0 ? { parkedThoughts } : {}) });
            navigate('rate');
          }}
          onCancel={() => {
            setActiveSession(null);
            navigate('dashboard', 'back');
          }}
          pendingBackgroundCheck={pendingBackgroundCheck}
          onDismissBackgroundCheck={() => setPendingBackgroundCheck(null)}
          onLeaveFromBackground={() => {
            setPendingBackgroundCheck(null);
          }}
        />
      );
    }
    if (screen === 'rate' && activeSession) {
      return (
        <RateSession
          activeSession={activeSession}
          onSave={handleSaveRating}
          urgeCategories={userState.preferences?.urgeCategories}
          preferences={userState.preferences}
          onDiscard={() => {
            setActiveSession(null);
            navigate('dashboard', 'back');
          }}
        />
      );
    }
    return null;
  }, [activeSession, loading, fontsLoaded, screen, userState, lastSavedReward, showPostRecoveryNudge, autoEndMessage, pendingBackgroundCheck, navigate, handleSignedIn]);

  const isDashboardReady = !loading && fontsLoaded && userState.onboardingComplete;

  // Fires the ambient App Store rating request (TEM-132) once the current screen has settled —
  // never call this synchronously inside a tap handler, per Apple's guidance.
  const fireRatingPromptIfPending = () => {
    if (!ratingPromptPending) return;
    setRatingPromptPending(false);
    setTimeout(() => {
      requestAppStoreRating();
      setUserState(prev => ({
        ...prev,
        preferences: { ...(prev.preferences || {}), ratingPrompted: true, ratingPromptedAt: Date.now() },
      }));
    }, 2000);
  };

  return (
    <View className="flex-1 bg-paper">
      {/* Horizontal pager: all 4 tab screens slide together as one track */}
      {isDashboardReady && (
        <View style={{ flex: 1, overflow: 'hidden' }} onLayout={e => setPagerWidth(e.nativeEvent.layout.width)}>
          {/* Wait for true container width before rendering — avoids viewport-width stretch on web */}
          {pagerWidth > 0 && <Animated.View style={[tabTrackStyle, { flexDirection: 'row', width: pagerWidth * 4, height: '100%' }]}>
            <View style={{ width: pagerWidth, height: '100%' }} pointerEvents={screen === 'dashboard' ? 'auto' : 'none'}>
              <Dashboard
                userState={userState}
                lastSavedReward={lastSavedReward}
                onStartRep={rec => { setLastSavedReward(undefined); handleStartRecommended(rec); }}
                onCustomizeRep={() => { setLastSavedReward(undefined); navigate('customize'); }}
                onRecoveryClick={() => { setLastSavedReward(undefined); setScreen('recovery'); }}
                onShutdownClick={() => navigate('shutdown')}
                onUndoShutdownClick={() => setUserState(prev => ({ ...prev, lastShutdownDate: undefined }))}
                onEmergencyClick={() => { setLastSavedReward(undefined); setEmergencyOpen(true); }}
                onResumeTomorrowsTask={handleResumeTomorrowsTask}
                onDismissTomorrowsTask={() => setUserState(prev => ({ ...prev, tomorrowsTask: undefined }))}
                onOpenDevTools={() => { setLastSavedReward(undefined); setScreen('devtools'); }}
                onOpenChallenge={() => setScreen('profile')}
                openLadderSignal={openLadderSignal}
                autoEndMessage={autoEndMessage}
                onDismissAutoEndMessage={() => setAutoEndMessage(null)}
                showPostRecoveryNudge={showPostRecoveryNudge}
                onDismissPostRecoveryNudge={() => setShowPostRecoveryNudge(false)}
                onSaveScheduledRep={rep =>
                  setUserState(prev => {
                    const prefs = prev.preferences || {};
                    return {
                      ...prev,
                      preferences: {
                        ...prefs,
                        scheduledReps: (prefs.scheduledReps || []).map(r => r.id === rep.id ? rep : r),
                      },
                    };
                  })
                }
                onStartPostRecoveryRep={(durationMinutes: number) => {
                  setShowPostRecoveryNudge(false);
                  setLastSavedReward(undefined);
                  handleStartSession('Focus rep', 'Focus', 'Moderate', 'Deep', durationMinutes, false, undefined, undefined, undefined, false);
                }}
              />
            </View>
            <View style={{ width: pagerWidth, height: '100%' }} pointerEvents={screen === 'log' ? 'auto' : 'none'}>
              <LogView
                userState={userState}
                onDeleteSession={id => setUserState(prev => ({ ...prev, sessions: prev.sessions.filter(s => s.id !== id) }))}
                onUpdateSession={updated => setUserState(prev => ({ ...prev, sessions: prev.sessions.map(s => (s.id === updated.id ? updated : s)) }))}
                initialDayView={logInitialDayView}
                onUpgrade={plan => setUserState(prev => ({ ...prev, preferences: { ...(prev.preferences || {}), onboardingPaywallChoice: plan } }))}
                onManageCategories={() => { setCategoryReturnScreen('log'); setScreen('categoryManagement'); }}
              />
            </View>
            <View style={{ width: pagerWidth, height: '100%' }} pointerEvents={screen === 'recovery' ? 'auto' : 'none'}>
              <RecoveryView userState={userState} onStart={handleStartSession} onBack={() => setScreen('dashboard')} />
            </View>
            <View style={{ width: pagerWidth, height: '100%' }} pointerEvents={screen === 'profile' ? 'auto' : 'none'}>
              <AnalyticsView
                userState={userState}
                onNavigateToDashboard={() => setScreen('dashboard')}
                onNavigateToLog={(dayOffset) => { setLogInitialDayView(dayOffset); setScreen('log'); }}
                onOpenSettings={() => setScreen('settings')}
                onOpenSignUp={() => setScreen('signUp')}
                onOpenSignIn={() => setScreen('signIn')}
                accountEmail={accountEmail}
                onSignOut={handleSignOut}
                onUpgrade={plan => setUserState(prev => ({ ...prev, preferences: { ...(prev.preferences || {}), onboardingPaywallChoice: plan } }))}
              />
            </View>
          </Animated.View>}
        </View>
      )}
      {/* Non-tab screens overlay the pager via absoluteFill */}
      <ScreenTransition key={screen} type={transitionType}>
        {isDashboardReady && TAB_SCREENS.includes(screen) ? null : content}
      </ScreenTransition>
      {!loading && shellScreens.includes(screen) && <BottomNav screen={screen} onNavigate={navigateTab} />}
      <EmergencyUrgeSheet
        visible={emergencyOpen}
        defaultRoute={getDefaultEscapeRoutes(userState.preferences)[0]}
        onComplete={handleCompleteEmergencyUrge}
        onCancel={() => setEmergencyOpen(false)}
      />
      <RepCompleteCelebration
        visible={celebration !== null}
        outcome={celebration?.outcome || 'completed'}
        session={celebration?.session}
        categories={ensureRepCategories(userState)}
        stats={celebration?.stats}
        personalBest={celebration?.personalBest}
        autoDismissMs={celebration?.personalBest ? 4200 : undefined}
        onDismiss={() => {
          const wasRecovery = celebration?.outcome === 'recovery';
          setCelebration(null);
          if (notifPrimerPending) {
            setShowNotificationPrimer(true);
            setNotifPrimerPending(false);
          } else if (wasRecovery) {
            setShowPostRecoveryNudge(true);
          } else if (levelUp) {
            setLevelUpPhase('glow');
          } else {
            fireRatingPromptIfPending();
          }
        }}
      />
      <LevelUpCelebration
        visible={levelUpPhase === 'glow'}
        payload={levelUp}
        onDone={() => setLevelUpPhase('milestone')}
      />
      <LevelUpSheet
        visible={levelUpPhase === 'milestone'}
        payload={levelUp}
        onClose={() => {
          setLevelUpPhase('none');
          setLevelUp(null);
          fireRatingPromptIfPending();
        }}
        onSeePath={() => {
          setLevelUpPhase('none');
          setLevelUp(null);
          setOpenLadderSignal(s => s + 1);
          fireRatingPromptIfPending();
        }}
      />
      <NotificationPrimer
        visible={showNotificationPrimer}
        trainingTime={userState.preferences?.trainingTime}
        onEnable={() => {
          setShowNotificationPrimer(false);
          requestNotificationPermission().then(granted => {
            setUserState(prev => ({
              ...prev,
              preferences: { ...(prev.preferences || {}), notificationsEnabled: granted, notificationsDeferred: !granted },
            }));
            if (granted) {
              const stamina = getStaminaTracking(userState.sessions);
              scheduleDailyReminders(stamina.currentDurationTarget);
            }
            // Wait for the native permission dialog to fully resolve before queuing the
            // rating prompt, so the two system dialogs can never overlap.
            fireRatingPromptIfPending();
          });
        }}
        onDismiss={() => {
          setShowNotificationPrimer(false);
          setUserState(prev => ({
            ...prev,
            preferences: { ...(prev.preferences || {}), notificationsDeferred: true },
          }));
          fireRatingPromptIfPending();
        }}
      />
    </View>
  );
}

export default function App() {
  const shell = Platform.OS === 'web' ? (
    <ScrollView
      style={styles.webPreviewShell}
      contentContainerStyle={styles.webPreviewContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.appFrame}>
        <TempoApp />
      </View>
    </ScrollView>
  ) : (
    <View style={styles.appShell}>
      <View style={styles.appFrame}>
        <TempoApp />
      </View>
    </View>
  );

  return (
    <SafeAreaProvider>
      {shell}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  appShell: {
    flex: 1,
    backgroundColor: '#f7f4f0',
  },
  webPreviewShell: {
    flex: 1,
    backgroundColor: '#1f1e1d',
  },
  webPreviewContent: {
    alignItems: 'center',
    paddingVertical: 24,
    minHeight: '100%',
  },
  appFrame: {
    flex: Platform.OS === 'web' ? undefined : 1,
    width: Platform.OS === 'web' ? IPHONE_12_CSS_WIDTH : undefined,
    height: Platform.OS === 'web' ? IPHONE_12_CSS_HEIGHT : undefined,
    overflow: 'hidden',
    backgroundColor: '#f7f4f0',
    borderRadius: Platform.OS === 'web' ? 28 : 0,
    borderWidth: Platform.OS === 'web' ? 1 : 0,
    borderColor: Platform.OS === 'web' ? '#2e2c2a' : '#fbfaf7',
  },
});
