import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

function migrationSql() {
  const migrationsDir = path.join(__dirname, '..', 'supabase', 'migrations');
  const file = fs.readdirSync(migrationsDir).find(name => name.endsWith('_sync_lww.sql'));
  assert.ok(file, 'sync LWW migration must exist');
  return fs.readFileSync(path.join(migrationsDir, file!), 'utf8').toLowerCase();
}

function finalCategoryRlsSql() {
  const migrationsDir = path.join(__dirname, '..', 'supabase', 'migrations');
  const file = fs.readdirSync(migrationsDir).find(name => name.endsWith('_fix_rep_category_rls_initplan.sql'));
  assert.ok(file, 'final category RLS migration must exist');
  return fs.readFileSync(path.join(migrationsDir, file!), 'utf8').toLowerCase();
}

function syncHardeningSql() {
  const migrationsDir = path.join(__dirname, '..', 'supabase', 'migrations');
  const file = fs.readdirSync(migrationsDir).find(name => name.endsWith('_harden_sync_lww.sql'));
  assert.ok(file, 'sync hardening migration must exist');
  return fs.readFileSync(path.join(migrationsDir, file!), 'utf8').toLowerCase();
}

function sessionTombstoneSql() {
  const file = path.join(
    __dirname,
    '..',
    'supabase',
    'migrations',
    '20260910224402_session_tombstones.sql',
  );
  assert.ok(fs.existsSync(file), 'session tombstone migration must exist');
  return fs.readFileSync(file, 'utf8').toLowerCase();
}

function profileClockAndCategorySql() {
  const file = path.join(
    __dirname,
    '..',
    'supabase',
    'migrations',
    '20260911042618_profile_clocks_and_session_category.sql',
  );
  assert.ok(fs.existsSync(file), 'profile clocks and category migration must exist');
  return fs.readFileSync(file, 'utf8').toLowerCase();
}

test('sync migration adds a semantic client edit clock', () => {
  const sql = migrationSql();
  assert.match(sql, /add column if not exists client_updated_at bigint/);
});

test('sync RPC rejects stale offline session writes and authenticates ownership', () => {
  const sql = migrationSql();
  assert.match(sql, /create or replace function public\.upsert_sessions_lww/);
  assert.match(sql, /auth\.uid\(\)/);
  assert.match(sql, /excluded\.client_updated_at\s*>\s*public\.sessions\.client_updated_at/);
  assert.match(sql, /revoke execute on function public\.upsert_sessions_lww/);
  assert.match(sql, /grant execute on function public\.upsert_sessions_lww/);
});

test('sync migration creates dedicated RLS category storage with conditional tombstone-aware writes', () => {
  const sql = migrationSql();
  assert.match(sql, /create table if not exists public\.rep_categories/);
  assert.match(sql, /alter table public\.rep_categories enable row level security/);
  assert.match(sql, /create or replace function public\.upsert_rep_categories_lww/);
  assert.match(sql, /excluded\.client_updated_at\s*>\s*public\.rep_categories\.client_updated_at/);
  assert.match(sql, /excluded\.deleted_at is not null/);
});

