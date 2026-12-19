import '../../global.css';
import { decideRepSavePublication, mergeRepSave } from '../shared/lib/repSaveMerge';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { APP_VERSION } from '../shared/constants/appVersion';
import { Alert, AppState, Dimensions, Modal, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withSequence, withTiming, Easing } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { BottomNav, Button } from '../components';
import { NativeTabBar } from '../modules/nativeTabBar';
import { createId } from '../id';
import { formatDurationLabel, msUntilNextLocalDay, todayKeyFromTime } from '../shared/lib/dateTime';
import { applyShutdownCompletion, applyShutdownUndo } from '../shared/lib/shutdownCompletion';
import { SessionRecommendation } from '../shared/lib/recommendation';
import { getDailyCapacityRemaining, LOW_FOCUS_TANK_THRESHOLD_PERCENT } from '../shared/lib/load';
import { getFocusRepMetrics, getRepStatus, getUrgeCount, isCountableFocusRep, guardCleanOutcome, refusedCleanFallback } from '../shared/lib/trainingMetrics';
import { buildLevelUpPayload, capStaminaForPlan, getStaminaTracking, LevelUpPayload } from '../shared/lib/stamina';
import { isPremiumUser } from '../shared/lib/premium';
import { getTodaySummary } from '../shared/lib/todaySummary';
import { getWeeklyConsistency, recordTrainingFrequencyChange } from '../shared/lib/weeklyConsistency';
import { nextSemanticEditTime } from '../shared/lib/semanticEditClock';
import {
  clearSessionHistory,
  getSessionHistoryResetScope,
  recordSessionDeletion,
} from '../shared/lib/sessionTombstones';
import { latestProfileEditClock, stampLocalProfileEdits } from '../shared/lib/profileEditClocks';
import { syncChallengeProgress, startChallenge, getSuggestedChallenge } from '../shared/lib/challenges';
import { buildDevAnalyticsState, buildHeavyDevAnalyticsState, SCREENSHOT_SEED_ENABLED, SCREENSHOT_SEED_HEAVY } from '../shared/lib/devTools';
import { advanceAchievementUnlockTracking, isSafeToFinalizeAchievementBackfill } from '../shared/lib/achievements';
import { bumpReminderGeneration, cancelIdleWrapUpNudge, cancelTrialReminder, checkNotificationPermissionGranted, isNotificationDeliveryBlocked, reconcileReminders, requestNotificationPermission, scheduleTrialReminder, spreadTrainingDays, sweepPendingRecurringReminderCancels, type ReminderPlans } from '../shared/lib/notifications';
import { recordPendingIdleNudgeCancel, sweepPendingIdleNudgeCancels } from '../storage/idleNudgeReconciliation';
import { getPendingReminderCancellation, hasPendingReminderCancellationInMemory, setPendingReminderCancellation } from '../storage/reminderReconciliation';
import { isReminderOwnerCurrent, ReminderOwnerSnapshot } from '../shared/lib/reminderOwnership';
import { createPlannedRep, editPlannedRep, migratePlannedRepCategoryNames, removePlannedRep, type PlannedRepInput } from '../shared/lib/plannedReps';
import { completePlanEditorSave, getPlanStartSetup, type PlanDraftValues } from '../shared/lib/planEditor';
import { awaitPendingPlanSaves } from '../shared/lib/pendingPlanSaves';
import { confirmDestructive } from '../shared/lib/confirmDestructive';
import type { PlanCalendarEntry } from '../shared/lib/repsCalendar';
import { createCalendarSelectionStore } from '../shared/lib/calendarSelectionStore';
import type { PlannedRep } from '../shared/types';
import { PlanRepEditor } from '../screens/PlanRepEditor';
import { getPendingTrialReminderCancellation, getTrialCancelNotice, getTrialReminderOwner, getTrialWelcomeOwner, setPendingTrialReminderCancellation, setTrialCancelNotice, setTrialReminderOwner, setTrialWelcomeOwner } from '../storage/trialNotices';
import { retryPendingReminderCancellation } from '../shared/lib/reminderRetry';
import { cancelTrialReminderForAccount, cancelTrialReminderRecorded, retryPendingTrialReminderCancellation, syncTrialReminderForSubscription } from '../shared/lib/trialReminder';
import { playSound, preloadSound } from '../shared/lib/sounds';
import { setHapticsEnabled } from '../shared/lib/haptics';
import { requestAppStoreRating, shouldQueueAppStoreRating, shouldRequestAppStoreRating } from '../shared/lib/rating';
import {
  canPresentCelebration,
  isCelebrationReceiptCurrent,
  settleCelebrationMoments,
  type CelebrationOwnerState,
  type CelebrationReceipt,
} from '../shared/lib/celebrationOwnership';
import {
  isPendingRatingOwnerCurrent,
  ownerPairForCacheOwner,
  resolvePendingRatingRequest,
  selectPendingRatingIntentForSave,
  shouldRetryPendingRatingOnLaunch,
} from '../shared/lib/ratingIntent';
import { serializeToCSV, serializeToJSON } from '../shared/lib/exportHistory';
import { createAccountDeletionOperationId } from '../shared/lib/accountDeletionOperation';
import { exportDataNative } from '../shared/lib/exportNative';
import { submitFeedbackForCurrentOwner, type FeedbackResult } from '../shared/lib/feedback';
import { durationBucket, resetAnalyticsIdentity, restoreAnalyticsConsent, setAnalyticsConsent, setAnalyticsIdentityOwner, setPosthogIdentityMappingWriter, shouldResetAnalyticsIdentity, track, trackScreen } from '../shared/lib/posthog';
import type { RepStartSource } from '../shared/constants/posthog';
import {
  EarlyEndReason,
  EscapeRoute,
  PauseBlock,
  PendingRatingRequest,
  ReflectionTag,
  RepOutcome,
  RitualItem,
  RitualState,
  SessionData,
  SessionPlanReference,
  SessionMode,
  SessionRating,
  SessionType,
  UnloggedEscape,
  UserPreferences,
  UserState,
} from '../shared/types';
import {
  type CacheOwner,
  type LoadedUserState,
  archiveUserStateSnapshot,
  cancelLocalAccountReset,
  completeLocalAccountDeletion,
  completeLocalAccountReset,
  deleteLegacyBackup,
  discardLocalAccountDeletionMarker,
  keepLegacyBackup,
  keepLegacyCopy,
  deleteLegacyCopy,
  listLegacyCopies,
  listOwnedUserStateArchives,
  loadLegacyBackup,
  loadUserState,
  prepareLocalAccountReset,
  saveUserState,
  subscribeLegacyBackupCreated,
  UnconfirmedAccountDeletionError,
  isTerminalStorageError,
  UnreadableUserStateError,
} from '../storage';
import { addLegacyItemsToAccount, completeLegacyBackupAdd } from '../shared/lib/legacyBackup';
import { buildLegacyCopyReview, showLegacyBackupPrompt } from '../shared/lib/legacyBackupPrompt';
import type { LegacyDialogButton, LegacyDialogPresenter } from '../shared/lib/legacyBackupPrompt';
import { createPersistenceBarrier } from '../shared/lib/persistenceBarrier';
import { hydrateUserStateForApp } from '../shared/lib/userStateHydration';
import { archiveActiveRepOwnedByOther, loadActiveRep, readActiveRepStatus, saveActiveRep as saveActiveRepToStorage, saveActiveRepIfCurrent, subscribeActiveRepArchived } from '../storage/activeRep';
import {
  buildRecoveredManualSession,
  canStartActiveRepForCurrentOwner,
  canScheduleRemindersForCurrentOwner,
  getOwnerIdFromAuthLookup,
  getActiveRepOwnerForNewSession,
  deriveWarmResumeStateFromProgress,
  getReliableRecoveryElapsedSeconds,
  clearActiveRepSnapshotForCurrentOwner,
  isActiveRepOperationCurrent,
  isActiveRepOwnedByCurrentUser,
  isActiveRepOwnerCurrentForStorageWrite,
  isActiveRepOwnerKnownAndMatches,
  isAccountBoundarySessionCurrent,
  restoreActiveRepSnapshotForCurrentOwner,
  shouldPreserveInMemoryActiveRepForAccountBoundary,
  selectActiveRepSnapshotForRollback,
  isSessionTooStaleToResume,
  resolveResumedTimerState,
} from '../shared/lib/activeRepPersistence';
import type { ActiveRepOperationState, ActiveRepOwner, PersistedActiveRep } from '../shared/lib/activeRepPersistence';
import { getStartRepBlock, type StartRepBlock } from '../shared/lib/startRepGate';
import { shouldShowHistoryRestoreNotice } from '../shared/lib/syncNotice';
import { consumePendingLiveActivityAction, endOrphanedLiveActivities } from '../modules/liveActivity';
import { cleanUpRecoveredLiveActivities } from '../shared/lib/recoveryLiveActivityCleanup';
import { TimerProgressSnapshot, TimerResumeState } from '../screens/TimerScreen';
import { useCloudSync } from '../supabase/useCloudSync';
import { supabase, isSupabaseConfigured } from '../supabase/client';
import { persistPosthogIdentityMapping } from '../supabase/posthogIdentityMapping';
import { pushState, fetchAccountReconciliation, getSyncUserId, invalidateCloudSyncAuthorization } from '../supabase/sync';
import { mergeState } from '../supabase/merge';
import { createCloudSyncAuthorization, isAuthOwnerLookupCurrent, isCurrentAuthorizedUser, type CloudSyncStatus } from '../supabase/cloudSyncAuthorization';
import { archiveReviewGuard, toArchivedCopyRows } from '../shared/lib/archiveReview';
import { establishSessionFromUrl, getAuthCallbackKind, isAppleAccount, isPermanentAuthUser, reauthenticateWithAppleForDeletion, signInWithAppleNative, signOut as authSignOut, deleteAccount, UNKNOWN_DELETION_MESSAGE } from '../supabase/auth';
import {
  addRevenueCatCustomerInfoUpdateListener,
  getRevenueCatPlanDetails,
  cancelledTrialEndsAt,
  getRevenueCatCustomerInfo,
  getRevenueCatPremium,
  manageRevenueCatSubscriptions,
  isPremiumTrialCancelled,
  premiumPeriod,
  renewingTrialTerms,
  purchaseRevenueCatPlan,
  restoreRevenueCatPurchases,
  type RevenueCatPlanDetails,
  type RevenueCatResult,
} from '../modules/revenueCat';
import {
  deactivateLiveActivityPushBeforeSignOut,
  deactivateLiveActivityPushForAccountChange,
  endRepLiveActivity,
  restoreLiveActivityPushAfterFailedSignOut,
  restoreLiveActivityPushAfterFailedAccountChange,
  LiveActivityPushOfflineError,
} from '../supabase/pushTokens';
import {
  confirmLiveActivityRelease,
  discardLiveActivityRelease,
  flushLiveActivityReleases,
  hasLiveActivityReleaseKey,
  queueLiveActivityRelease,
} from '../supabase/liveActivityRelease';
import * as Linking from 'expo-linking';
import {
  AnalyticsView,
  AppScreen,
  Dashboard,
  FeaturebaseBoardScreen,
  escapeRouteToUnloggedEscape,
  fireHaptic,
  LogView,
  Onboarding,
  PlanSession,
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
  UnfinishedRepScreen,
} from '../screens/AppScreens';
import { isFeaturebaseFeedbackAvailable, openFeaturebaseBoardIfAvailable } from '../shared/lib/featurebase';
import { RepCompleteCelebration, CelebrationOutcome } from '../shared/components/RepCompleteCelebration';
import { NotificationPrimer } from '../shared/components/NotificationPrimer';
import { LevelUpCelebration } from '../shared/components/LevelUpCelebration';
import { LevelUpSheet } from '../shared/components/LevelUpSheet';
import { detectPersonalBest, PersonalBest } from '../shared/lib/personalBests';
import { EmergencyUrgeSheet } from '../shared/components/EmergencyUrgeSheet';
import { createDefaultCategories } from '../shared/constants/categories';
import { type PaywallPlan } from '../shared/constants/paywall';
import { applyCategoryListEdit, computeCategoryRenameMap, ensureRepCategories, normalizeCategoryRecords } from '../shared/lib/categories';
import { migrateScheduledRepCategoryNames } from '../shared/lib/scheduledRep';
import { CategoryManagementView } from '../screens/CategoryManagementScreen';
import { buildDefaultEscapeRoutePatch, getDefaultEscapeRoutes } from '../shared/lib/escapeRoutes';
import { didSessionGoOverTarget } from '../shared/lib/sessionHelpers';
import { ScreenTransition, TransitionType } from '../shared/components/ScreenTransition';
import { LaunchIntro } from '../shared/components/LaunchIntro';
import { TrialNoticeBanner } from '../shared/components/TrialNoticeBanner';
import { createTrialNoticeAnnouncer, type TrialNotice } from '../shared/lib/trialNotices';

// Runs at module load, before any consent or owner call. Null without Supabase config keeps PostHog off.
setPosthogIdentityMappingWriter(isSupabaseConfigured ? persistPosthogIdentityMapping : null);

const IPHONE_12_CSS_WIDTH = 390;
const IPHONE_12_CSS_HEIGHT = 844;
const PAYWALL_SIGN_IN_FAILED_MESSAGE = "Sign in with Apple didn't finish. You can also sign in with email in Profile, then subscribe.";

const EMPTY_STATE: UserState = {
  sessions: [],
  shutdownNotes: [],
  onboardingComplete: false,
};

function createFreshInstallState(): UserState {
  return {
    ...EMPTY_STATE,
    repCategories: createDefaultCategories(),
  };
}

/** The saved state as the app uses it: an empty state when none is saved, with categories normalized. */
function toAppState(loaded: LoadedUserState | null): UserState {
  const base = loaded?.state || EMPTY_STATE;
  return { ...base, repCategories: base.repCategories ? normalizeCategoryRecords(base.repCategories) : createDefaultCategories() };
}

const ADOPTION_ATTEMPTS = 5;

/**
 * Saves and archives the outgoing owner's latest state, then writes the incoming
 * owner's state. The outgoing owner can still edit while the incoming write is
 * pending, so it repeats until a pass sees no edit.
 */
async function persistAdoptionUntilStable(
  ownerIdRef: { current: CacheOwner },
  userStateRef: { current: UserState },
  previousOwner: CacheOwner,
  writeIncoming: () => Promise<void>,
): Promise<void> {
  for (let attempt = 0; attempt < ADOPTION_ATTEMPTS; attempt++) {
    if (ownerIdRef.current !== previousOwner) throw new Error('Cache owner changed during adoption.');
    const source = userStateRef.current;
    await saveUserState(source, previousOwner);
    await archiveUserStateSnapshot(source, previousOwner);
    if (ownerIdRef.current !== previousOwner) throw new Error('Cache owner changed during adoption.');
    if (source === userStateRef.current) {
      await writeIncoming();
      if (source === userStateRef.current) return;
    }
  }
  throw new Error('Previous account kept changing during adoption.');
}

function createFreshSignedOutState(): UserState {
  return { ...createFreshInstallState(), onboardingComplete: true };
}

// Email is display-only; a verified permanent account can have no email.
function emailIfPermanent(user: { id?: string | null; email?: string | null; is_anonymous?: boolean } | null | undefined): string | null {
  return isPermanentAuthUser(user) ? user.email ?? null : null;
}

function getCelebrationOutcome(session: SessionData, status: ReturnType<typeof getRepStatus>): CelebrationOutcome {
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

/** TEM-316: retry queued offline sign-out releases on launch, on foreground, and
 *  every minute while open. Each flush is a no-op when nothing is queued. */
function useLiveActivityReleaseRetry(): void {
  useEffect(() => {
    void flushLiveActivityReleases();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void flushLiveActivityReleases();
    });
    const interval = setInterval(() => { void flushLiveActivityReleases(); }, 60_000);
    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, []);
}

/**
 * The single source of the current local calendar day for every mounted tab.
 *
 * All four main tabs stay mounted in the pager, so their Today/weekly memos
 * would otherwise never rebuild across midnight. This hook re-keys them by
 * returning a new `YYYY-MM-DD` string exactly when the local day changes:
 * a timer scheduled to the next local midnight, plus an AppState listener so a
 * boundary missed while backgrounded is picked up the moment we return.
 * Do not add a second day-change mechanism inside individual screens.
 */
function useLocalDayKey(): string {
  const [dayKey, setDayKey] = useState(() => todayKey());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const sync = () => {
      setDayKey(prev => {
        const next = todayKey();
        return next === prev ? prev : next;
      });
      timer = setTimeout(sync, msUntilNextLocalDay());
    };

    timer = setTimeout(sync, msUntilNextLocalDay());
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      if (timer) clearTimeout(timer);
      sync();
    });

    return () => {
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return dayKey;
}

// Layers an enabled preference over a mirrored state without writing the mirror.
const withNotificationsEnabled = (state: UserState) => ({ ...state, preferences: { ...(state.preferences || {}), notificationsEnabled: true } });
const grantUnlessOptedOut = (state: UserState) => (state.preferences?.notificationsEnabled === false ? state : withNotificationsEnabled(state));

