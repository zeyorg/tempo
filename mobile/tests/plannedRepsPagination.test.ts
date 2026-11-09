import { plannedRepToRow } from '../src/supabase/mapper';
import type { PlannedRep } from '../src/shared/types';

import { pagedSelect } from './supabasePagedQuery';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

function makePlan(index: number): PlannedRep {
  return { id: `plan-${String(index).padStart(4, '0')}`, dayKey: '2026-10-27', time: '09:05', goal: 'Write', durationMinutes: 25, mode: 'Moderate', depth: 'Deep', createdAt: 1000, updatedAt: 1000 };
}

async function withCloud(count: number, run: (context: { calls: string[]; onPage: (fn: () => void) => void; changeOwner: () => void; failAt: (n: number) => void; invalidate: () => void }) => Promise<void>) {
  const client = require('../src/supabase/client');
  const sync = require('../src/supabase/sync');
  const oldClient = client.supabase;
  const oldConfigured = client.isSupabaseConfigured;
  const rows = Array.from({ length: count }, (_, i) => ({ ...plannedRepToRow(makePlan(i)), user_id: 'u1' }));
  const calls: string[] = [];
  let owner = 'u1';
  let failure = -1;
  let pageHook = () => {};
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: owner, is_anonymous: false } } } }) },
    from: (table: string) => ({ select: () => ({ eq: () => {
      if (table === 'profiles') return { maybeSingle: async () => ({ data: null, error: null }) };
      if (table !== 'planned_reps') return pagedSelect(() => ({ data: [], error: null })).select().eq('user_id');
      let cursor = '';
      const query = {
        order: (column: string) => { assert.strictEqual(column, 'id'); return query; },
        gt: (column: string, value: string) => { assert.strictEqual(column, 'id'); cursor = value; return query; },
        limit: (_limit: number) => query,
        then: (resolve: (result: unknown) => void) => {
          calls.push(cursor);
          pageHook();
          if (calls.length === failure) return resolve({ data: null, error: { message: 'page failed' } });
          return resolve({ data: rows.filter(row => row.id > cursor).slice(0, 37), error: null });
        },
      };
      return query;
    } }) }),
  };
  sync.invalidateCloudSyncAuthorization();
  try { await run({ calls, onPage: fn => { pageHook = fn; }, changeOwner: () => { owner = 'u2'; }, failAt: n => { failure = n; }, invalidate: sync.invalidateCloudSyncAuthorization }); }
  finally { client.supabase = oldClient; client.isSupabaseConfigured = oldConfigured; sync.invalidateCloudSyncAuthorization(); }
}

test('planned pull reads all rows even when server caps pages below requested size', async () => {
  await withCloud(112, async ({ calls }) => {
    const result = await require('../src/supabase/sync').pullState();
    assert.deepStrictEqual(result.plannedReps.map((p: PlannedRep) => p.id), Array.from({ length: 112 }, (_, i) => makePlan(i).id));
    assert.ok(calls.length > 3);
  });
});

test('planned pull requests an empty page after an exact server-page multiple', async () => {
  await withCloud(74, async ({ calls }) => {
    const result = await require('../src/supabase/sync').pullState();
    assert.strictEqual(result.plannedReps.length, 74);
    assert.strictEqual(calls.length, 3);
  });
});

test('planned pull rejects a later page error instead of returning partial state', async () => {
  await withCloud(74, async ({ failAt }) => {
    failAt(2);
    await assert.rejects(require('../src/supabase/sync').pullState(), /page failed/);
  });
});

test('planned pull stops when the account changes between pages', async () => {
  await withCloud(74, async ({ calls, onPage, changeOwner }) => {
    onPage(changeOwner);
    assert.strictEqual(await require('../src/supabase/sync').pullState(), null);
    assert.strictEqual(calls.length, 1);
  });
});

test('planned pull stops when authorization generation changes between pages', async () => {
  await withCloud(74, async ({ calls, onPage, invalidate }) => {
    onPage(invalidate);
    assert.strictEqual(await require('../src/supabase/sync').pullState(), null);
    assert.strictEqual(calls.length, 1);
  });
});
