begin;
select plan(70);

insert into auth.users (id, aud, role, email, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated', 'entitlement-owner@example.test', now(), now()),
  ('22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated', 'entitlement-other@example.test', now(), now()),
  ('33333333-3333-4333-8333-333333333333', 'authenticated', 'authenticated', 'entitlement-future-finite@example.test', now(), now()),
  ('44444444-4444-4444-8444-444444444444', 'authenticated', 'authenticated', 'entitlement-future-permanent@example.test', now(), now())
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

select ok(to_regclass('public.beta_entitlement_grants') is not null, 'account-bound beta grant table exists');
select ok(
  (select relrowsecurity from pg_class where oid = to_regclass('public.beta_entitlement_grants')),
  'beta grant table has RLS enabled'
);
select ok(has_table_privilege('authenticated', 'public.beta_entitlement_grants', 'SELECT'), 'authenticated can read grants through owner RLS');
select ok(not has_table_privilege('authenticated', 'public.beta_entitlement_grants', 'INSERT'), 'authenticated cannot insert beta grants');
select ok(not has_table_privilege('authenticated', 'public.beta_entitlement_grants', 'UPDATE'), 'authenticated cannot update beta grants');
select ok(not has_table_privilege('authenticated', 'public.beta_entitlement_grants', 'DELETE'), 'authenticated cannot delete beta grants');
select ok(not has_table_privilege('anon', 'public.beta_entitlement_grants', 'SELECT'), 'anon cannot read beta grants');
select ok(has_table_privilege('service_role', 'public.beta_entitlement_grants', 'SELECT'), 'service role can inspect beta grants');
select ok(has_table_privilege('service_role', 'public.beta_entitlement_grants', 'INSERT'), 'service role can issue beta grants');
select ok(has_table_privilege('service_role', 'public.beta_entitlement_grants', 'UPDATE'), 'service role can revoke beta grants');
select ok(not has_table_privilege('service_role', 'public.beta_entitlement_grants', 'DELETE'), 'service role cannot hard-delete beta grant history');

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
insert into public.beta_entitlement_grants (user_id, entitlement_id, expires_at)
values
  ('11111111-1111-4111-8111-111111111111', 'tempo_premium', to_timestamp(4102444800::double precision)),
  ('22222222-2222-4222-8222-222222222222', 'tempo_premium', null);
insert into public.beta_entitlement_grants (user_id, entitlement_id, granted_at, expires_at)
values (
  '33333333-3333-4333-8333-333333333333',
  'tempo_premium',
  statement_timestamp() + interval '1 day',
  to_timestamp(4102444800::double precision) + interval '1 day'
);
insert into public.beta_entitlement_grants (user_id, entitlement_id, granted_at)
values (
  '44444444-4444-4444-8444-444444444444',
  'tempo_premium',
  statement_timestamp() + interval '1 day'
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
select is((select count(*)::integer from public.beta_entitlement_grants), 1, 'owner can read their beta grant');
select is((select count(*)::integer from public.beta_entitlement_grants where user_id = '22222222-2222-4222-8222-222222222222'), 0, 'owner cannot read another account beta grant');
select is((select count(*)::integer from public.current_user_entitlements), 1, 'subscription and grant sources collapse to one effective row');
select is((select is_active from public.current_user_entitlements), true, 'valid beta grant activates Premium when the subscription snapshot is inactive');

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","is_anonymous":false}', true);
select is((select count(*)::integer from public.user_entitlements), 1, 'a different owner can read their own entitlement');
select is((select count(*)::integer from public.current_user_entitlements), 1, 'a different owner can read their own entitlement through the view');
select is((select count(*)::integer from public.beta_entitlement_grants), 1, 'a different owner can read their own beta grant');
select is((select is_active from public.current_user_entitlements), true, 'an active subscription remains effective beside a permanent grant');
select is((select expires_at from public.current_user_entitlements), null::timestamptz, 'an effective permanent grant has no expiry');

select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated","is_anonymous":false}', true);
select is((select count(*)::integer from public.current_user_entitlements where user_id = '33333333-3333-4333-8333-333333333333'), 1, 'future finite grant is visible in the owner entitlement view');
select is(coalesce((select is_active from public.current_user_entitlements where user_id = '33333333-3333-4333-8333-333333333333'), false), false, 'future finite grant stays inactive until its start time');
select ok(
  (select granted_at > statement_timestamp()
      and expires_at > to_timestamp(4102444800::double precision)
   from public.beta_entitlement_grants
   where user_id = '33333333-3333-4333-8333-333333333333'),
  'future finite grant starts later and expires after the subscription fixture'
);

select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated","is_anonymous":false}', true);
select is((select count(*)::integer from public.current_user_entitlements where user_id = '44444444-4444-4444-8444-444444444444'), 1, 'future permanent grant is visible in the owner entitlement view');
select is(coalesce((select is_active from public.current_user_entitlements where user_id = '44444444-4444-4444-8444-444444444444'), false), false, 'future permanent grant stays inactive until its start time');
select ok(
  (select granted_at > statement_timestamp() and expires_at is null
   from public.beta_entitlement_grants
   where user_id = '44444444-4444-4444-8444-444444444444'),
  'future permanent grant is scheduled and has no expiry'
);

reset role;
set local role service_role;
insert into public.user_entitlements (
  user_id, entitlement_id, is_active, expires_at, event_timestamp_ms, last_event_id
)
values
  ('33333333-3333-4333-8333-333333333333', 'tempo_premium', true, to_timestamp(4102444800::double precision), 3000, 'future-finite-subscription'),
  ('44444444-4444-4444-8444-444444444444', 'tempo_premium', true, to_timestamp(4102444800::double precision), 3000, 'future-permanent-subscription');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated","is_anonymous":false}', true);
select is((select is_active from public.current_user_entitlements where user_id = '33333333-3333-4333-8333-333333333333'), true, 'active subscription remains effective beside a future finite grant');
select is((select expires_at from public.current_user_entitlements where user_id = '33333333-3333-4333-8333-333333333333'), to_timestamp(4102444800::double precision), 'future finite grant with a later expiry does not extend the active subscription');

select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated","is_anonymous":false}', true);
select is((select is_active from public.current_user_entitlements where user_id = '44444444-4444-4444-8444-444444444444'), true, 'active subscription remains effective beside a future permanent grant');
select is((select expires_at from public.current_user_entitlements where user_id = '44444444-4444-4444-8444-444444444444'), to_timestamp(4102444800::double precision), 'future permanent grant preserves the active subscription expiry');

select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","is_anonymous":true}', true);
select is((select count(*)::integer from public.user_entitlements), 0, 'anonymous Auth session cannot read entitlements');
select is((select count(*)::integer from public.current_user_entitlements), 0, 'anonymous Auth session cannot read the entitlement view');
select is((select count(*)::integer from public.beta_entitlement_grants), 0, 'anonymous Auth session cannot read beta grants');
select is((select count(*)::integer from public.current_user_entitlements), 0, 'anonymous Auth session cannot read beta-granted access');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select is((select count(*)::integer from public.user_entitlements), 0, 'missing anonymous claim fails closed');
select is((select count(*)::integer from public.current_user_entitlements), 0, 'missing anonymous claim cannot read the entitlement view');
select is((select count(*)::integer from public.beta_entitlement_grants), 0, 'missing anonymous claim cannot read beta grants');
select is((select count(*)::integer from public.current_user_entitlements), 0, 'missing anonymous claim cannot read beta-granted access');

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
  true,
  'a valid beta grant remains effective after the subscription snapshot expires'
);

reset role;
set local role service_role;
update public.beta_entitlement_grants
set granted_at = to_timestamp(0), expires_at = to_timestamp(1)
where user_id = '11111111-1111-4111-8111-111111111111';
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","is_anonymous":false}', true);
select is(coalesce((select is_active from public.current_user_entitlements where user_id = '11111111-1111-4111-8111-111111111111'), false), false, 'an expired beta grant does not create effective Premium');

reset role;
set local role service_role;
update public.beta_entitlement_grants
set granted_at = statement_timestamp() - interval '1 minute',
    expires_at = to_timestamp(4102444800::double precision),
    revoked_at = statement_timestamp()
where user_id = '11111111-1111-4111-8111-111111111111';
update public.beta_entitlement_grants
set revoked_at = statement_timestamp()
where user_id = '22222222-2222-4222-8222-222222222222';
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","is_anonymous":false}', true);
select is(coalesce((select is_active from public.current_user_entitlements where user_id = '11111111-1111-4111-8111-111111111111'), false), false, 'a revoked beta grant does not create effective Premium');
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","is_anonymous":false}', true);
select is((select is_active from public.current_user_entitlements where user_id = '22222222-2222-4222-8222-222222222222'), true, 'revoking a beta grant does not overwrite active subscription access');
select is((select expires_at from public.current_user_entitlements where user_id = '22222222-2222-4222-8222-222222222222'), to_timestamp(4102444800::double precision), 'subscription expiry remains authoritative after beta-grant revocation');

reset role;
set local role service_role;
update public.user_entitlements
set is_active = true, expires_at = statement_timestamp() - interval '1 second'
where user_id = '22222222-2222-4222-8222-222222222222';
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","is_anonymous":false}', true);
select is(coalesce((select is_active from public.current_user_entitlements where user_id = '22222222-2222-4222-8222-222222222222'), false), false, 'expired subscription plus revoked grant does not expose stale access');

reset role;
select * from finish();
rollback;
