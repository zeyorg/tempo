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
