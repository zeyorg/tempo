export type SessionType = 'Active Recall' | 'Problem Solving' | 'Reading' | 'Writing' | 'Planning' | 'Review' | 'Mock Exam' | 'Admin' | 'NSDR' | 'Walk' | 'Meditation' | 'Stretch';
export type SessionMode = 'Intense' | 'Moderate' | 'Light' | 'Recovery';
export type EarlyEndReason = 'Task unclear' | 'Energy low' | 'Distracted' | 'Overestimated duration' | 'Finished early' | 'Other';
export type ReflectionTag = 'Clear goal' | 'Phone nearby' | 'Low energy' | 'Hard task' | 'Good environment' | 'Too long' | 'Good momentum';
export type UnloggedEscape = 'No' | 'Checked phone' | 'Switched tab/app' | 'Changed task' | 'Zoned out';
export type RepOutcome = 'completed' | 'returned' | 'failed';
export type EscapeRoute = 'None' | 'Phone' | 'Reddit/X' | 'YouTube' | 'Email' | 'Messages' | 'Task switching' | 'Zoning out' | 'Anxiety' | 'Fatigue' | 'Other';
export type FrictionActionKind = 'check' | 'write' | 'choose';

export type FrictionAction = {
  id: string;
  label: string;
  description?: string;
  route: EscapeRoute;
  kind: FrictionActionKind;
};

export type SessionFrictionAction = {
  id: string;
  completed: boolean;
  value?: string;
};

export interface PauseBlock {
  type: 'urge' | 'valid';
  startTime: number;
  durationSeconds: number;
  pausedAtElapsedSeconds?: number;
  returnedToFocusAtElapsedSeconds?: number;
  category?: string;
  note?: string;
  returnIntent?: string;
}

export interface RitualState {
  dndOn: boolean;
  distractingAppsClosed: boolean;
  deskCleared: boolean;
  threeBreaths: boolean;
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
  protectedRep?: boolean;
  frictionActions?: SessionFrictionAction[];
  parkingLot?: string[];
  returnIntent?: string;
}

export type SessionRating = {
  effort: 'Low' | 'Medium' | 'High';
  focus: 'Poor' | 'Okay' | 'Strong';
  difficulty: 'Easy' | 'Normal' | 'Hard';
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
  defaultEscapeRoute?: EscapeRoute;
  customDurations?: number[];
  scheduledReps?: ScheduledRep[];
  urgeCategories?: string[];
  trainingDays?: number[]; // 0=Sunday..6=Saturday. Days you train; others are rest days that never break a streak. Unset = every day.
  preferredRepLength?: number;
  reminderTime?: string;
  defaultFrictionActionIds?: string[];
}

export interface ScheduledRep {
  id: string;
  hour: number;
  minute: number;
  daysOfWeek: number[]; // 0=Sunday..6=Saturday
  durationMinutes: number;
  label?: string;
  enabled: boolean;
}

export interface TomorrowsTask {
  text: string;
  shutdownDate: string;
  createdAt: number;
  predictedEscapeRoute?: EscapeRoute;
  frictionActionId?: string;
}

export interface ChallengeProgress {
  id: string;
  startDate: string;
  progress: number;
  completedAt?: number;
}

export interface UserState {
  trainingGoal: string;
  sessions: SessionData[];
  onboardingComplete: boolean;
  lastShutdownDate?: string;
  shutdownNotes?: ShutdownNote[];
  preferences?: UserPreferences;
  tomorrowsTask?: TomorrowsTask;
  activeChallenges?: ChallengeProgress[];
  completedChallenges?: ChallengeProgress[];
}
