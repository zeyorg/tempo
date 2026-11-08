import { mergeState } from '../src/supabase/merge';
import { migratePlannedRepCategoryNames } from '../src/shared/lib/plannedReps';
import { plannedRepToRow, rowToPlannedRep, rowToSession, sessionToRow } from '../src/supabase/mapper';
import type { PlannedRep, SessionData, SessionPlanReference, UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

function plan(id: string, overrides: Partial<PlannedRep> = {}): PlannedRep {
  return {
    id,
    dayKey: '2026-10-27',
    time: '09:05',
    goal: 'Write',
    durationMinutes: 25,
    mode: 'Moderate',
    depth: 'Deep',
    createdAt: 1_000,
    updatedAt: 1_000,
    ...overrides,
  };
}

function rep(overrides: Partial<SessionData> = {}): SessionData {
  return {
    id: 'session-1',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: 1_000,
    endTime: 2_000,
    durationSeconds: 1_000,
    goal: 'Write',
    ...overrides,
  };
}

test('session cloud mapper preserves legacy scheduledRepId and exact dated plan reference', () => {
  const planReference: SessionPlanReference = {
    kind: 'one-off',
    sourceId: 'plan-1',
    occurrenceDayKey: '2026-10-26',
  };
  const original = rep({ scheduledRepId: 'legacy-series', planReference });
  const row = sessionToRow(original);
  assert.strictEqual(row.scheduled_rep_id, 'legacy-series');
  assert.deepStrictEqual(row.plan_reference, planReference);
  const restored = rowToSession(row as never);
  assert.strictEqual(restored.scheduledRepId, 'legacy-series');
  assert.deepStrictEqual(restored.planReference, planReference);
});

test('planned records map to dedicated sync rows and preserve every domain field', () => {
  const original = plan('plan-map', {
    category: 'Study',
    predictedEscapeRoute: 'Phone',
    reminderEnabled: false,
    deletedAt: 4_000,
    updatedAt: 4_000,
  });
  const row = plannedRepToRow(original);
  assert.strictEqual(row.id, original.id);
  assert.strictEqual(row.day_key, original.dayKey);
  assert.strictEqual(row.local_time, original.time);
  assert.strictEqual(row.client_updated_at, original.updatedAt);
  assert.strictEqual(row.deleted_at, original.deletedAt);
  assert.deepStrictEqual(rowToPlannedRep(row as never), original);
});

test('mergeState reconciles planned records by stable id, semantic clock, and deletion tie-break', () => {
  const live = plan('a', { goal: 'latest', updatedAt: 3_000 });
  const stale = plan('a', { goal: 'stale', updatedAt: 2_000 });
  const deletionTie = plan('a', { goal: 'deleted', updatedAt: 3_000, deletedAt: 3_000 });
  const cloudOnly = plan('b');
  const local: UserState = { sessions: [], onboardingComplete: true, plannedReps: [live] };
  const remote: UserState = { sessions: [], onboardingComplete: true, plannedReps: [stale, deletionTie, cloudOnly] };
  const merged = mergeState(local, remote);
  assert.deepStrictEqual(merged.plannedReps?.map(record => record.id), ['a', 'b']);
  assert.strictEqual(merged.plannedReps?.[0].deletedAt, 3_000);
  assert.strictEqual(merged.plannedReps?.[1].goal, 'Write');
});

// TEM-274 data-consistency defect: the renamed record advances its clock, so a stale remote copy
// with the old name loses the per-record LWW merge no matter which side it arrives on.
test('a stale remote copy cannot restore a plan\'s old category name after a rename merges, in either direction', () => {
  const original = plan('renamed-plan', { category: 'Study', updatedAt: 1_000 });
  const [renamed] = migratePlannedRepCategoryNames([original], new Map([['Study', 'Coursework']]), 5_000);
  const renamedState: UserState = { sessions: [], onboardingComplete: true, plannedReps: [renamed] };
  const staleState: UserState = { sessions: [], onboardingComplete: true, plannedReps: [original] };
  assert.strictEqual(mergeState(renamedState, staleState).plannedReps?.[0].category, 'Coursework');
  assert.strictEqual(mergeState(staleState, renamedState).plannedReps?.[0].category, 'Coursework');
});

// The start day lives inside the synced preferences blob. A device that has not
// seen the newer array must not be able to drop it during reconciliation.
test('a series start day survives preference sync in both merge directions', () => {
  const newer: UserState = {
    sessions: [],
    onboardingComplete: true,
    preferences: {
      scheduledReps: [{
        id: 'series', hour: 9, minute: 0, daysOfWeek: [2], durationMinutes: 25, enabled: true,
        startsOnDayKey: '2026-10-27',
        weekdayStartsOn: { '2': '2026-11-03' },
      }],
    },
    syncMetadata: { preferenceUpdatedAt: { scheduledReps: 20 } },
  };
  const older: UserState = {
    sessions: [],
    onboardingComplete: true,
    preferences: {
      scheduledReps: [{ id: 'series', hour: 9, minute: 0, daysOfWeek: [2], durationMinutes: 25, enabled: true }],
    },
    syncMetadata: { preferenceUpdatedAt: { scheduledReps: 10 } },
  };
  assert.strictEqual(mergeState(newer, older).preferences?.scheduledReps?.[0].startsOnDayKey, '2026-10-27');
  assert.strictEqual(mergeState(older, newer).preferences?.scheduledReps?.[0].startsOnDayKey, '2026-10-27');
  assert.deepStrictEqual(
    mergeState(older, newer).preferences?.scheduledReps?.[0].weekdayStartsOn,
    { '2': '2026-11-03' },
  );
});

test('planned rows pull with the current owner and restore session plan links', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  const filters: Array<{ table: string; column: string; value: string }> = [];
  const planned = plan('cloud-plan', { updatedAt: 2_000, createdAt: 1_000 });
  const plannedRow = { ...plannedRepToRow(planned), user_id: 'u1', created_at: '2026-10-27T00:00:00Z', updated_at: '2026-10-27T00:00:00Z' };
  const reference: SessionPlanReference = { kind: 'recurring', sourceId: 'series-1', occurrenceDayKey: '2026-10-27' };
  const savedSession = rep({ scheduledRepId: 'series-1', planReference: reference });
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => {
      if (table === 'profiles') return {
        select: () => ({ eq: (column: string, value: string) => ({ maybeSingle: async () => {
          filters.push({ table, column, value });
          return { data: null, error: null };
        } }) }),
      };
      const data = table === 'planned_reps'
        ? [plannedRow]
        : table === 'sessions'
          ? [{ ...sessionToRow(savedSession), user_id: 'u1' }]
          : [];
      return { select: () => ({ eq: (column: string, value: string) => {
        filters.push({ table, column, value });
        const result = { data, error: null };
        if (table === 'planned_reps') {
          let cursor = '';
          const query = {
            order: () => query,
            limit: () => query,
            gt: (_column: string, value: string) => { cursor = value; return query; },
            then: (resolve: (value: unknown) => void) => resolve({ data: data.filter(row => row.id > cursor), error: null }),
          };
          return query;
        }
        return Object.assign(Promise.resolve(result), { order: async () => result });
      } }) };
    },
  };

  try {
    const { invalidateCloudSyncAuthorization, pullState } = require('../src/supabase/sync');
    invalidateCloudSyncAuthorization();
    const state = await pullState();
    assert.deepStrictEqual(state?.plannedReps, [planned]);
    assert.strictEqual(state?.sessions[0].scheduledRepId, 'series-1');
    assert.deepStrictEqual(state?.sessions[0].planReference, reference);
    assert.ok(filters.some(filter => filter.table === 'planned_reps' && filter.column === 'user_id' && filter.value === 'u1'));
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('planned records and session occurrence references push through owner-scoped LWW sync', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  const calls: Array<{ name: string; args: any }> = [];
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => table === 'profiles' ? { upsert: async () => ({ error: null }) } : {},
    rpc: async (name: string, args: any) => { calls.push({ name, args }); return { error: null }; },
  };

  try {
    const { invalidateCloudSyncAuthorization, pushState } = require('../src/supabase/sync');
    invalidateCloudSyncAuthorization();
    const reference: SessionPlanReference = { kind: 'one-off', sourceId: 'plan-started-past', occurrenceDayKey: '2026-10-20' };
    const saved = rep({ scheduledRepId: 'legacy-series', planReference: reference });
    const deletedPlan = plan('removed-plan', { updatedAt: 9_000, deletedAt: 9_000 });
    await pushState({ sessions: [saved], plannedReps: [deletedPlan], onboardingComplete: true }, 'u1');
    const sessionCall = calls.find(call => call.name === 'upsert_sessions_lww')!;
    const plansCall = calls.find(call => call.name === 'upsert_planned_reps_lww')!;
    assert.strictEqual(sessionCall.args.p_sessions[0].scheduled_rep_id, 'legacy-series');
    assert.deepStrictEqual(sessionCall.args.p_sessions[0].plan_reference, reference);
    assert.strictEqual(plansCall.args.p_planned_reps[0].user_id, 'u1');
    assert.strictEqual(plansCall.args.p_planned_reps[0].deleted_at, 9_000);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('planned row pushes are skipped when authenticated owner differs from snapshot owner', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  let profileWrites = 0;
  let rpcWrites = 0;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'account-b', is_anonymous: false } } } }) },
    from: () => ({ upsert: async () => { profileWrites += 1; return { error: null }; } }),
    rpc: async () => { rpcWrites += 1; return { error: null }; },
  };
  try {
    const { pushState } = require('../src/supabase/sync');
    await pushState({ sessions: [], plannedReps: [plan('belongs-to-a')], onboardingComplete: true }, 'account-a');
    assert.strictEqual(profileWrites, 0);
    assert.strictEqual(rpcWrites, 0);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});
