import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

function resetMigrationSql() {
  const migrationsDir = path.join(__dirname, '..', 'supabase', 'migrations');
  const file = fs
    .readdirSync(migrationsDir)
    .find(name => name.endsWith('_account_wide_session_history_reset.sql'));
  assert.ok(file, 'account-wide session history reset migration must exist');
  return fs.readFileSync(path.join(migrationsDir, file!), 'utf8').toLowerCase();
}

function definitionOf(sql: string, name: string) {
  const start = sql.indexOf(`create or replace function public.${name}(`);
  assert.ok(start >= 0, `${name} must be defined in the account reset migration`);
  const end = sql.indexOf('\n$$;', start);
  assert.ok(end > start, `${name} must end at $$;`);
  return sql.slice(start, end);
}

test('account reset watermark is monotonic and wipes rows under the profile transaction', () => {
  const sql = resetMigrationSql();
  assert.match(sql, /add column session_history_reset_at bigint/);
  assert.match(sql, /grant insert \(session_history_reset_at\) on public\.profiles to authenticated/);
  assert.match(sql, /grant update \(session_history_reset_at\) on public\.profiles to authenticated/);
  assert.match(sql, /greatest\(\s*old\.session_history_reset_at,\s*new\.session_history_reset_at\s*\)/);

  const resetTrigger = definitionOf(sql, 'apply_session_history_reset');
  assert.match(resetTrigger, /insert into public\.session_tombstones/);
  assert.match(resetTrigger, /delete from public\.sessions/);
  assert.match(resetTrigger, /start_time is null or .*start_time <= new\.session_history_reset_at/s);
  assert.match(resetTrigger, /security invoker/);
  assert.match(resetTrigger, /set search_path = ''/);
  assert.match(sql, /after insert or update on public\.profiles/);
});

test('session upserts serialize with resets and reject reps started before the watermark', () => {
  const sql = resetMigrationSql();
  const sessionGuard = definitionOf(sql, 'reject_pre_reset_session_rows');
  assert.match(sql, /before insert on public\.sessions/);
  assert.match(sessionGuard, /from public\.profiles[\s\S]*for update/);
  assert.match(sessionGuard, /session_history_reset_at/);
  assert.match(sessionGuard, /new\.start_time <= reset_at/);
  assert.match(sessionGuard, /return null/);
  assert.match(sessionGuard, /security invoker/);
  assert.match(sessionGuard, /set search_path = ''/);
});

test('new reset watermarks cannot advance more than five minutes ahead of database time', () => {
  const migrationsDir = path.join(__dirname, '..', 'supabase', 'migrations');
  const file = fs.readdirSync(migrationsDir)
    .find(name => name.endsWith('_bound_session_history_reset_watermark.sql'));
  assert.ok(file, 'a follow-up migration must bound client-provided reset watermarks');
  const sql = fs.readFileSync(path.join(migrationsDir, file!), 'utf8').toLowerCase();
  const resetGuard = definitionOf(sql, 'keep_session_history_reset_monotonic');

  assert.match(sql, /before insert on public\.profiles/);
  assert.match(resetGuard, /statement_timestamp\(\)/);
  assert.match(resetGuard, /300000/);
  assert.match(resetGuard, /new\.session_history_reset_at > latest_allowed_reset_at/);
  assert.match(resetGuard, /tg_op = 'insert'/);
  assert.match(resetGuard, /new\.session_history_reset_at > old\.session_history_reset_at/);
  assert.match(resetGuard, /raise exception[\s\S]*errcode = '22023'/);
  assert.match(resetGuard, /greatest\(/);
});
