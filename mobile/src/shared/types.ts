export type SessionType = 'Focus' | 'Recovery';
export type SessionMode = 'Intense' | 'Moderate' | 'Light' | 'Recovery';
export type EarlyEndReason = 'Task unclear' | 'Energy low' | 'Distracted' | 'Overestimated duration' | 'Finished early' | 'Other';
export type ReflectionTag = 'Clear goal' | 'Phone nearby' | 'Low energy' | 'Hard task' | 'Good environment' | 'Too long' | 'Good momentum';
export type UnloggedEscape = 'No' | 'Checked phone' | 'Switched tab/app' | 'Changed task' | 'Zoned out';
export type RepOutcome = 'completed' | 'returned' | 'failed';
export type EscapeRoute = 'None' | 'Phone' | 'Short-form content' | 'Email' | 'Fatigue' | 'Anxiety' | 'Task switching' | 'Other';
export type FocusArchetypeLabel = 'Quick-Slip' | 'Mind-Wanderer' | 'Steady-Climber' | 'Scattered-Starter';

export interface PauseBlock {
  type: 'urge' | 'valid' | 'background';
  startTime: number;
  durationSeconds: number;
  pausedAtElapsedSeconds?: number;
  returnedToFocusAtElapsedSeconds?: number;
  category?: string;
  note?: string;
  /** Set on background pauses by the check-in overlay (TEM-23). null until user responds. */
  reason?: 'distraction' | 'valid' | null;
}

export interface ParkedThought {
  text: string;
  capturedAtSeconds: number;
}

export interface RitualState {
  dndOn: boolean;
  distractingAppsClosed: boolean;
  deskCleared: boolean;
  threeBreaths: boolean;
}

export interface RepCategory {
  id: string;
  name: string;
  color: string;
}

export interface SessionData {
  id: string;
  type: SessionType;
  mode: SessionMode;
  depth: 'Deep' | 'Shallow';
  startTime: number;
  endTime: number;
  durationSeconds: number;
  targetDurationMinutes?: number;
  goal: string;
  /** Rep category name at time of session — forward-only snapshot. */
  category?: string;
  isManual?: boolean;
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
  seenLadderLevel?: number; // highest stamina level whose unlocked duration the user has seen in Plan-rep
  scheduledReps?: ScheduledRep[];
  urgeCategories?: string[];
  trainingDays?: number[]; // 0=Sunday..6=Saturday. Days you train; others are rest days that never break a streak. Unset = every day.
  trainingFrequency?: number; // 1-7 days per week
  onboardingPaywallChoice?: 'annual' | 'monthly' | 'weekly' | 'free';
  pushPermissionAsked?: boolean;
  notificationsDeferred?: boolean; // "Not now" on the post-first-rep primer; iOS slot not burned
  // v4 onboarding fields
  trainingTime?: string; // e.g. "09:00", from Screen 2 — used for reminder copy + scheduling
  focusGoal?: string; // the "why" answer (chip value), from Screen 2
  focusArchetype?: FocusArchetypeLabel; // cached derived label from focusArchetype.ts (recomputable)
  hasCompletedWarmup?: boolean; // set when the guided rep (Screen 4) finishes
  hasFirstRealReturn?: boolean; // set after first real-rep return; gates streak-#1 confetti + notification primer
  ratingPrompted?: boolean; // set the instant the native rating request is made (TEM-132); no callback confirms it was shown
  ratingPromptedAt?: number; // epoch ms of the last ratingPrompted call; gates the cooldown before it can fire again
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
  enabled: boolean;
}

export interface TomorrowsTask {
  text: string;
  shutdownDate: string;
  createdAt: number;
}

export interface ChallengeProgress {
  id: string;
  startDate: string;
  progress: number;
  completedAt?: number;
}

export interface UserState {
  sessions: SessionData[];
  repCategories?: RepCategory[];
  onboardingComplete: boolean;
  lastShutdownDate?: string;
  shutdownNotes?: ShutdownNote[];
  preferences?: UserPreferences;
  tomorrowsTask?: TomorrowsTask;
  activeChallenges?: ChallengeProgress[];
  completedChallenges?: ChallengeProgress[];
}
