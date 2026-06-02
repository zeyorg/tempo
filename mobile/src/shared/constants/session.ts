import {
  EarlyEndReason,
  EscapeRoute,
  ReflectionTag,
  SessionMode,
  SessionType,
} from '../types';

export const SESSION_TYPES: SessionType[] = ['Problem Solving', 'Writing', 'Reading', 'Planning', 'Review', 'Active Recall'];
export const MODES: SessionMode[] = ['Light', 'Moderate', 'Intense'];

// Display labels for session modes. The internal value stays 'Intense' (used by
// load/analytics math and stored sessions); users see it as "Deep" — the top of
// the single focus-intensity scale now that the separate Deep/Shallow toggle is gone.
export const MODE_LABELS: Record<SessionMode, string> = {
  Light: 'Light',
  Moderate: 'Moderate',
  Intense: 'Deep',
  Recovery: 'Recovery',
};

export function getModeLabel(mode: SessionMode): string {
  return MODE_LABELS[mode] ?? mode;
}
export const RECOVERY_TYPES: SessionType[] = ['Walk', 'Meditation', 'Stretch', 'NSDR'];
export const EARLY_REASONS: EarlyEndReason[] = ['Task unclear', 'Energy low', 'Distracted', 'Overestimated duration', 'Finished early', 'Other'];
export const REFLECTION_TAGS: ReflectionTag[] = ['Clear goal', 'Phone nearby', 'Low energy', 'Hard task', 'Good environment', 'Too long', 'Good momentum'];
export const ESCAPE_ROUTES: EscapeRoute[] = ['None', 'Phone', 'Reddit/X', 'YouTube', 'Email', 'Messages', 'Task switching', 'Zoning out', 'Anxiety', 'Fatigue', 'Other'];
export const DEFAULT_URGE_CATEGORIES: string[] = ['Phone', 'Social', 'Browse', 'Anxiety', 'Other'];
