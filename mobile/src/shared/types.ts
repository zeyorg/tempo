export type SessionType = 'Focus' | 'Recovery';
export type SessionMode = 'Intense' | 'Moderate' | 'Light' | 'Recovery';
export type EarlyEndReason = 'Task unclear' | 'Energy low' | 'Distracted' | 'Overestimated duration' | 'Finished early' | 'Other';
// A reflection tag is any user-facing label attached to a rep at rating time.
// REFLECTION_TAGS (shared/constants/session.ts) is the built-in suggestion
// set; UserPreferences.customReflectionTags holds tags the user has typed in
// themselves (TEM-249). Kept as a plain string, not a closed union, so custom
// tags type-check alongside the built-ins.
export type ReflectionTag = string;
// F-139: 'Zoned out' was declared here but no code path in
// escapeRouteToUnloggedEscape (sessionHelpers.ts) ever produced it --
// confirmed unreachable by a repo-wide grep before removal. Narrow
// deletion-only cleanup per the approved decision; do not add new mapping
// logic to start producing it.
export type UnloggedEscape = 'No' | 'Checked phone' | 'Switched tab/app' | 'Changed task';
export type RepOutcome = 'completed' | 'returned' | 'failed';
export type EscapeRoute = 'None' | 'Phone' | 'Short-form content' | 'Email' | 'Fatigue' | 'Anxiety' | 'Task switching' | 'Other';
export type FocusArchetypeLabel = 'Quick-Slip' | 'Mind-Wanderer' | 'Steady-Climber' | 'Scattered-Starter';

/**
 * Durable intent to make the one ambient App Store rating request for a rep.
 * Stored with the owner that earned it so a later account can never spend it.
 */
export interface PendingRatingRequest {
  ownerId: string | null;
  authenticatedOwnerId: string | null;
  sessionId: string;
  appVersion: string;
  queuedAt: number;
}

export interface PauseBlock {
  // Legacy-only: AppState pauses remain readable in history; current writers emit urge or valid.
  type: 'urge' | 'valid' | 'background';
  reason?: 'distraction' | 'valid' | null;
  startTime: number;
  durationSeconds: number;
  pausedAtElapsedSeconds?: number;
  returnedToFocusAtElapsedSeconds?: number;
  category?: string;
  note?: string;
  // True only for an urge reconstructed from memory during stale-recovery
  // rating (RateSessionScreen's "how many urges do you remember" control) --
  // its startTime/durationSeconds are synthesized placeholders, not measured
  // live, so RepTimeline must not present them as an exact recorded time (F-046).
  recalled?: boolean;
}

export interface ParkedThought {
  text: string;
  capturedAtSeconds: number;
}

// Checked state for a ritual checklist, keyed by RitualItem.id. Generic (rather than
// fixed keys) so a Pro user's custom checklist persists in the same shape as the default one.
export type RitualState = Record<string, boolean>;

export interface RitualItem {
  id: string;
  label: string;
  sub?: string;
}

export interface RepCategory {
  id: string;
  name: string;
  color: string;
  sortOrder?: number;
  updatedAt?: number;
  deletedAt?: number;
}

export interface SessionPlanReference {
  kind: 'one-off' | 'recurring';
  sourceId: string;
  occurrenceDayKey: string;
}

export interface SessionData {
  id: string;
  type: SessionType;
  mode: SessionMode;
  depth: 'Deep' | 'Shallow';
  startTime: number;
  endTime: number;
  /** Client-authored edit clock used for cross-device last-write-wins sync. */
  updatedAt?: number;
  durationSeconds: number;
  targetDurationMinutes?: number;
  goal: string;
  /** Rep category name at time of session — forward-only snapshot. */
  category?: string;
  /** ScheduledRep.id this session fulfilled, if started from a due scheduled rep — lets the due-occurrence check see it's already been completed. */
  scheduledRepId?: string;
  /** Exact one-off or recurring dated occurrence used to start this session. */
  planReference?: SessionPlanReference;
  isManual?: boolean;
  /** Manual history recovered from an abandoned persisted timer snapshot. */
  recoveredFromStaleRep?: boolean;
  rating?: SessionRating;
  pauses?: PauseBlock[];
  ritual?: RitualState;
  earlyEndReason?: EarlyEndReason;
  reflectionTags?: ReflectionTag[];
  reflectionNote?: string;
  unloggedEscape?: UnloggedEscape;
  predictedEscapeRoute?: EscapeRoute;
  actualEscapeRoute?: EscapeRoute;
  actualEscapeRoutes?: EscapeRoute[];
  trainingSignalDismissedAt?: number;
  isEmergencyUrge?: boolean;
  outcome?: RepOutcome;
  wasAutoEnded?: boolean;
  parkedThoughts?: ParkedThought[];
  /** Focus Tank was below the low-tank threshold when this rep was started (TEM-109). */
  wasLowFocusTankAtStart?: boolean;
}

