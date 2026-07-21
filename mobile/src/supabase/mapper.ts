// Pure conversions between the local UserState shape and Supabase rows.
// No client/RN imports — keep it that way so it stays unit-testable in Node.
import {
  SessionData,
  UserState,
  UserPreferences,
  ShutdownNote,
  TomorrowsTask,
  ChallengeProgress,
  RepCategory,
} from '../shared/types';
import { SessionInsert, SessionRow, ProfileInsert, ProfileRow } from './types.gen';

/** SessionData -> row (minus user_id, which the sync layer stamps on). */
export function sessionToRow(s: SessionData): Omit<SessionInsert, 'user_id'> {
  return {
    id: s.id,
    type: s.type ?? null,
    mode: s.mode ?? null,
    depth: s.depth ?? null,
    goal: s.goal ?? null,
    start_time: s.startTime ?? null,
    end_time: s.endTime ?? null,
    duration_seconds: s.durationSeconds ?? null,
    target_duration_minutes: s.targetDurationMinutes ?? null,
    is_manual: s.isManual ?? null,
    outcome: s.outcome ?? null,
    was_auto_ended: s.wasAutoEnded ?? null,
    is_emergency_urge: s.isEmergencyUrge ?? null,
    early_end_reason: s.earlyEndReason ?? null,
    reflection_note: s.reflectionNote ?? null,
    unlogged_escape: s.unloggedEscape ?? null,
    predicted_escape_route: s.predictedEscapeRoute ?? null,
    actual_escape_route: s.actualEscapeRoute ?? null,
    training_signal_dismissed_at: s.trainingSignalDismissedAt ?? null,
    rating: (s.rating ?? null) as unknown as SessionInsert['rating'],
    ritual: (s.ritual ?? null) as unknown as SessionInsert['ritual'],
    reflection_tags: (s.reflectionTags ?? null) as unknown as SessionInsert['reflection_tags'],
    actual_escape_routes: (s.actualEscapeRoutes ?? null) as unknown as SessionInsert['actual_escape_routes'],
    pauses: (s.pauses ?? []) as unknown as SessionInsert['pauses'],
    parked_thoughts: (s.parkedThoughts ?? []) as unknown as SessionInsert['parked_thoughts'],
  };
}

/** Drop keys whose value is null/undefined so we rebuild a clean optional-field object. */
function compact<T extends object>(obj: T): T {
  const out = {} as T;
  for (const k in obj) {
    const v = obj[k];
    if (v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

export function rowToSession(r: SessionRow): SessionData {
  return compact({
    id: r.id,
    type: r.type,
    mode: r.mode,
    depth: r.depth,
    goal: r.goal ?? '',
    startTime: r.start_time,
    endTime: r.end_time,
    durationSeconds: r.duration_seconds,
    targetDurationMinutes: r.target_duration_minutes,
    isManual: r.is_manual,
    outcome: r.outcome,
    wasAutoEnded: r.was_auto_ended,
    isEmergencyUrge: r.is_emergency_urge,
    earlyEndReason: r.early_end_reason,
    reflectionNote: r.reflection_note,
    unloggedEscape: r.unlogged_escape,
    predictedEscapeRoute: r.predicted_escape_route,
    actualEscapeRoute: r.actual_escape_route,
    trainingSignalDismissedAt: r.training_signal_dismissed_at,
    rating: r.rating,
    ritual: r.ritual,
    reflectionTags: r.reflection_tags,
    actualEscapeRoutes: r.actual_escape_routes,
    pauses: r.pauses,
    parkedThoughts: r.parked_thoughts,
  } as unknown as SessionData);
}

/** The non-session part of UserState -> profile row (minus id). */
export function stateToProfile(state: UserState): Omit<ProfileInsert, 'id'> {
  return {
    onboarding_complete: state.onboardingComplete,
    preferences: (state.preferences ?? {}) as unknown as ProfileInsert['preferences'],
    shutdown_notes: (state.shutdownNotes ?? []) as unknown as ProfileInsert['shutdown_notes'],
    tomorrows_task: (state.tomorrowsTask ?? null) as unknown as ProfileInsert['tomorrows_task'],
    active_challenges: (state.activeChallenges ?? []) as unknown as ProfileInsert['active_challenges'],
    completed_challenges: (state.completedChallenges ?? []) as unknown as ProfileInsert['completed_challenges'],
    last_shutdown_date: state.lastShutdownDate ?? null,
    // Custom categories live here rather than inside `preferences` so a rename
    // or reorder round-trips as an ordered list with stable ids.
    rep_categories: (state.repCategories ?? []) as unknown as ProfileInsert['rep_categories'],
  };
}

/** Profile row -> the non-session fields of UserState. */
export function profileToState(p: ProfileRow): Omit<UserState, 'sessions'> {
  return compact({
    onboardingComplete: p.onboarding_complete,
    preferences: (p.preferences ?? undefined) as UserPreferences | undefined,
    shutdownNotes: (p.shutdown_notes ?? undefined) as ShutdownNote[] | undefined,
    tomorrowsTask: (p.tomorrows_task ?? undefined) as TomorrowsTask | undefined,
    activeChallenges: (p.active_challenges ?? undefined) as ChallengeProgress[] | undefined,
    completedChallenges: (p.completed_challenges ?? undefined) as ChallengeProgress[] | undefined,
    lastShutdownDate: p.last_shutdown_date ?? undefined,
    repCategories: (p.rep_categories ?? undefined) as RepCategory[] | undefined,
  }) as Omit<UserState, 'sessions'>;
}
