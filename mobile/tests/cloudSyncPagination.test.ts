import { categoryToRow, sessionToRow } from '../src/supabase/mapper';
import type { SessionData } from '../src/shared/types';
import { pagedSelect } from './supabasePagedQuery';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

// PostgREST max_rows default: a single select silently stops here.
const SERVER_CAP = 1000;

function session(index: number): SessionData {
  // Ids sort opposite to start time, so the result proves the client re-sorts
  // into oldest-to-newest after keyset paging on id.
  return {
    id: `s-${String(9999 - index).padStart(4, '0')}`,
    type: 'Focus', mode: 'Moderate', depth: 'Deep', goal: 'write',
    startTime: 1_000 + index, endTime: 2_000 + index, durationSeconds: 1_000,
  };
}

async function withTables(tables: Record<string, Array<{ id: string }>>, run: (pages: Record<string, number>) => Promise<void>, failTable?: string) {
  const client = require('../src/supabase/client');
  const sync = require('../src/supabase/sync');
  const oldClient = client.supabase;
  const oldConfigured = client.isSupabaseConfigured;
  const pages: Record<string, number> = {};
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => table === 'profiles'
      ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }
      : pagedSelect(() => {
          pages[table] = (pages[table] ?? 0) + 1;
          if (table === failTable && pages[table] === 2) return { data: null, error: { message: `${table} page 2 failed` } };
          return { data: tables[table] ?? [], error: null };
        }, SERVER_CAP),
  };
  sync.invalidateCloudSyncAuthorization();
  try { await run(pages); }
  finally { client.supabase = oldClient; client.isSupabaseConfigured = oldConfigured; sync.invalidateCloudSyncAuthorization(); }
}

test('pullState reads every session, tombstone and category past the server row cap', async () => {
  const sessions = Array.from({ length: 2_345 }, (_, i) => ({ ...sessionToRow(session(i)), user_id: 'u1' }));
  const tombstones = Array.from({ length: 1_200 }, (_, i) => ({ id: `t-${String(i).padStart(4, '0')}`, user_id: 'u1', deleted_at: 5_000 - i }));
  const categories = Array.from({ length: 1_001 }, (_, i) => ({
    ...categoryToRow({ id: `c-${String(i).padStart(4, '0')}`, name: `Cat ${i}`, color: '#000000', sortOrder: 1_000 - i }),
    user_id: 'u1',
  }));
  await withTables({ sessions, session_tombstones: tombstones, rep_categories: categories }, async pages => {
    const state = await require('../src/supabase/sync').pullState();
    assert.strictEqual(state.sessions.length, 2_345);
    assert.deepStrictEqual(state.sessions.map((s: SessionData) => s.startTime), sessions.map(row => row.start_time));
    assert.strictEqual(state.sessionTombstones.length, 1_200);
    assert.strictEqual(state.sessionTombstones[0].deletedAt, 5_000 - 1_199);
    assert.strictEqual(state.repCategories.length, 1_001);
    assert.strictEqual(state.repCategories[0].id, 'c-1000');
    assert.strictEqual(pages.sessions, 4);
    assert.strictEqual(pages.session_tombstones, 3);
    assert.strictEqual(pages.rep_categories, 3);
  });
});

test('a later-page read error rejects the pull instead of returning a truncated table', async () => {
  const sessions = Array.from({ length: 1_500 }, (_, i) => ({ ...sessionToRow(session(i)), user_id: 'u1' }));
  await withTables({ sessions }, async () => {
    await assert.rejects(require('../src/supabase/sync').pullState(), /sessions page 2 failed/);
  }, 'sessions');
});