/** Durable deletion record; kept outside sessions so deleted reps stay invisible locally. */
export interface SessionTombstone {
  id: string;
  deletedAt: number;
}

export type SessionRating = {
  focus: 'Poor' | 'Okay' | 'Strong';
  energyAfter: 'Drained' | 'Stable' | 'Energized';
  distraction: 'None' | 'Low' | 'Medium' | 'High';
};

export interface ShutdownNote {
  id: string;
  date: string;
  firstTask: string;
  openLoops: string;
  createdAt: number;
}

export interface UserPreferences {
  soundEnabled?: boolean;
  // On by default: vibration feedback for rep milestones and urges.
  hapticsEnabled?: boolean;
  notificationsEnabled?: boolean;
  notificationsAsked?: boolean;
  // Opt-in: a single neutral notification if a rep runs well past its target
  // unattended. Off by default -- it's the one interruption in the model.
  idleReminderEnabled?: boolean;
  // On by default: a non-scoring "did an urge pull you away?" prompt when the
  // user returns from backgrounding the app while unlocked (never fires for
  // locking the phone). Never fails or downgrades a rep -- the user supplies
  // the verdict.
  leaveMirrorEnabled?: boolean;
  defaultEscapeRoute?: EscapeRoute;
  defaultEscapeRoutes?: EscapeRoute[];
  customDefaultEscapeRoute?: string;
  customDurations?: number[];
  // User-created reflection tags (TEM-249), shown alongside the built-in
  // REFLECTION_TAGS set as selectable chips in RateSessionScreen and as
  // filter options in LogScreen. Local-first, synced like the rest of
  // UserState/preferences.
  customReflectionTags?: string[];
  seenLadderLevel?: number; // highest stamina level whose unlocked duration the user has seen in Plan-rep
  scheduledReps?: ScheduledRep[];
  urgeCategories?: string[];
  trainingDays?: number[]; // 0=Sunday..6=Saturday. Days you train; others are rest days that never break a streak. Unset = every day.
  trainingFrequency?: number; // 1-7 days per week
  // History of trainingFrequency changes (F-103), so weeklyConsistency.ts can
  // evaluate each historical week against whatever target was actually in
  // effect during it instead of retroactively applying the current value.
  // See TrainingFrequencyHistoryEntry in shared/lib/weeklyConsistency.ts.
  trainingFrequencyHistory?: { effectiveFromWeekStart: number; targetDays: number }[];
  onboardingPaywallChoice?: 'annual' | 'monthly' | 'weekly' | 'free';
  pushPermissionAsked?: boolean;
  notificationsDeferred?: boolean; // "Not now" on the post-first-rep primer; iOS slot not burned
  // v4 onboarding fields
  trainingTime?: string; // e.g. "09:00", from Screen 2 — used for reminder copy + scheduling
  morningReminderEnabled?: boolean; // Absent preserves the legacy morning reminder default.
  focusGoal?: string; // the "why" answer (chip value), from Screen 2
  focusArchetype?: FocusArchetypeLabel; // cached derived label from focusArchetype.ts (recomputable)
  hasCompletedWarmup?: boolean; // set when the guided rep (Screen 4) finishes
  hasFirstRealReturn?: boolean; // set after first real-rep return; gates streak-#1 confetti + notification primer
  // Achievement id -> epoch ms the first time its unlocked condition became
  // true (F-099). Achievements themselves stay fully derived from sessions on
  // every render; this is the minimal persisted signal needed to answer "which
  // was unlocked most recently" for Analytics' Latest milestone spotlight.
  achievementUnlockedAt?: Record<string, number>;
  // True once the one-time historical backfill below has run for this account
  // (F-099 upgrade-path fix). Guards against re-walking the full session
  // history on every relaunch after the first one.
  achievementHistoryBackfilled?: boolean;
  hasSeenOvertimeReassurance?: boolean; // set after the first over-target rep teaches that overtime is fine
  hasSeenRingCoachmark?: boolean; // set once the stamina-ring first-view coachmark is dismissed/acknowledged
  ratingPrompted?: boolean; // set the instant the native rating request is made (TEM-132); no callback confirms it was shown
  ratingPromptedAt?: number; // epoch ms of the last ratingPrompted call; gates the cooldown before it can fire again
  ratingPromptedVersion?: string; // app version in which the native rating request was last made
  // Owner-bound review intent (TEM-330). Committed inside the same durable state
  // write as the qualifying rep and cleared only after the native request
  // resolves, so an interrupted request is retried on the next launch. A retry
  // can make a duplicate request; that tradeoff is deliberate and recorded.
  pendingRatingRequest?: PendingRatingRequest;
  // Pro-only: user-edited pre-rep ritual checklist (add/remove/reorder items).
  // Undefined or empty falls back to the default focus ritual checklist.
  customRitualItems?: RitualItem[];
}

