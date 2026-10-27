begin;
select plan(29);

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated', 'snapshot-owner@example.test', now(), now())
on conflict (id) do nothing;

select has_column('public', 'user_entitlements', 'snapshot_order', 'entitlements have a dedicated snapshot order column');
select ok((select attnotnull from pg_attribute where attrelid = 'public.user_entitlements'::regclass and attname = 'snapshot_order'), 'snapshot order is non-null');
select is((select column_default::text from information_schema.columns where table_schema = 'public' and table_name = 'user_entitlements' and column_name = 'snapshot_order'), '0', 'legacy rows default to snapshot order zero');
select ok(
  (select seqmax = 9007199254740991 and seqcache = 1 and not seqcycle from pg_sequence where seqrelid = 'public.revenuecat_snapshot_order_seq'::regclass),
  'allocator is cache-one, non-cycling, and capped at JavaScript safe integer range'
);
select ok(
  not (select prosecdef from pg_proc where oid = 'public.reserve_revenuecat_snapshot_order()'::regprocedure),
  'snapshot order allocator is security invoker'
);
select ok(has_function_privilege('service_role', 'public.reserve_revenuecat_snapshot_order()'::regprocedure, 'EXECUTE'), 'service role can reserve snapshot order');
select ok(not has_function_privilege('anon', 'public.reserve_revenuecat_snapshot_order()'::regprocedure, 'EXECUTE'), 'anon cannot reserve snapshot order');
select ok(not has_function_privilege('authenticated', 'public.reserve_revenuecat_snapshot_order()'::regprocedure, 'EXECUTE'), 'authenticated cannot reserve snapshot order');
select ok(has_sequence_privilege('service_role', 'public.revenuecat_snapshot_order_seq', 'USAGE'), 'service role can use the allocator sequence');
select ok(not has_sequence_privilege('anon', 'public.revenuecat_snapshot_order_seq', 'USAGE'), 'anon cannot use the allocator sequence');
select ok(not has_sequence_privilege('authenticated', 'public.revenuecat_snapshot_order_seq', 'USAGE'), 'authenticated cannot use the allocator sequence');
select ok(
  not (select prosecdef from pg_proc where oid = 'public.record_revenuecat_entitlement_snapshot(uuid,boolean,timestamptz,bigint,text,bigint)'::regprocedure),
  'snapshot writer is security invoker'
);
select ok(has_function_privilege('service_role', 'public.record_revenuecat_entitlement_snapshot(uuid,boolean,timestamptz,bigint,text,bigint)'::regprocedure, 'EXECUTE'), 'service role can write snapshot state');
select ok(not has_function_privilege('anon', 'public.record_revenuecat_entitlement_snapshot(uuid,boolean,timestamptz,bigint,text,bigint)'::regprocedure, 'EXECUTE'), 'anon cannot write snapshot state');
select ok(not has_function_privilege('authenticated', 'public.record_revenuecat_entitlement_snapshot(uuid,boolean,timestamptz,bigint,text,bigint)'::regprocedure, 'EXECUTE'), 'authenticated cannot write snapshot state');
select ok(not has_column_privilege('authenticated', 'public.user_entitlements', 'snapshot_order', 'UPDATE'), 'authenticated cannot write snapshot order directly');

set local role service_role;
select public.reserve_revenuecat_snapshot_order() as first_order \gset
select public.reserve_revenuecat_snapshot_order() as second_order \gset
select ok(:first_order::bigint > 0, 'first database order is positive');
select ok(:second_order::bigint > :first_order::bigint, 'database orders are strictly increasing');
select is(
  public.record_revenuecat_entitlement('11111111-1111-4111-8111-111111111111', true, to_timestamp(4102444800::double precision), 5000, 'legacy-initial'),
  true,
  'legacy writer can initialize an unversioned row'
);
select is(
  public.record_revenuecat_entitlement_snapshot('11111111-1111-4111-8111-111111111111', true, to_timestamp(4102444800::double precision), 2000, 'first-snapshot', :first_order::bigint),
  true,
  'first ordered snapshot replaces unversioned legacy state'
);
select is(
  public.record_revenuecat_entitlement('11111111-1111-4111-8111-111111111111', false, to_timestamp(0), 9000, 'late-legacy'),
  false,
  'legacy writer cannot overwrite state after ordered snapshots begin'
);
select is(
  public.record_revenuecat_entitlement_snapshot('11111111-1111-4111-8111-111111111111', false, to_timestamp(0), 3000, 'late-old-snapshot', :first_order::bigint),
  false,
  'equal order cannot overwrite an ordered snapshot'
);
select is(
  public.record_revenuecat_entitlement_snapshot('11111111-1111-4111-8111-111111111111', false, to_timestamp(0), 1000, 'later-provider-read', :second_order::bigint),
  true,
  'higher database order wins even with an older event timestamp'
);
reset role;

select is((select snapshot_order from public.user_entitlements where user_id = '11111111-1111-4111-8111-111111111111'), :second_order::bigint, 'stored order is the highest allocated snapshot');
select is((select event_timestamp_ms from public.user_entitlements where user_id = '11111111-1111-4111-8111-111111111111'), 1000::bigint, 'event timestamp remains the provider event metadata');
select is((select last_event_id from public.user_entitlements where user_id = '11111111-1111-4111-8111-111111111111'), 'later-provider-read', 'winning snapshot metadata is stored');
select is((select is_active from public.user_entitlements where user_id = '11111111-1111-4111-8111-111111111111'), false, 'highest ordered provider state is retained');

set local role service_role;
select throws_ok(
  $$select public.record_revenuecat_entitlement_snapshot('11111111-1111-4111-8111-111111111111', false, to_timestamp(0), 1001, 'invalid-zero', 0)$$,
  '22023',
  'invalid snapshot order',
  'snapshot writer rejects zero order'
);
select throws_ok(
  $$select public.record_revenuecat_entitlement_snapshot('11111111-1111-4111-8111-111111111111', false, to_timestamp(0), 1001, 'invalid-unsafe', 9007199254740992)$$,
  '22023',
  'invalid snapshot order',
  'snapshot writer rejects order beyond JavaScript safe integers'
);
reset role;

select * from finish();
rollback;