test('category RLS evaluates auth claims once per query', () => {
  const sql = finalCategoryRlsSql();
  assert.doesNotMatch(sql, /coalesce\(\(auth\.jwt\(\)/);
  assert.match(sql, /coalesce\(\(\(select auth\.jwt\(\)\) ->> 'is_anonymous'\)::boolean, false\)/);
});

test('sync hardening enforces category storage invariants at the table boundary', () => {
  const sql = syncHardeningSql();
  assert.ok(sql.includes("check (id ~ '^[a-za-z0-9_-]{1,128}$')"));
  assert.match(sql, /rep_categories_name_length_check[\s\S]*length\(name\) between 1 and 80/);
  assert.ok(sql.includes("check (color ~ '^#[0-9a-fa-f]{6}$')"));
  assert.match(sql, /rep_categories_sort_order_check[\s\S]*sort_order >= 0/);
  assert.match(sql, /rep_categories_client_updated_at_check[\s\S]*client_updated_at >= 0/);
  assert.match(sql, /rep_categories_deleted_at_check[\s\S]*deleted_at is null[\s\S]*deleted_at >= 0 and deleted_at <= client_updated_at/);
});

test('sync hardening gives both batch upserts a deterministic lock order', () => {
  const sql = syncHardeningSql();
  const categoryFunction = sql.match(/create or replace function public\.upsert_rep_categories_lww[\s\S]*?\n\$\$;/)?.[0] ?? '';
  const sessionFunction = sql.match(/create or replace function public\.upsert_sessions_lww[\s\S]*?\n\$\$;/)?.[0] ?? '';

  assert.match(categoryFunction, /order by incoming\.id/);
  assert.match(sessionFunction, /order by incoming\.id/);
});

test('sync hardening rejects invalid category batches instead of silently filtering rows', () => {
  const sql = syncHardeningSql();
  const categoryFunction = sql.match(/create or replace function public\.upsert_rep_categories_lww[\s\S]*?\n\$\$;/)?.[0] ?? '';

  assert.doesNotMatch(categoryFunction, /where incoming\.(id|name|color|sort_order|client_updated_at|deleted_at)/);
});

test('sync hardening removes client execution from the security-definer prune function', () => {
  const sql = syncHardeningSql();
  assert.match(sql, /create or replace function public\.prune_live_activity_push_tokens\(\)[\s\S]*security definer[\s\S]*set search_path = ''/);
  assert.match(sql, /delete from public\.live_activity_push_tokens/);
  assert.match(sql, /revoke execute on function public\.prune_live_activity_push_tokens\(\) from public, anon, authenticated, service_role/);
  assert.doesNotMatch(sql, /grant execute on function public\.prune_live_activity_push_tokens\(\) to (anon|authenticated|service_role)/);
});

test('session tombstones are owner-scoped, RLS-protected, and explicitly exposed to authenticated clients', () => {
  const sql = sessionTombstoneSql();
  assert.match(sql, /create table public\.session_tombstones/);
  assert.match(sql, /alter table public\.session_tombstones enable row level security/);
  assert.match(sql, /\(select auth\.uid\(\)\) = user_id/);
  assert.match(sql, /\(\(select auth\.jwt\(\)\) ->> 'is_anonymous'\)/);
  assert.match(sql, /grant select, insert, update, delete on public\.session_tombstones to authenticated/);
  assert.match(sql, /revoke all on public\.session_tombstones from anon/);
});

test('session tombstone writes delete the physical row and future stale session upserts are rejected', () => {
  const sql = sessionTombstoneSql();
  assert.match(sql, /create or replace function public\.upsert_session_tombstones/);
  assert.match(sql, /delete from public\.sessions/);
  assert.match(sql, /not exists[\s\S]*from public\.session_tombstones/);
  assert.match(sql, /revoke execute on function public\.upsert_session_tombstones\(jsonb\) from public, anon/);
  assert.match(sql, /grant execute on function public\.upsert_session_tombstones\(jsonb\) to authenticated/);
});

test('profile edit clocks and per-session category are durable schema fields', () => {
  const sql = profileClockAndCategorySql();
  assert.match(sql, /alter table public\.profiles[\s\S]*add column client_edit_clocks jsonb/);
  assert.match(sql, /alter table public\.sessions[\s\S]*add column category text/);
  assert.match(sql, /profiles_client_edit_clocks_shape/);
  assert.match(sql, /sessions_category_length/);
  assert.match(sql, /grant insert \(client_edit_clocks\) on public\.profiles to authenticated/);
  assert.match(sql, /grant update \(client_edit_clocks\) on public\.profiles to authenticated/);
});

test('the final session LWW function transports category and keeps the tombstone guard', () => {
  const sql = profileClockAndCategorySql();
  const fn = sql.match(/create or replace function public\.upsert_sessions_lww[\s\S]*?\n\$\$;/)?.[0] ?? '';
  assert.match(fn, /category/);
  assert.match(fn, /not exists[\s\S]*public\.session_tombstones/);
  assert.match(fn, /excluded\.client_updated_at\s*>\s*public\.sessions\.client_updated_at/);
});
