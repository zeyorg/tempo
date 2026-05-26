import {
  EarlyEndReason,
  EscapeRoute,
  ReflectionTag,
  SessionMode,
  SessionType,
} from '../types';

export const SESSION_TYPES: SessionType[] = ['Problem Solving', 'Writing', 'Reading', 'Planning', 'Review', 'Active Recall'];
export const MODES: SessionMode[] = ['Light', 'Moderate', 'Intense'];
export const RECOVERY_TYPES: SessionType[] = ['Walk', 'Meditation', 'Stretch', 'NSDR'];
export const EARLY_REASONS: EarlyEndReason[] = ['Task unclear', 'Energy low', 'Distracted', 'Overestimated duration', 'Finished early', 'Other'];
export const REFLECTION_TAGS: ReflectionTag[] = ['Clear goal', 'Phone nearby', 'Low energy', 'Hard task', 'Good environment', 'Too long', 'Good momentum'];
export const ESCAPE_ROUTES: EscapeRoute[] = ['None', 'Phone', 'Reddit/X', 'YouTube', 'Email', 'Messages', 'Task switching', 'Zoning out', 'Anxiety', 'Fatigue', 'Other'];
export const DEFAULT_URGE_CATEGORIES: string[] = ['Phone', 'Social', 'Browse', 'Anxiety', 'Other'];
