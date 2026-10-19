import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

// The app's profile save is an upsert keyed on id (mobile/src/supabase/sync.ts), so the
// update step names id. The 2026-07-02 grant migration granted UPDATE on the other profile
// columns but not id, so every profile save was denied and the session push never ran.
function grantMigrationSql() {
  const migrationsDir = path.join(__dirname, '..', 'supabase', 'migrations');
  const file = fs
    .readdirSync(migrationsDir)
    .find(name => name.endsWith('_profiles_update_id_grant.sql'));
  assert.ok(file, 'profile id update grant migration must exist');
  return fs.readFileSync(path.join(migrationsDir, file!), 'utf8').toLowerCase();
}

test('profile saves can update id, and the migration opens no premium or paywall column', () => {
  const sql = grantMigrationSql();
  assert.ok(
    sql.includes('grant update (id) on public.profiles to authenticated;'),
    'authenticated must be granted UPDATE on profiles.id',
  );
  assert.doesNotMatch(sql, /is_pro|paywall_choice/, 'the fix must not open premium or paywall columns');
});