function TempoApp() {
  const [fontsLoaded] = useFonts({
    'SourceSerif4-Regular': require('../../assets/fonts/SourceSerif4-Regular.ttf'),
    'SourceSerif4-Bold': require('../../assets/fonts/SourceSerif4-Bold.ttf'),
  });
  // Guards against a hung font load wedging the launch screen forever on some
  // devices -- falls back to the system font rather than leaving the user
  // stuck on the intro animation with no way in.
  const [fontsTimedOut, setFontsTimedOut] = useState(false);
  useEffect(() => {
    if (fontsLoaded) return;
    const timer = setTimeout(() => setFontsTimedOut(true), 4000);
    return () => clearTimeout(timer);
  }, [fontsLoaded]);
  const [loading, setLoading] = useState(true);
  const [unreadableUserStateError, setUnreadableUserStateError] = useState<UnreadableUserStateError | null>(null);
  const [introFinished, setIntroFinished] = useState(false);
  const [screen, setScreen] = useState<AppScreen>('dashboard');
  // Consent is loaded once here and saved here; Settings only renders this state.
  const [analyticsConsent, setAnalyticsConsentState] = useState(false);
  const [analyticsConsentReady, setAnalyticsConsentReady] = useState(false);
  const [analyticsConsentSaving, setAnalyticsConsentSaving] = useState(false);
  const [analyticsConsentError, setAnalyticsConsentError] = useState<string | null>(null);
  const [analyticsConsentRetryChoice, setAnalyticsConsentRetryChoice] = useState<boolean | null>(null);
  const [analyticsIdentityVersion, setAnalyticsIdentityVersion] = useState(0);
  const refreshAnalyticsIdentity = useCallback(async (userId: string) => {
    try {
      await setAnalyticsIdentityOwner(userId);
    } catch {
      console.warn('[tempo] analytics identity setup failed; screen tracking remains disabled');
    } finally {
      setAnalyticsIdentityVersion(version => version + 1);
    }
  }, []);
  useEffect(() => {
    if (analyticsConsentReady) trackScreen(screen);
  }, [screen, analyticsConsentReady, analyticsConsent, analyticsIdentityVersion]);
  // Stored consent only; nothing is created or sent unless the user already granted it.
  const loadAnalyticsConsent = useCallback(async () => {
    setAnalyticsConsentReady(false);
    setAnalyticsConsentError(null);
    try {
      setAnalyticsConsentState(await restoreAnalyticsConsent());
      setAnalyticsConsentReady(true);
    } catch {
      console.warn('[tempo] analytics consent restore failed');
      setAnalyticsConsentError('Could not load your saved analytics choice. Analytics stays off until we can check it.');
    }
  }, []);
  useEffect(() => { void loadAnalyticsConsent(); }, []);
  const updateAnalyticsConsent = useCallback(async (next: boolean) => {
    if (analyticsConsentSaving) return;
    setAnalyticsConsentSaving(true);
    setAnalyticsConsentError(null);
    setAnalyticsConsentRetryChoice(null);
    try {
      await setAnalyticsConsent(next);
      if (next) track('analytics_consent_changed', { choice: 'granted' });
      setAnalyticsConsentState(next);
    } catch {
      setAnalyticsConsentState(false);
      setAnalyticsConsentError('Could not save this choice. Analytics is off right now; retry to save your preference.');
      setAnalyticsConsentRetryChoice(next);
    } finally {
      setAnalyticsConsentSaving(false);
    }
  }, [analyticsConsentSaving]);
  // Read inside the deep-link handler below, whose effect only registers once
  // (stable deps) -- its closure would otherwise see whatever `screen` was
  // current at that one render forever (F-030).
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);
  // Set when a password-reset link interrupts a live Timer (F-030), so Reset
  // Password's Back/success can return the user to their still-live rep
  // instead of stranding it behind Profile with no way back in this session.
  const [resetInterruptedTimer, setResetInterruptedTimer] = useState(false);
  const [userState, setUserStateRaw] = useState<UserState>(EMPTY_STATE);
  const userStateRef = useRef(userState);
  const prepareUserState = useCallback((previous: UserState, next: UserState) => (
    stampLocalProfileEdits(
      previous,
      next,
      nextSemanticEditTime(latestProfileEditClock(previous)),
    )
  ), []);
  const setUserStateAndRef = useCallback((next: UserState) => {
    userStateRef.current = next;
    setUserStateRaw(next);
  }, []);
  const setUserState = useCallback((action: React.SetStateAction<UserState>) => {
    const previous = userStateRef.current;
    const next = typeof action === 'function' ? action(previous) : action;
    const prepared = prepareUserState(previous, next);
    // Keep the async-operation snapshot current as soon as a state update is
    // queued; React may not commit this setter until after a persistence await.
    setUserStateAndRef(prepared);
  }, [prepareUserState, setUserStateAndRef]);
  const notificationPreferenceGenerationRef = useRef(0);
  const reminderForegroundGenerationRef = useRef(0);
  // TEM-330: one in-flight rating request per durable intent, plus the launch
  // instant that separates "queued this session" from "survived a restart".
  const ratingRequestInFlightRef = useRef<string | null>(null);
  const appSessionStartedAtRef = useRef(Date.now());
  const ratingRestartRetryAttemptedRef = useRef<string | null>(null);
  // Which account the local cache currently belongs to (TEM-243 guard against
  // one account's data blending into another when signing into a different
  // account on the same device). Null = explicitly local-only; legacy-unknown
  // is quarantined until an account boundary replaces it.
  const ownerIdRef = useRef<CacheOwner>(null);
  // Changes only when the local cache is replaced, including an A -> B -> A switch.
  // Auth generation changes alone do not replace the cache (a failed sign-in retains it).
  const cacheEpochRef = useRef(0);
  const notificationEnabledRequestGenerationRef = useRef(0);
  const activeRepOwnerRef = useRef<ActiveRepOwner | undefined>(undefined);
  const activeRepGenerationRef = useRef(0);
  const [activeRepGenerationVersion, setActiveRepGenerationVersion] = useState(0);
  // Bumped when the signed-in identity first resolves. Reminder reconciliation waits for identity, so the
  // first resolution must re-run it even when it resolves to signed-out (null -> null never changes the owner).
  const [identityResolutionVersion, setIdentityResolutionVersion] = useState(0);
  const authenticatedOwnerIdRef = useRef<string | null>(null);
  const previousAuthOwnerIdRef = useRef<string | null | undefined>(undefined);
  const authIdentityResolvedRef = useRef(!isSupabaseConfigured);
  const revenueCatAccountGenerationRef = useRef(0);
  const [revenueCatEntitlement, setRevenueCatEntitlement] = useState<{ ownerId: string | null; active: boolean; checkFailed?: boolean }>({ ownerId: null, active: false });
  const [revenueCatPlanDetails, setRevenueCatPlanDetails] = useState<RevenueCatPlanDetails | null>();
  const [trialNotice, setTrialNotice] = useState<TrialNotice | null>(null);
  const dismissTrialNotice = useCallback(() => setTrialNotice(null), []);
  const announceTrialNotices = useMemo(() => createTrialNoticeAnnouncer({
    getWelcomeOwner: getTrialWelcomeOwner,
    setWelcomeOwner: setTrialWelcomeOwner,
    getCancelNotice: getTrialCancelNotice,
    setCancelNotice: setTrialCancelNotice,
  }, setTrialNotice), []);
  // ponytail: dev-only premium override from the logo menu, in-memory so a reload drops it.
  // SCREENSHOT_SEED_ENABLED also enables it so the CI screenshot build's premium
  // pass can capture seeded analytics (see devTools.ts); inert without __DEV__ or
  // the EXPO_PUBLIC_SCREENSHOT_SEED=1 build flag.
  const [devPremium, setDevPremium] = useState(false);
  const hasPremiumEntitlement = (SCREENSHOT_SEED_ENABLED && devPremium) || (authIdentityResolvedRef.current
    && revenueCatEntitlement.ownerId === authenticatedOwnerIdRef.current
    && revenueCatEntitlement.active);
  const entitlementCheckFailed = revenueCatEntitlement.ownerId === authenticatedOwnerIdRef.current
    && Boolean(revenueCatEntitlement.checkFailed);
  const hasPremiumEntitlementRef = useRef(hasPremiumEntitlement);
  hasPremiumEntitlementRef.current = hasPremiumEntitlement;
  const premium = isPremiumUser(userState.preferences, hasPremiumEntitlement);
  const authSessionVersionRef = useRef(0);
  const activeRepBoundaryInProgressRef = useRef(false);
  const activeRepBoundaryPreflightRef = useRef(false);
  const pendingAuthCallbacksRef = useRef<Array<() => Promise<void>>>([]);
  const processingAuthCallbacksRef = useRef(false);
  const processPendingAuthCallbacksRef = useRef<() => void>(() => {});
  const authFlowGenerationRef = useRef(0);
  // Assigned once handleSignedIn is declared; lets a paywall sign-in reuse the sign-in reconciliation.
  const reconcilePaywallSignInRef = useRef<(userId: string) => Promise<boolean>>(async () => false);
  const isAccountBoundaryInProgress = useCallback(() => (
    activeRepBoundaryInProgressRef.current || activeRepBoundaryPreflightRef.current
  ), []);
  const cancelTrialReminderAfterAccountChange = useCallback((userId: string, sameOwner: boolean) => {
    cancelTrialReminderForAccount({
      userId,
      sameOwner,
      readOwner: getTrialReminderOwner,
      cancel: cancelTrialReminder,
      record: setPendingTrialReminderCancellation,
    }).catch(() => console.warn('[tempo] trial reminder cancellation failed'));
  }, []);
  const refreshRevenueCatEntitlement = useCallback(async (ownerId: string | null, generation: number) => {
    const [entitlement, planDetails, customerInfo] = await Promise.all([
      getRevenueCatPremium(ownerId),
      getRevenueCatPlanDetails(ownerId),
      getRevenueCatCustomerInfo(ownerId),
    ]);
    if (generation !== revenueCatAccountGenerationRef.current || ownerId !== authenticatedOwnerIdRef.current) return;
    setRevenueCatPlanDetails(planDetails);
    // Unknown keeps the last verified state for this owner and only flags a retryable check failure.
    setRevenueCatEntitlement(previous => entitlement === 'unknown'
      ? { ownerId, active: previous.ownerId === ownerId && previous.active, checkFailed: true }
      : { ownerId, active: entitlement === 'active' });
    if (ownerId && customerInfo) {
      const trial = renewingTrialTerms(customerInfo, planDetails);
      if (trial) {
        const trialStart = new Date(customerInfo.entitlements.active.tempo_premium!.latestPurchaseDateMillis);
        void syncTrialReminderForSubscription({
          isTrial: true,
          willRenew: true,
          trial,
          ownerId,
          sameOwner: ownerIdRef.current === ownerId,
          readOwner: getTrialReminderOwner,
          readPending: getPendingTrialReminderCancellation,
          setOwner: () => setTrialReminderOwner(ownerId),
          schedule: terms => scheduleTrialReminder(trialStart, terms),
          cancel: cancelTrialReminder,
          record: setPendingTrialReminderCancellation,
        }).catch(() => console.warn('[tempo] trial reminder refresh failed'));
      } else if (isPremiumTrialCancelled(customerInfo)) {
        // A refresh can see a trial the user already cancelled in Apple
        // settings. The RevenueCat update listener normally handles this, but
        // a refresh-only change must not leave the day-5 "you will be charged"
        // reminder armed.
        void syncTrialReminderForSubscription({
          isTrial: true,
          willRenew: false,
          ownerId,
          sameOwner: ownerIdRef.current === ownerId,
          readOwner: getTrialReminderOwner,
          readPending: getPendingTrialReminderCancellation,
          setOwner: () => setTrialReminderOwner(ownerId),
          schedule: terms => scheduleTrialReminder(new Date(), terms),
          cancel: cancelTrialReminder,
          record: setPendingTrialReminderCancellation,
        }).catch(() => console.warn('[tempo] trial reminder cancellation refresh failed'));
      }
      announceTrialNotices({
        ownerId,
        period: premiumPeriod(customerInfo),
        cancelledTrialEndsAt: cancelledTrialEndsAt(customerInfo),
        isCurrent: () => authIdentityResolvedRef.current
          && ownerId === authenticatedOwnerIdRef.current
          && generation === revenueCatAccountGenerationRef.current
          && !isAccountBoundaryInProgress(),
      }).catch(() => console.warn('[tempo] trial notice check failed'));
    }
  }, [announceTrialNotices, isAccountBoundaryInProgress]);
  const observeAuthenticatedOwner = useCallback((userId: string | null) => {
    const wasResolved = authIdentityResolvedRef.current;
    authIdentityResolvedRef.current = true;
    if (!wasResolved) setIdentityResolutionVersion(version => version + 1);
    if (authenticatedOwnerIdRef.current === userId) {
      if (!wasResolved) void refreshRevenueCatEntitlement(userId, revenueCatAccountGenerationRef.current);
      return;
    }
    authenticatedOwnerIdRef.current = userId;
    revenueCatAccountGenerationRef.current += 1;
    setRevenueCatEntitlement({ ownerId: userId, active: false });
    setRevenueCatPlanDetails(undefined);
    void refreshRevenueCatEntitlement(userId, revenueCatAccountGenerationRef.current);
    activeRepGenerationRef.current += 1;
    setActiveRepGenerationVersion(version => version + 1);
  }, [refreshRevenueCatEntitlement]);
  // A guest can't buy or restore. Sign in with Apple over the paywall (no navigation), then act only under that account.
  const signInGuestForPurchase = useCallback(async (): Promise<string | RevenueCatResult> => {
    const signIn = await signInWithAppleNative();
    if (!signIn.ok) {
      return signIn.cancelled ? { status: 'cancelled' } : { status: 'error', message: PAYWALL_SIGN_IN_FAILED_MESSAGE };
    }
    const userId = signIn.userId;
    if (!await reconcilePaywallSignInRef.current(userId)) {
      return { status: 'error', message: PAYWALL_SIGN_IN_FAILED_MESSAGE };
    }
    const isSettled = () => authIdentityResolvedRef.current && authenticatedOwnerIdRef.current === userId && !isAccountBoundaryInProgress();
    for (let waitedMs = 0; !isSettled(); waitedMs += 250) {
      if (waitedMs >= 10_000) return { status: 'error', message: "You're signed in. Tap your plan again to subscribe." };
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    return userId;
  }, [isAccountBoundaryInProgress]);
  const handleUpgrade = useCallback(async (plan: PaywallPlan): Promise<RevenueCatResult | void> => {
    if (!authIdentityResolvedRef.current || isAccountBoundaryInProgress()) {
      return { status: 'error', message: 'Your account is still being prepared. Please try again shortly.' };
    }
    let ownerId = authenticatedOwnerIdRef.current;
    const generation = revenueCatAccountGenerationRef.current;
    const displayedDetails = revenueCatPlanDetails?.[plan];
    const latestPlanDetails = await getRevenueCatPlanDetails(ownerId);
    if (generation !== revenueCatAccountGenerationRef.current || ownerId !== authenticatedOwnerIdRef.current) {
      return { status: 'error', message: 'Your account changed during that purchase. Please try again.' };
    }
    setRevenueCatPlanDetails(latestPlanDetails);
    const latestDetails = latestPlanDetails?.[plan];
    if (!displayedDetails) {
      return latestDetails
        ? { status: 'error', message: 'App Store price loaded. Review the updated billing details before continuing.' }
        : { status: 'error', message: 'App Store pricing is still unavailable. Please try again.' };
    }
    if (!latestDetails) {
      return { status: 'error', message: 'App Store pricing is unavailable right now. Please try again later.' };
    }
    if (latestDetails.localizedPrice !== displayedDetails.localizedPrice
      || latestDetails.trialEligible !== displayedDetails.trialEligible
      || latestDetails.trialEligibility !== displayedDetails.trialEligibility) {
      return { status: 'error', message: 'App Store billing details changed. Review the updated price and trial eligibility before continuing.' };
    }
    // Prices are checked first, so "Retry price" refreshes them without opening Apple's sheet.
    if (ownerId === null) {
      const signedInOrResult = await signInGuestForPurchase();
      if (typeof signedInOrResult !== 'string') return signedInOrResult;
      ownerId = signedInOrResult;
    }
    // A trial asks for notifications here, so its day-5 reminder can be scheduled after purchase.
    if (latestDetails.trialEligible) await requestNotificationPermission();
    const purchaseGeneration = revenueCatAccountGenerationRef.current;
    const result = await purchaseRevenueCatPlan(ownerId, plan);
    if (purchaseGeneration !== revenueCatAccountGenerationRef.current || ownerId !== authenticatedOwnerIdRef.current) {
      return { status: 'error', message: 'Your account changed during that purchase. Please try again.' };
    }
    if ('hasPremium' in result && result.hasPremium !== undefined) {
      setRevenueCatEntitlement({ ownerId, active: result.hasPremium });
    }
    if (result.status === 'purchased') {
      // The Day 7 welcome follows only the trial this purchase started, so any other purchase clears an earlier record.
      void setTrialWelcomeOwner(result.trial ? ownerId : null)
        .catch(() => console.warn('[tempo] trial welcome record failed'));
    }
    if (result.status === 'purchased' && result.trial) {
      // A fresh reminder replaces any stale one with the same id, so an earlier failed cancellation no longer applies.
      void syncTrialReminderForSubscription({
        isTrial: true,
        willRenew: true,
        trial: result.trial,
        ownerId: ownerId ?? undefined,
        sameOwner: ownerIdRef.current === ownerId,
        readOwner: getTrialReminderOwner,
        readPending: getPendingTrialReminderCancellation,
        setOwner: () => setTrialReminderOwner(ownerId),
        schedule: terms => scheduleTrialReminder(new Date(), terms),
        cancel: cancelTrialReminder,
        record: setPendingTrialReminderCancellation,
      }).catch(() => console.warn('[tempo] trial reminder bookkeeping failed'));
      setTrialNotice({ kind: 'started' });
    }
    return result;
  }, [isAccountBoundaryInProgress, revenueCatPlanDetails, setUserState, signInGuestForPurchase]);
  const handleRetryEntitlementCheck = useCallback(() => {
    void refreshRevenueCatEntitlement(authenticatedOwnerIdRef.current, revenueCatAccountGenerationRef.current);
  }, [refreshRevenueCatEntitlement]);
  const handleRestorePurchases = useCallback(async (): Promise<RevenueCatResult> => {
    if (!authIdentityResolvedRef.current || isAccountBoundaryInProgress()) {
      return { status: 'error', message: 'Your account is still being prepared. Please try again shortly.' };
    }
    let ownerId = authenticatedOwnerIdRef.current;
    if (ownerId === null) {
      const signedInOrResult = await signInGuestForPurchase();
      if (typeof signedInOrResult !== 'string') return signedInOrResult;
      ownerId = signedInOrResult;
    }
    const generation = revenueCatAccountGenerationRef.current;
    const result = await restoreRevenueCatPurchases(ownerId);
    if (generation !== revenueCatAccountGenerationRef.current || ownerId !== authenticatedOwnerIdRef.current) {
      return { status: 'error', message: 'Your account changed during restore. Please try again.' };
    }
    if ('hasPremium' in result && result.hasPremium !== undefined) {
      setRevenueCatEntitlement({ ownerId, active: result.hasPremium });
    }
    if (result.status === 'restored') void refreshRevenueCatEntitlement(ownerId, generation);
    return result;
  }, [isAccountBoundaryInProgress, refreshRevenueCatEntitlement, signInGuestForPurchase]);
  const setActiveRepBoundaryInProgress = useCallback((inProgress: boolean) => {
    activeRepBoundaryInProgressRef.current = inProgress;
    activeRepGenerationRef.current += 1;
    setActiveRepGenerationVersion(version => version + 1);
    if (!inProgress) processPendingAuthCallbacksRef.current();
  }, []);
  const captureActiveRepOperationGuard = useCallback(() => {
    const captured: ActiveRepOperationState = {
      ownerId: ownerIdRef.current,
      memoryOwner: activeRepOwnerRef.current,
      authenticatedOwnerId: authenticatedOwnerIdRef.current,
      generation: activeRepGenerationRef.current,
      boundaryInProgress: isAccountBoundaryInProgress(),
    };
    return () => isActiveRepOperationCurrent(captured, {
      ownerId: ownerIdRef.current,
      memoryOwner: activeRepOwnerRef.current,
      authenticatedOwnerId: authenticatedOwnerIdRef.current,
      generation: activeRepGenerationRef.current,
      boundaryInProgress: isAccountBoundaryInProgress(),
    });
  }, [isAccountBoundaryInProgress]);
  const activeRepWriteSequenceRef = useRef(0);
  const latestActiveRepWriteRef = useRef<PersistedActiveRep | null>(null);
  const activeRepWriteNoticeShownRef = useRef(false);
  const activeRepTerminalNoticeRef = useRef(false);
  const [activeRepWriteNotice, setActiveRepWriteNotice] = useState<'retry' | 'support' | null>(null);
  const activeRepWriteRetryActionRef = useRef<() => void>(() => {});
  const writeActiveRepWithNoticeRef = useRef<(data: PersistedActiveRep | null) => Promise<void>>(async () => {});
  const resetActiveRepWriteRetry = useCallback(() => {
    activeRepWriteRetryActionRef.current = () => {
      void writeActiveRepWithNoticeRef.current(latestActiveRepWriteRef.current);
    };
  }, []);
  const showActiveRepWriteFailure = useCallback((error?: unknown) => {
    const terminal = isTerminalStorageError(error);
    if (activeRepWriteNoticeShownRef.current && activeRepTerminalNoticeRef.current && !terminal) return;
    activeRepWriteNoticeShownRef.current = true;
    activeRepTerminalNoticeRef.current = terminal;
    setActiveRepWriteNotice(terminal ? 'support' : 'retry');
  }, []);
  const writeActiveRep = useCallback((data: PersistedActiveRep | null) => {
    latestActiveRepWriteRef.current = data;
    const operation = ++activeRepWriteSequenceRef.current;
    return saveActiveRepToStorage(data).then(() => {
      if (operation === activeRepWriteSequenceRef.current && !activeRepWriteNoticeShownRef.current) {
        resetActiveRepWriteRetry();
      }
    });
  }, [resetActiveRepWriteRetry]);
  const writeActiveRepForCurrentOwner = useCallback(async (data: PersistedActiveRep): Promise<boolean> => {
    const operation = ++activeRepWriteSequenceRef.current;
    const written = await saveActiveRepIfCurrent(data, async () => {
      let liveOwnerId: string | null;
      try {
        liveOwnerId = await getSyncUserId();
      } catch {
        return false;
      }
      observeAuthenticatedOwner(liveOwnerId);
      return isActiveRepOwnerCurrentForStorageWrite(data.ownerId, ownerIdRef.current, liveOwnerId);
    });
    if (written && operation === activeRepWriteSequenceRef.current) {
      latestActiveRepWriteRef.current = data;
      if (!activeRepWriteNoticeShownRef.current) resetActiveRepWriteRetry();
    }
    return written;
  }, [observeAuthenticatedOwner, resetActiveRepWriteRetry]);
  const writeActiveRepWithNotice = useCallback(async (data: PersistedActiveRep | null) => {
    const pendingWrite = writeActiveRep(data);
    const operation = activeRepWriteSequenceRef.current;
    try {
      await pendingWrite;
    } catch (error) {
      if (operation !== activeRepWriteSequenceRef.current) {
        if (error instanceof UnconfirmedAccountDeletionError) showActiveRepWriteFailure(error);
        return;
      }
      console.warn('[tempo] active rep snapshot write failed:', error instanceof Error ? error.message : error);
      activeRepWriteRetryActionRef.current = () => {
        void writeActiveRepWithNoticeRef.current(latestActiveRepWriteRef.current);
      };
      showActiveRepWriteFailure(error);
    }
  }, [showActiveRepWriteFailure, writeActiveRep]);
  writeActiveRepWithNoticeRef.current = writeActiveRepWithNotice;
  const resumeAttemptedRef = useRef(false);
  const resumeAttemptSequenceRef = useRef(0);
  // Starts wait until the unfinished-rep check settles; see the recovery effect below.
  const activeRepRecoveryStateRef = useRef<'checking' | 'settled' | 'failed'>('checking');
  const resumeDeferredForOwnershipRef = useRef(false);
  const resumeFailureRetryCountRef = useRef(0);
  const [resumeRetryVersion, setResumeRetryVersion] = useState(0);
  const persistenceBarrierRef = useRef(createPersistenceBarrier(isTerminalStorageError));
  const pendingPlanSavesRef = useRef(new Set<Promise<void>>());
  const persistenceRetryCountRef = useRef(0);
  const persistenceRetryMountedRef = useRef(true);
  // Read-only archive review: rows belong to one owner and are dropped once that owner is no longer current.
  const [archivedCopiesState, setArchivedCopiesState] = useState<{ ownerId: string; rows: { key: string; sessionCount: number }[] } | null>(null);
  const handleLoadArchivedCopies = useCallback(async () => {
    const owner = authenticatedOwnerIdRef.current;
    const isCurrent = archiveReviewGuard(() => authenticatedOwnerIdRef.current, owner, isAccountBoundaryInProgress);
    if (!isCurrent() || !owner) return;
    try {
      const copies = await listOwnedUserStateArchives(owner, isCurrent);
      if (isCurrent()) setArchivedCopiesState({ ownerId: owner, rows: toArchivedCopyRows(copies) });
    } catch {
      if (isCurrent()) Alert.alert('Archived copies unavailable', 'Tempo could not review archived copies right now. Try again after sign-in finishes.');
    }
  }, [isAccountBoundaryInProgress]);
  const persistenceRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Owner mismatch resolves instead of rejecting: the stale owner's state is skipped, so no retry is scheduled for it.
  const persistUserState = useCallback((ownerId: CacheOwner) => (
    persistenceBarrierRef.current.run(() => {
      if (ownerId !== ownerIdRef.current) return;
      return saveUserState(userStateRef.current, ownerId);
    })
  ), []);
  const schedulePersistenceRetry = useCallback(() => {
    if (!persistenceRetryMountedRef.current || persistenceRetryTimerRef.current || !persistenceBarrierRef.current.hasPending()) return;
    const owner = ownerIdRef.current;
    const generation = activeRepGenerationRef.current;
    const delay = Math.min(1000 * 2 ** persistenceRetryCountRef.current, 30000);
    persistenceRetryTimerRef.current = setTimeout(() => {
      persistenceRetryTimerRef.current = null;
      if (!persistenceRetryMountedRef.current) return;
      if (owner !== ownerIdRef.current || generation !== activeRepGenerationRef.current) {
        persistenceRetryCountRef.current = 0;
        schedulePersistenceRetry();
        return;
      }
      void persistenceBarrierRef.current.retry().catch(err => {
        console.warn('[tempo] local state retry failed:', err?.message ?? err);
        if (persistenceBarrierRef.current.hasTerminalError()) showActiveRepWriteFailure(err);
        persistenceRetryCountRef.current = Math.min(persistenceRetryCountRef.current + 1, 5);
      }).finally(() => {
        if (!persistenceRetryMountedRef.current) return;
        if (persistenceBarrierRef.current.hasPending() && !persistenceBarrierRef.current.hasTerminalError()) schedulePersistenceRetry();
        else persistenceRetryCountRef.current = 0;
      });
    }, delay);
  }, [showActiveRepWriteFailure]);

  // F-058: when an old unowned cache is copied aside before an account replaces it,
  // ask the account what to do with the copy. Checked after each new copy and once the
  // cache has loaded (this covers a copy made in an earlier session). Shown at most
  // once per adopted owner until the owner changes; an unanswered copy stays on the phone.
  const [legacyBackupCheck, setLegacyBackupCheck] = useState(0);
  const legacyBackupPromptShownRef = useRef(false);
  const legacyReviewBusyRef = useRef(0);
  // App-controlled review dialog: one prompt at a time, drained in order, not dismissable by tapping outside or back.
  const [legacyDialogQueue, setLegacyDialogQueue] = useState<{ title: string; message: string; buttons: LegacyDialogButton[] }[]>([]);
  const presentLegacyDialog = useCallback<LegacyDialogPresenter>((title, message, buttons) => {
    setLegacyDialogQueue(queue => [...queue, { title, message, buttons }]);
  }, []);
  // An owner change closes the review dialog and rearms the review so the new owner's copies are listed.
  const ownerGenerationSeenRef = useRef(revenueCatAccountGenerationRef.current);
  useEffect(() => {
    if (ownerGenerationSeenRef.current === revenueCatAccountGenerationRef.current) return;
    ownerGenerationSeenRef.current = revenueCatAccountGenerationRef.current;
    setLegacyDialogQueue([]);
    legacyBackupPromptShownRef.current = false;
    setLegacyBackupCheck(count => count + 1);
  }, [activeRepGenerationVersion]);
  // shortcut: this latch lasts only for this runtime; persist reconciliation state before claiming restart safety.
  const legacyBackupUncertainRef = useRef(false);
  // A copy notification while a review is open: the replacement review waits until that dialog is dismissed.
  const legacyReviewRearmPendingRef = useRef(false);
  // One unreadable-rep notice per session across startup and archive-listener paths.
  const unreadableRepNoticeShownRef = useRef(false);
  const legacyBackupReviewOwnerRef = useRef(ownerIdRef.current);
  useEffect(() => {
    if (legacyBackupReviewOwnerRef.current === ownerIdRef.current) return;
    legacyBackupReviewOwnerRef.current = ownerIdRef.current;
    legacyBackupPromptShownRef.current = false;
    setLegacyBackupCheck(count => count + 1);
  }, [userState, ownerIdRef.current]);
  useEffect(() => subscribeLegacyBackupCreated(() => {
    legacyReviewRearmPendingRef.current = true;
    setLegacyBackupCheck(count => count + 1);
  }), []);
  // Shown once per session: the archive can be retried on later writes, and repeating the alert adds nothing.
  useEffect(() => {
    return subscribeActiveRepArchived(() => {
      if (unreadableRepNoticeShownRef.current) return;
      unreadableRepNoticeShownRef.current = true;
      Alert.alert(
        'Unfinished rep could not be read',
        'Tempo kept a copy of the unfinished rep on this phone, but could not restore it automatically.',
        [{ text: 'OK' }],
        { cancelable: false },
      );
    });
  }, []);
  useEffect(() => {
    if (loading || legacyBackupPromptShownRef.current) return;
    if (legacyBackupUncertainRef.current) return;
    if (legacyReviewBusyRef.current > 0) { legacyReviewRearmPendingRef.current = true; return; }
    let active = true;
    const finishReviewOperation = () => {
      legacyReviewBusyRef.current -= 1;
      if (legacyReviewBusyRef.current === 0 && legacyReviewRearmPendingRef.current) {
        legacyReviewRearmPendingRef.current = false;
        legacyBackupPromptShownRef.current = false;
        setLegacyBackupCheck(count => count + 1);
      }
    };
    const rearmReview = () => {
      if (!legacyReviewRearmPendingRef.current) return;
      legacyReviewRearmPendingRef.current = false;
      legacyBackupPromptShownRef.current = false;
      setLegacyBackupCheck(count => count + 1);
    };
    listLegacyCopies()
      .then(entries => {
        const signedInOwner = ownerIdRef.current;
        if (!active || !signedInOwner || signedInOwner === 'legacy-unknown') return;
        const reviewAuthGeneration = revenueCatAccountGenerationRef.current;
        const hasReviewAuth = () => authIdentityResolvedRef.current && authenticatedOwnerIdRef.current === signedInOwner && revenueCatAccountGenerationRef.current === reviewAuthGeneration;
        if (entries.some(copy => copy.backup && copy.backup.ownerId !== null && copy.backup.ownerId !== signedInOwner)) {
          legacyBackupPromptShownRef.current = true;
          const unreadable = entries.filter(copy => copy.backup === null).length;
          const unreadableWarning = unreadable
            ? ` ${unreadable} old ${unreadable === 1 ? 'copy cannot' : 'copies cannot'} be read.`
            : '';
          presentLegacyDialog('Old data on this phone', `Some old data cannot be reviewed under this account.${unreadableWarning} All old copies stay on this phone for later review.`, [
            { text: 'OK', onPress: rearmReview },
          ]);
          return;
        }
        const steps = buildLegacyCopyReview(entries);
        if (!steps.length) return;
        legacyBackupPromptShownRef.current = true;
        const showStep = (index: number) => {
          if (legacyBackupUncertainRef.current || !active || ownerIdRef.current !== signedInOwner) return;
          const step = steps[index];
          if (!step) return;
          const entry = entries.find(copy => copy.key === step.key);
          const backup = entry?.backup;
          if (entry?.index === 0 && backup) {
            showLegacyBackupPrompt(backup, {
          onAdd: () => {
            if (legacyBackupUncertainRef.current || !active || ownerIdRef.current !== signedInOwner) return;
            if (!hasReviewAuth()) {
              presentLegacyDialog('Account not ready', 'The old data was not added because Tempo could not confirm this account. The old copy remains on this phone.', [{ text: 'OK' }]);
              return;
            }
            const authGeneration = reviewAuthGeneration;
            const isAddCurrent = () => !legacyBackupUncertainRef.current && ownerIdRef.current === signedInOwner && hasReviewAuth();
            let addConfirmed = false;
            let saveDispatched = false;
            let sourceChangedBeforeSave = false;
            const previous = userStateRef.current;
            const next = prepareUserState(previous, addLegacyItemsToAccount(previous, backup.legacy));
            const ownerId = ownerIdRef.current;
            legacyReviewBusyRef.current += 1;
            completeLegacyBackupAdd(
              next,
              () => persistenceBarrierRef.current.runExact(async () => {
                let base = previous;
                let merged = next;
                while (isAddCurrent() && ownerId === ownerIdRef.current) {
                  if (userStateRef.current !== base) {
                    base = userStateRef.current;
                    merged = prepareUserState(base, addLegacyItemsToAccount(base, backup.legacy));
                  }
                  const currentCopy = await loadLegacyBackup();
                  if (!isAddCurrent() || ownerId !== signedInOwner) return;
                  if (JSON.stringify(currentCopy) !== JSON.stringify(backup)) {
                    sourceChangedBeforeSave = !saveDispatched;
                    return;
                  }
                  saveDispatched = true;
                  await saveUserState(merged, ownerId);
                  if (!isAddCurrent() || ownerId !== ownerIdRef.current) return;
                  if (userStateRef.current === base) {
                    userStateRef.current = merged;
                    setUserStateRaw(merged);
                    addConfirmed = true;
                    return;
                  }
                  base = userStateRef.current;
                  merged = prepareUserState(base, addLegacyItemsToAccount(base, backup.legacy));
                }
              }, schedulePersistenceRetry).then(saved => saved && addConfirmed && isAddCurrent() && ownerId === ownerIdRef.current),
              async () => {
                if (!isAddCurrent() || JSON.stringify(await loadLegacyBackup()) !== JSON.stringify(backup)) throw new Error('Reviewed legacy copy changed');
                if (!isAddCurrent()) throw new Error('Review account changed');
                await keepLegacyBackup(backup, isAddCurrent);
              },
            ).then(() => {
              showStep(index + 1);
              rearmReview();
            }).catch(err => {
              if (sourceChangedBeforeSave && !saveDispatched) { legacyReviewRearmPendingRef.current = true; rearmReview(); return; }
              if (!saveDispatched && !isAddCurrent()) { rearmReview(); return; }
              legacyBackupUncertainRef.current = true;
              console.warn('[tempo] legacy backup update failed:', err?.message ?? err);
              if (persistenceBarrierRef.current.hasPending()) schedulePersistenceRetry();
              if (!active || ownerIdRef.current !== signedInOwner || revenueCatAccountGenerationRef.current !== authGeneration) return;
              presentLegacyDialog(
                'Could not add the old data',
                'Tempo could not confirm whether the old data was added. Keep Tempo open and check your account data. Contact support@focustempo.app if you need help.',
                [{ text: 'OK' }],
              );
            }).finally(finishReviewOperation);
          },
          onCancel: () => showStep(index),
          onKeepAccountOnly: () => {
            if (legacyBackupUncertainRef.current || !active || ownerIdRef.current !== signedInOwner || !hasReviewAuth()) return;
            legacyReviewBusyRef.current += 1;
            deleteLegacyBackup(entries, () => !legacyBackupUncertainRef.current && active && ownerIdRef.current === signedInOwner && hasReviewAuth()).then(rearmReview).catch(err => {
              console.warn('[tempo] legacy backup delete failed:', err?.message ?? err);
              if (!active || ownerIdRef.current !== signedInOwner || !hasReviewAuth()) return;
              presentLegacyDialog(
                'Could not delete the old copies',
                'Some old copies may still be on this phone. Your account is unchanged. Reopen Tempo to check or try again.',
                [{ text: 'OK' }],
              );
            }).finally(finishReviewOperation);
          },
        }, (title, message, buttons) => presentLegacyDialog(title, title === step.title ? step.body : message, buttons.map(button => ({
          ...button,
          onPress: () => {
            if (legacyBackupUncertainRef.current || !active || ownerIdRef.current !== signedInOwner) { rearmReview(); return; }
            button.onPress?.();
            if (button.text !== 'Add to my account' && button.text !== 'Keep my account only' && button.text !== 'Delete all old copies') rearmReview();
          },
        }))));
            return;
          }
          presentLegacyDialog(step.title, step.body, step.options.map(option => ({
            text: option.label,
            style: option.confirmation ? 'destructive' as const : 'default' as const,
            onPress: () => {
              if (legacyBackupUncertainRef.current || !active || ownerIdRef.current !== signedInOwner || option.action === 'later') { rearmReview(); return; }
              const perform = () => {
                if (legacyBackupUncertainRef.current || !active || ownerIdRef.current !== signedInOwner || !hasReviewAuth()) { rearmReview(); return; }
                const isReviewCurrent = () => !legacyBackupUncertainRef.current && active && ownerIdRef.current === signedInOwner && hasReviewAuth();
                legacyReviewBusyRef.current += 1;
                const operation = option.action === 'deleteAll' ? deleteLegacyBackup(entries, isReviewCurrent)
                  : option.action === 'delete' ? deleteLegacyCopy(step.key, backup ?? undefined, isReviewCurrent)
                  : keepLegacyCopy(step.key, backup ?? undefined, isReviewCurrent);
                operation.then(() => {
                if (option.action !== 'deleteAll' && hasReviewAuth()) showStep(index + 1);
                rearmReview();
                }).catch(() => {
                  if (active && ownerIdRef.current === signedInOwner && hasReviewAuth()) presentLegacyDialog('Could not update the old copies', 'Some old copies may still be on this phone. Your account is unchanged. Reopen Tempo to check or try again.', [{ text: 'OK' }]);
                }).finally(finishReviewOperation);
              };
              if (option.confirmation) {
                presentLegacyDialog(option.confirmation.title, option.confirmation.message, [
                  { text: 'Cancel', style: 'cancel', onPress: () => { showStep(index); rearmReview(); } },
                  { text: option.action === 'deleteAll' ? 'Delete all old copies' : 'Delete', style: 'destructive', onPress: perform },
                ]);
              } else perform();
            },
          })));
        };
        showStep(0);
      })
      .catch(err => console.warn('[tempo] legacy backup check failed:', err?.message ?? err));
    return () => {
      active = false;
    };
  }, [loading, legacyBackupCheck, prepareUserState, schedulePersistenceRetry, setUserStateAndRef]);

  // F-099 achievement-unlock-timestamp live tracking, scoped to whichever
  // account owns the current userState -- see the achievement-backfill
  // effect further below for the full mechanism. Declared here (next to
  // ownerIdRef, not next to that effect) specifically so every account-
  // identity-replacing callback below (handleSignedIn, handleSignOut,
  // handleDeleteAccount) can reset them via resetAchievementUnlockTracking.
  //
  // Tracks each achievement's locked/unlocked state as of the last time the
  // effect below armed it -- not just "have we ever recorded a timestamp for
  // it". `null` means UNARMED: no live-stamping baseline exists yet.
  const previousAchievementUnlockedRef = useRef<Record<string, boolean> | null>(null);
  // True once a cloud-sync pull has been observed to actually start for the
  // CURRENTLY active account.
  const cloudSyncObservedSyncingRef = useRef(false);

  // Resets ALL F-099 achievement-unlock-tracking state above. These are
  // plain in-memory refs -- replacing userState with a different owner's
  // data does NOT reset them on its own, so without this, a newly-active
  // account would inherit whatever account was previously active's live-
  // tracking baseline and sync-observation history. Concretely: if the
  // previous account's baseline says achievement X was already unlocked
  // (`true`) while the new account has never unlocked it, or vice versa, the
  // new account's real historical timestamp for X can be misread as a
  // "just now" live transition and overwritten with `now()` the moment its
  // synced session history arrives -- and a leaked `true` sync-observation
  // flag could let the new account's backfill finalize before ITS OWN sync
  // attempt has even started.
  //
  // Call this at a boundary where one account's state is REPLACED by a
  // different owner's identity but there is no accompanying successful cloud
  // reconciliation to observe in the same breath -- sign-out to the
  // anonymous/local state, or account deletion. Do NOT call this for an
  // ordinary same-account pull, foreground sync, or local state update --
  // the whole point of these refs is to persist tracking correctly ACROSS
  // the unchanged account's own renders.
  const resetAchievementUnlockTracking = useCallback(() => {
    previousAchievementUnlockedRef.current = null;
    cloudSyncObservedSyncingRef.current = false;
  }, []);

  // Clears the same stale baseline as resetAchievementUnlockTracking, but for
  // the OTHER kind of account-identity boundary: a different account whose
  // cloud reconciliation just succeeded, verified, and is still current (not
  // an error, not a stale/superseded request, not an unverified result).
  // Naively resetting cloudSyncObservedSyncingRef to `false` here (as
  // resetAchievementUnlockTracking does) would erase this very sync attempt's
  // own "syncing" observation moments before its "synced" result lands --
  // making the new account's own accepted pull look, to
  // isSafeToFinalizeAchievementBackfill, like it was never observed at all,
  // and forcing it to wait for a second push or foreground retry before its
  // historical backfill could finalize. A successful, verified pull of the
  // new account's real cloud data is itself sufficient authority to finalize
  // safely, so this marks it observed immediately instead.
  const adoptAchievementUnlockTrackingForNewOwner = useCallback(() => {
    previousAchievementUnlockedRef.current = null;
    cloudSyncObservedSyncingRef.current = true;
  }, []);
  const [activeSession, setActiveSession] = useState<Partial<SessionData> | null>(null);
  const activeSessionRef = useRef(activeSession);
  activeSessionRef.current = activeSession;
  // Present only for the one render where AppRoot resumes a rep/reset that
  // survived a cold relaunch (TEM-251) -- seeds TimerView's live in-progress
  // state (pause/urge/target) that `activeSession` alone can't carry, since
  // activeSession only reflects state as of the last finish/leave/cancel.
  const [timerResumeState, setTimerResumeState] = useState<TimerResumeState | undefined>(undefined);
  const [staleRecovery, setStaleRecovery] = useState<PersistedActiveRep | null>(null);
  const activeRepCleanupContextRef = useRef({ timerResumeState, staleRecovery });
  activeRepCleanupContextRef.current = { timerResumeState, staleRecovery };
  const [pendingSession, setPendingSession] = useState<Partial<SessionData> | null>(null);
  // Marks a pendingSession as originating from "Start this" on a saved
  // Tomorrow task (F-053) -- consumed (task actually cleared) only in
  // Ritual's onStart, once the rep truly begins, not at the initial tap.
  const pendingSessionFromTomorrowsTaskRef = useRef(false);
  const pendingRepStartSourceRef = useRef<RepStartSource>('planned');
  // Every celebration carries the owner that earned it plus a receipt id, so a
  // stale timer/press can never dismiss or complete a newer moment (TEM-330).
  const [celebration, setCelebration] = useState<{ receipt: CelebrationReceipt; outcome: CelebrationOutcome; session?: SessionData; personalBest?: PersonalBest | null; stats?: { durationLabel?: string; urgesHandledLabel?: string; todayCountLabel?: string; staminaLabel?: string; staminaLabelIsLevelProgress?: boolean; levelSegments?: { completed: number; required: number }; personalBestDetected?: boolean } } | null>(null);
  const [levelUp, setLevelUp] = useState<{ payload: LevelUpPayload; receipt: CelebrationReceipt } | null>(null);
  const [levelUpPhase, setLevelUpPhase] = useState<'none' | 'glow' | 'milestone'>('none');
  const levelUpReceiptIdRef = useRef<number | null>(null);
  levelUpReceiptIdRef.current = levelUp?.receipt.id ?? null;
  const [openLadderSignal, setOpenLadderSignal] = useState(0);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const dayKey = useLocalDayKey();
  useLiveActivityReleaseRetry();
  // The mounted Reps tab subscribes directly, so selecting a day does not rerender the app shell.
  const [repsCalendarStore] = useState(() => createCalendarSelectionStore(dayKey));
  const setRepsCalendarState = repsCalendarStore.set;
  const previousCalendarToday = useRef(dayKey);
  useLayoutEffect(() => {
    const previous = previousCalendarToday.current;
    previousCalendarToday.current = dayKey;
    const selection = repsCalendarStore.getSnapshot();
    if (previous !== dayKey && selection.selectedDayKey === previous) {
      setRepsCalendarState({ ...selection, selectedDayKey: dayKey });
    }
  }, [dayKey, repsCalendarStore, setRepsCalendarState]);
  const [planRepDraft, setPlanRepDraftState] = useState<{
    key: number;
    rep: PlannedRep | null;
    dayKey: string;
    ownerId: string | null;
    returnScreen: AppScreen;
    plannedRepId: string;
    values?: PlanDraftValues;
  } | null>(null);
  const planRepDraftRef = useRef(planRepDraft);
  const planRepDraftGenerationRef = useRef(0);
  const setPlanRepDraft = (action: React.SetStateAction<typeof planRepDraft>) => {
    const next = typeof action === 'function' ? action(planRepDraftRef.current) : action;
    planRepDraftRef.current = next;
    setPlanRepDraftState(next);
  };
  const [categoryReturnScreen, setCategoryReturnScreen] = useState<AppScreen>('settings');
  const [planDraft, setPlanDraft] = useState<{
    goal: string;
    category: string | null;
    duration?: number;
    mode?: SessionMode;
    depth?: 'Deep' | 'Shallow';
    planReference?: SessionPlanReference;
    scheduledRepId?: string;
    // F-053 follow-up: threads pendingSessionFromTomorrowsTaskRef's intent
    // across a Ritual -> Customize -> Ritual round trip. The ref itself is
    // reset on every "Back" (so backing out for good never mis-clears the
    // task), but PlanSession's onStart calls handleStartSession directly,
    // not handleResumeTomorrowsTask -- without this, re-entering Ritual and
    // actually starting lost the "clear tomorrowsTask" intent entirely.
    fromTomorrowsTask?: boolean;
  } | null>(null);
  const [notifPrimerPending, setNotifPrimerPending] = useState(false);
  const notifPrimerPendingRef = useRef(notifPrimerPending);
  useEffect(() => { notifPrimerPendingRef.current = notifPrimerPending; }, [notifPrimerPending]);
  const [showNotificationPrimer, setShowNotificationPrimer] = useState(false);
  // The celebration can outlive an account switch, so a queued primer carries the owner it was earned under.
  const notifPrimerPendingOwnerRef = useRef<() => boolean>(() => false);
  // Local, non-persisted, never-synced runtime observation of current OS
  // capability (F-014) -- deliberately NOT part of UserPreferences.
  // notificationsEnabled is the user's saved intent and must never be
  // overwritten just because the OS blocks delivery right now; this is only
  // used to let Settings truthfully explain why reminders aren't arriving.
  const [notificationsPermissionBlocked, setNotificationsPermissionBlocked] = useState(false);
  const [transitionType, setTransitionType] = useState<TransitionType>('forward');
  // Email of the current permanent account, or null when anonymous/signed-out.
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  // False while account ownership of the local cache is unresolved (startup
  // before reconciliation, or reconciliation failed offline). Account-scoped
  // destructive actions stay disabled until this is true.
  const [accountVerified, setAccountVerified] = useState(false);
  const currentAuthenticatedOwnerId = authenticatedOwnerIdRef.current;
  const hasVerifiedAccount = accountVerified
    && currentAuthenticatedOwnerId !== null
    && ownerIdRef.current === currentAuthenticatedOwnerId;
  const [passwordRecoveryUserId, setPasswordRecoveryUserId] = useState<string | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>({ kind: 'idle' });
  // Signed in with nothing local and a failed pull: the account's history may
  // exist on the server but cannot be shown yet. See syncNotice.ts.
  const showHistoryRestoreNotice = shouldShowHistoryRestoreNotice({
    signedIn: currentAuthenticatedOwnerId !== null,
    sessionCount: userState.sessions.length,
    syncFailed: cloudSyncStatus.kind === 'error',
  });
  // At most one follow-up celebration is ever queued, so a single pending
  // value beats a queue class -- but a rep can complete more than one
  // challenge at once (e.g. multi-device sync), so `name` carries every
  // completed challenge's name, comma-joined. It keeps the receipt of the rep
  // that earned it so it can never surface for a later owner (TEM-330).
  const [pendingChallengeCelebration, setPendingChallengeCelebration] =
    useState<{ name: string; receipt: CelebrationReceipt } | null>(null);
  // Monotonic receipt source. A new id means "a new earned moment", so any
  // callback captured for the old id is stale by construction.
  const celebrationReceiptSequenceRef = useRef(0);
  const nextCelebrationReceipt = useCallback((sessionId: string | null): CelebrationReceipt => ({
    id: ++celebrationReceiptSequenceRef.current,
    // Derive both identities from the durable cache owner. The cache owner only
    // changes on a committed adoption or reset, so this cannot mint a
    // half-switched A/null or A/B pair if an auth event lands mid-save.
    ...ownerPairForCacheOwner(ownerIdRef.current),
    sessionId,
  }), []);
  const readCelebrationOwnerState = useCallback((): CelebrationOwnerState => ({
    ownerId: ownerIdRef.current,
    authenticatedOwnerId: authenticatedOwnerIdRef.current,
    boundaryInProgress: isAccountBoundaryInProgress(),
  }), [isAccountBoundaryInProgress]);
  const readRatingIntentOwnerState = useCallback(() => ({
    ...readCelebrationOwnerState(),
    authIdentityResolved: authIdentityResolvedRef.current,
  }), [readCelebrationOwnerState]);
  // The cache owner is the verified owner of local state; the auth owner is the
  // observed identity. Both must agree before anything earned by one account is
  // shown, and never while a boundary is mid-transition.
  const celebrationOwnerState = readCelebrationOwnerState();
  const celebrationVisible = celebration !== null
    && canPresentCelebration(celebration.receipt, celebrationOwnerState);
  const levelUpVisible = levelUp !== null
    && canPresentCelebration(levelUp.receipt, celebrationOwnerState);
  const pendingChallengeVisible = pendingChallengeCelebration !== null
    && canPresentCelebration(pendingChallengeCelebration.receipt, celebrationOwnerState);
  // Tracks whether a celebration overlay is actually on screen for the current
  // owner. The first-rep permission check that decides whether to show the
  // notification primer is async and can resolve after the celebration has
  // already dismissed (F-071); reading this ref lets that resolution show the
  // primer immediately instead of queuing it for a later, unrelated rep's
  // celebration to surface. A celebration hidden for another owner does not
  // count as active.
  const celebrationOverlayActiveRef = useRef(false);
  useEffect(() => {
    celebrationOverlayActiveRef.current = celebrationVisible
      || (levelUpVisible && levelUpPhase !== 'none')
      || pendingChallengeVisible;
  }, [celebrationVisible, levelUpVisible, levelUpPhase, pendingChallengeVisible]);

  // Settle receipts after an account boundary. A failed sign-out rollback keeps
  // the earning owner, so the same celebration returns instead of stalling. A
  // settled adoption that kept the earned rep (guest adoption, same-owner
  // re-sign-in) rebinds the receipt to the new owner. A replaced account's state
  // no longer holds that rep, so its celebration is discarded rather than shown
  // to whoever is signed in now. (TEM-330)
  useEffect(() => {
    if (!celebration && !levelUp && !pendingChallengeCelebration) return;
    const receiptList = [
      celebration?.receipt,
      levelUp?.receipt,
      pendingChallengeCelebration?.receipt,
    ].filter((receipt): receipt is CelebrationReceipt => receipt !== undefined && receipt !== null);
    const repStillExists = (sessionId: string | null) => sessionId !== null
      && userStateRef.current.sessions.some(session => session.id === sessionId);
    const settlement = settleCelebrationMoments(receiptList, readCelebrationOwnerState(), repStillExists);
    if (settlement.status === 'keep') return;
    if (settlement.status === 'discard') {
      setCelebration(null);
      setLevelUp(null);
      setLevelUpPhase('none');
      setPendingChallengeCelebration(null);
      // A primer queued behind a discarded celebration must not surface for a
      // later account that happens to reuse the same owner id.
      notifPrimerPendingRef.current = false;
      setNotifPrimerPending(false);
      return;
    }
    const rebind = (receipt: CelebrationReceipt) => settlement.receipts.get(receipt.id) ?? receipt;
    const reboundReceipt = receiptList.find(receipt => rebind(receipt) !== receipt);
    if (reboundReceipt && notifPrimerPendingRef.current) {
      // The primer was earned by the same moment, so it follows the adopted rep
      // instead of being dropped by the owner that earned it before adoption.
      const owner = rebind(reboundReceipt);
      notifPrimerPendingOwnerRef.current = () => !isAccountBoundaryInProgress()
        && ownerIdRef.current === owner.ownerId
        && authenticatedOwnerIdRef.current === owner.authenticatedOwnerId;
    }
    if (celebration && rebind(celebration.receipt) !== celebration.receipt) {
      setCelebration({ ...celebration, receipt: rebind(celebration.receipt) });
    }
    if (levelUp && rebind(levelUp.receipt) !== levelUp.receipt) {
      setLevelUp({ ...levelUp, receipt: rebind(levelUp.receipt) });
    }
    if (pendingChallengeCelebration && rebind(pendingChallengeCelebration.receipt) !== pendingChallengeCelebration.receipt) {
      setPendingChallengeCelebration({ ...pendingChallengeCelebration, receipt: rebind(pendingChallengeCelebration.receipt) });
    }
  }, [celebration, levelUp, pendingChallengeCelebration, userState, activeRepGenerationVersion, identityResolutionVersion, accountVerified, readCelebrationOwnerState]);

  // A durable review intent follows the same owner transitions as the
  // celebration it was earned with. A guest's intent follows an adopted rep, an
  // intent that no longer matches the cache owner is cleared instead of carried
  // forward as a dead prompt, and a missing rep clears it (history reset/import).
  useEffect(() => {
    const intent = userState.preferences?.pendingRatingRequest;
    if (!intent) return;
    const resolution = resolvePendingRatingRequest(intent, {
      ownerId: ownerIdRef.current,
      authenticatedOwnerId: authenticatedOwnerIdRef.current,
      boundaryInProgress: isAccountBoundaryInProgress(),
    }, userState.sessions.some(session => session.id === intent.sessionId));
    if (resolution.status === 'keep') return;
    setUserState(prev => {
      if (prev.preferences?.pendingRatingRequest?.sessionId !== intent.sessionId) return prev;
      if (resolution.status === 'clear') {
        return { ...prev, preferences: { ...(prev.preferences || {}), pendingRatingRequest: undefined } };
      }
      return { ...prev, preferences: { ...(prev.preferences || {}), pendingRatingRequest: resolution.intent } };
    });
  }, [userState, activeRepGenerationVersion, identityResolutionVersion, accountVerified, isAccountBoundaryInProgress, setUserState]);

  useEffect(() => {
    setHapticsEnabled(userState.preferences?.hapticsEnabled !== false);
  }, [userState.preferences?.hapticsEnabled]);

  const navigate = useCallback((to: AppScreen, type: TransitionType = 'forward') => {
    setTransitionType(type);
    setScreen(to);
  }, []);

  const TAB_SCREENS: AppScreen[] = ['dashboard', 'log', 'recovery', 'profile'];
  const [pagerWidth, setPagerWidth] = useState(0);
  const tabOffsetX = useSharedValue(0);
  const tabGhostOpacity = useSharedValue(0);
  const lastPagerTarget = useRef<{ screen: AppScreen; width: number } | null>(null);

  const movePager = (target: AppScreen, width: number) => {
    const idx = TAB_SCREENS.indexOf(target);
    if (idx < 0 || width <= 0) return;
    lastPagerTarget.current = { screen: target, width };
    tabGhostOpacity.value = withSequence(
      withTiming(0.1, { duration: 60 }),
      withTiming(0, { duration: 180 }),
    );
    tabOffsetX.value = withTiming(idx * width, { duration: 280, easing: Easing.bezier(0.22, 1, 0.36, 1) });
  };

  const navigateTab = (to: AppScreen) => {
    if (lastPagerTarget.current?.screen !== to || lastPagerTarget.current.width !== pagerWidth) movePager(to, pagerWidth);
    setScreen(to);
  };

  useLayoutEffect(() => {
    const last = lastPagerTarget.current;
    if (last && last.width !== pagerWidth && pagerWidth > 0) {
      const target = TAB_SCREENS.includes(screen) ? screen : last.screen;
      lastPagerTarget.current = { screen: target, width: pagerWidth };
      tabOffsetX.value = TAB_SCREENS.indexOf(target) * pagerWidth;
      tabGhostOpacity.value = 0;
    } else if (!last || last.screen !== screen) {
      movePager(screen, pagerWidth);
    }
  }, [screen, pagerWidth]);

  const tabTrackStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -tabOffsetX.value }],
    opacity: 1 - tabGhostOpacity.value,
  }));


  const clearActiveRepForAccountBoundary = useCallback(async (
    targetOwner: ActiveRepOwner,
    force = false,
    knownPersisted?: PersistedActiveRep | null,
    commit?: () => boolean | void,
    prepareCommit?: () => Promise<void>,
    options: { skipDiskClear?: boolean } = {},
  ) => {
    const expectedAuthenticatedOwner = typeof targetOwner === 'string' && targetOwner !== 'legacy-unknown'
      ? targetOwner
      : authenticatedOwnerIdRef.current;
    const getLiveOwner = async (): Promise<string | null | undefined> => {
      try {
        const liveOwnerId = await getSyncUserId();
        observeAuthenticatedOwner(liveOwnerId);
        return liveOwnerId;
      } catch {
        return undefined;
      }
    };
    const isBoundaryOwnerCurrent = async () => {
      const liveOwnerId = await getLiveOwner();
      return liveOwnerId !== undefined && isAccountBoundarySessionCurrent(
        expectedAuthenticatedOwner,
        authenticatedOwnerIdRef.current,
        liveOwnerId,
      );
    };
    const requireCurrentBoundaryOwner = async () => {
      if (!force && !await isBoundaryOwnerCurrent()) {
        throw new Error('Authenticated owner changed during active-rep cleanup.');
      }
    };
    const prepareForStableCommit = async (initiallyPrepared?: UserState): Promise<UserState | undefined> => {
      let preparedSource = initiallyPrepared;
      for (let attempt = 0; attempt < 5; attempt++) {
        if (prepareCommit && preparedSource !== userStateRef.current) {
          await prepareCommit();
          preparedSource = userStateRef.current;
        }
        // The auth lookup itself yields: an outgoing edit arriving during it
        // must be archived before the synchronous owner commit can run.
        await requireCurrentBoundaryOwner();
        if (!prepareCommit || preparedSource === userStateRef.current) return preparedSource;
      }
      throw new Error('Previous account kept changing during adoption.');
    };
    const boundaryAlreadyInProgress = activeRepBoundaryInProgressRef.current;
    if ((boundaryAlreadyInProgress || activeRepBoundaryPreflightRef.current) && !force) {
      throw new Error('An active account boundary is already in progress.');
    }
    if (activeRepBoundaryPreflightRef.current) {
      throw new Error('An active-rep owner preflight is already in progress.');
    }
    activeRepBoundaryPreflightRef.current = true;
    const boundaryCacheOwner = ownerIdRef.current;
    try {
      let persisted: PersistedActiveRep | null;
      try {
        persisted = knownPersisted === undefined ? await loadActiveRep() : knownPersisted;
      } catch (error) {
        if (!force) throw error;
        persisted = null;
      }
      await requireCurrentBoundaryOwner();
      const { timerResumeState, staleRecovery } = activeRepCleanupContextRef.current;
      const snapshotMatchesTarget = !force && persisted !== null &&
        isActiveRepOwnedByCurrentUser(persisted.ownerId, targetOwner, targetOwner);
      const memoryOwner = activeRepOwnerRef.current;
      const memoryMatchesTarget = isActiveRepOwnerKnownAndMatches(memoryOwner, targetOwner);
      const recoveryMatchesTarget = !staleRecovery || staleRecovery.ownerId === targetOwner;
      const memoryOnlyRepMatchesTarget = persisted === null &&
        shouldPreserveInMemoryActiveRepForAccountBoundary(memoryOwner, targetOwner, staleRecovery?.ownerId);
      if ((snapshotMatchesTarget && memoryMatchesTarget && recoveryMatchesTarget) || memoryOnlyRepMatchesTarget) {
        if (prepareCommit) {
          await prepareForStableCommit();
        }
        if (commit?.() === false) throw new Error('Account adoption was superseded.');
        return;
      }

      const currentScreen = screenRef.current;
      if (!boundaryAlreadyInProgress) setActiveRepBoundaryInProgress(true);
      const activityId = snapshotMatchesTarget
        ? (memoryOwner !== undefined && !memoryMatchesTarget ? timerResumeState?.priorLiveActivityId : null)
        : (timerResumeState?.priorLiveActivityId ?? persisted?.liveActivityId ?? staleRecovery?.liveActivityId ?? null);
      let accountChangeRollback: Awaited<ReturnType<typeof deactivateLiveActivityPushForAccountChange>> = null;
      if (activityId && !force && typeof targetOwner === 'string' && targetOwner !== 'legacy-unknown') {
        accountChangeRollback = await deactivateLiveActivityPushForAccountChange(activityId);
        try {
          await requireCurrentBoundaryOwner();
        } catch (error) {
          try {
            await restoreLiveActivityPushAfterFailedAccountChange(activityId, accountChangeRollback);
          } catch (restoreError) {
            console.warn('[tempo] superseded account-change push rollback failed:', restoreError instanceof Error ? restoreError.message : restoreError);
          }
          throw error;
        }
      }
      await requireCurrentBoundaryOwner();

      // Confirm the outgoing owner's latest edits before clearing the active
      // rep or navigating away. A failed archive must leave the rep recoverable.
      let preparedSource: UserState | undefined;
      if (prepareCommit) {
        try {
          preparedSource = await prepareForStableCommit();
        } catch (error) {
          if (activityId) {
            try {
              await restoreLiveActivityPushAfterFailedAccountChange(activityId, accountChangeRollback);
            } catch (restoreError) {
              console.warn('[tempo] Live Activity row rollback failed:', restoreError instanceof Error ? restoreError.message : restoreError);
            }
          }
          throw error;
        }
      }

      let clearError: unknown;
      const clearSnapshot = force || !snapshotMatchesTarget;
      const bumpGeneration = () => {
        activeRepGenerationRef.current += 1;
        setActiveRepGenerationVersion(version => version + 1);
      };
      if (clearSnapshot) {
        const latestSnapshot = latestActiveRepWriteRef.current;
        const snapshotToRestore = latestSnapshot && (!persisted || latestSnapshot.ownerId === persisted.ownerId)
          ? latestSnapshot
          : persisted;
        let snapshotCompensated = false;
        let finalPreparationFailed = false;
        bumpGeneration();
        try {
          await archiveActiveRepOwnedByOther(targetOwner);
          const clearedForOwner = await clearActiveRepSnapshotForCurrentOwner({
            expectedOwnerId: expectedAuthenticatedOwner,
            getCacheOwnerId: () => ownerIdRef.current,
            getObservedOwnerId: () => authenticatedOwnerIdRef.current,
            getLiveOwnerId: getLiveOwner,
            snapshotOwner: snapshotToRestore?.ownerId,
            // Confirmed deletion already cleared the attributable disk rep in the
            // marker-bound store cleanup. A preserved unknown-owner or other-owner
            // rep must not be deleted by this in-memory boundary clear.
            clear: options.skipDiskClear ? async () => {} : () => writeActiveRep(null),
            restore: async () => {
              if (snapshotToRestore) return writeActiveRepForCurrentOwner(snapshotToRestore);
              return false;
            },
          });
          if (!clearedForOwner) {
            snapshotCompensated = true;
            throw new Error('Authenticated owner changed during active-rep cleanup.');
          }
          // A local edit can land while clearing the old owner's rep. Archive
          // that last edit before the owner commit, after the final async clear.
          if (prepareCommit) {
            try {
              preparedSource = await prepareForStableCommit(preparedSource);
            } catch (error) {
              finalPreparationFailed = true;
              throw error;
            }
          }
          if (commit?.() === false) {
            finalPreparationFailed = true;
            throw new Error('Account adoption was superseded.');
          }
        } catch (error) {
          if (error instanceof UnconfirmedAccountDeletionError) showActiveRepWriteFailure(error);
          if (force && error instanceof UnconfirmedAccountDeletionError) throw error;
          if (!force) {
            try {
              if (snapshotToRestore && !snapshotCompensated) {
                const restored = await restoreActiveRepSnapshotForCurrentOwner({
                  snapshotOwner: snapshotToRestore.ownerId,
                  getCacheOwnerId: () => ownerIdRef.current,
                  getObservedOwnerId: () => authenticatedOwnerIdRef.current,
                  getLiveOwnerId: getLiveOwner,
                  restore: () => writeActiveRepForCurrentOwner(snapshotToRestore),
                });
                // An outgoing-owner rep is deliberately ineligible for the
                // current-owner restore guard once sign-in has switched auth.
                // If a *late* archive failed, the cache still belongs to the
                // outgoing owner, so restore its snapshot before declining.
                if (!restored && finalPreparationFailed && ownerIdRef.current === boundaryCacheOwner && await isBoundaryOwnerCurrent()) {
                  await writeActiveRep(snapshotToRestore);
                }
              }
            } catch (restoreError) {
              console.warn('[tempo] active rep snapshot rollback failed:', restoreError instanceof Error ? restoreError.message : restoreError);
            }
            try {
              if (activityId) await restoreLiveActivityPushAfterFailedAccountChange(activityId, accountChangeRollback);
            } catch (restoreError) {
              console.warn('[tempo] Live Activity row rollback failed:', restoreError instanceof Error ? restoreError.message : restoreError);
            }
            bumpGeneration();
            throw error;
          }
          clearError = error;
        }
      } else {
        if (commit?.() === false) throw new Error('Account adoption was superseded.');
        bumpGeneration();
      }
      if (activityId) {
        consumePendingLiveActivityAction(activityId);
        void endRepLiveActivity(activityId);
      }
      if (clearSnapshot) endOrphanedLiveActivities(null);
      if (clearSnapshot && persisted?.idleNudgeId) {
        void cancelIdleWrapUpNudge(persisted.idleNudgeId);
      }
      if (clearSnapshot) {
        // The cleared rep record may have been the only in-app reference to its
        // nudge. Sweep only records that no current or in-flight coordinator
        // still owns; the explicit cancel above and the unmounting coordinator
        // handle the live request.
        const ownedIds = [persisted?.idleNudgeId, timerResumeState?.idleNudgeId, staleRecovery?.idleNudgeId]
          .filter((id): id is string => typeof id === 'string' && id.length > 0);
        void sweepPendingIdleNudgeCancels(Date.now(), cancelIdleWrapUpNudge, ownedIds)
          .catch(() => console.warn('[tempo] idle nudge cancellation sweep failed'));
      }
      activeRepOwnerRef.current = undefined;
      setActiveSession(null);
      setTimerResumeState(undefined);
      setStaleRecovery(null);
      pendingSessionFromTomorrowsTaskRef.current = false;
      setPendingSession(null);
      setPlanDraft(null);
      setPlanRepDraft(null);
      if (currentScreen === 'timer' || currentScreen === 'rate' || currentScreen === 'unfinishedRep' || currentScreen === 'planRep') setScreen('dashboard');
      if (clearError) throw clearError;
    } finally {
      if (!boundaryAlreadyInProgress && activeRepBoundaryInProgressRef.current) {
        setActiveRepBoundaryInProgress(false);
      }
      activeRepBoundaryPreflightRef.current = false;
      processPendingAuthCallbacksRef.current();
    }
  }, [observeAuthenticatedOwner, setActiveRepBoundaryInProgress, showActiveRepWriteFailure, writeActiveRep, writeActiveRepForCurrentOwner]);

  // Shown when a start is tapped before the unfinished-rep check settles.
  const notifyActiveRepRecoveryPending = () => {
    if (activeRepRecoveryStateRef.current === 'failed') {
      Alert.alert(
        'Could not check for an unfinished rep',
        'Starting a rep is paused until the check succeeds.',
        [{ text: 'Retry', onPress: () => setResumeRetryVersion(version => version + 1) }],
      );
      return;
    }
    Alert.alert('Checking for an unfinished rep', 'Try again in a moment.', [{ text: 'OK' }]);
  };
  // Resumes a rep/reset that survived a cold relaunch (TEM-251), or -- if
  // there's nothing to resume -- sweeps any Live Activity ActivityKit is
  // still running with no matching persisted session, so an orphan left by a
  // killed app (or a cleared AsyncStorage) can never linger indefinitely.
  // Runs once, after userState has loaded; guarded by a ref rather than an
  // empty dep array so it can still await loadActiveRep() without an
  // exhaustive-deps fight over `loading`.
  useEffect(() => {
    if (loading || resumeAttemptedRef.current) return;
    resumeAttemptedRef.current = true;
    const resumeAttemptSequence = ++resumeAttemptSequenceRef.current;
    activeRepRecoveryStateRef.current = 'checking';
    const deferResumeForAuthChange = () => {
      if (resumeAttemptSequenceRef.current !== resumeAttemptSequence) return;
      resumeAttemptedRef.current = false;
      resumeDeferredForOwnershipRef.current = true;
      if (resumeFailureRetryCountRef.current === 0) {
        resumeFailureRetryCountRef.current = 1;
        setResumeRetryVersion(version => version + 1);
      } else {
        activeRepRecoveryStateRef.current = 'failed';
      }
    };
    const authOwnerPromise = isSupabaseConfigured
      ? supabase.auth.getSession().then(({ data, error }) => {
        if (error) throw error;
        const user = data.session?.user;
        return user && !user.is_anonymous ? user.id : null;
      })
      : Promise.resolve(null);
    const resumeAttemptGeneration = activeRepGenerationRef.current;
    const resumeAttemptOwner = ownerIdRef.current;
    Promise.all([readActiveRepStatus(), authOwnerPromise]).then(async ([repStatus, authenticatedOwner]) => {
      if (resumeAttemptSequenceRef.current !== resumeAttemptSequence) return;
      let liveOwnerId: string | null;
      try {
        liveOwnerId = await getSyncUserId();
      } catch (error) {
        console.warn('[tempo] active rep recovery could not verify the current account:', error instanceof Error ? error.message : error);
        deferResumeForAuthChange();
        return;
      }
      if (resumeAttemptSequenceRef.current !== resumeAttemptSequence) return;
      observeAuthenticatedOwner(liveOwnerId);
      if (!isAccountBoundarySessionCurrent(authenticatedOwner, authenticatedOwnerIdRef.current, liveOwnerId)) {
        deferResumeForAuthChange();
        return;
      }
      if (repStatus.kind === 'unreadable') {
        // A superseded attempt must not leave the latch set: retry for the settled owner.
        if (activeRepGenerationRef.current !== resumeAttemptGeneration || ownerIdRef.current !== resumeAttemptOwner) {
          deferResumeForAuthChange();
          return;
        }
        const currentStatus = await readActiveRepStatus();
        if (resumeAttemptSequenceRef.current !== resumeAttemptSequence) return;
        if (currentStatus.kind !== 'unreadable' || activeRepGenerationRef.current !== resumeAttemptGeneration || ownerIdRef.current !== resumeAttemptOwner) {
          deferResumeForAuthChange();
          return;
        }
        resumeDeferredForOwnershipRef.current = false;
        resumeFailureRetryCountRef.current = 0;
        activeRepRecoveryStateRef.current = 'settled';
        if (!unreadableRepNoticeShownRef.current) {
          unreadableRepNoticeShownRef.current = true;
          Alert.alert('Unfinished rep could not be read', 'Tempo could not restore an unfinished rep saved on this phone.', [{ text: 'OK' }]);
        }
        return;
      }
      // A superseded attempt must not apply its result; retry for the settled owner and generation.
      if (activeRepGenerationRef.current !== resumeAttemptGeneration || ownerIdRef.current !== resumeAttemptOwner) {
        deferResumeForAuthChange();
        return;
      }
      const persisted = repStatus.kind === 'readable' ? repStatus.rep : null;
      if (persisted && authenticatedOwner && authenticatedOwner !== ownerIdRef.current) {
        deferResumeForAuthChange();
        return;
      }
      resumeDeferredForOwnershipRef.current = false;
      if (!persisted) {
        resumeFailureRetryCountRef.current = 0;
        activeRepRecoveryStateRef.current = 'settled';
        // No rep can own an idle nudge now, so every unexpired record is
        // abandoned and safe to retry before the next rep can schedule one.
        await sweepPendingIdleNudgeCancels(Date.now(), cancelIdleWrapUpNudge)
          .catch(() => console.warn('[tempo] idle nudge cancellation sweep failed'));
        endOrphanedLiveActivities(null);
        return;
      }
      if (!isActiveRepOwnedByCurrentUser(persisted.ownerId, ownerIdRef.current, authenticatedOwner)) {
        activeRepRecoveryStateRef.current = 'settled';
        await clearActiveRepForAccountBoundary(authenticatedOwner);
        if (resumeAttemptSequenceRef.current === resumeAttemptSequence) resumeFailureRetryCountRef.current = 0;
        return;
      }
      activeRepOwnerRef.current = persisted.ownerId;
      // An orphaned nudge has no rep record behind it. Keep the rep we are
      // about to resume: its own coordinator cancels or replaces this request,
      // and sweeping it here would disarm a rep the user is still running.
      await sweepPendingIdleNudgeCancels(Date.now(), cancelIdleWrapUpNudge, persisted.idleNudgeId ? [persisted.idleNudgeId] : [])
        .catch(() => console.warn('[tempo] idle nudge cancellation sweep failed'));
      const persistedId = persisted.sessionConfig.id;
      if (persistedId && userStateRef.current.sessions.some(session => session.id === persistedId)) {
        await writeActiveRep(null);
        if (resumeAttemptSequenceRef.current !== resumeAttemptSequence) return;
        if (activeRepGenerationRef.current !== resumeAttemptGeneration || ownerIdRef.current !== resumeAttemptOwner) {
          deferResumeForAuthChange();
          return;
        }
        resumeFailureRetryCountRef.current = 0;
        activeRepRecoveryStateRef.current = 'settled';
        return;
      }
      resumeFailureRetryCountRef.current = 0;
      if (persisted.screen === 'rate') {
        // A completed-but-unrated rep (TEM-251 gap): the user finished/left
        // early and reached Rate Session, but the app was killed before they
        // actually saved the rating. Unlike an in-progress timer, this never
        // goes stale -- the completed session is the only record of that rep,
        // so it's always worth surfacing rather than silently discarding.
        activeRepRecoveryStateRef.current = 'settled';
        setActiveSession(persisted.sessionConfig);
        setScreen('rate');
        return;
      }
      if (persisted.screen !== 'timer') {
        activeRepRecoveryStateRef.current = 'settled';
        void writeActiveRepWithNotice(null);
        endOrphanedLiveActivities(null);
        return;
      }
      const now = Date.now();
      const sessionStartTime = persisted.sessionConfig.startTime ?? persisted.savedAt;
      if (isSessionTooStaleToResume({ sessionStartTime, now })) {
        // Do not silently resume or discard an abandoned timer. Keep its
        // snapshot intact until the user explicitly reviews or discards it.
        // The old lock-screen surface is no longer actionable once this prompt
        // appears, so end it without clearing the durable recovery record.
        if (persisted.liveActivityId) {
          consumePendingLiveActivityAction(persisted.liveActivityId);
          void endRepLiveActivity(persisted.liveActivityId);
        } else {
          endOrphanedLiveActivities(null);
        }
        activeRepRecoveryStateRef.current = 'settled';
        setStaleRecovery(persisted);
        setScreen('unfinishedRep');
        return;
      }
      // A lock-screen action (Pause / Resume / "I want to escape") tapped while
      // the app process was fully terminated is recorded natively but never
      // seen by JS until now -- consume it here, before the prior Live Activity
      // is ended below, so the user's last instruction isn't silently dropped.
      const pendingAction = persisted.liveActivityId
        ? consumePendingLiveActivityAction(persisted.liveActivityId)
        : null;
      // F-001: a native action carries its OWN wall-clock time, which can be
      // well before this relaunch. Using `now` as the elapsed cutoff instead
      // would either credit focus time past a native Pause/urge tap, or (for
      // a native Resume) lose every second between the tap and relaunch
      // since nothing else remembers it happened.
      const { resumedRepState, resumedElapsedSeconds, resumedRunStartMs, resumedPauseStart, completedPause } =
        resolveResumedTimerState({
          repState: persisted.repState,
          accumulatedMs: persisted.accumulatedMs,
          runStartMs: persisted.runStartMs,
          pauseStart: persisted.pauseStart,
          pendingAction,
          now,
        });
      setActiveSession({
        ...persisted.sessionConfig,
        durationSeconds: resumedElapsedSeconds,
        pauses: completedPause ? [...persisted.pauses, completedPause] : persisted.pauses,
        // A mid-rep target edit (+/-1 min) only ever lived in TimerScreen's own
        // `targetMinutes` state, reported here via the progress snapshot --
        // sessionConfig.targetDurationMinutes still holds the ORIGINAL target
        // from session start, so without this a resumed rep would silently
        // revert any target adjustment made before the kill.
        targetDurationMinutes: persisted.targetMinutes,
      });
      setTimerResumeState({
        repState: resumedRepState,
        accumulatedMs: resumedElapsedSeconds * 1000,
        runStartMs: resumedRunStartMs,
        pauseStart: resumedPauseStart,
        parkedThoughts: persisted.parkedThoughts,
        priorLiveActivityId: persisted.liveActivityId,
        idleNudgeId: persisted.idleNudgeId,
        leaveMirrorShown: persisted.leaveMirrorShown,
        leaveStart: persisted.leaveStart,
        selectedCategory: persisted.selectedCategory,
      });
      activeRepRecoveryStateRef.current = 'settled';
      setScreen('timer');
    }).catch(err => {
      if (resumeAttemptSequenceRef.current !== resumeAttemptSequence) return;
      // AsyncStorage.getItem rejecting here is rare but seen on some Android
      // devices -- without this, it's an unhandled rejection that silently
      // drops resume-in-progress-rep logic for this launch (no crash, no
      // stuck screen, just a quietly lost in-flight rep).
      console.error('[AppRoot] active rep recovery failed, skipping resume:', err);
      activeRepRecoveryStateRef.current = 'failed';
      resumeAttemptedRef.current = false;
      resumeDeferredForOwnershipRef.current = true;
      if (resumeFailureRetryCountRef.current === 0) {
        resumeFailureRetryCountRef.current = 1;
        setResumeRetryVersion(version => version + 1);
      }
    });
  }, [accountVerified, clearActiveRepForAccountBoundary, loading, observeAuthenticatedOwner, resumeRetryVersion, writeActiveRep, writeActiveRepWithNotice]);

  const handleTimerProgressChange = useCallback((snapshot: TimerProgressSnapshot, generation: number) => {
    if (activeRepBoundaryInProgressRef.current || generation !== activeRepGenerationRef.current) return;
    const snapshotOwner = activeRepOwnerRef.current === undefined
      ? ownerIdRef.current
      : activeRepOwnerRef.current;
    activeRepOwnerRef.current = snapshotOwner;
    // Mirrors the snapshot into AppRoot's OWN live React state, not just
    // AsyncStorage -- without this, activeSession/timerResumeState were only
    // ever populated once, at rep start or at a COLD relaunch. Navigating
    // away from 'timer' and back within the SAME app session (e.g. an
    // interrupting password-reset deep link) unmounts and remounts
    // TimerView, which re-seeds from that stale start-of-rep data and
    // silently resets to 0:00 with the pause/urge history gone. The
    // derivation itself lives in deriveWarmResumeStateFromProgress
    // (activeRepPersistence.ts) so it's directly unit-testable without
    // mounting AppRoot or TimerScreen.
    const { activeSessionPatch, timerResumeState: liveResumeState } =
      deriveWarmResumeStateFromProgress(snapshot);
    setActiveSession(prev => (prev ? { ...prev, ...activeSessionPatch } : prev));
    setTimerResumeState(liveResumeState);
    void writeActiveRepWithNotice({
      version: 1,
      ownerId: snapshotOwner,
      screen: 'timer',
      sessionConfig: activeSession ?? {},
      repState: snapshot.repState,
      accumulatedMs: snapshot.accumulatedMs,
      runStartMs: snapshot.runStartMs,
      pauses: snapshot.pauses,
      pauseStart: snapshot.pauseStart,
      parkedThoughts: snapshot.parkedThoughts,
      targetMinutes: snapshot.targetMinutes,
      liveActivityId: snapshot.liveActivityId,
      idleNudgeId: snapshot.idleNudgeId,
      leaveMirrorShown: snapshot.leaveMirrorShown,
      leaveStart: snapshot.leaveStart,
      selectedCategory: snapshot.selectedCategory,
      savedAt: Date.now(),
    });
  }, [activeSession, writeActiveRepWithNotice]);

  useEffect(() => {
    let cancelled = false;
    hydrateUserStateForApp(loadUserState, persistenceBarrierRef.current).then(async result => {
      if (cancelled) return;
      if (result.status === 'unreadable') {
        console.error('[AppRoot] saved local state is unreadable; preserving it for recovery:', result.error.message);
        setUnreadableUserStateError(result.error);
        return;
      }
      cacheEpochRef.current += 1;
      ownerIdRef.current = result.loaded?.ownerId ?? null;
      const hydratedState = toAppState(result.loaded);
      // CI screenshot premium pass (Release build, seed flag baked in): the
      // logo-tap dev menu can't be driven reliably by Maestro (600ms tap
      // window vs Maestro's ~1-3s tap cadence), so when the seed flag is on
      // without __DEV__, apply the seeded analytics state and premium
      // override once at startup. Inert in shipped builds (flag never set).
      if (SCREENSHOT_SEED_ENABLED && !(typeof __DEV__ !== 'undefined' && __DEV__)) {
        setDevPremium(true);
        const seedBase = { ...hydratedState, onboardingComplete: true };
        setUserStateAndRef(syncChallengeProgress(
          (SCREENSHOT_SEED_HEAVY ? buildHeavyDevAnalyticsState(seedBase) : buildDevAnalyticsState(seedBase)),
        ).state);
      } else {
        setUserStateAndRef(hydratedState);
      }
      // A sign-out that died between its reset marker and its rep clear leaves
      // the old rep on disk. The reset load just completed; finish the rep
      // cleanup before the resume effect can run, so an old account's rep
      // cannot come back under the fresh signed-out state.
      if (result.loaded?.completedReset) {
        await saveActiveRepToStorage(null).catch(error => {
          console.warn('[tempo] completed sign-out rep cleanup failed:', error instanceof Error ? error.message : error);
        });
        if (cancelled) return;
      }
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [setUserStateAndRef]);

  useEffect(() => {
    if (!loading) {
      persistUserState(ownerIdRef.current).catch(err => {
        console.warn('[tempo] local state save failed; retry pending:', err?.message ?? err);
        if (persistenceBarrierRef.current.hasTerminalError()) showActiveRepWriteFailure(err);
        else schedulePersistenceRetry();
      });
    }
  }, [loading, persistUserState, schedulePersistenceRetry, showActiveRepWriteFailure, userState]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && resumeDeferredForOwnershipRef.current && !resumeAttemptedRef.current) {
        resumeFailureRetryCountRef.current = 0;
        setResumeRetryVersion(version => version + 1);
      }
      if (state !== 'active' || !persistenceBarrierRef.current.hasPending()) return;
      persistenceBarrierRef.current.retry().catch(err => {
        console.warn('[tempo] local state retry failed:', err?.message ?? err);
        schedulePersistenceRetry();
      });
    });
    return () => subscription.remove();
  }, [schedulePersistenceRetry]);

  const recordReminderCancellationOutcome = useCallback(async (cancelled: boolean) => {
    try {
      await setPendingReminderCancellation(!cancelled);
    } catch {
      console.warn('[tempo] failed to persist reminder-cancellation retry marker');
    }
  }, []);

  const applyReminderReconciliation = useCallback((preferences: UserPreferences | undefined, sessions: SessionData[], getCurrent?: () => { preferences?: UserPreferences; sessions: SessionData[]; plannedReps?: PlannedRep[] } | null, plannedReps?: PlannedRep[]) => {
    const getRange = (prefs: UserPreferences | undefined, currentSessions: SessionData[]) => prefs?.notificationsEnabled === true ? capStaminaForPlan(getStaminaTracking(currentSessions), isPremiumUser(prefs, hasPremiumEntitlement)).currentDurationTarget : undefined;
    // Callers that don't pass plans still need the current one-off family:
    // `typeof` guards the sliced-callback test harnesses that omit this ref.
    const currentPlannedReps = plannedReps
      ?? (typeof userStateRef !== 'undefined' ? userStateRef.current.plannedReps : undefined)
      ?? [];
    const plansFor = (currentSessions: SessionData[], currentPlannedReps: PlannedRep[] | undefined): ReminderPlans => ({
      plannedReps: currentPlannedReps ?? [],
      sessions: currentSessions,
    });
    const trainedRange = getRange(preferences, sessions);
    const plans = plansFor(sessions, currentPlannedReps);
    const reconciliation = getCurrent ? reconcileReminders(preferences, trainedRange, plans, () => {
      const current = getCurrent();
      return current ? {
        preferences: current.preferences,
        trainedRange: getRange(current.preferences, current.sessions),
        plans: plansFor(current.sessions, current.plannedReps),
      } : null;
    }) : reconcileReminders(preferences, trainedRange, plans);
    return reconciliation.then(async cancelled => {
      if (cancelled !== null) await recordReminderCancellationOutcome(cancelled);
      return cancelled;
    });
  }, [recordReminderCancellationOutcome, hasPremiumEntitlement]);

  // Captures the cache owner when a reminder reconciliation starts and returns
  // a getter that re-reads the live identity/boundary flags. A queued or
  // delayed reconciliation therefore cannot schedule or cancel against a newer
  // owner's reminders (TEM-327).
  const createCurrentReminderStateGetter = useCallback(() => {
    const snapshot = (): ReminderOwnerSnapshot => ({
      ownerId: ownerIdRef.current,
      identityResolved: authIdentityResolvedRef.current,
      accountBoundaryInProgress: isAccountBoundaryInProgress(),
    });
    const captured = { ownerId: ownerIdRef.current };
    return () => isReminderOwnerCurrent(captured, snapshot()) ? userStateRef.current : null;
  }, [isAccountBoundaryInProgress]);

  const applyReminderReconciliationWithGetter = useCallback((preferences: UserPreferences | undefined, sessions: SessionData[], getCurrentState: () => UserState | null) => {
    return applyReminderReconciliation(preferences, sessions, () => {
      const current = getCurrentState();
      return current ? { preferences: current.preferences, sessions: current.sessions, plannedReps: current.plannedReps } : null;
    });
  }, [applyReminderReconciliation]);

  // Owner-fenced variant used by paths that outlive their React callback:
  // remote opt-outs and cloud account adoption. The live state is re-read
  // after cancellation too, so a preference that changed during the native
  // call is never overwritten by the captured snapshot.
  const applyCurrentOwnerReminderReconciliation = useCallback((preferences: UserPreferences | undefined, sessions: SessionData[]) => {
    return applyReminderReconciliationWithGetter(preferences, sessions, createCurrentReminderStateGetter());
  }, [applyReminderReconciliationWithGetter, createCurrentReminderStateGetter]);

  // A remote opt-out is cancellation-only, so it must not be skipped just
  // because an account boundary or auth lookup is in flight. Only the cache
  // owner is fenced: if a newer account adopted first, its own reconciliation
  // owns cleanup. The getter also refuses once the preference is no longer
  // false, so a re-enable during the native call is handled by its own path
  // and this cancellation-only one never schedules.
  const applyOwnerFencedReminderCancellation = useCallback((preferences: UserPreferences | undefined, sessions: SessionData[]) => {
    const owner = ownerIdRef.current;
    return applyReminderReconciliationWithGetter(preferences, sessions, () => {
      if (owner !== ownerIdRef.current) return null;
      const current = userStateRef.current;
      return current.preferences?.notificationsEnabled === false ? current : null;
    });
  }, [applyReminderReconciliationWithGetter]);

  // Cancels any reminders scheduled for the account/state being replaced, then
  // reschedules fresh ones for `next` if it wants them enabled. Used whenever
  // local state is REPLACED (not merged) with a different account's, a
  // signed-out/deleted state, or a fresh-install state, so a switched-away or
  // deleted account's OS reminders (which can embed that account's scheduled-rep
  // label/category in the notification text) can never keep firing (F-011).
  // The owner guard keeps a queued cleanup from stomping a newer owner that
  // signs in before it runs (TEM-327).
  const reconcileNotificationsAfterAccountReplace = useCallback((next: UserState) => {
    bumpReminderGeneration();
    applyCurrentOwnerReminderReconciliation(next.preferences, next.sessions)
      .catch(() => console.warn('[tempo] notification reconciliation after account change failed'));
  }, [applyCurrentOwnerReminderReconciliation]);

  const handleDifferentAccountAdopted = useCallback((next: UserState) => {
    adoptAchievementUnlockTrackingForNewOwner();
    reconcileNotificationsAfterAccountReplace(next);
  }, [adoptAchievementUnlockTrackingForNewOwner, reconcileNotificationsAfterAccountReplace]);

  // Reconciles Tempo's notification state against reality on mount and
  // whenever the app returns to foreground:
  //  - F-014: OS permission can be revoked in system Settings while Tempo is
  //    backgrounded. `notificationsEnabled` is the user's saved INTENT and
  //    must never be overwritten just because current OS capability changed
  //    -- only the separate, non-persisted `notificationsPermissionBlocked`
  //    runtime flag is updated, so Settings can truthfully explain blocked
  //    delivery without silently discarding what the user actually asked for.
  //  - F-145: a prior cancellation failure may be recorded in device-local
  //    storage (not synced state); this retries it via
  //    applyReminderReconciliation, which only reschedules once cancellation
  //    is confirmed to have actually succeeded.
  useEffect(() => {
    const reconcileNotifications = async () => {
      if (Platform.OS === 'web') return;
      const foregroundGeneration = ++reminderForegroundGenerationRef.current;
      const prefs = userStateRef.current.preferences;
      const enabled = prefs?.notificationsEnabled === true;
      const preferenceGeneration = notificationPreferenceGenerationRef.current;
      const owner = ownerIdRef.current;
      const authOwner = authenticatedOwnerIdRef.current;
      const authVersion = authSessionVersionRef.current;
      const accountGeneration = revenueCatAccountGenerationRef.current;
      const permissionGranted = enabled ? await checkNotificationPermissionGranted().catch(() => false) : false;
      if (foregroundGeneration === reminderForegroundGenerationRef.current
        && preferenceGeneration === notificationPreferenceGenerationRef.current
        && enabled === (userStateRef.current.preferences?.notificationsEnabled === true)) {
        if (enabled) setNotificationsPermissionBlocked(isNotificationDeliveryBlocked(true, permissionGranted));
        else setNotificationsPermissionBlocked(false);
      }
      // Waits for saved state to load successfully; a failed load falls back to empty state (see retryPendingReminderCancellation).
      const getCurrent = () => authIdentityResolvedRef.current
        && !isAccountBoundaryInProgress()
        && foregroundGeneration === reminderForegroundGenerationRef.current
        && preferenceGeneration === notificationPreferenceGenerationRef.current
        && owner === ownerIdRef.current
        && authOwner === authenticatedOwnerIdRef.current
        && authVersion === authSessionVersionRef.current
        && accountGeneration === revenueCatAccountGenerationRef.current
        && persistenceBarrierRef.current.hasLoadSucceeded()
        ? userStateRef.current : null;
      const getSchedulingCurrent = () => {
        const current = getCurrent();
        if (!current) return null;
        if (current.preferences?.notificationsEnabled !== true) return current;
        if (!permissionGranted || !canScheduleRemindersForCurrentOwner(ownerIdRef.current, authenticatedOwnerIdRef.current, authIdentityResolvedRef.current)) return null;
        return current;
      };
      const getCancellationCurrent = () => {
        const current = getCurrent();
        return current ? { ...current, preferences: { ...current.preferences, notificationsEnabled: false } } : null;
      };
      await sweepPendingRecurringReminderCancels().catch(() => console.warn('[tempo] recurring reminder cancellation sweep failed'));
      if (enabled && permissionGranted) {
        applyReminderReconciliation(prefs, userStateRef.current.sessions, getSchedulingCurrent)
          .catch(err => console.warn('[tempo] reminder reconciliation failed:', err?.message ?? err));
      } else {
        const canRetry = authIdentityResolvedRef.current && !isAccountBoundaryInProgress();
        retryPendingReminderCancellation({
          stateLoaded: !loading && persistenceBarrierRef.current.hasLoadSucceeded() && canRetry,
          preferences: prefs,
          sessions: userStateRef.current.sessions,
          readPending: async () => await getPendingReminderCancellation() || hasPendingReminderCancellationInMemory(),
          reconcile: applyReminderReconciliation,
          getCurrent: enabled && !permissionGranted ? getCancellationCurrent : getSchedulingCurrent,
        }).catch(err => console.warn('[tempo] reminder reconciliation retry failed:', err?.message ?? err));
      }
      retryPendingTrialReminderCancellation({
        readPending: getPendingTrialReminderCancellation,
        cancel: cancelTrialReminder,
        record: setPendingTrialReminderCancellation,
      }).then(() => {
        if (authIdentityResolvedRef.current && !isAccountBoundaryInProgress()) {
          const ownerId = authenticatedOwnerIdRef.current;
          if (ownerId) {
            void refreshRevenueCatEntitlement(ownerId, revenueCatAccountGenerationRef.current)
              .catch(() => console.warn('[tempo] trial reminder refresh after cancellation retry failed'));
          }
        }
      }).catch(() => console.warn('[tempo] trial reminder cancellation retry failed'));
    };
    void reconcileNotifications().catch(() => console.warn('[tempo] reminder cancellation sweep failed'));
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void reconcileNotifications().catch(() => console.warn('[tempo] reminder cancellation sweep failed'));
    });
    return () => subscription.remove();
  }, [applyReminderReconciliation, isAccountBoundaryInProgress, loading, refreshRevenueCatEntitlement, identityResolutionVersion, activeRepGenerationVersion,
    // Reminder-copy inputs: a changed pref must re-run the owner-fenced pass,
    // not wait for the next foreground.
    userState.plannedReps,
    userState.sessions,
    userState.preferences?.notificationsEnabled,
    userState.preferences?.scheduledReps,
    userState.preferences?.trainingDays,
    userState.preferences?.trainingTime,
    userState.preferences?.morningReminderEnabled,
  ]);

  useEffect(() => () => {
    if (persistenceRetryTimerRef.current) clearTimeout(persistenceRetryTimerRef.current);
  }, []);

  // Called by useCloudSync once reconciliation has proven the local cache
  // belongs to the signed-in user (initial pull or a later foreground retry).
  // Until that happens the Profile surface stays in a neutral, unverified state
  // rather than labelling whatever is on screen with an account email.
  const handleOwnershipVerified = useCallback(async (userId: string) => {
    if (isAccountBoundaryInProgress()) return;
    const authSessionVersion = authSessionVersionRef.current;
    const { data, error } = await supabase.auth.getUser();
    if (error || !isPermanentAuthUser(data.user) || ownerIdRef.current !== userId || !isAuthOwnerLookupCurrent(
      userId,
      data.user.id,
      authSessionVersion,
      authSessionVersionRef.current,
      isAccountBoundaryInProgress(),
    )) return;
    const email = emailIfPermanent(data.user);
    setAccountEmail(email);
    setAccountVerified(true);
    void refreshAnalyticsIdentity(userId);
    if (resumeDeferredForOwnershipRef.current) {
      resumeDeferredForOwnershipRef.current = false;
      resumeAttemptedRef.current = false;
      resumeFailureRetryCountRef.current = 0;
    }
  }, [isAccountBoundaryInProgress, refreshAnalyticsIdentity]);

  const cloudSyncAuthorizationRef = useRef(createCloudSyncAuthorization());
  const invalidateCloudAuthorization = useCallback(() => {
    cloudSyncAuthorizationRef.current.invalidate();
    invalidateCloudSyncAuthorization();
  }, []);

  const commitCloudOwnerChange = useCallback(async (userId: string, commit: () => boolean, nextState: UserState) => {
    const previousOwner = ownerIdRef.current;
    // Adopting another owner before in-flight plan repairs settle would let
    // one land against the incoming account's cache.
    await awaitPendingPlanSaves(pendingPlanSavesRef.current);
    if (ownerIdRef.current !== previousOwner) return;
    let incomingPrimaryAttempted = false;
    const barrier = persistenceBarrierRef.current;
    if (barrier.hasRetainedFailure() || !await barrier.runExact(async () => {})) {
      throw new Error('Previous account changes are not persisted.');
    }
    if (ownerIdRef.current !== previousOwner) return;
    const persistInitialAdoption = async () => {
      if (barrier.hasRetainedFailure()) throw new Error('Previous account changes are not persisted.');
      const archiveInitial = async () => {
        if (ownerIdRef.current !== previousOwner) throw new Error('Cache owner changed during adoption.');
        await archiveUserStateSnapshot(userStateRef.current, previousOwner);
      };
      let prepared: boolean;
      try {
        prepared = await barrier.runExact(archiveInitial);
      } catch (error) {
        barrier.discard(archiveInitial);
        throw error;
      }
      if (!prepared) throw new Error('Account cache was not durably saved.');
    };
    await persistInitialAdoption();
    const prepareCommit = async () => {
      if (barrier.hasRetainedFailure()) throw new Error('Previous account changes are not persisted.');
      const persistFinalAdoption = () => persistAdoptionUntilStable(ownerIdRef, userStateRef, previousOwner, async () => {
        incomingPrimaryAttempted = true;
        await saveUserState(nextState, userId);
      });
      let prepared: boolean;
      try {
        prepared = await barrier.runExact(persistFinalAdoption);
      } catch (error) {
        barrier.discard(persistFinalAdoption);
        throw error;
      }
      if (!prepared) throw new Error('Previous account edits could not be archived.');
    };
    try {
      return await clearActiveRepForAccountBoundary(userId, false, undefined, () => {
        if (ownerIdRef.current !== previousOwner) return false;
        if (!commit() || ownerIdRef.current !== userId) return false;
        cancelTrialReminderAfterAccountChange(userId, false);
        return true;
      }, prepareCommit);
    } finally {
      // A failed owner/session check may leave the incoming primary on disk even
      // though the in-memory account never changed. Restore the outgoing owner.
      if (incomingPrimaryAttempted && ownerIdRef.current === previousOwner) {
        await saveUserState(userStateRef.current, previousOwner);
      }
    }
  }, [cancelTrialReminderAfterAccountChange, clearActiveRepForAccountBoundary]);

  // Remote opt-outs must invalidate reminder grants captured earlier. They must
  // also cancel OS reminders that are already scheduled: a synced opt-out on
  // this device is still a live preference change, not merely a generation
  // bump. Remote opt-ins stay additive and are left to the foreground
  // reconciliation -- cancelling them here would delete a reminder the user
  // just re-enabled on another device.
  const setUserStateFromRemote = useCallback((update: UserState | ((prev: UserState) => UserState)) => {
    const previous = userStateRef.current;
    const next = typeof update === 'function' ? update(previous) : update;
    const remoteOptOut = next.preferences?.notificationsEnabled === false
      && previous.preferences?.notificationsEnabled !== false;
    if (remoteOptOut) {
      notificationPreferenceGenerationRef.current += 1;
    }
    userStateRef.current = next;
    setUserStateRaw(next);
    if (remoteOptOut) {
      applyOwnerFencedReminderCancellation(next.preferences, next.sessions)
        .catch(() => console.warn('[tempo] reminder cancellation after remote opt-out failed'));
    }
  }, [applyOwnerFencedReminderCancellation]);

  // Background cloud sync (Supabase). Additive: AsyncStorage stays source of truth.
  useCloudSync(
    userState,
    setUserStateFromRemote,
    loading,
    ownerIdRef,
    cloudSyncAuthorizationRef.current,
    handleOwnershipVerified,
    setCloudSyncStatus,
    // useCloudSync's own initial-pull and foreground-reconcile effects each
    // have their own independent, already-verified `!sameOwner` adoption
    // path (TEM-243) -- separate from handleSignedIn's. Adopt (not reset),
    // same reasoning as handleSignedIn's own branch above, and reconcile the
    // replaced account's OS reminders (TEM-327).
    handleDifferentAccountAdopted,
    commitCloudOwnerChange,
  );

  // Track the signed-in identity so Profile can show account email vs. anon CTAs.
  // A new permanent-user session's email is set by handleSignedIn instead (only
  // once account reconciliation actually verifies) -- otherwise this listener
  // would show the new account's email immediately while userState.sessions
  // could still be showing a previous account's not-yet-reconciled data.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const authSessionVersion = authSessionVersionRef.current;
    // Only claim an account on startup once ownership of the *local* cache has
    // actually been reconciled against it. Showing the email straight from
    // getUser() let account B's address render beside account A's un-reconciled
    // reps whenever reconciliation was still pending or had failed offline.
    supabase.auth.getUser().then(({ data, error }) => {
      const initialOwnerId = getOwnerIdFromAuthLookup(data.user, error);
      const lookupStillCurrent = authSessionVersionRef.current === authSessionVersion;
      if (lookupStillCurrent && initialOwnerId !== undefined) observeAuthenticatedOwner(initialOwnerId);
      const user = error ? null : data.user;
      const email = emailIfPermanent(user);
      if (isPermanentAuthUser(user) && ownerIdRef.current === user.id && authenticatedOwnerIdRef.current === user.id) {
        setAccountEmail(email);
        setAccountVerified(true);
      } else if (lookupStillCurrent) {
        setAccountEmail(null);
        setAccountVerified(false);
      }
    }).catch(() => {
      if (authSessionVersionRef.current !== authSessionVersion) return;
      setAccountEmail(null);
      setAccountVerified(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      authSessionVersionRef.current += 1;
      const sessionUserId = session?.user.id ?? null;
      const authUser = session?.user;
      const authenticatedOwnerId = isPermanentAuthUser(authUser) ? authUser?.id ?? null : null;
      const previousAuthOwnerId = previousAuthOwnerIdRef.current;
      previousAuthOwnerIdRef.current = authenticatedOwnerId;
      if (shouldResetAnalyticsIdentity(event, previousAuthOwnerId, authenticatedOwnerId)
        && (sessionUserId !== null || !isAccountBoundaryInProgress())) {
        // Manual exits reset after success; a switch to any new session resets immediately.
        resetAnalyticsIdentity();
      }
      observeAuthenticatedOwner(authenticatedOwnerId);
      if (!authenticatedOwnerId) {
        invalidateCloudAuthorization();
        setCloudSyncStatus({ kind: 'idle' });
        setAccountEmail(null);
        setAccountVerified(false);
      } else if (ownerIdRef.current !== authenticatedOwnerId) {
        // A recovery/confirmation callback can replace a permanent session.
        // Revoke the old account's authorization before any hook can push
        // through the new JWT; the deep-link path will verify and reconcile it.
        invalidateCloudAuthorization();
        setCloudSyncStatus({ kind: 'syncing' });
        setAccountEmail(null);
        setAccountVerified(false);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [invalidateCloudAuthorization, isAccountBoundaryInProgress, observeAuthenticatedOwner]);

  useEffect(() => {
    if (isSupabaseConfigured) return;
    void refreshRevenueCatEntitlement(null, revenueCatAccountGenerationRef.current);
  }, [refreshRevenueCatEntitlement]);

  useEffect(() => {
    let disposed = false;
    let unsubscribe = () => {};
    void addRevenueCatCustomerInfoUpdateListener(info => {
      if (disposed) return;
      if (isPremiumTrialCancelled(info)) {
        void cancelTrialReminderRecorded({ cancel: cancelTrialReminder, record: setPendingTrialReminderCancellation })
          .catch(() => console.warn('[tempo] trial reminder cancellation failed'));
      }
      if (!authIdentityResolvedRef.current) return;
      void refreshRevenueCatEntitlement(authenticatedOwnerIdRef.current, revenueCatAccountGenerationRef.current);
    }).then(removeListener => {
      if (disposed) removeListener();
      else unsubscribe = removeListener;
    });
    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [refreshRevenueCatEntitlement]);

  // Guards against a double sign-in race: if a newer handleSignedIn call
  // starts before an older one's pull resolves, the older call's result is
  // stale (it decided sameOwner/ownerId against an account that may no
  // longer be the one signed in) and must be dropped, not applied.
  const signInTokenRef = useRef(0);
  // The last incoming primary cache write, keyed by the sign-in token that
  // wrote it. An older flow must not restore the prior owner over a newer
  // flow's incoming cache before that flow commits.
  const incomingPrimaryWriteRef = useRef<{ token: number } | null>(null);

  const rollbackIncompleteSignIn = useCallback(async (token: number, expectedUserId?: string, saveFailed = false): Promise<boolean> => {
    if (isAccountBoundaryInProgress() || signInTokenRef.current !== token) return false;
    if (expectedUserId) {
      const authorization = cloudSyncAuthorizationRef.current;
      const revision = authorization.captureRevision();
      let currentUserId: string | null = null;
      try {
        const { data } = await supabase.auth.getSession();
        currentUserId = data.session?.user.id ?? null;
      } catch {
        return false;
      }
      if (isAccountBoundaryInProgress() ||
        signInTokenRef.current !== token ||
        !authorization.isCurrentRevision(revision) ||
        currentUserId !== expectedUserId) return false;
    }
    if (isAccountBoundaryInProgress() || signInTokenRef.current !== token) return false;
    invalidateCloudAuthorization();
    const rollback = await authSignOut();
    if (signInTokenRef.current !== token) return false;
    setCloudSyncStatus({ kind: 'error' });
    Alert.alert(
      'Sign-in incomplete',
      saveFailed
        ? (rollback.ok
          ? 'Sign-in could not save your account data on this phone, so your local data was not replaced. Please try again.'
          : 'Sign-in could not save your account data, and Tempo could not finish signing out. Your local data was not replaced. Please try again.')
        : rollback.ok
          ? 'Your account data could not be verified. Your local reps are safe; check your connection and try signing in again.'
          : 'Your account data could not be verified, and Tempo could not finish signing out. Your local reps are safe; check your connection and try again.',
    );
    return true;
  }, [invalidateCloudAuthorization, isAccountBoundaryInProgress]);

  // After a successful sign-in: reconcile local cache with the cloud via the
  // shared TEM-243 decision (see fetchAccountReconciliation). Same account
  // (or local data never linked to any account) → merge local-wins and push
  // the union back. Different account → adopt the cloud copy verbatim and
  // skip the push, so we never blend or delete another account's real data.
  // Unverifiable (offline/signed-out) → revoke cloud authorization, roll back
  // the auth session, and keep the user on the auth screen with local data intact.
  const handleSignedIn = useCallback(async ({
    expectedUserId,
    navigateOnSuccess = true,
    authFlowToken,
  }: {
    expectedUserId?: string;
    navigateOnSuccess?: boolean;
    authFlowToken?: number;
  } = {}): Promise<boolean> => {
    const currentAuthFlowToken = authFlowToken ?? ++authFlowGenerationRef.current;
    if (authFlowGenerationRef.current !== currentAuthFlowToken) return false;
    if (isAccountBoundaryInProgress()) return false;
    const token = ++signInTokenRef.current;
    let signedInUserId = expectedUserId;
    if (!signedInUserId) {
      signedInUserId = await getSyncUserId().catch(error => {
        console.warn('[tempo] sign-in session identity check failed:', error instanceof Error ? error.message : error);
        return null;
      }) ?? undefined;
    }
    if (authFlowGenerationRef.current !== currentAuthFlowToken || isAccountBoundaryInProgress() || signInTokenRef.current !== token || !signedInUserId) return false;
    const previousOwner = ownerIdRef.current;
    setCloudSyncStatus({ kind: 'syncing' });
    let result;
    try {
      result = await fetchAccountReconciliation(ownerIdRef.current);
    } catch (error) {
      console.warn('[tempo] post-signin pull failed:', error instanceof Error ? error.message : error);
      if (isAccountBoundaryInProgress()) return false;
      await rollbackIncompleteSignIn(token, signedInUserId);
      return false;
    }
    if (isAccountBoundaryInProgress()) return false;
    if (signInTokenRef.current !== token) return false; // superseded by a newer sign-in
    if (!result.verified) {
      if (isAccountBoundaryInProgress()) return false;
      await rollbackIncompleteSignIn(token, signedInUserId);
      return false;
    }
    const { remote, userId, sameOwner } = result;
    if (userId !== signedInUserId) {
      if (cloudSyncAuthorizationRef.current.isVerifiedFor(userId)) invalidateCloudAuthorization();
      setCloudSyncStatus({ kind: 'idle' });
      return false;
    }
    // Only set accountEmail now that reconciliation has actually verified --
    // the auth-state listener deliberately skips this for a sign-in event, so
    // the UI never shows a new account's email while userState still holds a
    // previous, not-yet-reconciled account's data.
    const { data } = await supabase.auth.getUser();
    if (isAccountBoundaryInProgress()) return false;
    if (signInTokenRef.current !== token) return false; // superseded while awaiting getUser()
    if (!data.user || !isPermanentAuthUser(data.user) || data.user.id !== userId || (expectedUserId && data.user.id !== expectedUserId)) {
      if (isAccountBoundaryInProgress()) return false;
      invalidateCloudAuthorization();
      await rollbackIncompleteSignIn(token, signedInUserId);
      return false;
    }
    // The old owner's plan saves may enqueue a repair only after an earlier
    // write completes. Wait for those repairs before the adoption commit so a
    // queued repair can never land against the incoming account's cache.
    await awaitPendingPlanSaves(pendingPlanSavesRef.current);
    if (isAccountBoundaryInProgress() || signInTokenRef.current !== token || authFlowGenerationRef.current !== currentAuthFlowToken) return false;
    // A retained failed save must be retried and completed before adoption:
    // otherwise the sign-in is rolled back even though a retry would have
    // persisted the outgoing account's edit under its own owner.
    if (persistenceBarrierRef.current.hasPending()) {
      const flushOwner = ownerIdRef.current;
      const flushed = await persistenceBarrierRef.current
        .runExact(() => undefined, { rejectOnBlocked: true, discardOnFailure: true })
        .then(saved => saved, () => false);
      if (isAccountBoundaryInProgress() || signInTokenRef.current !== token || ownerIdRef.current !== flushOwner) return false;
      if (!flushed) {
        await rollbackIncompleteSignIn(token, signedInUserId, true);
        return false;
      }
    }
    const restorePriorOwnerCache = async () => {
      if (adopted || ownerIdRef.current !== previousOwner) return;
      // A newer sign-in already wrote its incoming cache. Let it commit; do
      // not put the prior owner back over it. A marker from an older flow is
      // stale and must not block this flow's restore.
      if (incomingPrimaryWriteRef.current && incomingPrimaryWriteRef.current.token > token) return;
      // The incoming cache may already be primary, or the refusal path may hold
      // newer prior-owner edits that never reached storage. Save the latest
      // in-memory prior state in either case so a failed sign-in cannot lose it.
      try {
        await saveUserState(userStateRef.current, previousOwner);
      } catch (error) {
        console.warn('[tempo] prior account cache restore failed:', error instanceof Error ? error.message : error);
        setUnreadableUserStateError(new UnreadableUserStateError('unsupported-format'));
      }
    };
    const reloadSavedState = async () => {
      await restorePriorOwnerCache();
      const result = await hydrateUserStateForApp(loadUserState, persistenceBarrierRef.current);
      if (result.status !== 'loaded') {
        setUnreadableUserStateError(result.error);
        console.warn('[tempo] could not reload saved account state:', result.error);
        return;
      }
      const restored = toAppState(result.loaded);
      ownerIdRef.current = result.loaded?.ownerId ?? null;
      userStateRef.current = restored;
      setUserStateRaw(restored);
    };
    // The cleanup callback runs only after its final live-owner checks, so
    // account adoption commits before queued auth callbacks can supersede it.
    // A different account's state fully replaces local state here -- without
    // this, the prior account's OS reminders would keep firing while this new,
    // unrelated account is now signed in (F-011).
    // Sign-out and deletion keep the trial reminder (Apple still bills the Apple ID); only a switch drops it.
    let savedState = remote;
    let savedSource = userStateRef.current;
    let saved = false;
    const save = async () => {
      saved = false;
      if (authFlowGenerationRef.current !== currentAuthFlowToken || signInTokenRef.current !== token || ownerIdRef.current !== previousOwner) return;
      const source = userStateRef.current;
      const next = sameOwner ? mergeState(source, remote) : remote;
      if (!sameOwner) await archiveUserStateSnapshot(source, previousOwner);
      else await saveUserState(next, userId);
      savedState = next;
      savedSource = source;
      saved = true;
    };
    const prepareSignInCommit = async () => {
      if (sameOwner) return;
      if (persistenceBarrierRef.current.hasRetainedFailure()) throw new Error('Previous account changes are not persisted.');
      const persistFinalAdoption = () => persistAdoptionUntilStable(ownerIdRef, userStateRef, previousOwner, async () => {
        await saveUserState(savedState, userId);
        incomingPrimaryWriteRef.current = { token };
      });
      let prepared: boolean;
      try {
        prepared = await persistenceBarrierRef.current.runExact(persistFinalAdoption);
      } catch (error) {
        persistenceBarrierRef.current.discard(persistFinalAdoption);
        throw error;
      }
      if (!prepared) throw new Error('Account cache was not durably saved.');
    };
    let adopted = false;
    const commitSignInAdoption = () => {
      if (authFlowGenerationRef.current !== currentAuthFlowToken || signInTokenRef.current !== token || ownerIdRef.current !== previousOwner || authenticatedOwnerIdRef.current !== userId) return false;
      if (sameOwner && userStateRef.current !== savedSource) return false;
      const next = savedState;
      adopted = true;
      cloudSyncAuthorizationRef.current.verify(userId);
      void refreshAnalyticsIdentity(userId);
      setAccountEmail(emailIfPermanent(data.user));
      setAccountVerified(true);
      if (!sameOwner) adoptAchievementUnlockTrackingForNewOwner();
      ownerIdRef.current = userId;
      setUserStateFromRemote(next);
      if (!sameOwner) {
        reconcileNotificationsAfterAccountReplace(next);
      }
      cancelTrialReminderAfterAccountChange(userId, sameOwner);
      if (sameOwner) {
        setCloudSyncStatus({ kind: 'syncing' });
        pushState(next, userId)
          .then(() => setCloudSyncStatus({ kind: 'synced' }))
          .catch(err => {
            console.warn('[tempo] post-signin push failed:', err?.message ?? err);
            setCloudSyncStatus({ kind: 'error' });
          });
      } else {
        setCloudSyncStatus({ kind: 'synced' });
      }
      if (navigateOnSuccess) navigate('profile', 'back');
      return true;
    };
    // A same-owner edit during cleanup invalidates the saved snapshot, not the edit.
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        if (authFlowGenerationRef.current !== currentAuthFlowToken || signInTokenRef.current !== token || isAccountBoundaryInProgress() || ownerIdRef.current !== previousOwner) {
          await reloadSavedState();
          return false;
        }
        try {
          if (persistenceBarrierRef.current.hasRetainedFailure()) throw new Error('A previous local save is pending.');
          if (!await persistenceBarrierRef.current.runExact(save) || !saved) throw new Error('Local state is not ready to save.');
        } catch (error) {
          persistenceBarrierRef.current.discard(save);
          if (persistenceBarrierRef.current.hasPending()) schedulePersistenceRetry();
          console.warn('[tempo] verified account cache save failed:', error instanceof Error ? error.message : error);
          await rollbackIncompleteSignIn(token, signedInUserId, true);
          return false;
        }
        if (authFlowGenerationRef.current !== currentAuthFlowToken || signInTokenRef.current !== token || isAccountBoundaryInProgress() || ownerIdRef.current !== previousOwner) {
          await reloadSavedState();
          return false;
        }
        try {
          await clearActiveRepForAccountBoundary(userId, false, undefined, commitSignInAdoption, prepareSignInCommit);
        } catch (error) {
          console.warn('[tempo] prior account active rep cleanup failed:', error instanceof Error ? error.message : error);
          if (!sameOwner) {
            // A failed cleanup for a different account leaves the active rep's
            // owner unproven. Refuse adoption, sign the incoming session back
            // out, and let the finally block restore the outgoing primary
            // cache. Writing the incoming cache before cleanup is not enough on
            // its own: the restore is what keeps the prior account's data
            // authoritative.
            const rolledBack = await rollbackIncompleteSignIn(token, signedInUserId, true);
            if (!rolledBack && signInTokenRef.current === token && authenticatedOwnerIdRef.current === userId) {
              // The incoming session is still live and no newer flow owns it.
              // Keep the failure visible instead of leaving B's session paired
              // with A's restored cache.
              setUnreadableUserStateError(new UnreadableUserStateError('unsupported-format'));
            }
            return false;
          }
          // Same owner: the active rep already belongs to this account, so a
          // cleanup failure cannot cross an ownership boundary. Re-prepare the
          // merged state and adopt it, then retry the cleanup once.
          if (authFlowGenerationRef.current !== currentAuthFlowToken || signInTokenRef.current !== token || isAccountBoundaryInProgress() || ownerIdRef.current !== previousOwner || authenticatedOwnerIdRef.current !== userId) {
            await reloadSavedState();
            return false;
          }
          try {
            let stable = false;
            for (let retry = 0; retry < 5; retry++) {
              await prepareSignInCommit();
              const preparedSource = userStateRef.current;
              const liveOwner = await getSyncUserId().catch(() => null);
              if (liveOwner !== userId || authFlowGenerationRef.current !== currentAuthFlowToken || signInTokenRef.current !== token || isAccountBoundaryInProgress() || ownerIdRef.current !== previousOwner || authenticatedOwnerIdRef.current !== userId) return false;
              if (preparedSource === userStateRef.current) {
                stable = true;
                break;
              }
            }
            if (!stable) throw new Error('Previous account kept changing during adoption.');
          } catch (saveError) {
            console.warn('[tempo] prior account archive failed:', saveError instanceof Error ? saveError.message : saveError);
            await rollbackIncompleteSignIn(token, signedInUserId, true);
            return false;
          }
          commitSignInAdoption();
          if (adopted) setTimeout(() => {
            if (signInTokenRef.current !== token || ownerIdRef.current !== userId || isAccountBoundaryInProgress()) return;
            void clearActiveRepForAccountBoundary(userId).catch(retryError => {
              console.warn('[tempo] prior account active rep cleanup retry failed:', retryError instanceof Error ? retryError.message : retryError);
            });
          }, 1000);
        }
        if (adopted) return true;
        if (!sameOwner || userStateRef.current === savedSource) {
          await reloadSavedState();
          return false;
        }
      }
      // Continuous edits must not cause an unbounded adoption loop or restore stale memory.
      setCloudSyncStatus({ kind: 'error' });
      return false;
    } finally {
      await restorePriorOwnerCache();
    }
  }, [adoptAchievementUnlockTrackingForNewOwner, cancelTrialReminderAfterAccountChange, clearActiveRepForAccountBoundary, invalidateCloudAuthorization, isAccountBoundaryInProgress, navigate, reconcileNotificationsAfterAccountReplace, refreshAnalyticsIdentity, rollbackIncompleteSignIn, schedulePersistenceRetry]);

  const handleStandardSignIn = useCallback(async () => {
    const reconciled = await handleSignedIn();
    if (!reconciled && isAccountBoundaryInProgress()) {
      // A sign-out boundary was active when this sign-in started. Reconcile
      // once it clears instead of leaving the new session paired with the old
      // local state.
      pendingAuthCallbacksRef.current.push(async () => { await handleSignedIn(); });
      processPendingAuthCallbacksRef.current();
    }
  }, [handleSignedIn, isAccountBoundaryInProgress]);
  reconcilePaywallSignInRef.current = userId => handleSignedIn({ expectedUserId: userId, navigateOnSuccess: false });

  const isCurrentAccountExitOwner = useCallback(async (expectedUserId: string | null): Promise<boolean> => {
    if (!expectedUserId || ownerIdRef.current !== expectedUserId) return false;
    const authorization = cloudSyncAuthorizationRef.current;
    const revision = authorization.captureRevision();
    try {
      const isCurrent = await isCurrentAuthorizedUser(authorization, revision, expectedUserId, getSyncUserId);
      return isCurrent && ownerIdRef.current === expectedUserId;
    } catch {
      return false;
    }
  }, []);

  const restoreActiveRepAfterFailedAccountExit = useCallback(async (
    persisted: PersistedActiveRep | null,
    activityId: string | null,
    deactivatedAt: string | null,
    restorePush: (id: string, at: string | null) => Promise<void>,
  ): Promise<boolean> => {
    let restoreFailed = false;
    if (persisted) {
      try {
        const restored = await restoreActiveRepSnapshotForCurrentOwner({
          snapshotOwner: persisted.ownerId,
          getCacheOwnerId: () => ownerIdRef.current,
          getObservedOwnerId: () => authenticatedOwnerIdRef.current,
          getLiveOwnerId: async () => {
            const liveOwnerId = await getSyncUserId();
            observeAuthenticatedOwner(liveOwnerId);
            return liveOwnerId;
          },
          restore: () => writeActiveRepForCurrentOwner(persisted),
        });
        if (!restored) restoreFailed = true;
      } catch {
        restoreFailed = true;
        console.warn('[tempo] active rep snapshot restore failed');
      }
    }
    try {
      if (activityId) await restorePush(activityId, deactivatedAt);
    } catch {
      restoreFailed = true;
      console.warn('[tempo] Live Activity row restore failed');
    }
    setActiveRepBoundaryInProgress(false);
    return restoreFailed;
  }, [observeAuthenticatedOwner, setActiveRepBoundaryInProgress, writeActiveRepForCurrentOwner]);

  const handleSignOut = useCallback(async () => {
    if (isAccountBoundaryInProgress()) return;
    if (persistenceBarrierRef.current.hasTerminalError()) {
      Alert.alert('Local data needs attention', 'Tempo cannot save changes. Keep the app open and contact support@focustempo.app.');
      return;
    }
    if (persistenceBarrierRef.current.hasPending()) {
      Alert.alert('Still saving', 'Keep Tempo open until your changes are saved, then try signing out again. If saving does not finish, contact support@focustempo.app.');
      return;
    }
    const initiatingUserId = ownerIdRef.current;
    signInTokenRef.current += 1;
    setActiveRepBoundaryInProgress(true);
    const isInitiatingAccountCurrent = () => isCurrentAccountExitOwner(initiatingUserId);
    // A sign-in can complete while this sign-out is cleaning up or waiting on the
    // auth fence. The newer session owns the device then: never roll the old
    // account's cleanup back over it or replace its state with the signed-out one.
    const getNewerLiveOwner = async (): Promise<string | null> => {
      const observedOwner = authenticatedOwnerIdRef.current;
      if (observedOwner && observedOwner !== initiatingUserId) return observedOwner;
      const liveOwner = await getSyncUserId().catch(() => null);
      return liveOwner && liveOwner !== initiatingUserId ? liveOwner : null;
    };
    let accountResetPrepared = false;
    const finishSupersededByNewerOwner = async (): Promise<void> => {
      if (accountResetPrepared) {
        try {
          await cancelLocalAccountReset();
        } catch (error) {
          console.warn('[tempo] superseded sign-out reset cancel failed:', error instanceof Error ? error.message : error);
          // A pending reset marker would replay the signed-out state over the
          // newer owner on the next launch. Keep the boundary locked until
          // support can clear it.
          Alert.alert('Local data needs attention', 'Tempo could not safely hand off to the newer account. Keep the app open and contact support@focustempo.app.');
          return;
        }
      }
      setActiveRepBoundaryInProgress(false);
    };
    const yieldToNewerOwner = async (): Promise<boolean> => {
      if (!await getNewerLiveOwner()) return false;
      await finishSupersededByNewerOwner();
      return true;
    };
    if (!initiatingUserId || !await isInitiatingAccountCurrent()) {
      if (await yieldToNewerOwner()) return;
      setActiveRepBoundaryInProgress(false);
      Alert.alert('Sign-out failed', 'The signed-in account could not be verified. Your session and rep were left unchanged.');
      return;
    }
    // TEM-316: set when the server was unreachable and the row's release was queued instead.
    let releaseQueued = false;
    const restorePush = async (id: string, at: string | null) => {
      // A failed sign-out keeps the account, so its row must stay active.
      if (releaseQueued) {
        try {
          await discardLiveActivityRelease(id);
        } catch {
          // An unconfirmed release is never sent while this account is signed in, so the restore still runs.
          console.warn('[tempo] failed to discard queued live activity release.');
        }
      }
      await restoreLiveActivityPushAfterFailedSignOut(id, at, initiatingUserId);
    };
    const { timerResumeState, staleRecovery } = activeRepCleanupContextRef.current;
    const freshState = createFreshSignedOutState();
    let persisted: PersistedActiveRep | null;
    try {
      persisted = selectActiveRepSnapshotForRollback(
        await loadActiveRep(),
        latestActiveRepWriteRef.current,
        initiatingUserId,
      );
    } catch (error) {
      setActiveRepBoundaryInProgress(false);
      Alert.alert('Sign-out failed', 'Tempo could not verify the active rep before signing out. Your session and rep were left unchanged.');
      return;
    }
    if (!await isInitiatingAccountCurrent()) {
      if (await yieldToNewerOwner()) return;
      setActiveRepBoundaryInProgress(false);
      Alert.alert('Sign-out failed', 'The signed-in account changed during cleanup. No account action was taken.');
      return;
    }
    const activityId = persisted?.liveActivityId ?? timerResumeState?.priorLiveActivityId ?? staleRecovery?.liveActivityId ?? null;
    let deactivatedAt: string | null = null;
    // Withdraws the prepared reset marker and restores the rep and push row; true when any step failed.
    const rollbackAccountExit = async (): Promise<boolean> => {
      let failed = false;
      try {
        await cancelLocalAccountReset();
      } catch {
        failed = true;
      }
      return await restoreActiveRepAfterFailedAccountExit(persisted, activityId, deactivatedAt, restorePush) || failed;
    };
    if (activityId) {
      try {
        deactivatedAt = await deactivateLiveActivityPushBeforeSignOut(activityId, initiatingUserId);
      } catch (error) {
        // Offline (TEM-316): sign out on this device and turn the row off after reconnect.
        // A server error, or a row with no release key, still refuses.
        try {
          if (!(error instanceof LiveActivityPushOfflineError) || !await hasLiveActivityReleaseKey(activityId)) throw error;
          await queueLiveActivityRelease(activityId);
          releaseQueued = true;
        } catch {
          setActiveRepBoundaryInProgress(false);
          Alert.alert('Sign-out failed', 'Tempo could not safely deactivate this device’s Live Activity. Your session and rep were left unchanged.');
          return;
        }
      }
    }
    if (!await isInitiatingAccountCurrent()) {
      if (await yieldToNewerOwner()) return;
      const restoreFailed = await restoreActiveRepAfterFailedAccountExit(persisted, activityId, deactivatedAt, restorePush);
      Alert.alert('Sign-out failed', restoreFailed
        ? 'The signed-in account changed during cleanup. Tempo could not fully restore the old account’s cleanup; keep the app open and try again.'
        : 'The signed-in account changed during cleanup. No account action was taken, and your rep was restored locally.');
      return;
    }
    try {
      await prepareLocalAccountReset(freshState);
      accountResetPrepared = true;
    } catch (error) {
      if (await yieldToNewerOwner()) return;
      const restoreFailed = await rollbackAccountExit();
      Alert.alert('Sign-out failed', restoreFailed
        ? 'Tempo could not safely prepare local cleanup or restore your rep. Keep Tempo open and try again.'
        : 'Tempo could not safely prepare local data cleanup. Your rep was restored; try again.');
      return;
    }
    const latestSnapshotBeforeSignOut = latestActiveRepWriteRef.current;
    try {
      await writeActiveRep(null);
    } catch (error) {
      if (await yieldToNewerOwner()) return;
      const cleanupFailed = await rollbackAccountExit();
      if (error instanceof UnconfirmedAccountDeletionError) {
        showActiveRepWriteFailure(error);
        return;
      }
      Alert.alert('Sign-out failed', cleanupFailed
        ? 'Tempo could not safely clear or restore local rep data. Your session was kept. Keep Tempo open and try again.'
        : 'Tempo could not clear the active rep. Your session and rep were left unchanged.');
      return;
    }
    let outcome: Awaited<ReturnType<typeof authSignOut>>;
    if (!await isInitiatingAccountCurrent()) {
      outcome = { ok: false, message: 'The signed-in account changed during cleanup. No sign-out was attempted.' };
    } else {
      try {
        outcome = await authSignOut();
      } catch (error) {
        console.warn('[tempo] sign-out request failed:', error instanceof Error ? error.message : error);
        outcome = { ok: false, message: 'Sign-out failed. Your session was kept.' };
      }
    }
    if (!outcome.ok) {
      if (await yieldToNewerOwner()) return;
      const cleanupFailed = await rollbackAccountExit();
      // A failed signOut keeps this device's session, so the rep and session stay as they were.
      Alert.alert('Sign-out failed', cleanupFailed
        ? `${outcome.message} Tempo could not fully roll back cleanup; keep the app open and try again.`
        : outcome.message);
      return;
    }
    if (releaseQueued && activityId) {
      // Only now may the release be sent; before this a retry tick could kill a row sign-out then kept.
      void confirmLiveActivityRelease(activityId).finally(() => { void flushLiveActivityReleases(); });
    }
    // auth-js may have released its lock before a newer sign-in finished. If that
    // session is live now, its adoption owns local state; do not replace it with
    // the signed-out state or clear its active rep.
    if (await yieldToNewerOwner()) return;
    try {
      await clearActiveRepForAccountBoundary(null, true, persisted);
    } catch (err) {
      if (err instanceof UnconfirmedAccountDeletionError) {
        latestActiveRepWriteRef.current = latestSnapshotBeforeSignOut;
        invalidateCloudAuthorization();
        Alert.alert('Local data needs attention', 'Sign-out completed, but Tempo could not finish local cleanup. Keep the app open and contact support@focustempo.app.');
        return;
      }
      console.warn('[tempo] sign-out in-memory active rep cleanup failed:', err instanceof Error ? err.message : err);
    }
    // Re-check after the await: a newer sign-in can finish between the first
    // check and the in-memory clear.
    if (await yieldToNewerOwner()) return;
    ownerIdRef.current = null;
    // Signing out replaces the account's identity with the anonymous/local
    // state -- reset F-099's live-tracking baseline/sync-observation state
    // before that fresh state can be processed, or a later sign-in would
    // still inherit the just-signed-out account's stale tracking.
    resetAchievementUnlockTracking();
    resetAnalyticsIdentity();
    try {
      await persistenceBarrierRef.current.runExact(() => completeLocalAccountReset(freshState));
    } catch (err) {
      if (err instanceof UnconfirmedAccountDeletionError) {
        // Terminal support state: keep the account boundary locked so queued
        // auth callbacks cannot drain into a newer owner, and keep the
        // in-memory state intact for support. A restart re-reads the durable
        // marker instead of adopting here.
        Alert.alert('Local data needs attention', 'Tempo could not finish local cleanup. Keep the app open and contact support@focustempo.app.');
        return;
      }
      // The preflight marker remains durable, so a restart still refuses to
      // reveal the old account cache even if the final replacement fails.
      console.warn('[tempo] sign-out local cleanup will retry on restart:', err instanceof Error ? err.message : err);
    }
    // The final storage await is another window for a newer sign-in. Do not
    // publish the signed-out state over it.
    if (await yieldToNewerOwner()) return;
    setUserStateRaw(freshState);
    userStateRef.current = freshState;
    // The signed-out state has no reminder preferences, so this cancels the
    // prior account's notification set without scheduling a replacement.
    reconcileNotificationsAfterAccountReplace(freshState);
    invalidateCloudAuthorization();
    setCloudSyncStatus({ kind: 'idle' });
    setAccountEmail(null);
    setAccountVerified(false);
    setActiveRepBoundaryInProgress(false);
  }, [clearActiveRepForAccountBoundary, invalidateCloudAuthorization, isAccountBoundaryInProgress, isCurrentAccountExitOwner, reconcileNotificationsAfterAccountReplace, resetAchievementUnlockTracking, restoreActiveRepAfterFailedAccountExit, setActiveRepBoundaryInProgress, showActiveRepWriteFailure, writeActiveRep]);

  const handleDeleteAccount = useCallback(async () => {
    if (isAccountBoundaryInProgress()) return;
    // Same gate as sign-out: a pending or broken local write must land before the account is wiped.
    if (persistenceBarrierRef.current.hasTerminalError()) {
      Alert.alert('Local data needs attention', 'Tempo cannot save changes. Keep the app open and contact support@focustempo.app.');
      return;
    }
    if (persistenceBarrierRef.current.hasPending()) {
      Alert.alert('Still saving', 'Keep Tempo open until your changes are saved, then try deleting your account again. If saving does not finish, contact support@focustempo.app.');
      return;
    }
    const initiatingUserId = ownerIdRef.current;
    // Re-auth runs before any state change, Live Activity deactivation, or wipe, so a cancel or failure leaves local data untouched.
    // Apple's confirmation sheet is native to iOS. Android and web sign in
    // through the browser OAuth flow and the server accepts deletion without a
    // code, so only iOS gates deletion on Apple re-authentication.
    let authorizationCode: string | undefined;
    if (Platform.OS === 'ios' && await isAppleAccount()) {
      const reauth = await reauthenticateWithAppleForDeletion();
      if (!reauth.ok) {
        if (!reauth.cancelled) Alert.alert('Delete failed', reauth.message);
        return;
      }
      authorizationCode = reauth.authorizationCode;
    }
    if (isAccountBoundaryInProgress()) return;
    signInTokenRef.current += 1;
    setActiveRepBoundaryInProgress(true);
    const isInitiatingAccountCurrent = () => isCurrentAccountExitOwner(initiatingUserId);
    if (!initiatingUserId || !await isInitiatingAccountCurrent()) {
      setActiveRepBoundaryInProgress(false);
      Alert.alert('Delete failed', 'The signed-in account could not be verified. No account data was deleted.');
      return;
    }
    const restorePush = (id: string, at: string | null) =>
      restoreLiveActivityPushAfterFailedSignOut(id, at, initiatingUserId);
    const { timerResumeState, staleRecovery } = activeRepCleanupContextRef.current;
    let persisted: PersistedActiveRep | null;
    try {
      persisted = selectActiveRepSnapshotForRollback(
        await loadActiveRep(),
        latestActiveRepWriteRef.current,
        initiatingUserId,
      );
    } catch (error) {
      setActiveRepBoundaryInProgress(false);
      Alert.alert('Delete failed', 'Tempo could not verify the active rep. No account data was deleted.');
      return;
    }
    if (!await isInitiatingAccountCurrent()) {
      setActiveRepBoundaryInProgress(false);
      Alert.alert('Delete failed', 'The signed-in account changed during cleanup. No account action was taken.');
      return;
    }
    const activityId = persisted?.liveActivityId ?? timerResumeState?.priorLiveActivityId ?? staleRecovery?.liveActivityId ?? null;
    let deactivatedAt: string | null = null;
    if (activityId) {
      try {
        deactivatedAt = await deactivateLiveActivityPushBeforeSignOut(activityId, initiatingUserId);
      } catch (error) {
        setActiveRepBoundaryInProgress(false);
        Alert.alert('Delete failed', 'Tempo could not safely deactivate this device’s Live Activity. No account data was deleted.');
        return;
      }
    }
    if (!await isInitiatingAccountCurrent()) {
      const restoreFailed = await restoreActiveRepAfterFailedAccountExit(persisted, activityId, deactivatedAt, restorePush);
      Alert.alert('Delete failed', restoreFailed
        ? 'The signed-in account changed during cleanup. Tempo could not fully restore the old account’s cleanup; keep the app open and try again.'
        : 'The signed-in account changed during cleanup. No account action was taken, and your rep was restored locally.');
      return;
    }

    const freshState = createFreshInstallState();
    // One id binds this attempt's local marker, remote request and cleanup.
    const deletionOperationId = createAccountDeletionOperationId();
    const rollbackAccountExit = async (): Promise<boolean> => {
      let failed = false;
      try {
        await cancelLocalAccountReset(deletionOperationId);
      } catch {
        failed = true;
      }
      return await restoreActiveRepAfterFailedAccountExit(null, activityId, deactivatedAt, restorePush) || failed;
    };
    try {
      await prepareLocalAccountReset(freshState, {
        deletesAccount: true,
        deletedOwnerId: initiatingUserId,
        operationId: deletionOperationId,
      });
    } catch (error) {
      if (await rollbackAccountExit()) {
        setUnreadableUserStateError(new UnconfirmedAccountDeletionError());
        return;
      }
      Alert.alert('Delete failed', 'Tempo could not safely prepare the local wipe. Your rep was left unchanged; no account data was deleted.');
      return;
    }
    if (!await isInitiatingAccountCurrent()) {
      // Nothing destructive has started. Withdraw only this operation's marker
      // so a newer owner's queued sign-in can proceed.
      try {
        await cancelLocalAccountReset(deletionOperationId);
      } catch {
        setUnreadableUserStateError(new UnconfirmedAccountDeletionError());
        return;
      }
      const restoreFailed = await restoreActiveRepAfterFailedAccountExit(null, activityId, deactivatedAt, restorePush);
      Alert.alert('Delete failed', restoreFailed
        ? 'The signed-in account changed during cleanup. Tempo could not fully restore the old account’s cleanup; keep the app open and try again.'
        : 'The signed-in account changed during cleanup. No account action was taken, and your rep was left unchanged locally.');
      return;
    }
    let outcome: Awaited<ReturnType<typeof deleteAccount>>;
    try {
      outcome = await deleteAccount(deletionOperationId, authorizationCode);
    } catch {
      // The client contract already maps transport failures to unknown; this is
      // a last-resort fence, never a reason to retry or delete locally.
      console.warn('[tempo] account deletion request failed');
      outcome = {
        status: 'unknown',
        operationId: deletionOperationId,
        message: UNKNOWN_DELETION_MESSAGE,
      };
    }

    if (outcome.status === 'unknown') {
      // Decision 3: preserve local data, do not assume the session is valid,
      // do not retry destructively, and route to supervised support. The
      // durable marker makes a restart land in the same support state.
      invalidateCloudAuthorization();
      console.warn('[tempo] account deletion outcome unknown; local data preserved');
      setUnreadableUserStateError(new UnconfirmedAccountDeletionError());
      return;
    }

    if (ownerIdRef.current !== initiatingUserId) {
      // The response arrived after a newer owner took over local state. Never
      // clear, replace or reconcile that owner's data. Withdraw only this
      // operation's still-identical marker so their sign-in can proceed.
      await discardLocalAccountDeletionMarker(deletionOperationId).catch(() => {
        console.warn('[tempo] deleted-account marker discard needs support');
      });
      console.warn('[tempo] account deletion outcome arrived after the account changed; cleanup skipped');
      setActiveRepBoundaryInProgress(false);
      return;
    }

    if (outcome.status === 'not-deleted') {
      let cancelFailed = false;
      try {
        await cancelLocalAccountReset(deletionOperationId);
      } catch {
        cancelFailed = true;
      }
      // The rep was never cleared before the request; restoring it would
      // overwrite progress that arrived while the request was in flight. Only
      // the push row deactivated for the request needs restoring.
      const restoreFailed = await restoreActiveRepAfterFailedAccountExit(null, activityId, deactivatedAt, restorePush);
      if (cancelFailed) {
        console.warn('[tempo] deleted-account reset cancel needs support');
        setUnreadableUserStateError(new UnconfirmedAccountDeletionError());
        return;
      }
      Alert.alert('Delete failed', restoreFailed
        ? `${outcome.message} Tempo could not fully restore this device’s Live Activity row; keep the app open and try again.`
        : outcome.message);
      return;
    }

    // Account + all cloud data are already gone server-side (cascading FKs).
    // Fail closed on any status this client does not recognize, so a future or
    // malformed transport value can never fall into the destructive path.
    if (outcome.status !== 'deleted') {
      invalidateCloudAuthorization();
      console.warn('[tempo] account deletion returned an unrecognized outcome; local data preserved');
      setUnreadableUserStateError(new UnconfirmedAccountDeletionError());
      return;
    }

    // Complete local cleanup through the exact operation and marker: clear the
    // deleted owner's rep and secondary copies, remove attributable archive
    // copies, then replace the primary with fresh-install state. Prefs synced to
    // this account are gone, so keeping them locally would be stale, orphaned data.
    try {
      await persistenceBarrierRef.current.runExact(() => completeLocalAccountDeletion(freshState, deletionOperationId));
    } catch {
      console.warn('[tempo] deleted-account local cleanup needs support');
      setUnreadableUserStateError(new UnconfirmedAccountDeletionError());
      return;
    }
    // The disk rep was already handled by the marker-bound store cleanup: an
    // attributable rep is gone, and an unknown-owner or other-owner rep is
    // preserved. Clear only the in-memory rep and its Live Activity.
    await clearActiveRepForAccountBoundary(null, true, persisted, undefined, undefined, { skipDiskClear: true }).catch(() => {
      console.warn('[tempo] deleted-account in-memory active rep cleanup failed');
    });
    ownerIdRef.current = null;
    // Revoke write authorization with the owner, as sign-out does.
    invalidateCloudAuthorization();
    // The deleted account's identity is gone -- reset F-099's live-tracking
    // baseline/sync-observation state before the fresh-install state can be
    // processed, or a later sign-in would still inherit the deleted
    // account's stale tracking.
    resetAchievementUnlockTracking();
    // The persisted analytics identity and Day 7 record were removed inside the
    // confirmed marker-bound cleanup. Reset only the in-memory analytics client.
    resetAnalyticsIdentity();
    setUserStateRaw(freshState);
    userStateRef.current = freshState;
    // The deleted account's OS reminders otherwise keep firing indefinitely --
    // freshState has no notification preferences of its own, so this is a pure
    // cancellation, not a reschedule (F-011). The owner guard keeps a later
    // sign-in from having its fresh reminder set wiped by this queued cleanup,
    // and a failure durably marks the device-local retry marker (F-145).
    // Run after the boundary clears: the queued reconciliation executes on the
    // next microtask, and the guard rejects any work started during a boundary.
    // The trial reminder stays on deletion: Apple still bills the Apple ID.
    // The Day 7 record was cleared by owner inside the confirmed cleanup; the
    // separate reminder owner may remain for cross-account cleanup.
    // Local-only cleanup: admin.deleteUser already invalidated the session
    // server-side, so this call's own success/failure doesn't matter -- it
    // just clears the persisted session from SecureStore/localStorage. The
    // onAuthStateChange listener also clears accountEmail; setting it here
    // too keeps the UI in sync in case that listener is ever removed.
    await supabase.auth.signOut().catch(() => {});
    setAccountEmail(null);
    setAccountVerified(false);
    navigate('profile', 'back');
    setActiveRepBoundaryInProgress(false);
    reconcileNotificationsAfterAccountReplace(freshState);
  }, [clearActiveRepForAccountBoundary, invalidateCloudAuthorization, isAccountBoundaryInProgress, isCurrentAccountExitOwner, navigate, reconcileNotificationsAfterAccountReplace, resetAchievementUnlockTracking, restoreActiveRepAfterFailedAccountExit, setActiveRepBoundaryInProgress, writeActiveRep]);

  // Deep-link handler for password recovery and email confirmation/change.
  // detectSessionInUrl is off, so the callback must establish a verified session
  // and reconcile that exact identity before any credential UI or success claim.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const enqueueAuthCallback = (callback: () => Promise<void>) => {
      pendingAuthCallbacksRef.current.push(callback);
      processPendingAuthCallbacksRef.current();
    };
    const handleAuthCallbackFailure = async (
      result: Extract<Awaited<ReturnType<typeof establishSessionFromUrl>>, { ok: false }>,
      authFlowToken: number,
    ): Promise<void> => {
      if (isAccountBoundaryInProgress()) {
        enqueueAuthCallback(() => handleAuthCallbackFailure(result, authFlowToken));
        return;
      }
      if (authFlowGenerationRef.current !== authFlowToken) {
        Alert.alert('Link could not be verified', result.message);
        return;
      }
      if (result.sessionUserId && result.sessionUserId !== ownerIdRef.current) {
        const ownerAtCheck = ownerIdRef.current;
        let currentSessionUserId: string | null = null;
        try {
          const { data } = await supabase.auth.getSession();
          currentSessionUserId = data.session?.user.id ?? null;
        } catch {
          // Without the current session identity, don't sign out an unknown account.
        }
        if (isAccountBoundaryInProgress()) {
          enqueueAuthCallback(() => handleAuthCallbackFailure(result, authFlowToken));
          return;
        }
        if (authFlowGenerationRef.current === authFlowToken &&
          ownerIdRef.current === ownerAtCheck &&
          currentSessionUserId === result.sessionUserId) {
          const rollbackToken = ++signInTokenRef.current;
          const rolledBack = await rollbackIncompleteSignIn(rollbackToken, result.sessionUserId);
          if (isAccountBoundaryInProgress()) {
            enqueueAuthCallback(() => handleAuthCallbackFailure(result, authFlowToken));
            return;
          }
          if (rolledBack) return;
        }
      }
      Alert.alert('Link could not be verified', result.message);
    };
    const handleEstablishedSession = async (
      result: Extract<Awaited<ReturnType<typeof establishSessionFromUrl>>, { ok: true }>,
      authFlowToken: number,
      retryCount = 0,
    ): Promise<void> => {
      if (isAccountBoundaryInProgress()) {
        enqueueAuthCallback(() => handleEstablishedSession(result, authFlowToken, retryCount));
        return;
      }
      if (authFlowGenerationRef.current !== authFlowToken) return;
      invalidateCloudAuthorization();
      setAccountEmail(null);
      setAccountVerified(false);
      setCloudSyncStatus({ kind: 'syncing' });
      const reconciled = await handleSignedIn({
        expectedUserId: result.userId,
        navigateOnSuccess: false,
        authFlowToken,
      });
      if (!reconciled) {
        if (isAccountBoundaryInProgress()) {
          enqueueAuthCallback(() => handleEstablishedSession(result, authFlowToken, retryCount));
        } else if (retryCount < 1 && authFlowGenerationRef.current === authFlowToken) {
          let currentSessionUserId: string | null = null;
          try {
            const { data } = await supabase.auth.getSession();
            currentSessionUserId = data.session?.user.id ?? null;
          } catch {
            // Reconciliation cannot safely retry if the live owner is unknown.
          }
          if (isAccountBoundaryInProgress()) {
            enqueueAuthCallback(() => handleEstablishedSession(result, authFlowToken, retryCount));
          } else if (authFlowGenerationRef.current === authFlowToken &&
            currentSessionUserId === result.userId && ownerIdRef.current !== result.userId) {
            enqueueAuthCallback(() => handleEstablishedSession(result, authFlowToken, retryCount + 1));
          }
        }
        return;
      }
      if (result.kind === 'recovery') {
        setPasswordRecoveryUserId(result.userId);
        // F-030: a reset link arriving mid-rep tears down Timer's own side
        // effects (Live Activity, idle nudge) via its unmount cleanup, but
        // activeSession/the persisted active rep are untouched -- remember to
        // route back to it instead of Profile once Reset Password concludes.
        setResetInterruptedTimer(screenRef.current === 'timer');
        setScreen('resetPassword');
        return;
      }
      setPasswordRecoveryUserId(null);
      Alert.alert('Email confirmed', 'Your account is verified and ready to use.');
      navigate('profile', 'back');
    };
    const handleUrl = async (url: string | null): Promise<void> => {
      const kind = getAuthCallbackKind(url);
      if (!kind || !url) return;
      if (isAccountBoundaryInProgress()) {
        enqueueAuthCallback(() => handleUrl(url));
        return;
      }
      const authFlowToken = ++authFlowGenerationRef.current;
      const result = await establishSessionFromUrl(url);
      if (!result.ok) {
        await handleAuthCallbackFailure(result, authFlowToken);
        return;
      }
      if (isAccountBoundaryInProgress()) {
        enqueueAuthCallback(() => handleEstablishedSession(result, authFlowToken));
        return;
      }
      await handleEstablishedSession(result, authFlowToken);
    };
    const processPendingAuthCallbacks = () => {
      if (isAccountBoundaryInProgress() || processingAuthCallbacksRef.current) return;
      const callback = pendingAuthCallbacksRef.current.shift();
      if (!callback) return;
      processingAuthCallbacksRef.current = true;
      void callback().catch(() => {}).finally(() => {
        processingAuthCallbacksRef.current = false;
        processPendingAuthCallbacks();
      });
    };
    processPendingAuthCallbacksRef.current = processPendingAuthCallbacks;
    processPendingAuthCallbacks();
    Linking.getInitialURL()
      .then(url => enqueueAuthCallback(() => handleUrl(url)))
      .catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => {
      enqueueAuthCallback(() => handleUrl(url));
    });

    // Dev/web hook so Playwright can exercise the routing without a real deep link.
    const win = globalThis as any;
    const onSimulated = (e: any) => {
      enqueueAuthCallback(() => handleUrl(String(e?.detail?.url ?? '')));
    };
    if (__DEV__ && Platform.OS === 'web' && win?.addEventListener) {
      win.addEventListener('tempo:simulate-deeplink', onSimulated);
    }
    return () => {
      sub.remove();
      if (processPendingAuthCallbacksRef.current === processPendingAuthCallbacks) {
        processPendingAuthCallbacksRef.current = () => {};
      }
      if (__DEV__ && Platform.OS === 'web' && win?.removeEventListener) {
        win.removeEventListener('tempo:simulate-deeplink', onSimulated);
      }
    };
  }, [handleSignedIn, invalidateCloudAuthorization, isAccountBoundaryInProgress, navigate, rollbackIncompleteSignIn]);

  useEffect(() => {
    if (!loading && !userState.onboardingComplete && screen !== 'resetPassword') {
      setScreen('onboarding');
    } else if (screen === 'onboarding' && userState.onboardingComplete) {
      // v4: notification primer fires after the first qualifying rep (TEM-111).
      setScreen('dashboard');
    }
  }, [loading, userState.onboardingComplete, screen]);


  // Suggest a new challenge whenever the user has no active one -- not just on
  // their very first challenge ever. The old `noCompleted` guard meant this
  // could only ever fire once per account, since completedChallenges never
  // goes back to empty after the first completion (Problem #9).
  useEffect(() => {
    if (loading) return;
    const noActive = !userState.activeChallenges || userState.activeChallenges.length === 0;
    if (userState.onboardingComplete && noActive) {
      const suggestion = getSuggestedChallenge(userState);
      if (suggestion) setUserState(prev => startChallenge(prev, suggestion.id));
    }
    // userState.sessions.length is included (F-023) so a null suggestion attempt
    // reruns once later session history could plausibly change eligibility (e.g.
    // crossing the 10-rep deep-cut threshold) while activeChallenges is still
    // empty -- session count is the smallest stable signal that changes exactly
    // when getSuggestedChallenge's totalReps/urgesHandled inputs can change.
  }, [loading, userState.onboardingComplete, userState.activeChallenges, userState.sessions.length]);

  // previousAchievementUnlockedRef/cloudSyncObservedSyncingRef are declared
  // earlier, next to ownerIdRef -- see resetAchievementUnlockTracking there
  // for why. Most achievements only ever go locked -> unlocked once and stay
  // unlocked, but longer-fuse (latest first-urge minute vs. rolling average)
  // is NOT monotonic: it can unlock, re-lock on a later rep, and re-unlock
  // again. Only a genuine locked -> unlocked TRANSITION against an ARMED
  // baseline should ever (re-)stamp a timestamp, or a re-unlock would keep
  // quoting its original unlock time instead of the real, most recent one
  // (F-099 review follow-up).
  //
  // Achievements are fully derived from sessions on every render (achievements.ts
  // has no persisted "unlocked" state), so Analytics' Latest milestone spotlight
  // has no way to know WHEN one was unlocked, only whether it currently is (F-099).
  // This stamps each achievement id's unlock time into preferences on every
  // locked -> unlocked transition -- the minimal signal needed to answer "most
  // recently unlocked", not a general achievements-history feature.
  //
  // `loading` only reflects the LOCAL AsyncStorage load finishing -- on a
  // fresh install/new device signed into an existing account, `useCloudSync`'s
  // pull-and-merge effect starts only once `loading` is false and can bring
  // in real historical sessions well after this effect first runs, with
  // `userState.sessions` still empty/incomplete on that very first pass.
  //
  // A prior version of this fix called stampAchievementUnlocks immediately on
  // that first, incomplete pass -- which armed `previousAchievementUnlockedRef`
  // as a full map of `false` values (nothing unlocked yet, locally). Once
  // cloud sync later merged in the real historical sessions,
  // backfillAchievementUnlockTimestamps correctly reconstructed the old
  // timestamps, but stampAchievementUnlocks still saw those STALE `false`
  // entries in the now-armed baseline and treated every newly-merged unlock
  // as brand-new, overwriting the correct historical timestamps with `now`.
  // advanceAchievementUnlockTracking (achievements.ts) fixes this by never
  // arming the baseline at all until a cloud sync attempt (if the build is
  // configured for one) has been OBSERVED to both start and settle -- while
  // unsettled, it only refines the persisted backfill, and leaves
  // `previousAchievementUnlockedRef` untouched (`armBaseline: null`). Only
  // once settled does it call stampAchievementUnlocks (unmodified) for the
  // first time, against the FINAL backfill and the still-unarmed baseline,
  // arm the baseline from that result, and finalize
  // `achievementHistoryBackfilled`. From then on, only genuine subsequent
  // session-state changes against that armed baseline can produce a `now`
  // timestamp.
  useEffect(() => {
    if (cloudSyncStatus.kind === 'syncing') cloudSyncObservedSyncingRef.current = true;
  }, [cloudSyncStatus]);

  useEffect(() => {
    if (loading) return;
    const cloudSyncSettled = isSafeToFinalizeAchievementBackfill({
      isSupabaseConfigured,
      hasObservedSyncStart: cloudSyncObservedSyncingRef.current,
      syncStatusKind: cloudSyncStatus.kind,
    });
    const step = advanceAchievementUnlockTracking(
      userState.sessions,
      userState.preferences?.achievementUnlockedAt || {},
      userState.preferences?.achievementHistoryBackfilled === true,
      cloudSyncSettled,
      previousAchievementUnlockedRef.current,
    );
    if (step.armBaseline !== null) previousAchievementUnlockedRef.current = step.armBaseline;
    if (!step.changed) return;
    setUserState(prev => ({
      ...prev,
      preferences: {
        ...(prev.preferences || {}),
        achievementUnlockedAt: step.unlockedAt,
        ...(step.shouldFinalize ? { achievementHistoryBackfilled: true } : {}),
      },
    }));
  }, [loading, userState.sessions, cloudSyncStatus]);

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
    scheduledRepId?: string,
    source: RepStartSource = 'planned',
    onBlocked?: (block: StartRepBlock) => void,
  ) => {
    if (activeRepRecoveryStateRef.current !== 'settled') {
      notifyActiveRepRecoveryPending();
      return false;
    }
    const block = loading || isAccountBoundaryInProgress() ? 'syncing' : getStartRepBlock(
      ownerIdRef.current, authenticatedOwnerIdRef.current, authIdentityResolvedRef.current,
    );
    if (block) { onBlocked?.(block); return false; }
    const now = Date.now();
    if (!isManual) pendingRepStartSourceRef.current = source;
    if (!isManual) fireHaptic('start');
    // Snapshot the Focus Tank at the moment the rep is actually started (not
    // when the CTA was last rendered) so the post-rep acknowledgment (TEM-109)
    // reflects the true state at start time.
    const wasLowFocusTankAtStart = getDailyCapacityRemaining(userState.sessions, premium) < LOW_FOCUS_TANK_THRESHOLD_PERCENT;
    const sessionBase = {
      id: createId(),
      startTime: isManual ? now - (manualDurationMins || 0) * 60 * 1000 : now,
      updatedAt: nextSemanticEditTime(),
      goal,
      type,
      mode,
      depth,
      targetDurationMinutes,
      isManual,
      ritual,
      predictedEscapeRoute,
      wasLowFocusTankAtStart,
      pauses: [],
      ...(category ? { category } : {}),
      ...(scheduledRepId ? { scheduledRepId } : {}),
      ...(isManual ? { durationSeconds: (manualDurationMins || 0) * 60, endTime: now } : {}),
    };
    if (isManual || skipRitual) {
      activeRepOwnerRef.current = getActiveRepOwnerForNewSession(
        ownerIdRef.current,
        authenticatedOwnerIdRef.current,
      );
      setActiveSession(sessionBase);
      if (!isManual) {
        const planned_duration_bucket = durationBucket(targetDurationMinutes * 60);
        if (planned_duration_bucket) track('rep_started', { source, mode, planned_duration_bucket });
      }
      setScreen(isManual ? 'rate' : 'timer');
    } else {
      setPendingSession(sessionBase);
      setScreen('ritual');
    }
    return true;
  };

  const handleStartRecommended = (rec: SessionRecommendation, source: RepStartSource = 'quick_rep') => {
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
      rec.category,
      rec.scheduledRepId,
      source,
    );
  };

  const handleResumeTomorrowsTask = () => {
    const task = userState.tomorrowsTask;
    if (!task) return;
    const stamina = capStaminaForPlan(getStaminaTracking(userState.sessions), premium);
    // Deleting tomorrowsTask here (F-053) consumed it before the rep actually
    // starts -- Ritual and Plan Session are still reversible setup steps, so
    // backing out of either lost the task even though no rep was ever saved.
    // Deferred to Ritual's onStart below, the only point this pending session
    // actually becomes a running rep.
    const started = handleStartSession(task.text, 'Focus', 'Moderate', 'Deep', stamina.currentDurationTarget, false, undefined, undefined, undefined, false);
    if (!started) return;
    pendingSessionFromTomorrowsTaskRef.current = true;
  };

  const capturePlanRepOperationGuard = (ownerId: string | null, draftKey?: number) => {
    const authenticatedOwnerId = authenticatedOwnerIdRef.current;
    const authGeneration = revenueCatAccountGenerationRef.current;
    const operationGeneration = activeRepGenerationRef.current;
    const authResolved = authIdentityResolvedRef.current;
    return () => !loading &&
      authResolved &&
      authIdentityResolvedRef.current === authResolved &&
      // Account-scoped plan writes need a verified owner: an empty cache may plan
      // only while signed out (local-only), never under a signed-in session.
      (authenticatedOwnerId !== null
        ? ownerId === authenticatedOwnerId
        : canStartActiveRepForCurrentOwner(ownerId, authenticatedOwnerId, authResolved)) &&
      ownerIdRef.current === ownerId &&
      authenticatedOwnerIdRef.current === authenticatedOwnerId &&
      revenueCatAccountGenerationRef.current === authGeneration &&
      activeRepGenerationRef.current === operationGeneration &&
      !isAccountBoundaryInProgress() &&
      (draftKey === undefined || (planRepDraftRef.current?.key === draftKey && planRepDraftRef.current.ownerId === ownerId));
  };

  // One-off plans. A write reports success only after it is durably saved, so the editor keeps its draft on failure.
  const persistPlannedReps = async (
    updatePlannedReps: (current: PlannedRep[]) => PlannedRep[],
    ownerId: string | null,
    isCurrentOperation: () => boolean,
  ): Promise<boolean> => {
    const maxLatestStateAttempts = 3;
    const cacheEpoch = cacheEpochRef.current;
    let finishSave!: () => void;
    const completion = new Promise<void>(resolve => { finishSave = resolve; });
    pendingPlanSavesRef.current.add(completion);
    let staleWriteSucceeded = false;
    let attemptsExhausted = false;
    try {
    for (let attempt = 0; attempt < maxLatestStateAttempts; attempt += 1) {
      if (!isCurrentOperation() || ownerIdRef.current !== ownerId) return false;
      const base = userStateRef.current;
      let durableState: UserState;
      try {
        durableState = prepareUserState(base, {
          ...base,
          plannedReps: updatePlannedReps(base.plannedReps ?? []),
        });
      } catch (error) {
        console.warn('[tempo] planned rep rejected:', error instanceof Error ? error.message : error);
        return false;
      }

      let operationStaleBeforeSave = false;
      try {
        const persisted = await persistenceBarrierRef.current.runExact(async () => {
          if (!isCurrentOperation() || ownerIdRef.current !== ownerId || userStateRef.current !== base) {
            operationStaleBeforeSave = true;
            return;
          }
          try {
            await saveUserState(durableState, ownerId);
            staleWriteSucceeded = true;
          } catch (error) {
            // A failed stale snapshot must be consumed so it cannot strand the
            // queue or later overwrite a newer same-owner state on retry.
            if (!isCurrentOperation() || ownerIdRef.current !== ownerId || userStateRef.current !== base) {
              operationStaleBeforeSave = true;
              return;
            }
            throw error;
          }
        }, { rejectOnBlocked: true, discardOnFailure: true });
        if (!isCurrentOperation() || ownerIdRef.current !== ownerId) {
          return false;
        }
        if (operationStaleBeforeSave || userStateRef.current !== base) {
          if (persisted && !operationStaleBeforeSave) staleWriteSucceeded = true;
          continue;
        }
        if (!persisted) throw new Error('Local persistence is not ready');
      } catch (error) {
        if (!isCurrentOperation() || ownerIdRef.current !== ownerId) return false;
        if (userStateRef.current !== base) continue;
        schedulePersistenceRetry();
        Alert.alert('Plan not saved yet', 'Tempo kept this plan on screen. Try Save again so it can be stored safely.');
        return false;
      }

      if (!isCurrentOperation() || ownerIdRef.current !== ownerId) return false;
      if (userStateRef.current !== base) continue;

      const latest = userStateRef.current;
      const committedState = prepareUserState(latest, {
        ...latest,
        plannedReps: updatePlannedReps(latest.plannedReps ?? []),
      });
      setUserState(previous => {
        try {
          return { ...previous, plannedReps: updatePlannedReps(previous.plannedReps ?? []) };
        } catch {
          return previous;
        }
      });
      userStateRef.current = committedState;
      staleWriteSucceeded = false;
      return true;
    }

    if (!isCurrentOperation() || ownerIdRef.current !== ownerId) return false;
    attemptsExhausted = true;
    return false;
    } finally {
      const reportExhaustion = () => {
        if (attemptsExhausted && isCurrentOperation() && ownerIdRef.current === ownerId) {
          schedulePersistenceRetry();
          Alert.alert('Plan not saved yet', 'Tempo kept this plan on screen. Try Save again so it can be stored safely.');
        }
      };
      if (staleWriteSucceeded && cacheEpochRef.current === cacheEpoch && ownerIdRef.current === ownerId && !isAccountBoundaryInProgress()) {
        // Repair remains ordered and retryable, but a blocked queue must not keep the editor saving.
        void persistenceBarrierRef.current.runExact(async () => {
          // Auth-session changes can invalidate a draft without replacing its
          // local cache (failed sign-in or sign-out). That cache still needs
          // repair. Actual cache replacements supersede this queued entry.
          if (cacheEpochRef.current !== cacheEpoch || ownerIdRef.current !== ownerId || isAccountBoundaryInProgress()) return;
          await saveUserState(userStateRef.current, ownerId);
        }).catch(() => {
          schedulePersistenceRetry();
        }).catch(error => {
          console.warn('[tempo] planned rep repair notification failed:', error);
        });
      }
      try {
        reportExhaustion();
      } finally {
        pendingPlanSavesRef.current.delete(completion);
        finishSave();
      }
    }
  };

  const handleSavePlannedRep = async (
    fields: Omit<PlannedRepInput, 'id'>,
    existingId: string | null,
    draftOwnerId: string | null,
    isCurrentOperation: () => boolean,
    plannedRepId: string,
  ): Promise<boolean> => {
    if (!isCurrentOperation()) return false;
    const current = userStateRef.current.plannedReps ?? [];
    const clock = nextSemanticEditTime();
    let updatePlannedReps: (current: PlannedRep[]) => PlannedRep[];
    try {
      if (existingId) {
        if (!current.some(rep => rep.id === existingId && rep.deletedAt === undefined)) return false;
        updatePlannedReps = records => {
          if (!records.some(rep => rep.id === existingId && rep.deletedAt === undefined)) {
            throw new Error('This plan was removed before Save completed.');
          }
          return editPlannedRep(records, existingId, fields, clock);
        };
      } else {
        const newRep = createPlannedRep({ id: plannedRepId, ...fields }, clock);
        updatePlannedReps = records => {
          const existing = records.find(rep => rep.id === plannedRepId);
          if (existing?.deletedAt !== undefined) throw new Error('This plan was removed before Save completed.');
          return existing
            ? editPlannedRep(records, plannedRepId, fields, clock)
            : [...records, newRep];
        };
      }
    } catch (error) {
      console.warn('[tempo] planned rep rejected:', error instanceof Error ? error.message : error);
      return false;
    }
    return persistPlannedReps(updatePlannedReps, draftOwnerId, isCurrentOperation);
  };

  const handleRemovePlannedRep = (rep: PlannedRep, draftOwnerId: string | null, isCurrentOperation: () => boolean): Promise<boolean> => {
    if (!isCurrentOperation()) return Promise.resolve(false);
    const current = userStateRef.current.plannedReps ?? [];
    if (!current.some(record => record.id === rep.id && record.deletedAt === undefined)) return Promise.resolve(true);
    const clock = nextSemanticEditTime();
    return persistPlannedReps(records => removePlannedRep(records, rep.id, clock), draftOwnerId, isCurrentOperation);
  };

  // Starting a plan reuses the normal start path. The plan reference is armed on the pending setup only after the
  // guarded start reports success, so a rejected start leaves no plan intent behind.
  const handleStartPlan = (entry: PlanCalendarEntry): { started: boolean; block: StartRepBlock | null } => {
    let block: StartRepBlock | null = null;
    const setup = getPlanStartSetup(entry);
    const started = handleStartSession(
      setup.goal,
      setup.type,
      setup.mode,
      setup.depth,
      setup.durationMinutes,
      false,
      undefined,
      undefined,
      setup.predictedEscapeRoute,
      false,
      setup.category,
      setup.scheduledRepId,
      'planned',
      reason => { block = reason; },
    );
    if (started) setPendingSession(prev => (prev ? { ...prev, planReference: setup.planReference } : prev));
    return { started, block };
  };

  const openPlanRepEditor = (rep: PlannedRep | null, dayKeyForPlan: string, returnScreen: AppScreen) => {
    setPlanRepDraft({
      key: planRepDraftGenerationRef.current += 1,
      rep,
      dayKey: dayKeyForPlan,
      ownerId: ownerIdRef.current,
      returnScreen,
      plannedRepId: rep?.id ?? createId(),
    });
    navigate('planRep');
  };

  const ratingOperationGuard = captureActiveRepOperationGuard();
  const ratingOwnerId = ownerIdRef.current;
  const handleSaveRating = async (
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
  ) => {
    const isCurrentOperation = ratingOperationGuard;
    const initialDecision = decideRepSavePublication({
      writtenOwnerId: ratingOwnerId,
      currentOwnerId: ownerIdRef.current,
      boundaryInProgress: isAccountBoundaryInProgress(),
      memoryChangedSinceMerge: false,
    });
    if (initialDecision === 'owner-changed' || initialDecision === 'boundary') {
      Alert.alert(
        'Rep save could not be confirmed',
        'Keep Tempo open. If this continues, contact support@focustempo.app for help.',
      );
      return false;
    }
    if (activeSession) {
      const { updatedPauses, ...restExtras } = extras || {};
      const savedSession = {
        ...activeSession,
        rating,
        ...restExtras,
        pauses: updatedPauses || activeSession.pauses,
        // endTime must stay coherent with an edited actual duration (F-045) --
        // not just for recovered stale reps, the same invariant repEditor.ts
        // already enforces for Log edits.
        ...(restExtras.durationSeconds !== undefined
          ? { endTime: (activeSession.startTime || Date.now()) + restExtras.durationSeconds * 1000 }
          : {}),
        updatedAt: nextSemanticEditTime(activeSession.updatedAt),
      } as SessionData;
      // TEM-318 save-time guard: a refused Clean keeps the stored Finish-grant outcome, or takes the real-return rule.
      savedSession.outcome = guardCleanOutcome(savedSession.outcome, savedSession, refusedCleanFallback(activeSession.outcome, savedSession));
      const status = getRepStatus(savedSession);
      let isFirstQualifyingRep = false;
      let shouldMarkOvertimeReassuranceSeen = false;
      let newlyCompleted: ReturnType<typeof syncChallengeProgress>['newlyCompleted'] = [];
      let pendingRatingIntent: PendingRatingRequest | undefined;
      // The durable save owns the intent choice. A foreign intent is dropped
      // rather than travelling into this account's state, and a saved rep with
      // no intent removes any stale field in the same write.
      const preferencesWithPendingRatingIntent = (preferences: UserPreferences | undefined) => {
        const next = { ...(preferences || {}) };
        if (pendingRatingIntent) next.pendingRatingRequest = pendingRatingIntent;
        else delete next.pendingRatingRequest;
        return next;
      };
      const durableOwnerId = ratingOwnerId;
      let mergeRejected = false;
      let publicationStopped = false;
      let transientNoticeShown = false;
      let durableWriteCompleted = false;
      // A confirmed write remains part of this owner's history even if the
      // screen/rep generation changes while AsyncStorage is completing it.
      // Keep the current memory edits and deletion markers authoritative.
      const reconcileConfirmedRep = () => {
        if (ownerIdRef.current !== durableOwnerId) return;
        const current = userStateRef.current;
        const merge = mergeRepSave(current, durableOwnerId, ownerIdRef.current, savedSession);
        if (merge.status !== 'merged' && merge.status !== 'unchanged') return;
        // The durable save includes progression and first-rep preferences. A
        // stale screen must retain those effects when it restores the rep into
        // newer in-memory edits, or a later save could erase them from disk.
        const { state: synced } = syncChallengeProgress(merge.state);
        const reconciled = prepareUserState(current, {
          ...synced,
          preferences: {
            ...preferencesWithPendingRatingIntent(synced.preferences),
            ...(isFirstQualifyingRep ? { hasFirstRealReturn: true } : {}),
            ...(shouldMarkOvertimeReassuranceSeen ? { hasSeenOvertimeReassurance: true } : {}),
          },
        });
        userStateRef.current = reconciled;
        setUserStateRaw(reconciled);
      };
      try {
        const save = persistenceBarrierRef.current.runExact(async () => {
          for (let attempt = 0; attempt < 5; attempt++) {
            if (!isCurrentOperation()) {
              publicationStopped = true;
              return;
            }
            const latest = userStateRef.current;
            const merge = mergeRepSave(userStateRef.current, durableOwnerId, ownerIdRef.current, savedSession);
            if (merge.status === 'conflict' || merge.status === 'owner-changed') {
              mergeRejected = true;
              Alert.alert(
                'Rep save could not be confirmed',
                'Keep Tempo open. If this continues, contact support@focustempo.app for help.',
              );
              return;
            }
            const beforeWrite = decideRepSavePublication({
              writtenOwnerId: durableOwnerId,
              currentOwnerId: ownerIdRef.current,
              boundaryInProgress: isAccountBoundaryInProgress(),
              memoryChangedSinceMerge: false,
            });
            if (beforeWrite === 'owner-changed' || beforeWrite === 'boundary') {
              mergeRejected = true;
              Alert.alert(
                'Rep save could not be confirmed',
                'Keep Tempo open. If this continues, contact support@focustempo.app for help.',
              );
              return;
            }
            shouldMarkOvertimeReassuranceSeen =
              !latest.preferences?.hasSeenOvertimeReassurance && didSessionGoOverTarget(savedSession);
            isFirstQualifyingRep =
              !savedSession.isManual &&
              !latest.preferences?.hasFirstRealReturn &&
              !latest.sessions.some(isCountableFocusRep) &&
              isCountableFocusRep(savedSession);
            const { state: synced, newlyCompleted: completed } = syncChallengeProgress(merge.state);
            newlyCompleted = completed;
            // The review intent is decided against the same durable snapshot that
            // commits the rep, so a confirmed rep always carries its retry intent
            // and a refused save never leaves one behind. An intent that already
            // exists (from an earlier attempt) is never overwritten.
            const shouldQueueRating = shouldQueueAppStoreRating(
              savedSession,
              latest.sessions,
              latest.preferences,
              latest.onboardingComplete,
              APP_VERSION,
            );
            const existingRatingIntent = latest.preferences?.pendingRatingRequest;
            pendingRatingIntent = selectPendingRatingIntentForSave({
              existing: existingRatingIntent,
              savedOwnerId: durableOwnerId,
              shouldQueue: shouldQueueRating,
              sessionId: savedSession.id,
              appVersion: APP_VERSION,
              now: Date.now(),
            });
            const nextState = {
              ...synced,
              preferences: {
                ...preferencesWithPendingRatingIntent(synced.preferences),
                ...(isFirstQualifyingRep ? { hasFirstRealReturn: true } : {}),
                ...(shouldMarkOvertimeReassuranceSeen ? { hasSeenOvertimeReassurance: true } : {}),
              },
            };
            const durableState = prepareUserState(latest, nextState);
            await saveUserState(durableState, durableOwnerId);
            durableWriteCompleted = true;
            if (!isCurrentOperation()) {
              reconcileConfirmedRep();
              publicationStopped = true;
              return;
            }
            const publication = decideRepSavePublication({
              writtenOwnerId: durableOwnerId,
              currentOwnerId: ownerIdRef.current,
              boundaryInProgress: isAccountBoundaryInProgress(),
              memoryChangedSinceMerge: userStateRef.current !== latest,
            });
            if (publication === 'owner-changed' || publication === 'boundary') {
              if (publication === 'boundary') reconcileConfirmedRep();
              publicationStopped = true;
              return;
            }
            if (publication === 'merge-again') continue;
            setUserStateRaw(durableState);
            userStateRef.current = durableState;
            return;
          }
          throw new Error('Rep save retry limit reached');
        }, () => {
          schedulePersistenceRetry();
          // Once per save: RateSession shows the ongoing "Saving rep" notice until this save settles.
          if (transientNoticeShown) return;
          transientNoticeShown = true;
          Alert.alert(
            'Rep save could not be confirmed',
            'Keep Tempo open. If this continues, contact support@focustempo.app for help.',
          );
        });
        schedulePersistenceRetry();
        const persisted = await save;
        if (mergeRejected || publicationStopped || !isCurrentOperation()) {
          return durableWriteCompleted ? 'saved-stopped' : false;
        }
        if (!persisted) throw new Error('Local persistence is not ready');
      } catch (error) {
        if (persistenceBarrierRef.current.hasTerminalError()) {
          showActiveRepWriteFailure(error);
          return 'blocked';
        }
        if (!durableWriteCompleted) {
          schedulePersistenceRetry();
          // The barrier callback above already showed this alert once when it ran.
          if (!transientNoticeShown) {
            Alert.alert(
              'Rep save could not be confirmed',
              'Keep Tempo open. If this continues, contact support@focustempo.app for help.',
            );
          }
        }
        return durableWriteCompleted ? 'saved-stopped' : false;
      }
      if (!savedSession.isEmergencyUrge) {
        const duration_bucket = durationBucket(savedSession.durationSeconds);
        if (duration_bucket) {
          const urgeCount = getUrgeCount(savedSession);
          track('rep_saved', {
            outcome: status === 'completed' ? 'clean' : status === 'failed' ? 'escaped' : status,
            countable: isCountableFocusRep(savedSession),
            duration_bucket,
            urge_count_bucket: urgeCount >= 2 ? '2+' : String(urgeCount),
          });
        }
      }
      if (status === 'recovery') track('reset_completed');

      if (status === 'returned') fireHaptic('return');
      if (status === 'completed' || status === 'recovery') fireHaptic('complete');
      const consistencyOptions = { targetDays: userState.preferences?.trainingFrequency };
      const prevConsistency = getWeeklyConsistency(userState.sessions, consistencyOptions).daysTrainedThisWeek;
      const nextConsistency = getWeeklyConsistency([...userState.sessions, savedSession], consistencyOptions).daysTrainedThisWeek;
      if (nextConsistency > prevConsistency) {
        setTimeout(() => fireHaptic('return'), 220);
      }

      // The durable session state above triggers the single owner-aware
      // reconciliation effect, which recomputes the trained-range copy and
      // planned-rep reminders together.

      // Reference the rep's own local day, not wall-clock "now" (F-044) -- a
      // rep started before midnight and saved just after it must not be told
      // "Today: 0 reps" for the very rep it's celebrating.
      const summary = getTodaySummary([...userState.sessions, savedSession], savedSession.startTime);
      const stats = getCompletionStats(savedSession, summary.focusCount);
      const outcome = getCelebrationOutcome(savedSession, status);
      // One receipt for this earned moment. The rep celebration, the queued
      // level-up and any queued challenge follow-up all share it, so a stale
      // callback can never complete a later owner's moment (TEM-330).
      const celebrationReceipt = nextCelebrationReceipt(savedSession.id);
      const detectedPersonalBest = stats.subMinute ? null : detectPersonalBest(userState.sessions, savedSession, premium);
      if (detectedPersonalBest) setTimeout(() => fireHaptic('return'), 360);

      // Compute stamina progress once, up front, from the exact prev/next
      // getStaminaTracking pair that drives the ring — both the level-up
      // decision and whether this rep's "+1 progress" label is accurate
      // depend on it, so it's computed a single time and reused below rather
      // than re-derived from the session's own planned target/outcome.
      let staminaLabel: string | undefined;
      let staminaLabelIsLevelProgress = false;
      let levelSegments: { completed: number; required: number } | undefined;
      let levelUpPayload: LevelUpPayload | null = null;
      if (!stats.subMinute && savedSession.depth === 'Deep' && savedSession.mode !== 'Recovery') {
        const prevStamina = capStaminaForPlan(getStaminaTracking(userState.sessions), premium);
        const nextStamina = capStaminaForPlan(getStaminaTracking([...userState.sessions, savedSession]), premium);
        levelUpPayload = buildLevelUpPayload(prevStamina, nextStamina);
        if (
          !levelUpPayload &&
          !prevStamina.isMaxLvl &&
          nextStamina.level === prevStamina.level &&
          nextStamina.completionsHit > prevStamina.completionsHit
        ) {
          // Rep counted toward current level (completed and returned both = +1 pip).
          // completionsHit only advances when getStaminaTracking itself credited this
          // rep (live, non-manual, target AND actual duration both at/above the level
          // threshold) -- not whenever the planned target happened to clear the bar.
          staminaLabel = `+1 rep toward Level ${prevStamina.level + 1} · ${formatDurationLabel(prevStamina.reachTarget)}`;
          staminaLabelIsLevelProgress = true;
          levelSegments = { completed: nextStamina.completionsHit, required: nextStamina.completionsRequired };
        }
      }

      // Priority (Section J): level-up outranks a personal best and a challenge
      // completion. When this rep also levels the user up, the dedicated
      // level-up celebration below is the one full-screen follow-up -- a
      // personal best and/or challenge completion on the same rep fold into a
      // line on this receipt instead of chaining their own screens.
      const personalBest = levelUpPayload ? null : detectedPersonalBest;
      if (levelUpPayload) {
        // Fold every secondary reward earned by this same rep (personal best,
        // and/or any challenges that completed) into a single receipt line --
        // this is the one place that rule is expressed, regardless of how many
        // of the two also fired.
        const secondaryRewardParts = [
          ...(detectedPersonalBest ? [detectedPersonalBest.label] : []),
          ...(newlyCompleted.length > 0
            ? [`Also completed: ${newlyCompleted.map(challenge => challenge.name).join(', ')}`]
            : []),
        ];
        if (secondaryRewardParts.length > 0) {
          staminaLabel = secondaryRewardParts.join(' · ');
        }
        // Level up — queue the dedicated celebration to play after the rep celebration
        // dismisses. Haptics fire from LevelUpCelebration on mount; no inline label
        // beyond the secondary-reward line (if any) set above. Preload its sound now,
        // while the rep celebration is still on screen, so it's warm by the time the
        // level-up celebration actually mounts.
        preloadSound('levelUp');
        setLevelUp({ payload: levelUpPayload, receipt: celebrationReceipt });
      } else if (newlyCompleted.length > 0) {
        // Queue it — do NOT swap the celebration's content on a timer. The
        // RepCompleteCelebration component stays mounted and its ~3.2s dismissal
        // timer keeps running, so replacing the content at 2.5s gave the
        // challenge only ~700ms and skipped its entrance sequence. It is now
        // shown from handleCelebrationDismiss, once the rep celebration is done.
        setPendingChallengeCelebration({
          name: newlyCompleted.map(challenge => challenge.name).join(', '),
          receipt: celebrationReceipt,
        });
      }

      setCelebration({
        receipt: celebrationReceipt,
        outcome,
        session: savedSession,
        personalBest,
        stats: {
          durationLabel: stats.durationLabel,
          urgesHandledLabel: stats.urgesHandledLabel,
          todayCountLabel: stats.todayCountLabel,
          staminaLabel,
          staminaLabelIsLevelProgress,
          levelSegments,
          personalBestDetected: Boolean(detectedPersonalBest),
        },
      });
      playSound(status === 'recovery' ? 'recoveryComplete' : 'repComplete', userState.preferences?.soundEnabled !== false);

      // Post-first-rep notification primer (TEM-111): queue after celebration dismisses
      if (isFirstQualifyingRep) {
        bumpReminderGeneration();
        checkNotificationPermissionGranted().then(alreadyGranted => {
          if (!isCurrentOperation()) return;
          const current = userStateRef.current;
          // OS permission does not override a newer in-app opt-out.
          const explicitlyOptedOut = current.preferences?.notificationsEnabled === false;
          if (alreadyGranted && !explicitlyOptedOut) {
            const generation = notificationPreferenceGenerationRef.current;
            const stillCurrent = () => isCurrentOperation() && generation === notificationPreferenceGenerationRef.current;
            const enabled = withNotificationsEnabled(current);
            setUserState(prev => !stillCurrent() || prev.preferences?.notificationsEnabled === false ? prev : ({
              ...prev,
              preferences: { ...(prev.preferences || {}), notificationsEnabled: true },
            }));
            applyReminderReconciliation(
              enabled.preferences,
              enabled.sessions,
              () => stillCurrent() ? grantUnlessOptedOut(userStateRef.current) : null,
            ).catch(err => console.warn('[tempo] reminder scheduling after first-rep bootstrap failed:', err?.message ?? err));
          } else if (!alreadyGranted && Platform.OS !== 'web' && !current.preferences?.notificationsDeferred && !current.preferences?.notificationsEnabled) {
            // If the celebration already dismissed by the time this slow, cold
            // expo-notifications import resolves, show the primer immediately
            // instead of queuing it for a later, unrelated rep's celebration to
            // surface it (F-071).
            if (celebrationOverlayActiveRef.current) {
              const queuedOwnerId = ownerIdRef.current;
              const queuedAuthOwnerId = authenticatedOwnerIdRef.current;
              notifPrimerPendingOwnerRef.current = () => !isAccountBoundaryInProgress()
                && ownerIdRef.current === queuedOwnerId && authenticatedOwnerIdRef.current === queuedAuthOwnerId;
              setNotifPrimerPending(true);
            } else {
              setShowNotificationPrimer(true);
            }
          }
        });

      }
    }
    // The rating is now saved into userState.sessions -- the persisted 'rate'
    // snapshot (TEM-251) that protected this rep against a force-quit before
    // Save was tapped no longer applies once we get here.
    // The completed session is already durable. Startup detects its id and
    // retries clearing this recovery snapshot if the write still fails.
    if (!isCurrentOperation()) return;
    await writeActiveRepWithNotice(null);
    if (!isCurrentOperation()) return;
    setActiveSession(null);
    navigate('dashboard', 'back');
  };

  const handleCompleteShutdown = (firstTask: string, openLoops: string) => {
    const date = todayKey();
    setUserState(prev => ({
      ...prev,
      ...applyShutdownCompletion(prev, firstTask, openLoops, date, createId),
    }));
    navigate('dashboard', 'back');
  };

  const handleCompleteEmergencyUrge = (route: EscapeRoute) => {
    const now = Date.now();
    track('urge_surf_completed');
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
      updatedAt: nextSemanticEditTime(),
      rating: { focus: 'Okay', energyAfter: 'Stable', distraction: 'Low' },
      pauses: [{ type: 'urge', startTime: now - 30 * 1000, durationSeconds: 30, pausedAtElapsedSeconds: 0, returnedToFocusAtElapsedSeconds: 30 }],
    };
    fireHaptic('surfComplete');
    playSound('repComplete', userState.preferences?.soundEnabled !== false);
    setEmergencyOpen(false);
    setUserState(prev => {
      const withSession: UserState = { ...prev, sessions: [...prev.sessions, session] };
      const { state: synced } = syncChallengeProgress(withSession);
      return synced;
    });
    track('urge_logged', { context: 'outside_rep' });
    setCelebration({
      receipt: nextCelebrationReceipt(session.id),
      outcome: 'returned',
      stats: {
        durationLabel: `You waited out a ${route} urge for 30s. Nice.`,
        urgesHandledLabel: 'That counts toward your urge-surf practice.',
      },
    });
  };

  const shellScreens: AppScreen[] = ['dashboard', 'log', 'profile', 'recovery'];


  const handleUpdatePreferences = (next: UserPreferences) => {
    const previous = userStateRef.current.preferences;
    // A trainingFrequency change takes effect starting the NEXT calendar week,
    // not retroactively -- historical weeks must keep evaluating against
    // whatever target was actually in effect during them (F-103). Record the
    // change in a small history list before persisting; weeklyConsistency.ts's
    // streak walk looks up each week's target from this history.
    const trainingFrequencyChanged =
      typeof next.trainingFrequency === 'number' && next.trainingFrequency !== previous?.trainingFrequency;
    const nextWithHistory: UserPreferences = trainingFrequencyChanged
      ? {
          ...next,
          trainingFrequencyHistory: recordTrainingFrequencyChange(
            previous?.trainingFrequencyHistory,
            previous?.trainingFrequency,
            next.trainingFrequency as number,
          ),
        }
      : next;
    setUserState(prev => ({ ...prev, preferences: nextWithHistory }));
    const enabled = nextWithHistory.notificationsEnabled === true;
    const enabledChanged = enabled !== (previous?.notificationsEnabled === true);
    if (!enabled || enabledChanged) notificationPreferenceGenerationRef.current += 1;
    const scheduledRepsChanged = JSON.stringify(nextWithHistory.scheduledReps || []) !== JSON.stringify(previous?.scheduledReps || []);
    // Training days pick which weekdays the daily nudges fire on, so editing
    // them has to cancel and rebuild the reminder family like the other two.
    const trainingDaysChanged = JSON.stringify(nextWithHistory.trainingDays || []) !== JSON.stringify(previous?.trainingDays || []);
    // trainingTime feeds scheduleRepReminders' reminder copy/timing just like the other
    // three, so an edit to it must also trigger a rebuild (F-061) even though no current
    // UI edits it through this path yet.
    const trainingTimeChanged = (nextWithHistory.trainingTime || '') !== (previous?.trainingTime || '');
    // The morning nudge is an independent opt-in; turning it off must rebuild
    // the daily family even when the reminder time did not change.
    const morningReminderChanged = (nextWithHistory.morningReminderEnabled !== false) !== (previous?.morningReminderEnabled !== false);
    const notificationSettingsChanged = enabledChanged || scheduledRepsChanged || trainingDaysChanged || trainingTimeChanged || morningReminderChanged;
    if (!notificationSettingsChanged) return;
    bumpReminderGeneration();
    if (!enabled) {
      // applyReminderReconciliation (not a bare cancelAllReminders()) so a
      // failure here durably marks the device-local retry marker instead of
      // silently claiming success (F-145) -- the mount/foreground
      // reconciliation effect retries it from there.
      if (enabledChanged) applyReminderReconciliation(nextWithHistory, userState.sessions);
      return;
    }
    if (enabledChanged) {
      const generation = notificationPreferenceGenerationRef.current;
      const accountGeneration = revenueCatAccountGenerationRef.current;
      const owner = ownerIdRef.current;
      const authenticatedOwner = authenticatedOwnerIdRef.current;
      const isCurrent = () => generation === notificationPreferenceGenerationRef.current
        && accountGeneration === revenueCatAccountGenerationRef.current
        && owner === ownerIdRef.current
        && authenticatedOwner === authenticatedOwnerIdRef.current
        && !isAccountBoundaryInProgress();
      requestNotificationPermission().then(granted => {
        if (!isCurrent()) return;
        if (!granted) {
          setUserState(prev => !isCurrent() ? prev : ({
            ...prev,
            preferences: { ...(prev.preferences || {}), notificationsEnabled: false, notificationsAsked: true },
          }));
          return;
        }
        // applyReminderReconciliation (not a bare scheduleRepReminders) so this
        // also goes through the confirmed-cancellation gate and durably
        // records a failure -- otherwise a stale reminder from an earlier
        // failed disable could persist alongside the freshly-scheduled set
        // with nothing recorded (F-011/F-145).
        applyReminderReconciliation(userStateRef.current.preferences, userStateRef.current.sessions, () => isCurrent() ? userStateRef.current : null);
      });
      return;
    }
    const owner = ownerIdRef.current;
    const authenticatedOwner = authenticatedOwnerIdRef.current;
    const accountGeneration = revenueCatAccountGenerationRef.current;
    applyReminderReconciliation(nextWithHistory, userState.sessions, () =>
      owner === ownerIdRef.current && authenticatedOwner === authenticatedOwnerIdRef.current
      && accountGeneration === revenueCatAccountGenerationRef.current && !isAccountBoundaryInProgress()
        ? userStateRef.current : null);
  };

  const handleExportData = async (format: 'csv' | 'json') => {
    const sessions = userState.sessions;
    // Local calendar day, matching the export content's own per-row date and
    // the in-app Log screen's local-day bucketing -- not the UTC day, which
    // can name the file with the previous day's date shortly after local
    // midnight (F-007).
    const dateStamp = todayKeyFromTime(Date.now());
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
      // Native: write the payload to a real file, then share that file's URI
      // (F-077) -- see exportNative.ts for why (React Native core's
      // Share.share only supports plain text, never an actual file).
      const result = await exportDataNative(
        {
          fileName,
          content: payload,
          mimeType,
          dialogTitle: `Tempo rep history (${format.toUpperCase()})`,
          uti: isCSV ? 'public.comma-separated-values-text' : 'public.json',
        },
        {
          writeFile: async (name, content) => {
            const file = new File(Paths.cache, name);
            await file.write(content);
            return file.uri;
          },
          isSharingAvailable: () => Sharing.isAvailableAsync(),
          share: (uri, options) => Sharing.shareAsync(uri, options),
        },
      );
      if (!result.shared) {
        Alert.alert('Export failed', 'Sharing is not available on this device.');
      }
    } catch {
      Alert.alert('Export failed', 'Could not export data. Please try again.');
    }
  };

  const handleClearData = async () => {
    let signedInUserId: string | null;
    try {
      signedInUserId = await getSyncUserId();
    } catch {
      Alert.alert('Could not check account', 'Your history was not reset. Try again in a moment.');
      return;
    }
    const resetScope = getSessionHistoryResetScope(ownerIdRef.current, signedInUserId);
    if (resetScope === 'blocked') {
      Alert.alert(
        'Account still syncing',
        'Wait until Tempo finishes verifying this account on this phone, then reset history again.',
      );
      return;
    }
    // Reads userStateRef (not the `userState` render closure) because this is
    // bound as a native Alert.alert button handler in SettingsScreen -- it's
    // captured at the moment the confirm dialog opens, so any state update
    // that lands while it's showing would otherwise be silently reverted by a
    // stale closure. The functional setUserState form below is independently
    // safe against that same staleness for the actual state write; this ref
    // read is only for deciding the F-063 notification rebuild below, whose
    // inputs (preferences) this handler never itself mutates.
    const preferences = userStateRef.current.preferences;
    // Per-rep tombstones cover this device's known history. The account-wide
    // watermark also blocks older reps that another device has not uploaded yet.
    setUserState(prev => ({
      ...clearSessionHistory(prev, Date.now(), { syncAcrossDevices: resetScope === 'account' }),
      activeChallenges: [],
      completedChallenges: [],
      preferences: {
        ...(prev.preferences || {}),
        // Otherwise a user who reset training history before ever granting
        // notification permission could never be re-offered the first-rep
        // notification primer again (F-063).
        hasFirstRealReturn: false,
        // Sessions are wiped above, so every achievement's derived unlocked
        // state resets to false too -- clear the recorded unlock times with it,
        // or a re-earned achievement after this reset would keep quoting its
        // stale pre-reset timestamp instead of the real new unlock time (F-099).
        achievementUnlockedAt: {},
      },
    }));
    if (preferences?.notificationsEnabled === true) {
      // The morning reminder's "trained range" text is baked in at schedule
      // time, not recomputed when it fires -- rebuild it now against the
      // freshly-reset (lower) stamina target instead of leaving stale copy
      // (F-063). sessions is unconditionally [] above regardless of which
      // `prev` the updater actually saw, so getStaminaTracking's input here
      // doesn't depend on that timing either. Uses applyReminderReconciliation
      // (not a bare scheduleRepReminders) so this also goes through the
      // confirmed-cancellation gate (F-011/F-145).
      applyReminderReconciliation(preferences, [])
        .catch(err => console.warn('[tempo] reminder rebuild after history reset failed:', err?.message ?? err));
    }
  };

  const handleSubmitFeedback = useCallback((text: string, expectedOwnerId: string): Promise<FeedbackResult> => (
    submitFeedbackForCurrentOwner({
      client: supabase,
      track,
      getSyncUserId,
      getCurrentOwnerId: () => authenticatedOwnerIdRef.current,
      isAccountBoundaryInProgress,
    }, { expectedOwnerId, text, appVersion: APP_VERSION, platform: Platform.OS })
  ), [isAccountBoundaryInProgress]);

  // A plain value, not useMemo: the render depends on most of this component's state.
  const content = (() => {
    const isCurrentOperation = captureActiveRepOperationGuard();
    if (!introFinished) {
      return (
        <LaunchIntro
          ready={!loading && (fontsLoaded || fontsTimedOut)}
          onFadeOutComplete={() => setIntroFinished(true)}
        />
      );
    }

    if (screen === 'unfinishedRep' && staleRecovery) {
      const durationSeconds = getReliableRecoveryElapsedSeconds(staleRecovery);
      const cleanUpActivity = () => {
        cleanUpRecoveredLiveActivities(staleRecovery.liveActivityId, {
          consumePendingAction: consumePendingLiveActivityAction,
          endActivity: endRepLiveActivity,
          endOrphanedActivities: endOrphanedLiveActivities,
        });
        // F-136: neither exit path previously reached the idle nudge's id
        // (it was never persisted before this fix), so the OS could still
        // deliver a "wrap up your rep" notification for a rep the user just
        // discarded or already resolved via Review.
        if (staleRecovery.idleNudgeId) {
          const id = staleRecovery.idleNudgeId;
          // A nudge scheduled by an older build has no ledger record. If its
          // removal cannot be confirmed, write one now so the next launch can
          // retry instead of losing the only reference with the rep record.
          void cancelIdleWrapUpNudge(id)
            .then(cancelled => (cancelled ? undefined : recordPendingIdleNudgeCancel(id, Date.now())))
            .catch(() => console.warn('[tempo] idle nudge recovery record failed'));
        }
      };
      const review = async () => {
        if (!isCurrentOperation()) return;
        const recovered = buildRecoveredManualSession(staleRecovery);
        const reviewSnapshot: PersistedActiveRep = {
          ...staleRecovery,
          screen: 'rate',
          sessionConfig: recovered,
          repState: 'paused',
          accumulatedMs: durationSeconds * 1000,
          runStartMs: null,
          pauseStart: null,
          liveActivityId: null,
          savedAt: Date.now(),
        };
        try {
          await writeActiveRep(reviewSnapshot);
          if (!isCurrentOperation()) return;
        } catch (error) {
          if (!isCurrentOperation()) return;
          console.warn('[tempo] recovered rep review snapshot failed:', error instanceof Error ? error.message : error);
          activeRepWriteRetryActionRef.current = () => { void review(); };
          showActiveRepWriteFailure(error);
          return;
        }
        cleanUpActivity();
        setActiveSession(recovered);
        setStaleRecovery(null);
        navigate('rate');
      };
      const discard = () => {
        if (!isCurrentOperation()) return;
        void writeActiveRep(null).then(() => {
          if (!isCurrentOperation()) return;
          cleanUpActivity();
          setStaleRecovery(null);
          setActiveSession(null);
          navigate('dashboard', 'back');
        }).catch(error => {
          if (!isCurrentOperation()) return;
          console.warn('[tempo] unfinished rep discard failed:', error instanceof Error ? error.message : error);
          activeRepWriteRetryActionRef.current = discard;
          showActiveRepWriteFailure(error);
        });
      };
      return (
        <UnfinishedRepScreen
          snapshot={staleRecovery}
          durationSeconds={durationSeconds}
          onReview={review}
          onDiscard={discard}
        />
      );
    }

    if (screen === 'onboarding') {
      return (
        <Onboarding
          onUpgrade={handleUpgrade}
          onRestorePurchases={handleRestorePurchases}
          revenueCatPlanDetails={revenueCatPlanDetails}
          hasPremiumEntitlement={hasPremiumEntitlement}
          onComplete={(trainingFrequency, defaultRoutes, paywallChoice, trainingTime, focusGoal, focusArchetypeLabel, hasCompletedWarmup, customOtherRouteLabel) => setUserState(prev => ({
            ...prev,
            onboardingComplete: true,
            preferences: {
              ...(prev.preferences || {}),
              trainingFrequency,
              // Without this, daily reminders fall back to "every day" regardless of
              // the cadence chosen here, contradicting onboarding's own Rhythm step (F-062).
              trainingDays: spreadTrainingDays(trainingFrequency),
              ...(defaultRoutes ? buildDefaultEscapeRoutePatch(defaultRoutes) : {}),
              ...(paywallChoice ? { onboardingPaywallChoice: 'free' as const } : {}),
              ...(trainingTime === null
                ? { trainingTime: undefined, morningReminderEnabled: false }
                : trainingTime ? { trainingTime, morningReminderEnabled: true } : {}),
              ...(focusGoal ? { focusGoal } : {}),
              ...(focusArchetypeLabel ? { focusArchetype: focusArchetypeLabel } : {}),
              ...(hasCompletedWarmup ? { hasCompletedWarmup: true } : {}),
              // F-102: same preference field RateSessionScreen/DashboardScreen/
              // SettingsScreen already read from to substitute for "Other".
              ...(customOtherRouteLabel ? { customDefaultEscapeRoute: customOtherRouteLabel } : {}),
            },
          }))}
        />
      );
    }

    if (screen === 'planRep' && planRepDraft) {
      const draft = planRepDraft;
      const reminderNotice = Platform.OS === 'web'
        ? 'Reminders are not available on web.'
        : userState.preferences?.notificationsEnabled !== true
          ? 'Notifications are off in Settings, so this reminder will not fire.'
          : notificationsPermissionBlocked
            ? 'Notifications are blocked for Tempo in system settings, so this reminder will not fire.'
            : null;
      const leavePlanEditor = () => {
        if (planRepDraftRef.current?.key !== draft.key) return;
        setPlanRepDraft(null);
        navigate(draft.returnScreen, 'back');
      };
      return (
        <PlanRepEditor
          key={draft.key}
          rep={draft.rep}
          initialValues={draft.values}
          initialDayKey={draft.dayKey}
          todayDayKey={dayKey}
          categories={ensureRepCategories(userState)}
          preferences={userState.preferences}
          hasPremiumEntitlement={hasPremiumEntitlement}
          reminderNotice={reminderNotice}
          onSave={async (fields, existingId) => {
            const isCurrentOperation = capturePlanRepOperationGuard(draft.ownerId, draft.key);
            return completePlanEditorSave({
              save: () => handleSavePlannedRep(fields, existingId, draft.ownerId, isCurrentOperation, draft.plannedRepId),
              isSameDraftOpen: () => planRepDraftRef.current?.key === draft.key,
              isOperationCurrent: isCurrentOperation,
              onSaved: () => {
                setRepsCalendarState({ selectedDayKey: fields.dayKey, scope: 'day' });
                leavePlanEditor();
              },
            });
          }}
          onRemove={async id => {
            if (!draft.rep || draft.rep.id !== id || planRepDraftRef.current?.key !== draft.key) return false;
            const isCurrentOperation = capturePlanRepOperationGuard(draft.ownerId, draft.key);
            const removed = await handleRemovePlannedRep(draft.rep, draft.ownerId, isCurrentOperation);
            if (!removed || !isCurrentOperation()) return false;
            leavePlanEditor();
            return true;
          }}
          onCancel={leavePlanEditor}
          onManageCategories={values => {
            if (planRepDraftRef.current?.key !== draft.key) return;
            setPlanRepDraft(current => current?.key === draft.key ? { ...current, values } : current);
            setCategoryReturnScreen('planRep');
            setScreen('categoryManagement');
          }}
          onUpgrade={handleUpgrade}
          onRestorePurchases={handleRestorePurchases}
          revenueCatPlanDetails={revenueCatPlanDetails}
        />
      );
    }

    if (screen === 'customize') {
      return (
        <PlanSession
          userState={userState}
          initialGoal={planDraft?.goal}
          initialCategory={planDraft?.category}
          initialDuration={planDraft?.duration}
          initialMode={planDraft?.mode}
          initialDepth={planDraft?.depth}
          onStart={(goal, type, mode, depth, duration, isManual, manualDurationMins, category) => {
            const planReference = !isManual ? planDraft?.planReference : undefined;
            const scheduledRepId = !isManual ? planDraft?.scheduledRepId : undefined;
            // Re-arms the ref Ritual's onBack reset, so a Ritual -> Customize
            // -> Ritual round trip still clears tomorrowsTask once the rep
            // this task was for actually starts (F-053 follow-up).
            const fromTomorrowsTask = planDraft?.fromTomorrowsTask;
            const started = handleStartSession(goal, type, mode, depth, duration, isManual, manualDurationMins, undefined, undefined, false, category, scheduledRepId);
            if (!started) return;
            if (planReference) {
              setPendingSession(prev => (prev ? { ...prev, planReference } : prev));
            }
            if (fromTomorrowsTask) pendingSessionFromTomorrowsTaskRef.current = true;
            setPlanDraft(null);
          }}
          onCancel={() => { setPlanDraft(null); navigate('dashboard', 'back'); }}
          onManageCategories={(goal, category, duration, mode, depth) => {
            setPlanDraft({
              goal,
              category,
              duration,
              mode,
              depth,
              planReference: planDraft?.planReference,
              scheduledRepId: planDraft?.scheduledRepId,
              fromTomorrowsTask: planDraft?.fromTomorrowsTask });
            setCategoryReturnScreen('customize');
            setScreen('categoryManagement');
          }}
          onUpgrade={handleUpgrade}
          onRestorePurchases={handleRestorePurchases}
          hasPremiumEntitlement={hasPremiumEntitlement}
          revenueCatPlanDetails={revenueCatPlanDetails}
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
          onScheduleRep={rep => {
            // Routed through handleUpdatePreferences (not a raw setUserState) so the
            // reminder scheduler reconciles this new rep's OS notifications (F-016) --
            // a direct state write here would leave it silently unreminded.
            const preferences = userState.preferences || {};
            handleUpdatePreferences({
              ...preferences,
              scheduledReps: [...(preferences.scheduledReps || []), rep],
            });
          }}
          onAddCustomDuration={duration =>
            setUserState(prev => {
              const preferences = prev.preferences || {};
              const customDurations = preferences.customDurations || [];
              if (customDurations.includes(duration)) return prev;
              return {
                ...prev,
                preferences: {
                  ...preferences,
                  customDurations: [...customDurations, duration].sort((a, b) => a - b),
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
          preferences={userState.preferences}
          onUpdateRitualItems={(items: RitualItem[]) => setUserState(prev => ({
            ...prev,
            preferences: { ...(prev.preferences || {}), customRitualItems: items },
          }))}
          onUpgrade={handleUpgrade}
          onRestorePurchases={handleRestorePurchases}
          hasPremiumEntitlement={hasPremiumEntitlement}
          revenueCatPlanDetails={revenueCatPlanDetails}
          onStart={ritual => {
            if (activeRepRecoveryStateRef.current !== 'settled') {
              notifyActiveRepRecoveryPending();
              return;
            }
            if (loading || isAccountBoundaryInProgress() || !canStartActiveRepForCurrentOwner(
              ownerIdRef.current,
              authenticatedOwnerIdRef.current,
              authIdentityResolvedRef.current,
            )) return;
            if (!pendingSession) { setScreen('dashboard'); return; }
            const planned_duration_bucket = pendingSession.targetDurationMinutes === undefined
              ? undefined
              : durationBucket(pendingSession.targetDurationMinutes * 60);
            if (pendingSession.mode && planned_duration_bucket) {
              track('rep_started', { source: pendingRepStartSourceRef.current, mode: pendingSession.mode, planned_duration_bucket });
            }
            const now = Date.now();
            activeRepOwnerRef.current = getActiveRepOwnerForNewSession(
              ownerIdRef.current,
              authenticatedOwnerIdRef.current,
            );
            setActiveSession({ ...pendingSession, ritual, startTime: now });
            setPendingSession(null);
            if (pendingSessionFromTomorrowsTaskRef.current) {
              pendingSessionFromTomorrowsTaskRef.current = false;
              setUserState(prev => ({ ...prev, tomorrowsTask: undefined }));
            }
            navigate('timer');
          }}
          onBack={() => {
            const wasFromTomorrowsTask = pendingSessionFromTomorrowsTaskRef.current;
            pendingSessionFromTomorrowsTaskRef.current = false;
            const backToRecovery = pendingSession?.mode === 'Recovery';
            // Preserve what the user already set up (goal, category, duration,
            // intensity) so backing out of the ritual to edit something doesn't
            // throw the whole plan away and reset to recommendation defaults.
            if (pendingSession && !backToRecovery) {
              setPlanDraft({
                goal: pendingSession.goal ?? '',
                category: pendingSession.category ?? null,
                duration: pendingSession.targetDurationMinutes,
                mode: pendingSession.mode,
                depth: pendingSession.depth,
                fromTomorrowsTask: wasFromTomorrowsTask,
                planReference: pendingSession.planReference,
                scheduledRepId: pendingSession.scheduledRepId,
              });
            }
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
          notificationsPermissionBlocked={notificationsPermissionBlocked}
          onOpenProductFeedback={() => {
            openFeaturebaseBoardIfAvailable(isFeaturebaseFeedbackAvailable(), () => setScreen('featurebaseBoard'));
          }}
          onManageCategories={() => {
            setCategoryReturnScreen('settings');
            setScreen('categoryManagement');
          }}
          onUpgrade={handleUpgrade}
          onRestorePurchases={handleRestorePurchases}
          hasPremiumEntitlement={hasPremiumEntitlement}
          entitlementCheckFailed={entitlementCheckFailed}
          onRetryEntitlementCheck={handleRetryEntitlementCheck}
          revenueCatPlanDetails={revenueCatPlanDetails}
          accountEmail={accountEmail}
          hasVerifiedAccount={hasVerifiedAccount}
          onManageSubscriptions={manageRevenueCatSubscriptions}
          onDeleteAccount={hasVerifiedAccount ? handleDeleteAccount : undefined}
          onSignOut={hasVerifiedAccount ? handleSignOut : undefined}
          onBack={() => setScreen('profile')}
          analyticsConsent={analyticsConsent}
          analyticsConsentReady={analyticsConsentReady}
          analyticsConsentSaving={analyticsConsentSaving}
          analyticsConsentError={analyticsConsentError}
          analyticsConsentRetryChoice={analyticsConsentRetryChoice}
          onLoadAnalyticsConsent={loadAnalyticsConsent}
          onUpdateAnalyticsConsent={updateAnalyticsConsent}
          isSignedIn={Boolean(authenticatedOwnerIdRef.current)}
          feedbackOwnerId={authenticatedOwnerIdRef.current}
          onSubmitFeedback={handleSubmitFeedback}
          archivedCopies={archivedCopiesState && archivedCopiesState.ownerId === authenticatedOwnerIdRef.current ? archivedCopiesState.rows : null}
          onLoadArchivedCopies={() => { void handleLoadArchivedCopies(); }}
          onHideArchivedCopies={() => setArchivedCopiesState(null)}
        />
      );
    }
    if (screen === 'featurebaseBoard') {
      return (
        <FeaturebaseBoardScreen
          enabled={isFeaturebaseFeedbackAvailable()}
          onBack={() => setScreen('settings')}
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
          onSuccess={handleStandardSignIn}
        />
      );
    }
    if (screen === 'signIn') {
      return (
        <SignInView
          onBack={() => navigate('profile', 'back')}
          onCreateAccount={() => navigate('signUp')}
          onSuccess={handleStandardSignIn}
        />
      );
    }
    if (screen === 'resetPassword' && passwordRecoveryUserId) {
      return (
        <ResetPasswordView
          recoveryUserId={passwordRecoveryUserId}
          onBack={() => {
            setPasswordRecoveryUserId(null);
            // F-030: return to the interrupted rep (still live in
            // activeSession/tempo_active_rep) rather than stranding it.
            navigate(resetInterruptedTimer && activeSession ? 'timer' : 'profile', 'back');
            setResetInterruptedTimer(false);
          }}
          onSuccess={() => {
            setPasswordRecoveryUserId(null);
            navigate(resetInterruptedTimer && activeSession ? 'timer' : 'profile', 'back');
            setResetInterruptedTimer(false);
          }}
        />
      );
    }

    if (screen === 'categoryManagement') {
      return (
        <CategoryManagementView
          categories={ensureRepCategories(userState)}
          tombstonedNames={(userState.repCategories ?? []).filter(category => category.deletedAt).map(category => category.name)}
          onSave={categories => {
            // F-017/F-059: a rename only ever touched RepCategory.name, so
            // anything else that stored the category by that mutable name
            // string (persisted scheduledReps, the in-flight Plan Session
            // draft preserved across this trip to Manage) needs the same
            // old-name -> new-name migration or it silently orphans to
            // Uncategorised / clears the draft's selection.
            const renameMap = computeCategoryRenameMap(ensureRepCategories(userState), categories);
            const renameClock = nextSemanticEditTime();
            if (renameMap.size > 0) {
              setPlanDraft(prev => (prev?.category && renameMap.has(prev.category))
                ? { ...prev, category: renameMap.get(prev.category)! }
                : prev);
              setPlanRepDraft(prev => (prev?.values?.category && renameMap.has(prev.values.category))
                ? { ...prev, values: { ...prev.values, category: renameMap.get(prev.values.category)! } }
                : prev);
            }
            setUserState(prev => ({
              ...prev,
              repCategories: applyCategoryListEdit(prev.repCategories, categories),
              // Saved one-off plans store their category by name, so they migrate with the same rename map.
              // Each changed record advances its edit clock, so the rename wins LWW sync on other devices.
              plannedReps: renameMap.size > 0 && prev.plannedReps
                ? migratePlannedRepCategoryNames(prev.plannedReps, renameMap, renameClock)
                : prev.plannedReps,
              preferences: renameMap.size > 0 && prev.preferences?.scheduledReps
                ? {
                  ...prev.preferences,
                  scheduledReps: migrateScheduledRepCategoryNames(prev.preferences.scheduledReps, renameMap),
                }
                : prev.preferences,
            }));
          }}
          onBack={() => setScreen(categoryReturnScreen)}
        />
      );
    }
    if (screen === 'shutdown') return <ShutdownRitual onComplete={handleCompleteShutdown} onCancel={() => setScreen('dashboard')} />;
    if (screen === 'timer' && activeSession) {
      const timerGeneration = activeRepGenerationRef.current;
      const today = getTodaySummary(userState.sessions);
      const consistency = getWeeklyConsistency(userState.sessions, {
        targetDays: userState.preferences?.trainingFrequency,
        trainingFrequencyHistory: userState.preferences?.trainingFrequencyHistory,
      });
      return (
        <TimerView
          sessionConfig={activeSession}
          startBadge={activeSession.mode === 'Recovery' ? undefined : { repNumber: today.focusCount + 1, consistencyLabel: consistency.label }}
          urgeCategories={userState.preferences?.urgeCategories}
          idleReminderEnabled={userState.preferences?.idleReminderEnabled === true}
          leaveMirrorEnabled={userState.preferences?.leaveMirrorEnabled !== false}
          soundEnabled={userState.preferences?.soundEnabled !== false}
          resumeState={timerResumeState}
          onProgressChange={snapshot => handleTimerProgressChange(snapshot, timerGeneration)}
          onFinish={(durationSeconds, pauses, parkedThoughts, targetDurationMinutes) => {
            if (activeRepBoundaryInProgressRef.current || timerGeneration !== activeRepGenerationRef.current) return;
            // Finishing deliberately (target hit or "I'm done early") is proof of the comeback only once a
            // return was recorded: an earlier urge with a return is never re-judged as Escaped just because the
            // bank window hadn't elapsed. An urge with no recorded return is judged at Rate (R2-Q57).
            const hadRecordedReturn = pauses.some(p => p.type === 'urge' && typeof p.returnedToFocusAtElapsedSeconds === 'number');
            const finishedSession = { ...activeSession, endTime: Date.now(), durationSeconds, pauses, targetDurationMinutes, ...(parkedThoughts.length > 0 ? { parkedThoughts } : {}), ...(hadRecordedReturn ? { outcome: 'returned' as const } : {}) };
            setActiveSession(finishedSession);
            // Rating isn't a live-ticking timer, so the in-progress fields below
            // (repState/runStartMs/pauseStart) are irrelevant placeholders -- but
            // the completed session itself (TEM-251) DOES still need to survive a
            // force-quit until it's actually rated; writeActiveRep(null) here would
            // silently lose the whole rep if the app dies before Save is tapped.
            setTimerResumeState(undefined);
            const snapshotOwner = activeRepOwnerRef.current === undefined
              ? ownerIdRef.current
              : activeRepOwnerRef.current;
            activeRepOwnerRef.current = snapshotOwner;
            void writeActiveRepWithNotice({
              version: 1,
              ownerId: snapshotOwner,
              screen: 'rate',
              sessionConfig: finishedSession,
              repState: 'paused',
              accumulatedMs: durationSeconds * 1000,
              runStartMs: null,
              pauses,
              pauseStart: null,
              parkedThoughts: parkedThoughts ?? [],
              targetMinutes: targetDurationMinutes,
              liveActivityId: null,
              idleNudgeId: null,
              leaveMirrorShown: false,
              leaveStart: null,
              selectedCategory: null,
              savedAt: Date.now(),
            });
            navigate('rate');
          }}
          onLeaveEarly={(durationSeconds, pauses, outcome, parkedThoughts, targetDurationMinutes) => {
            if (activeRepBoundaryInProgressRef.current || timerGeneration !== activeRepGenerationRef.current) return;
            const leftSession = { ...activeSession, endTime: Date.now(), durationSeconds, pauses, ...(targetDurationMinutes !== undefined ? { targetDurationMinutes } : {}), ...(outcome !== undefined ? { outcome } : {}), ...(parkedThoughts && parkedThoughts.length > 0 ? { parkedThoughts } : {}) };
            setActiveSession(leftSession);
            setTimerResumeState(undefined);
            const snapshotOwner = activeRepOwnerRef.current === undefined
              ? ownerIdRef.current
              : activeRepOwnerRef.current;
            activeRepOwnerRef.current = snapshotOwner;
            void writeActiveRepWithNotice({
              version: 1,
              ownerId: snapshotOwner,
              screen: 'rate',
              sessionConfig: leftSession,
              repState: 'paused',
              accumulatedMs: durationSeconds * 1000,
              runStartMs: null,
              pauses,
              pauseStart: null,
              parkedThoughts: parkedThoughts ?? [],
              targetMinutes: targetDurationMinutes ?? activeSession?.targetDurationMinutes ?? 0,
              liveActivityId: null,
              idleNudgeId: null,
              leaveMirrorShown: false,
              leaveStart: null,
              selectedCategory: null,
              savedAt: Date.now(),
            });
            navigate('rate');
          }}
          onCancel={() => {
            if (isAccountBoundaryInProgress() || timerGeneration !== activeRepGenerationRef.current) return;
            const cancel = () => {
              setActiveRepBoundaryInProgress(true);
              void writeActiveRep(null).then(() => {
                setActiveSession(null);
                setTimerResumeState(undefined);
                navigate('dashboard', 'back');
                setActiveRepBoundaryInProgress(false);
              }).catch(error => {
                console.warn('[tempo] active rep discard failed:', error instanceof Error ? error.message : error);
                setActiveRepBoundaryInProgress(false);
                activeRepWriteRetryActionRef.current = cancel;
                showActiveRepWriteFailure(error);
              });
            };
            cancel();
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
          repCategories={ensureRepCategories(userState)}
          onAddCustomTag={tag => setUserState(prev => {
            const existing = prev.preferences?.customReflectionTags || [];
            if (existing.some(t => t.toLowerCase() === tag.toLowerCase())) return prev;
            return { ...prev, preferences: { ...(prev.preferences || {}), customReflectionTags: [...existing, tag] } };
          })}
          onBack={() => {
            if (!isCurrentOperation()) return;
            // Manual log entries have no timer to return to -- back means discard.
            // Timer-originated reps (finished/left early) should resume exactly
            // where they left off rather than losing the rep entirely. Either
            // way the persisted 'rate' snapshot (TEM-251) no longer describes
            // what's on screen once we leave Rate Session, so clear it here too.
            const discard = () => {
              if (!isCurrentOperation()) return;
              void writeActiveRep(null).then(() => {
                if (!isCurrentOperation()) return;
                if (activeSession.isManual) {
                  setActiveSession(null);
                  navigate('dashboard', 'back');
                  return;
                }
                setActiveSession({ ...activeSession, endTime: undefined, outcome: undefined });
                navigate('timer', 'back');
              }).catch(error => {
                if (!isCurrentOperation()) return;
                console.warn('[tempo] rated rep discard failed:', error instanceof Error ? error.message : error);
                activeRepWriteRetryActionRef.current = discard;
                showActiveRepWriteFailure(error);
              });
            };
            discard();
          }}
          onDiscardRep={() => {
            if (!isCurrentOperation()) return;
            // The timer already ended this rep's Live Activity and push row on finish/leave (TEM-309), so discard needs no server call.
            const discard = () => {
              if (!isCurrentOperation()) return;
              void writeActiveRep(null).then(() => {
                if (!isCurrentOperation()) return;
                setActiveSession(null);
                setTimerResumeState(undefined);
                navigate('dashboard', 'back');
              }).catch(error => {
                if (!isCurrentOperation()) return;
                console.warn('[tempo] rep discard failed:', error instanceof Error ? error.message : error);
                activeRepWriteRetryActionRef.current = discard;
                showActiveRepWriteFailure(error);
              });
            };
            discard();
          }}
        />
      );
    }
    return null;
  })();

  const isDashboardReady = !loading && (fontsLoaded || fontsTimedOut) && userState.onboardingComplete;

  // Fires the ambient App Store rating request (TEM-132) once the current screen has settled —
  // never call this synchronously inside a tap handler, per Apple's guidance.
  // Memoized (not a plain function) so callers that depend on it as a stable
  // reference -- e.g. RepCompleteCelebration's onDismiss below -- don't get a
  // new identity on every unrelated re-render.
  //
  // The intent is durable and owner-bound (TEM-330): it is committed with the
  // qualifying rep, spent only by the owner that earned it, and cleared only
  // after the native request resolves. A failed module load or an ambiguous
  // interruption therefore retries on the next launch. A retry can duplicate a
  // request that iOS had already accepted; that is the recorded preference.
  // `requested` means Tempo called StoreReview -- it is not proof a dialog appeared.
  const requestQueuedAppStoreRating = useCallback(() => {
    const intent = userStateRef.current.preferences?.pendingRatingRequest;
    if (!intent) return;
    // A deleted/reset rep means the qualifying moment is gone; never prompt for it.
    if (!userStateRef.current.sessions.some(session => session.id === intent.sessionId)) return;
    const ownerIsCurrent = () => isPendingRatingOwnerCurrent(intent, readRatingIntentOwnerState());
    if (!ownerIsCurrent()) return;
    if (!shouldRequestAppStoreRating(userStateRef.current.preferences, APP_VERSION)) {
      // The account has already been prompted for this version or is inside the
      // cooldown (possibly synced from another device). Nothing is retryable, so
      // clear the intent instead of leaving a dead prompt behind.
      setUserState(prev => prev.preferences?.pendingRatingRequest?.sessionId === intent.sessionId
        ? { ...prev, preferences: { ...(prev.preferences || {}), pendingRatingRequest: undefined } }
        : prev);
      return;
    }
    // One in-flight request per intent; the primer and the celebration tail both
    // call this and must not queue the same request twice.
    if (ratingRequestInFlightRef.current === intent.sessionId) return;
    ratingRequestInFlightRef.current = intent.sessionId;
    // Preserve the old guard's intent: a rep, account transition or celebration
    // that starts inside the delay makes this request stale.
    const scheduledGeneration = activeRepGenerationRef.current;
    const isCurrent = () => ownerIsCurrent()
      && activeRepGenerationRef.current === scheduledGeneration
      && activeSessionRef.current === null
      && !celebrationOverlayActiveRef.current
      && userStateRef.current.preferences?.pendingRatingRequest?.sessionId === intent.sessionId;
    setTimeout(async () => {
      if (!isCurrent()) {
        ratingRequestInFlightRef.current = null;
        return;
      }
      // A backgrounded app cannot reliably show the system prompt. Leave the
      // intent in place so a later launch retries it instead of marking it spent.
      if (AppState.currentState !== 'active') {
        ratingRequestInFlightRef.current = null;
        return;
      }
      const requested = await requestAppStoreRating(isCurrent);
      if (!requested || !isCurrent()) {
        // Keep the intent: a failed module load or an unverified owner is
        // retryable, and a later launch retries it (TEM-330).
        ratingRequestInFlightRef.current = null;
        return;
      }
      setUserState(prev => {
        if (prev.preferences?.pendingRatingRequest?.sessionId !== intent.sessionId) return prev;
        return {
          ...prev,
          preferences: {
            ...(prev.preferences || {}),
            ratingPrompted: true,
            ratingPromptedAt: Date.now(),
            ratingPromptedVersion: APP_VERSION,
            pendingRatingRequest: undefined,
          },
        };
      });
      ratingRequestInFlightRef.current = null;
    }, 2000);
  }, []);

  // A review intent committed by a previous launch is retried once state has
  // loaded and the earning owner is verified. An intent queued in this launch is
  // left to the celebration sequence so the request can never fire before the
  // celebration that earned it has had its turn.
  useEffect(() => {
    const intent = userState.preferences?.pendingRatingRequest;
    if (!intent) return;
    const shouldRetry = shouldRetryPendingRatingOnLaunch({
      intent,
      sessionStartedAt: appSessionStartedAtRef.current,
      owner: readRatingIntentOwnerState(),
      sessionStillExists: userState.sessions.some(session => session.id === intent.sessionId),
      introFinished,
      activeSession: activeSession !== null,
    });
    if (!shouldRetry) return;
    if (ratingRestartRetryAttemptedRef.current === intent.sessionId) return;
    ratingRestartRetryAttemptedRef.current = intent.sessionId;
    requestQueuedAppStoreRating();
  }, [loading, introFinished, activeSession, userState, activeRepGenerationVersion, identityResolutionVersion, accountVerified, requestQueuedAppStoreRating, readRatingIntentOwnerState]);

  // Same inputs as handleStartSession's guard, so Home can say why a start is refused.
  const startRepBlock = loading || isAccountBoundaryInProgress()
    ? 'syncing'
    : getStartRepBlock(ownerIdRef.current, authenticatedOwnerIdRef.current, authIdentityResolvedRef.current);
  const dashboardTab = (
    <Dashboard
      userState={userState}
      dayKey={dayKey}
      isActive={screen === 'dashboard'}
      onStartRep={handleStartRecommended}
      startRepBlock={startRepBlock}
      showHistoryRestoreNotice={showHistoryRestoreNotice}
      onSignIn={() => navigate('signIn')}
      onCustomizeRep={() => { setPlanDraft(null); navigate('customize'); }}
      onRecoveryClick={() => setScreen('recovery')}
      onShutdownClick={() => navigate('shutdown')}
      onUndoShutdownClick={() => setUserState(prev => ({ ...prev, ...applyShutdownUndo(prev) }))}
      onEmergencyClick={() => {
        track('urge_surf_started');
        setEmergencyOpen(true);
      }}
      onResumeTomorrowsTask={handleResumeTomorrowsTask}
      onDismissTomorrowsTask={() => setUserState(prev => ({ ...prev, tomorrowsTask: undefined }))}
      onOpenChallenge={() => setScreen('profile')}
      onOpenDevTools={SCREENSHOT_SEED_ENABLED ? () => Alert.alert('Dev tools', undefined, [
        { text: 'Seed analytics data + premium', onPress: () => { setDevPremium(true); setUserState(prev => syncChallengeProgress(buildDevAnalyticsState({ ...prev, onboardingComplete: true })).state); } },
        { text: devPremium ? 'Turn premium off' : 'Turn premium on', onPress: () => setDevPremium(p => !p) },
        { text: 'Clear reps', style: 'destructive', onPress: () => setUserState(prev => ({ ...prev, sessions: [] })) },
        { text: 'Cancel', style: 'cancel' },
      ]) : undefined}
      openLadderSignal={openLadderSignal}
      hasPremiumEntitlement={hasPremiumEntitlement}
      onUpgrade={handleUpgrade}
      onRestorePurchases={handleRestorePurchases}
      revenueCatPlanDetails={revenueCatPlanDetails}
      onDismissRingCoachmark={() => setUserState(prev => ({
        ...prev,
        preferences: { ...(prev.preferences || {}), hasSeenRingCoachmark: true },
      }))}
      onStartPlan={handleStartPlan}
      onOpenReps={() => navigateTab('log')}
      onSaveScheduledRep={rep => {
        // Routed through handleUpdatePreferences (not a raw setUserState) so an edited
        // rep's OS reminder is rebuilt at its new day/time/label (F-016) instead of
        // leaving a stale reminder scheduled for the old configuration.
        const prefs = userState.preferences || {};
        handleUpdatePreferences({
          ...prefs,
          scheduledReps: (prefs.scheduledReps || []).map(r => r.id === rep.id ? rep : r),
        });
      }}
    />
  );

  const logTab = (
    <LogView
      userState={userState}
      onDeleteSession={id => setUserState(prev => recordSessionDeletion(prev, id, nextSemanticEditTime()))}
      onUpdateSession={updated => setUserState(prev => {
        const withEdit: UserState = {
          ...prev,
          sessions: prev.sessions.map(session =>
            session.id === updated.id
              ? { ...updated, updatedAt: nextSemanticEditTime(Math.max(session.updatedAt ?? 0, updated.updatedAt ?? 0)) }
              : session),
        };
        // An edited rep's derived challenge progress can newly satisfy an active
        // challenge (getActiveChallengeViews recomputes from sessions on every
        // render), but only syncChallengeProgress actually transitions the
        // persisted challenge lifecycle -- without this call here, the same gap
        // F-087 closed for the recovered-stale-rep save path (above) (F-019).
        const { state: synced } = syncChallengeProgress(withEdit);
        return synced;
      })}
      dayKey={dayKey}

      onUpgrade={handleUpgrade}
      onRestorePurchases={handleRestorePurchases}
      hasPremiumEntitlement={hasPremiumEntitlement}
      revenueCatPlanDetails={revenueCatPlanDetails}
      onManageCategories={() => { setCategoryReturnScreen('log'); setScreen('categoryManagement'); }}
      calendarStore={repsCalendarStore}
      onPlanRep={plannedDayKey => openPlanRepEditor(null, plannedDayKey, 'log')}
      onEditPlan={rep => openPlanRepEditor(rep, rep.dayKey, 'log')}
      onRemovePlan={rep => {
        const ownerId = ownerIdRef.current;
        const authenticatedOwnerId = authenticatedOwnerIdRef.current;
        const isCurrentOperation = capturePlanRepOperationGuard(ownerId);
        confirmDestructive({
          title: 'Remove this plan?',
          message: 'The planned rep and its reminder are removed. Reps you already completed stay in your history.',
          confirmLabel: 'Remove',
          cancelLabel: 'Keep plan',
          onConfirm: () => {
            void handleRemovePlannedRep(rep, ownerId, isCurrentOperation).then(removed => {
              if (!removed && ownerIdRef.current === ownerId && authenticatedOwnerIdRef.current === authenticatedOwnerId) {
                Alert.alert('Plan not removed', 'Your plan is still here. Check your account and try again.');
              }
            });
          },
        });
      }}
      onStartPlan={handleStartPlan}
      startRepBlock={startRepBlock}
      onSignIn={() => navigate('signIn')}
      onSaveScheduledRep={rep => {
        // Routed through handleUpdatePreferences so the edited rep's reminder is rebuilt (F-016).
        const prefs = userState.preferences || {};
        handleUpdatePreferences({
          ...prefs,
          scheduledReps: (prefs.scheduledReps || []).map(r => r.id === rep.id ? rep : r),
        });
      }}
    />
  );

  const recoveryTab = <RecoveryView userState={userState} onStart={handleStartSession} onBack={() => setScreen('dashboard')} hasPremiumEntitlement={hasPremiumEntitlement} />;

  const profileTab = (
    <AnalyticsView
      userState={userState}
      dayKey={dayKey}
      isActive={screen === 'profile'}
      onNavigateToDashboard={() => setScreen('dashboard')}
      onNavigateToLog={(targetDayKey) => { setRepsCalendarState({ selectedDayKey: targetDayKey, scope: 'day' }); setScreen('log'); }}
      onOpenSettings={() => setScreen('settings')}
      onOpenSignUp={() => setScreen('signUp')}
      onOpenSignIn={() => setScreen('signIn')}
      accountEmail={accountEmail}
      hasVerifiedAccount={hasVerifiedAccount}
      syncStatus={cloudSyncStatus}
      onRestorePurchases={handleRestorePurchases}
      hasPremiumEntitlement={hasPremiumEntitlement}
      onUpgrade={handleUpgrade}
      revenueCatPlanDetails={revenueCatPlanDetails}
    />
  );

  // Memoized so the celebration's own auto-dismiss timer effect (keyed on this
  // callback's identity) doesn't restart on an unrelated re-render while the
  // celebration is visible -- e.g. the async notification-permission check
  // inside handleSaveRating resolving mid-celebration used to reset the clock.
  // Dismissal is bound to the receipt on screen (TEM-330): a timer, press or
  // queued callback captured for an older celebration is ignored, and nothing
  // completes while the earning owner is not the verified current owner. The
  // sequence itself is unchanged: challenge follow-up, then primer, then
  // level-up, then the rating tail. A failed boundary that clears re-presents
  // the celebration, so dismissal is deferred rather than lost.
  const handleCelebrationDismiss = useCallback((receiptId: number) => {
    if (!celebration || !isCelebrationReceiptCurrent(receiptId, celebration.receipt.id)) return;
    if (!canPresentCelebration(celebration.receipt, readCelebrationOwnerState())) return;
    const wasRecovery = celebration.outcome === 'recovery';
    setCelebration(null);
    // A challenge finished by this same rep waits its turn: show it only now
    // that the rep celebration has had its full display time, so it mounts
    // fresh and gets its own entrance sequence and full duration. A queued
    // follow-up from a different moment is discarded, never surfaced here.
    const challengeBelongsHere = pendingChallengeCelebration !== null
      && pendingChallengeCelebration.receipt.id === celebration.receipt.id;
    if (pendingChallengeCelebration && !challengeBelongsHere) {
      setPendingChallengeCelebration(null);
    }
    if (challengeBelongsHere && pendingChallengeCelebration) {
      const challengeReceipt = nextCelebrationReceipt(celebration.receipt.sessionId);
      setPendingChallengeCelebration(null);
      fireHaptic('return');
      playSound('repComplete', userStateRef.current.preferences?.soundEnabled !== false);
      setCelebration({
        receipt: challengeReceipt,
        outcome: 'challenge',
        stats: { durationLabel: `Challenge: ${pendingChallengeCelebration.name}` },
      });
      return;
    }
    // A primer queued for another owner is dropped; this dismissal then behaves as if none was queued.
    const primerQueued = notifPrimerPendingRef.current;
    if (primerQueued) {
      notifPrimerPendingRef.current = false;
      setNotifPrimerPending(false);
    }
    if (primerQueued && notifPrimerPendingOwnerRef.current()) {
      setShowNotificationPrimer(true);
      // The primer takes this moment's turn, so a level-up queued behind it can
      // never run and must not resurface on a later rep's celebration.
      if (levelUp) {
        setLevelUp(null);
        setLevelUpPhase('none');
      }
    } else if (wasRecovery) {
      // Reset dismiss doesn't chain into level-up/rating prompts.
    } else if (levelUp && levelUp.receipt.id === celebration.receipt.id) {
      setLevelUpPhase('glow');
    } else {
      // A level-up from an earlier moment must not start here.
      if (levelUp) {
        setLevelUp(null);
        setLevelUpPhase('none');
      }
      requestQueuedAppStoreRating();
    }
  }, [celebration, levelUp, requestQueuedAppStoreRating, pendingChallengeCelebration, nextCelebrationReceipt, readCelebrationOwnerState]);

  // Completion callbacks carry the same owner + receipt fence, so a late glow or
  // sheet callback from an earlier celebration cannot advance a newer owner's moment.
  const handleLevelUpGlowDone = useCallback((receiptId: number) => {
    if (!isCelebrationReceiptCurrent(receiptId, levelUpReceiptIdRef.current)) return;
    if (!levelUpVisible) return;
    setLevelUpPhase('milestone');
  }, [levelUpVisible]);

  const closeLevelUp = useCallback((receiptId: number, seePath: boolean) => {
    if (!isCelebrationReceiptCurrent(receiptId, levelUpReceiptIdRef.current)) return;
    if (!levelUpVisible) return;
    setLevelUpPhase('none');
    setLevelUp(null);
    levelUpReceiptIdRef.current = null;
    if (seePath) setOpenLadderSignal(s => s + 1);
    requestQueuedAppStoreRating();
  }, [requestQueuedAppStoreRating, levelUpVisible]);

  // ErrorBoundary offers retry and support without resetting unreadable data.
  // Keep the persistence barrier closed while that data remains unreadable.
  if (unreadableUserStateError) throw unreadableUserStateError;

  return (
    <View className="flex-1 bg-paper">
      {/* All platforms share Tempo's directional horizontal pager. */}
      {isDashboardReady && (
        <View style={{ flex: 1, overflow: Platform.OS === 'web' ? 'clip' as 'hidden' : 'hidden' }} onLayout={e => setPagerWidth(e.nativeEvent.layout.width)}>
          {/* Wait for true container width before rendering — avoids viewport-width stretch on web */}
          {pagerWidth > 0 && <Animated.View style={[tabTrackStyle, { flexDirection: 'row', width: pagerWidth * 4, height: '100%' }]}>
            <View style={{ width: pagerWidth, height: '100%' }} pointerEvents={screen === 'dashboard' ? 'auto' : 'none'}>
              {dashboardTab}
            </View>
            <View style={{ width: pagerWidth, height: '100%' }} pointerEvents={screen === 'log' ? 'auto' : 'none'}>
              {logTab}
            </View>
            <View style={{ width: pagerWidth, height: '100%' }} pointerEvents={screen === 'recovery' ? 'auto' : 'none'}>
              {recoveryTab}
            </View>
            <View style={{ width: pagerWidth, height: '100%' }} pointerEvents={screen === 'profile' ? 'auto' : 'none'}>
              {profileTab}
            </View>
          </Animated.View>}
        </View>
      )}
      {/* Non-tab screens overlay the pager via absoluteFill. The pager mounts underneath as soon
          as isDashboardReady flips, but the overlay itself only yields once introFinished --
          otherwise LaunchIntro's own fade-out gets skipped and the reveal animation never plays. */}
      <ScreenTransition key={screen} type={transitionType}>
        {isDashboardReady && introFinished && TAB_SCREENS.includes(screen) ? null : content}
      </ScreenTransition>
      {!loading && shellScreens.includes(screen) && (
        Platform.OS === 'ios'
          ? <NativeTabBar screen={screen} onNavigate={navigateTab} />
          : <BottomNav screen={screen} onNavigate={navigateTab} />
      )}
      <EmergencyUrgeSheet
        visible={emergencyOpen}
        defaultRoute={getDefaultEscapeRoutes(userState.preferences)[0]}
        preferences={userState.preferences}
        onComplete={handleCompleteEmergencyUrge}
        onCancel={() => setEmergencyOpen(false)}
      />
      <RepCompleteCelebration
        key={`celebration-${celebration?.receipt.id ?? 'idle'}`}
        visible={celebrationVisible}
        outcome={celebration?.outcome || 'completed'}
        session={celebration?.session}
        categories={ensureRepCategories(userState)}
        stats={celebration?.stats}
        personalBest={celebration?.personalBest}
        autoDismissMs={celebration?.stats?.personalBestDetected ? 4200 : undefined}
        onDismiss={() => {
          if (celebration) handleCelebrationDismiss(celebration.receipt.id);
        }}
      />
      <LevelUpCelebration
        key={`level-up-${levelUp?.receipt.id ?? 'idle'}`}
        visible={levelUpVisible && levelUpPhase === 'glow'}
        payload={levelUp?.payload ?? null}
        onDone={() => {
          if (levelUp) handleLevelUpGlowDone(levelUp.receipt.id);
        }}
        soundEnabled={userState.preferences?.soundEnabled !== false}
      />
      <LevelUpSheet
        visible={levelUpVisible && levelUpPhase === 'milestone'}
        payload={levelUpVisible ? levelUp?.payload ?? null : null}
        onClose={() => {
          if (levelUp) closeLevelUp(levelUp.receipt.id, false);
        }}
        onSeePath={() => {
          if (levelUp) closeLevelUp(levelUp.receipt.id, true);
        }}
      />
      <Modal transparent visible={activeRepWriteNotice !== null} onRequestClose={() => {
        activeRepWriteNoticeShownRef.current = false;
        setActiveRepWriteNotice(null);
        resetActiveRepWriteRetry();
      }}>
        <View accessibilityViewIsModal className="flex-1 justify-center px-6" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <View className="rounded-lg bg-paper p-6">
            <Text accessibilityRole="header" className="mb-3 text-xl font-semibold text-ink">Rep changes not saved</Text>
            <Text className="mb-6 text-base text-ink">
              {activeRepWriteNotice === 'support'
                ? 'Tempo could not save or clear this rep. Keep Tempo open and contact support@focustempo.app for help.'
                : 'Tempo could not save or clear this rep after several tries. Keep Tempo open and retry.'}
            </Text>
            {activeRepWriteNotice === 'retry' && <Button onPress={() => {
              activeRepWriteNoticeShownRef.current = false;
              setActiveRepWriteNotice(null);
              activeRepWriteRetryActionRef.current();
            }}>Retry</Button>}
            <Button variant="secondary" onPress={() => {
              activeRepWriteNoticeShownRef.current = false;
              setActiveRepWriteNotice(null);
              resetActiveRepWriteRetry();
            }}>{activeRepWriteNotice === 'support' ? 'Close' : 'Later'}</Button>
          </View>
        </View>
      </Modal>
      <TrialNoticeBanner notice={trialNotice} onDismiss={dismissTrialNotice} />
      <Modal transparent visible={legacyDialogQueue.length > 0} animationType="fade" onRequestClose={() => {}}>
        <View accessibilityViewIsModal className="flex-1 justify-center px-6" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <View className="rounded-lg bg-paper p-6">
            <Text accessibilityRole="header" className="mb-3 text-xl font-semibold text-ink">{legacyDialogQueue[0]?.title}</Text>
            <Text className="mb-6 text-base text-ink">{legacyDialogQueue[0]?.message}</Text>
            {legacyDialogQueue[0]?.buttons.map((button, index) => (
              <Button key={index} variant={button.style === 'destructive' ? 'danger' : button.style === 'cancel' ? 'secondary' : 'primary'} onPress={() => {
                setLegacyDialogQueue(queue => queue.slice(1));
                button.onPress?.();
              }}>{button.text}</Button>
            ))}
          </View>
        </View>
      </Modal>
      <NotificationPrimer
        visible={showNotificationPrimer}
        trainingTime={userState.preferences?.trainingTime}
        onEnable={() => {
          const generation = notificationPreferenceGenerationRef.current;
          const accountGeneration = revenueCatAccountGenerationRef.current;
          const owner = ownerIdRef.current;
          const authenticatedOwner = authenticatedOwnerIdRef.current;
          const isCurrent = () => generation === notificationPreferenceGenerationRef.current
            && accountGeneration === revenueCatAccountGenerationRef.current
            && owner === ownerIdRef.current
            && authenticatedOwner === authenticatedOwnerIdRef.current
            && !isAccountBoundaryInProgress();
          setShowNotificationPrimer(false);
          bumpReminderGeneration();
          requestNotificationPermission().then(granted => {
            if (isCurrent()) {
              setUserState(prev => !isCurrent() ? prev : ({
                ...prev,
                preferences: { ...(prev.preferences || {}), notificationsEnabled: granted, notificationsDeferred: !granted },
              }));
              if (granted) {
                const enabled = withNotificationsEnabled(userStateRef.current);
                applyReminderReconciliation(
                  enabled.preferences,
                  enabled.sessions,
                  () => isCurrent() ? withNotificationsEnabled(userStateRef.current) : null,
                ).catch(() => console.warn('[tempo] reminder scheduling after primer enable failed'));
              }
            }
            // Wait for the native permission dialog to fully resolve before queuing the
            // rating prompt, so the two system dialogs can never overlap. Runs on every path.
            requestQueuedAppStoreRating();
          });
        }}
        onDismiss={() => {
          setShowNotificationPrimer(false);
          setUserState(prev => ({
            ...prev,
            preferences: { ...(prev.preferences || {}), notificationsDeferred: true },
          }));
          requestQueuedAppStoreRating();
        }}
      />
    </View>
  );
}

export default function App() {
  const { width: viewportWidth, height: viewportHeight } = useWindowDimensions();
  const compactWebViewport = Platform.OS === 'web' && viewportWidth <= 480;
  const compactAppFrameStyle = compactWebViewport ? {
    width: Math.min(IPHONE_12_CSS_WIDTH, viewportWidth),
    height: Math.min(IPHONE_12_CSS_HEIGHT, viewportHeight),
    borderRadius: 0,
    borderWidth: 0,
  } : null;
  const webPreviewContentStyle = compactWebViewport
    ? [styles.webPreviewContent, { minHeight: viewportHeight, justifyContent: 'center' as const, paddingVertical: 0 }]
    : styles.webPreviewContent;
  const shell = Platform.OS === 'web' ? (
    <ScrollView
      style={styles.webPreviewShell}
      contentContainerStyle={webPreviewContentStyle}
      scrollEnabled={!compactWebViewport}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.appFrame, compactAppFrameStyle]}>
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
