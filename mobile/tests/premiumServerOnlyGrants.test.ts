import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

// TEM-305: Premium state must stay server-only. Scan every migration so a later grant
// cannot quietly let a signed-in client write is_pro or the RevenueCat entitlement objects.
type Statement = { file: string; sql: string };

const CLIENT_ROLE = /\bto\s+[\w\s,]*\b(authenticated|anon|public)\b/i;
const ENTITLEMENT_OBJECTS = /user_entitlements|revenuecat_/i;

function clientGrantStatements(): Statement[] {
  const dir = path.join(__dirname, '..', 'supabase', 'migrations');
  return fs.readdirSync(dir)
    .filter((name: string) => name.endsWith('.sql'))
    .flatMap((file: string) => fs.readFileSync(path.join(dir, file), 'utf8')
      .replace(/--[^\n]*/g, '')
      .split(';')
      .map((sql: string) => ({ file, sql: sql.replace(/\s+/g, ' ').trim() })))
    .filter(({ sql }: Statement) => /^grant\b/i.test(sql) && CLIENT_ROLE.test(sql));
}

function premiumGrantViolations(statements: Statement[]): string[] {
  return statements
    .filter(({ sql }) => {
      const privileges = sql.split(/\bon\b/i)[0];
      if (ENTITLEMENT_OBJECTS.test(sql)) return /\b(insert|update|delete|all|usage|execute)\b/i.test(privileges);
      if (!/\bon\s+(?:table\s+)?public\.profiles\b/i.test(sql)) return false;
      if (!/\b(insert|update|all)\b/i.test(privileges)) return false;
      // ponytail: a write grant with no column list covers every column, is_pro included.
      return /\bis_pro\b/i.test(privileges) || !/\(/.test(privileges);
    })
    .map(({ file, sql }) => `${file}: ${sql}`);
}

test('TEM-305 no migration lets a client role write is_pro or the entitlement objects', () => {
  const statements = clientGrantStatements();
  assert.ok(statements.length > 0, 'expected client grants to scan');
  assert.deepStrictEqual(premiumGrantViolations(statements), []);
});

function migrationSql(): string[] {
  const dir = path.join(__dirname, '..', 'supabase', 'migrations');
  return fs.readdirSync(dir)
    .filter((name: string) => name.endsWith('.sql'))
    .map((name: string) => fs.readFileSync(path.join(dir, name), 'utf8').replace(/--[^\n]*/g, ''));
}

// TEM-305: the beta grant path was dropped from the repo but stayed applied on the
// hosted database, so a forward migration removes it. Keep both halves together.
test('TEM-305 no migration recreates the beta grant table', () => {
  const creators = migrationSql()
    .filter(sql => /create\s+table\s+(?:if\s+not\s+exists\s+)?public\.beta_entitlement_grants\b/i.test(sql));
  assert.deepStrictEqual(creators, []);
});

test('TEM-305 a forward migration drops the hosted beta grant table and its view branch', () => {
  const sql = migrationSql().join('\n');
  assert.match(sql, /drop\s+table\s+(?:if\s+exists\s+)?public\.beta_entitlement_grants\b/i);
  const views = sql.match(/create\s+(?:or\s+replace\s+)?view\s+public\.current_user_entitlements[\s\S]*?;/gi) ?? [];
  assert.ok(views.length > 0, 'expected at least one view definition');
  for (const view of views) assert.doesNotMatch(view, /beta_entitlement_grants/i);
});

test('TEM-305 grant scan flags is_pro, table-wide profile, and entitlement write grants', () => {
  const bad = [
    'grant update (display_name, is_pro) on public.profiles to authenticated',
    'grant insert on table public.profiles to authenticated',
    'grant insert, update on table public.user_entitlements to authenticated',
    'grant execute on function public.record_revenuecat_entitlement_snapshot(uuid) to anon',
  ];
  assert.strictEqual(premiumGrantViolations(bad.map(sql => ({ file: 'x.sql', sql }))).length, bad.length);
  const allowed = [
    'grant update (display_name) on public.profiles to authenticated',
    'grant select on table public.user_entitlements to authenticated',
    'grant select on table public.current_user_entitlements to authenticated',
  ];
  assert.deepStrictEqual(premiumGrantViolations(allowed.map(sql => ({ file: 'x.sql', sql }))), []);
});
