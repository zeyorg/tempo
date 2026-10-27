begin;
select plan(33);

insert into auth.users (id, aud, role, email, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated', 'entitlement-owner@example.test', now(), now()),
  ('22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated', 'entitlement-other@example.test', now(), now())
on conflict (id) do nothing;

select ok(
  (select relrowsecurity from pg_class where oid = 'public.user_entitlements'::regclass),
  'entitlements table has RLS enabled'
);
select ok(
  (select reloptions @> array['security_invoker=true'] from pg_class where oid = 'public.current_user_entitlements'::regclass),
  'current-entitlements view runs with caller privileges'
);
select ok(has_table_privilege('authenticated', 'public.user_entitlements', 'SELECT'), 'authenticated can read through owner RLS');
select ok(has_table_privilege('authenticated', 'public.current_user_entitlements', 'SELECT'), 'authenticated can read the safe entitlement view');
select ok(not has_table_privilege('anon', 'public.current_user_entitlements', 'SELECT'), 'anon cannot read the entitlement view');
select ok(not has_table_privilege('authenticated', 'public.user_entitlements', 'INSERT'), 'authenticated cannot insert entitlements');
select ok(not has_table_privilege('authenticated', 'public.user_entitlements', 'UPDATE'), 'authenticated cannot update entitlements');
select ok(not has_table_privilege('authenticated', 'public.user_entitlements', 'DELETE'), 'authenticated cannot delete entitlements');
select ok(not has_table_privilege('anon', 'public.user_entitlements', 'SELECT'), 'anon cannot read entitlements');
select ok(has_table_privilege('service_role', 'public.user_entitlements', 'INSERT'), 'service role can insert entitlements');
select ok(has_table_privilege('service_role', 'public.user_entitlements', 'UPDATE'), 'service role can update entitlements');
select ok(
  has_function_privilege(
    'service_role',
    'public.record_revenuecat_entitlement(uuid,boolean,timestamptz,bigint,text)'::regprocedure,
    'EXECUTE'
  ),
  'service role can execute the atomic writer'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'public.record_revenuecat_entitlement(uuid,boolean,timestamptz,bigint,text)'::regprocedure,
    'EXECUTE'
  ),
  'authenticated cannot execute the atomic writer'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.record_revenuecat_entitlement(uuid,boolean,timestamptz,bigint,text)'::regprocedure,
    'EXECUTE'
  ),
  'anon cannot execute the atomic writer'
);

set local role service_role;
select is(
  public.record_revenuecat_entitlement('11111111-1111-4111-8111-111111111111', true, to_timestamp(4102444800::double precision), 2000, 'initial'),
  true,
  'first provider event is stored'
);
select is(
  public.record_revenuecat_entitlement('11111111-1111-4111-8111-111111111111', false, to_timestamp(0), 2000, 'equal-time'),
  false,
  'equal-time event cannot overwrite the stored event'
);
select is(
  public.record_revenuecat_entitlement('11111111-1111-4111-8111-111111111111', false, to_timestamp(0), 1999, 'out-of-order'),
  false,
  'older event cannot overwrite the stored event'
);
select is(
  public.record_revenuecat_entitlement('11111111-1111-4111-8111-111111111111', false, to_timestamp(0), 2001, 'newer-expiration'),
  true,
  'newer expiration event is stored'
);
select is(
  public.record_revenuecat_entitlement('22222222-2222-4222-8222-222222222222', true, to_timestamp(4102444800::double precision), 2000, 'other-user'),
  true,
  'another account can have an independent entitlement row'
);
reset role;

select is(
  (select is_active from public.user_entitlements where user_id = '11111111-1111-4111-8111-111111111111'),
  false,
  'newest event state is retained after equal-time and older attempts'
);
select is(
  (select event_timestamp_ms from public.user_entitlements where user_id = '11111111-1111-4111-8111-111111111111'),
  2001::bigint,
  'stored event timestamp only advances'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","is_anonymous":false}', true);
select is((select count(*)::integer from public.user_entitlements), 1, 'owner can read their entitlement row');
select is((select count(*)::integer from public.user_entitlements where user_id = '22222222-2222-4222-8222-222222222222'), 0, 'owner cannot read another account row');
select is((select count(*)::integer from public.current_user_entitlements), 1, 'owner can read their entitlement through the view');
select is((select count(*)::integer from public.current_user_entitlements where user_id = '22222222-2222-4222-8222-222222222222'), 0, 'owner cannot read another account through the view');

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","is_anonymous":false}', true);
select is((select count(*)::integer from public.user_entitlements), 1, 'a different owner can read their own entitlement');
select is((select count(*)::integer from public.current_user_entitlements), 1, 'a different owner can read their own entitlement through the view');

select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","is_anonymous":true}', true);
select is((select count(*)::integer from public.user_entitlements), 0, 'anonymous Auth session cannot read entitlements');
select is((select count(*)::integer from public.current_user_entitlements), 0, 'anonymous Auth session cannot read the entitlement view');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select is((select count(*)::integer from public.user_entitlements), 0, 'missing anonymous claim fails closed');
select is((select count(*)::integer from public.current_user_entitlements), 0, 'missing anonymous claim cannot read the entitlement view');

reset role;
set local role service_role;
update public.user_entitlements
set is_active = true, expires_at = statement_timestamp() - interval '1 second'
where user_id = '11111111-1111-4111-8111-111111111111';
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","is_anonymous":false}', true);
select is((select count(*)::integer from public.user_entitlements), 0, 'expired active state is hidden from raw owner reads');
select is(
  coalesce((select is_active from public.current_user_entitlements where user_id = '11111111-1111-4111-8111-111111111111'), false),
  false,
  'current-entitlements view cannot expose stale active access when the expiry webhook is late'
);

reset role;
select * from finish();
rollback;
