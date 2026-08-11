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
