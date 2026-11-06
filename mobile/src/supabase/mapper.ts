// Pure conversions between the local UserState shape and Supabase rows.
// No client/RN imports — keep it that way so it stays unit-testable in Node.
import {
  SessionData,
  SessionPlanReference,
  UserState,
  UserPreferences,
  ShutdownNote,
  TomorrowsTask,
  ChallengeProgress,
  RepCategory,
  PlannedRep,
  SessionTombstone,
  SyncMetadata,
} from '../shared/types';
import {
  CategoryInsert,
  CategoryRow,
  SessionInsert,
  SessionRow,
  SessionTombstoneInsert,
  SessionTombstoneRow,
  ProfileInsert,
  ProfileRow,
  PlannedRepRow,
  PlannedRepInsert,
} from './types.gen';
import { normalizeCategoryRecords } from '../shared/lib/categories';

/** SessionData -> row (minus user_id, which the sync layer stamps on). */
export function sessionToRow(s: SessionData): Omit<SessionInsert, 'user_id'> {
  return {
    id: s.id,
    type: s.type ?? null,
    mode: s.mode ?? null,
    depth: s.depth ?? null,
    category: s.category ?? null,
    scheduled_rep_id: s.scheduledRepId ?? null,
    plan_reference: (s.planReference ?? null) as unknown as SessionInsert['plan_reference'],
    goal: s.goal ?? null,
    start_time: s.startTime ?? null,
    end_time: s.endTime ?? null,
    client_updated_at: s.updatedAt ?? s.endTime ?? s.startTime,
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
    category: r.category,
    scheduledRepId: r.scheduled_rep_id,
    planReference: r.plan_reference as SessionPlanReference | null,
    goal: r.goal ?? '',
    startTime: r.start_time,
    endTime: r.end_time,
    updatedAt: r.client_updated_at ?? r.end_time ?? r.start_time,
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

export function sessionTombstoneToRow(
  tombstone: SessionTombstone,
): Omit<SessionTombstoneInsert, 'user_id'> {
  return {
    id: tombstone.id,
    deleted_at: tombstone.deletedAt,
  };
}

export function rowToSessionTombstone(row: SessionTombstoneRow): SessionTombstone {
  return {
    id: row.id,
    deletedAt: row.deleted_at,
  };
}

/** PlannedRep -> dedicated per-record sync row (minus user_id, stamped by sync). */
export function plannedRepToRow(record: PlannedRep): Omit<PlannedRepInsert, 'user_id'> {
  return {
    id: record.id,
    day_key: record.dayKey,
    local_time: record.time ?? null,
    goal: record.goal,
    duration_minutes: record.durationMinutes,
    mode: record.mode,
    depth: record.depth,
    category: record.category ?? null,
    predicted_escape_route: record.predictedEscapeRoute ?? null,
    reminder_enabled: record.reminderEnabled ?? null,
    created_at_ms: record.createdAt,
    client_updated_at: record.updatedAt,
    deleted_at: record.deletedAt ?? null,
  };
}

export function rowToPlannedRep(row: PlannedRepRow): PlannedRep {
  return compact({
    id: row.id,
    dayKey: row.day_key,
    time: row.local_time ?? undefined,
    goal: row.goal,
    durationMinutes: row.duration_minutes,
    mode: row.mode,
    depth: row.depth,
    category: row.category ?? undefined,
    predictedEscapeRoute: row.predicted_escape_route ?? undefined,
    reminderEnabled: row.reminder_enabled ?? undefined,
    createdAt: row.created_at_ms,
    updatedAt: row.client_updated_at,
    deletedAt: row.deleted_at ?? undefined,
  } as unknown as PlannedRep);
}

export function categoryToRow(category: RepCategory): Omit<CategoryInsert, 'user_id'> {
  return {
    id: category.id,
    name: category.name,
    color: category.color,
    sort_order: category.sortOrder ?? 0,
    client_updated_at: category.updatedAt ?? 0,
    deleted_at: category.deletedAt ?? null,
  };
}

export function rowToCategory(row: CategoryRow): RepCategory {
  return compact({
    id: row.id,
    name: row.name,
    color: row.color,
    sortOrder: row.sort_order,
    updatedAt: row.client_updated_at,
    deletedAt: row.deleted_at ?? undefined,
  });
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
    client_edit_clocks: (state.syncMetadata ?? {}) as unknown as ProfileInsert['client_edit_clocks'],
    last_shutdown_date: state.lastShutdownDate ?? null,
    ...(state.sessionHistoryResetAt === undefined
      ? {}
      : { session_history_reset_at: state.sessionHistoryResetAt }),
  };
}

/** Profile row -> the non-session fields of UserState. */
export function profileToState(p: ProfileRow): Omit<UserState, 'sessions'> {
  return compact({
    onboardingComplete: p.onboarding_complete,
    preferences: (p.preferences ?? undefined) as UserPreferences | undefined,
    shutdownNotes: (p.shutdown_notes ?? undefined) as unknown as ShutdownNote[] | undefined,
    tomorrowsTask: (p.tomorrows_task ?? undefined) as TomorrowsTask | undefined,
    activeChallenges: (p.active_challenges ?? undefined) as unknown as ChallengeProgress[] | undefined,
    completedChallenges: (p.completed_challenges ?? undefined) as unknown as ChallengeProgress[] | undefined,
    syncMetadata: (p.client_edit_clocks ?? undefined) as SyncMetadata | undefined,
    lastShutdownDate: p.last_shutdown_date ?? undefined,
    sessionHistoryResetAt: p.session_history_reset_at ?? undefined,
    repCategories: p.rep_categories
      ? normalizeCategoryRecords(p.rep_categories as unknown as RepCategory[])
      : undefined,
  }) as Omit<UserState, 'sessions'>;
}