export interface ScheduledRep {
  id: string;
  hour: number;
  minute: number;
  daysOfWeek: number[]; // 0=Sunday..6=Saturday
  durationMinutes: number;
  mode?: SessionMode;
  depth?: 'Deep' | 'Shallow';
  category?: string;
  label?: string;
  escapeRoute?: EscapeRoute;
  /**
   * Local YYYY-MM-DD of the day this series began. Projections never claim an
   * occurrence before it, so a newly created series cannot fabricate past
   * misses. Absent on legacy records whose true start is unknown; those series
   * only project from the current day forward.
   */
  startsOnDayKey?: string;
  /**
   * Local YYYY-MM-DD each weekday ('0'..'6') joined the series. Adding a
   * weekday later must not claim that weekday's earlier dates as missed plans.
   * Days without an entry use `startsOnDayKey`.
   */
  weekdayStartsOn?: Record<string, string>;
  enabled: boolean;
}

export interface PlannedRep {
  id: string;
  dayKey: string;
  /** Local 24-hour clock time (HH:mm); absence means any time. */
  time?: string;
  goal: string;
  durationMinutes: number;
  mode: SessionMode;
  depth: 'Deep' | 'Shallow';
  category?: string;
  predictedEscapeRoute?: EscapeRoute;
  reminderEnabled?: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface TomorrowsTask {
  text: string;
  shutdownDate: string;
  createdAt: number;
}

export interface SyncMetadata {
  preferenceUpdatedAt?: Partial<Record<keyof UserPreferences, number>>;
  tomorrowsTaskUpdatedAt?: number;
}

export interface ChallengeProgress {
  id: string;
  startDate: string;
  progress: number;
  completedAt?: number;
}

export interface UserState {
  sessions: SessionData[];
  sessionTombstones?: SessionTombstone[];
  /** First-class dated one-off plans with per-record edit clocks and tombstones. */
  plannedReps?: PlannedRep[];
  /** Account-wide history reset cutoff; synced through the profile row to stop stale devices from restoring older reps. */
  sessionHistoryResetAt?: number;
  repCategories?: RepCategory[];
  onboardingComplete: boolean;
  lastShutdownDate?: string;
  shutdownNotes?: ShutdownNote[];
  preferences?: UserPreferences;
  tomorrowsTask?: TomorrowsTask;
  /** Snapshot of `tomorrowsTask` from immediately before the most recent
   *  shutdown ran -- the exact Undo restore target (F-026/F-031). Always
   *  overwritten together with `lastShutdownDate` on every new shutdown, so
   *  it can never resurrect a task from an older, already-superseded
   *  shutdown. Local-only: intentionally not synced (see mapper.ts). */
  tomorrowsTaskBeforeShutdown?: TomorrowsTask;
  /** Local-only ID of the shutdown note this phone may undo; it prevents an older undo from applying after a newer shutdown syncs. */
  shutdownUndoOnThisPhone?: string;
  activeChallenges?: ChallengeProgress[];
  completedChallenges?: ChallengeProgress[];
  syncMetadata?: SyncMetadata;
}
