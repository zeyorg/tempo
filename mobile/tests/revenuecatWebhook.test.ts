import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const supabaseDir = path.join(__dirname, '..', 'supabase');

function migrationSql(): string {
  const migrationsDir = path.join(supabaseDir, 'migrations');
  const file = fs.readdirSync(migrationsDir).find(name => name.endsWith('_revenuecat_entitlements.sql'));
  assert.ok(file, 'RevenueCat entitlement migration must exist');
  return fs.readFileSync(path.join(migrationsDir, file!), 'utf8').toLowerCase();
}

test('TEM-305 adds a dedicated RevenueCat webhook handler', () => {
  assert.ok(
    fs.existsSync(path.join(supabaseDir, 'functions', 'revenuecat-webhook', 'handler.ts')),
    'RevenueCat webhook handler must exist',
  );
});

test('TEM-305 configures the RevenueCat endpoint for handler-owned authorization', () => {
  const config = fs.readFileSync(path.join(supabaseDir, 'config.toml'), 'utf8');
  assert.match(config, /\[functions\.revenuecat-webhook\][\s\S]*?verify_jwt\s*=\s*false/i);
});

test('TEM-305 migration scopes entitlement reads to the owner and service role writes', () => {
  const sql = migrationSql();
  assert.match(sql, /create table public\.user_entitlements/);
  assert.match(sql, /alter table public\.user_entitlements enable row level security/);
  assert.match(sql, /\(select auth\.uid\(\)\)\s*=\s*user_id/);
  assert.match(sql, /not is_active or expires_at > statement_timestamp\(\)/);
  assert.match(sql, /grant select on table public\.user_entitlements to authenticated/);
  assert.match(sql, /revoke all on table public\.user_entitlements from public, anon, authenticated, service_role/);
  assert.match(sql, /grant select, insert, update on table public\.user_entitlements to service_role/);
  assert.match(sql, /revoke execute on function public\.record_revenuecat_entitlement\(/);
  assert.match(sql, /grant execute on function public\.record_revenuecat_entitlement\([^;]+\) to service_role/);
  assert.match(sql, /excluded\.event_timestamp_ms\s*>\s*public\.user_entitlements\.event_timestamp_ms/);
  assert.match(sql, /create view public\.current_user_entitlements\s+with \(security_invoker = true\)/);
});

test('TEM-305 database tests cover invoker-safe entitlement reads and have a matching pgTAP plan', () => {
  const sql = fs.readFileSync(path.join(supabaseDir, 'tests', 'revenuecat_entitlements.test.sql'), 'utf8');
  const plan = sql.match(/^select plan\((\d+)\);$/mi);
  const assertions = [...sql.matchAll(/^\s*select\s+(?:ok|is)\s*\(/gmi)].length;
  assert.ok(plan, 'pgTAP suite must declare its plan');
  assert.strictEqual(Number(plan[1]), assertions, 'pgTAP plan must match the assertion count');
  assert.match(sql, /reloptions\s*@>\s*array\['security_invoker=true'\]/i);
  assert.match(sql, /current_user_entitlements[\s\S]*?owner cannot read another account through the view/i);
});

test('snapshot-order migration uses a private, bounded database sequence and ordered writer', () => {
  const migrationsDir = path.join(supabaseDir, 'migrations');
  const file = fs.readdirSync(migrationsDir).find((name: string) => name.endsWith('_revenuecat_snapshot_order.sql'));
  assert.ok(file, 'snapshot order migration must exist');
  const sql = fs.readFileSync(path.join(migrationsDir, file!), 'utf8').toLowerCase();
  assert.match(sql, /create sequence public\.revenuecat_snapshot_order_seq[\s\S]*?maxvalue 9007199254740991[\s\S]*?cache 1[\s\S]*?no cycle/);
  assert.match(sql, /add column snapshot_order bigint not null default 0/);
  assert.match(sql, /excluded\.snapshot_order\s*>\s*public\.user_entitlements\.snapshot_order/);
  assert.match(sql, /where public\.user_entitlements\.snapshot_order = 0/);
  assert.match(sql, /revoke all on sequence public\.revenuecat_snapshot_order_seq from public, anon, authenticated, service_role/);
  assert.match(sql, /grant usage on sequence public\.revenuecat_snapshot_order_seq to service_role/);
  assert.doesNotMatch(sql, /security definer/);
});

test('snapshot-order pgTAP suite covers grants, monotonic allocation, and legacy compatibility', () => {
  const sql = fs.readFileSync(path.join(supabaseDir, 'tests', 'revenuecat_snapshot_order.test.sql'), 'utf8');
  const plan = sql.match(/^select plan\((\d+)\);$/mi);
  const assertions = [...sql.matchAll(/^\s*select\s+(?:ok|is|has_column|throws_ok)\s*\(/gmi)].length;
  assert.ok(plan, 'snapshot-order pgTAP suite must declare its plan');
  assert.strictEqual(Number(plan[1]), assertions, 'snapshot-order pgTAP plan must match its assertion count');
});

test('TEM-305 Edge Function writes only through the service-role atomic RPC', () => {
  const entrypoint = fs.readFileSync(path.join(supabaseDir, 'functions', 'revenuecat-webhook', 'index.ts'), 'utf8');
  assert.match(entrypoint, /env\('SUPABASE_SERVICE_ROLE_KEY'\)/);
  assert.match(entrypoint, /admin\.rpc\('reserve_revenuecat_snapshot_order'/);
  assert.match(entrypoint, /Number\.isSafeInteger\(data\)[\s\S]*?data <= 0/);
  assert.match(entrypoint, /admin\.rpc\('record_revenuecat_entitlement_snapshot'/);
  assert.match(entrypoint, /p_snapshot_order:\s*update\.snapshotOrder/);
  assert.doesNotMatch(entrypoint, /\.from\(['"]user_entitlements['"]\)/);
});

test('TEM-305 beta grants are independent, owner-readable, and service-role writable only', () => {
  const migrationsDir = path.join(supabaseDir, 'migrations');
  const file = fs.readdirSync(migrationsDir).find((name: string) => name.endsWith('_server_premium_beta_grants.sql'));
  assert.ok(file, 'beta grant migration must exist');
  const sql = fs.readFileSync(path.join(migrationsDir, file!), 'utf8').toLowerCase();
  assert.match(sql, /create table public\.beta_entitlement_grants/);
  assert.match(sql, /references auth\.users\s*\(id\) on delete cascade/);
  assert.match(sql, /alter table public\.beta_entitlement_grants enable row level security/);
  assert.match(sql, /grant select on table public\.beta_entitlement_grants to authenticated/);
  assert.match(sql, /grant select, insert, update on table public\.beta_entitlement_grants to service_role/);
  assert.match(sql, /\(select auth\.uid\(\)\)\s*=\s*user_id/);
  assert.match(sql, /\(\(select auth\.jwt\(\)\) ->> 'is_anonymous'\)::boolean is false/);
  assert.match(sql, /create or replace view public\.current_user_entitlements\s+with \(security_invoker = true\)/);
  assert.match(sql, /or coalesce\([^;]*grant_active/s);
  assert.doesNotMatch(sql, /security definer/);
});

test('TEM-305 grant pgTAP covers permissions, owner isolation, expiry, revocation, and source OR', () => {
  const sql = fs.readFileSync(path.join(supabaseDir, 'tests', 'revenuecat_entitlements.test.sql'), 'utf8');
  const plan = sql.match(/^select plan\((\d+)\);$/mi);
  const assertions = [...sql.matchAll(/^\s*select\s+(?:ok|is)\s*\(/gmi)].length;
  assert.ok(plan, 'pgTAP suite must declare its plan');
  assert.strictEqual(Number(plan[1]), assertions, 'pgTAP plan must match the assertion count');
  assert.match(sql, /owner cannot read another account beta grant/i);
  assert.match(sql, /missing anonymous claim cannot read beta grants/i);
  assert.match(sql, /expired beta grant does not create effective Premium/i);
  assert.match(sql, /revoked beta grant does not create effective Premium/i);
  assert.match(sql, /revoking a beta grant does not overwrite active subscription access/i);
});
