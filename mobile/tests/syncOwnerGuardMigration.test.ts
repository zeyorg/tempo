import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

// The three RPCs the app calls to push one account's rows. Each takes the owner from
// auth.uid() and ignores the row's user_id, so a push started for account A could land
// under account B after the app switched accounts.
const PUSH_FUNCTIONS = [
  { name: 'upsert_sessions_lww', rows: 'p_sessions' },
  { name: 'upsert_session_tombstones', rows: 'p_tombstones' },
  { name: 'upsert_rep_categories_lww', rows: 'p_categories' },
];

function guardMigrationSql() {
  const migrationsDir = path.join(__dirname, '..', 'supabase', 'migrations');
  const file = fs
    .readdirSync(migrationsDir)
    .find(name => name.endsWith('_refuse_cross_account_sync_rows.sql'));
  assert.ok(file, 'cross-account sync row guard migration must exist');
  return fs.readFileSync(path.join(migrationsDir, file!), 'utf8').toLowerCase();
}

function definitionOf(sql: string, name: string) {
  const start = sql.indexOf(`create or replace function public.${name}(`);
  assert.ok(start >= 0, `${name} must be redefined by the guard migration`);
  const end = sql.indexOf('\n$$;', start);
  assert.ok(end > start, `${name} must end at $$;`);
  return sql.slice(start, end);
}

test('each push RPC refuses rows that name another account, before any write', () => {
  const sql = guardMigrationSql();
  for (const { name, rows } of PUSH_FUNCTIONS) {
    const body = definitionOf(sql, name);
    const scan = body.indexOf(`from jsonb_array_elements(coalesce(${rows}, '[]'::jsonb))`);
    assert.ok(scan >= 0, `${name} must scan its incoming rows`);
    assert.match(
      body,
      /where incoming_row ->> 'user_id' is not null\s+and incoming_row ->> 'user_id' <> caller_id::text/,
      `${name} must compare each row's user_id with the caller`,
    );
    assert.match(body, /using errcode = '42501'/, `${name} must refuse with 42501`);

    const nullCheck = body.indexOf("raise exception 'authentication required'");
    const firstWrite = Math.min(
      ...['insert into public.', 'delete from public.']
        .map(marker => body.indexOf(marker))
        .map(index => (index < 0 ? Number.POSITIVE_INFINITY : index)),
    );
    assert.ok(nullCheck >= 0 && nullCheck < scan, `${name} keeps the sign-in check before the guard`);
    assert.ok(scan < firstWrite, `${name} must check rows before its first write`);

    assert.ok(body.includes('security invoker'), `${name} stays security invoker`);
    assert.ok(body.includes("set search_path = ''"), `${name} keeps its search_path`);
    assert.ok(
      sql.includes(`revoke execute on function public.${name}(jsonb) from public, anon;`),
      `${name} keeps anon and public execute revoked`,
    );
    assert.ok(
      sql.includes(`grant execute on function public.${name}(jsonb) to authenticated;`),
      `${name} stays executable by signed-in users`,
    );
  }
});
