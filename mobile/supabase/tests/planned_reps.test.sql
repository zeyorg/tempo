begin;
select plan(46);

insert into auth.users (id, aud, role, email, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated', 'planned-owner@example.test', now(), now()),
  ('22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated', 'planned-other@example.test', now(), now())
on conflict (id) do nothing;

insert into public.session_tombstones (id, user_id, deleted_at)
values ('session-deleted', '11111111-1111-4111-8111-111111111111', 1000);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.planned_reps'::regclass),
  'planned rows have RLS enabled'
);
select ok(has_table_privilege('authenticated', 'public.planned_reps', 'SELECT'), 'authenticated can read through owner RLS');
select ok(has_table_privilege('authenticated', 'public.planned_reps', 'INSERT'), 'authenticated can call the LWW writer');
select ok(not has_table_privilege('authenticated', 'public.planned_reps', 'DELETE'), 'clients cannot physically delete planned rows');
select ok(not has_table_privilege('anon', 'public.planned_reps', 'SELECT'), 'anon cannot read planned rows');
select ok(
  has_function_privilege('authenticated', 'public.upsert_planned_reps_lww(jsonb)', 'EXECUTE'),
  'authenticated can execute the planned-record LWW RPC'
);
select ok(
  not has_function_privilege('anon', 'public.upsert_planned_reps_lww(jsonb)', 'EXECUTE'),
  'anon cannot execute the planned-record LWW RPC'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","is_anonymous":false}', true);

select throws_ok(
  $$insert into public.planned_reps (id, user_id, day_key, goal, duration_minutes, mode, depth, created_at_ms, client_updated_at) values ('direct-write', '11111111-1111-4111-8111-111111111111', '2026-10-27', 'bypass', 25, 'Moderate', 'Deep', 1000, 1000)$$,
  '42501',
  'new row violates row-level security policy for table "planned_reps"',
  'direct Data API insert cannot bypass the per-record LWW writer'
);

select is(
  public.upsert_planned_reps_lww('[{"id":"plan-a","user_id":"11111111-1111-4111-8111-111111111111","day_key":"2026-10-27","local_time":"09:05","goal":"initial","duration_minutes":25,"mode":"Moderate","depth":"Deep","created_at_ms":1000,"client_updated_at":1000}]'::jsonb),
  1,
  'first plan row is inserted'
);
select is(
  public.upsert_planned_reps_lww('[{"id":"plan-a","user_id":"11111111-1111-4111-8111-111111111111","day_key":"2026-10-27","local_time":"09:05","goal":"newer","duration_minutes":25,"mode":"Moderate","depth":"Deep","created_at_ms":1000,"client_updated_at":2000}]'::jsonb),
  1,
  'newer client edit updates the matching record'
);
select is(
  public.upsert_planned_reps_lww('[{"id":"plan-a","user_id":"11111111-1111-4111-8111-111111111111","day_key":"2026-10-27","local_time":"09:05","goal":"stale","duration_minutes":25,"mode":"Moderate","depth":"Deep","created_at_ms":1000,"client_updated_at":1500}]'::jsonb),
  0,
  'older client edit is ignored'
);
select is(
  (select goal from public.planned_reps where user_id = '11111111-1111-4111-8111-111111111111' and id = 'plan-a'),
  'newer',
  'stale edit cannot replace the newest payload'
);
select is(
  public.upsert_planned_reps_lww('[{"id":"plan-a","user_id":"11111111-1111-4111-8111-111111111111","day_key":"2026-10-27","local_time":"09:05","goal":"removed","duration_minutes":25,"mode":"Moderate","depth":"Deep","created_at_ms":1000,"client_updated_at":2000,"deleted_at":2000}]'::jsonb),
  1,
  'deletion wins an equal-clock tie'
);
select is(
  public.upsert_planned_reps_lww('[{"id":"plan-a","user_id":"11111111-1111-4111-8111-111111111111","day_key":"2026-10-27","local_time":"09:05","goal":"stale resurrection","duration_minutes":25,"mode":"Moderate","depth":"Deep","created_at_ms":1000,"client_updated_at":1500}]'::jsonb),
  0,
  'stale live row cannot resurrect a tombstoned plan'
);
select is(
  (select deleted_at from public.planned_reps where user_id = '11111111-1111-4111-8111-111111111111' and id = 'plan-a'),
  2000::bigint,
  'the deletion clock remains durable'
);
select throws_ok(
  $$select public.upsert_planned_reps_lww('[{"id":"unsafe-clock","user_id":"11111111-1111-4111-8111-111111111111","day_key":"2026-10-27","goal":"bad clock","duration_minutes":25,"mode":"Moderate","depth":"Deep","created_at_ms":1000,"client_updated_at":9007199254740992}]'::jsonb)$$,
  '23514',
  'new row for relation "planned_reps" violates check constraint "planned_reps_clock_check"',
  'server rejects clocks outside the JavaScript safe integer range'
);
select is(
  public.upsert_planned_reps_lww('[{"id":"plan-tie","user_id":"11111111-1111-4111-8111-111111111111","day_key":"2026-10-27","goal":"A","duration_minutes":25,"mode":"Moderate","depth":"Deep","created_at_ms":1000,"client_updated_at":1000}]'::jsonb),
  1,
  'equal-clock tie fixture is inserted'
);
select is(
  public.upsert_planned_reps_lww('[{"id":"plan-tie","user_id":"11111111-1111-4111-8111-111111111111","day_key":"2026-10-27","goal":"a","duration_minutes":25,"mode":"Moderate","depth":"Deep","created_at_ms":1000,"client_updated_at":1000}]'::jsonb),
  1,
  'equal-clock conflict uses locale-independent canonical ordering'
);
select is(
  (select goal from public.planned_reps where user_id = '11111111-1111-4111-8111-111111111111' and id = 'plan-tie'),
  'a',
  'server tie winner matches the client codepoint ordering'
);
select is(
  public.upsert_planned_reps_lww(jsonb_build_array(jsonb_build_object(
    'id', 'plan-unicode-tie',
    'user_id', '11111111-1111-4111-8111-111111111111',
    'day_key', '2026-10-27',
    'goal', chr(57344),
    'duration_minutes', 25,
    'mode', 'Moderate',
    'depth', 'Deep',
    'created_at_ms', 1000,
    'client_updated_at', 1000
  ))),
  1,
  'Unicode tie fixture is inserted'
);
select is(
  public.upsert_planned_reps_lww(jsonb_build_array(jsonb_build_object(
    'id', 'plan-unicode-tie',
    'user_id', '11111111-1111-4111-8111-111111111111',
    'day_key', '2026-10-27',
    'goal', chr(128512),
    'duration_minutes', 25,
    'mode', 'Moderate',
    'depth', 'Deep',
    'created_at_ms', 1000,
    'client_updated_at', 1000
  ))),
  1,
  'server and client use Unicode codepoint ordering for equal-clock edits'
);
select is(
  (select goal from public.planned_reps where user_id = '11111111-1111-4111-8111-111111111111' and id = 'plan-unicode-tie'),
  chr(128512),
  'server picks the same codepoint-order tie winner as the client'
);
select is((select count(*)::integer from public.planned_reps), 3, 'owner can read all plan rows');

select throws_ok(
  $$select public.upsert_planned_reps_lww('[{"id":"wrong-owner","user_id":"22222222-2222-4222-8222-222222222222","day_key":"2026-10-27","goal":"bad","duration_minutes":25,"mode":"Moderate","depth":"Deep","created_at_ms":1000,"client_updated_at":1000}]'::jsonb)$$,
  '42501',
  'sync rows belong to another account',
  'RPC refuses rows naming another account'
);

select is(
  public.upsert_sessions_lww('[{"id":"session-plan","user_id":"11111111-1111-4111-8111-111111111111","type":"Focus","mode":"Moderate","depth":"Deep","goal":"Write","start_time":1000,"end_time":2000,"client_updated_at":3000,"duration_seconds":1000,"scheduled_rep_id":"series-a","plan_reference":{"kind":"recurring","sourceId":"series-a","occurrenceDayKey":"2026-10-27"},"pauses":[],"parked_thoughts":[]}]'::jsonb),
  1,
  'session RPC accepts the legacy series id and dated occurrence link'
);
select is(
  (select scheduled_rep_id from public.sessions where user_id = '11111111-1111-4111-8111-111111111111' and id = 'session-plan'),
  'series-a',
  'legacy scheduledRepId is stored on the session row'
);
select ok(
  (select plan_reference = '{"kind":"recurring","sourceId":"series-a","occurrenceDayKey":"2026-10-27"}'::jsonb
   from public.sessions where user_id = '11111111-1111-4111-8111-111111111111' and id = 'session-plan'),
  'dated plan reference is stored on the session row'
);

select is(public.upsert_sessions_lww('[
  {"id":"session-plan","type":"Focus","mode":"Moderate","depth":"Deep","goal":"Legacy edit","start_time":1000,"end_time":2000,"client_updated_at":4000,"duration_seconds":1000},
  {"id":"session-new","type":"Focus","mode":"Moderate","depth":"Deep","goal":"New legacy row","start_time":1000,"end_time":2000,"client_updated_at":4000,"duration_seconds":1000}
]'::jsonb), 2, 'mixed legacy batch updates and inserts');
select is((select scheduled_rep_id from public.sessions where id = 'session-plan'), 'series-a', 'omitted scheduled id survives a newer edit');
select is((select plan_reference->>'sourceId' from public.sessions where id = 'session-plan'), 'series-a', 'omitted plan reference survives a newer edit');
select ok((select scheduled_rep_id is null and plan_reference is null from public.sessions where id = 'session-new'), 'omitted links on new rows remain null');

select is(public.upsert_sessions_lww('[{"id":"session-plan","type":"Focus","mode":"Moderate","depth":"Deep","goal":"Partial","start_time":1000,"end_time":2000,"client_updated_at":5000,"duration_seconds":1000,"scheduled_rep_id":null}]'::jsonb), 1, 'explicit null clears one link');
select ok((select scheduled_rep_id is null and plan_reference->>'sourceId' = 'series-a' from public.sessions where id = 'session-plan'), 'explicit null clears only the provided link');
select is(public.upsert_sessions_lww('[{"id":"session-plan","type":"Focus","mode":"Moderate","depth":"Deep","goal":"Replace","start_time":1000,"end_time":2000,"client_updated_at":6000,"duration_seconds":1000,"scheduled_rep_id":"series-b","plan_reference":null}]'::jsonb), 1, 'replacement and explicit reference clearing are accepted');
select ok((select scheduled_rep_id = 'series-b' and plan_reference is null from public.sessions where id = 'session-plan'), 'replacement and reference clearing are independent');
select is(public.upsert_sessions_lww('[{"id":"session-plan","type":"Focus","mode":"Moderate","depth":"Deep","goal":"Stale","start_time":1000,"end_time":2000,"client_updated_at":5500,"duration_seconds":1000,"scheduled_rep_id":null}]'::jsonb), 0, 'stale explicit clear is ignored');
select is((select scheduled_rep_id from public.sessions where id = 'session-plan'), 'series-b', 'stale clear leaves the newer link intact');
select throws_ok(
  $$select public.upsert_sessions_lww('[{"id":"session-new","user_id":"11111111-1111-4111-8111-111111111111","type":"Focus","mode":"Moderate","depth":"Deep","goal":"not written","start_time":1000,"end_time":2000,"client_updated_at":7000,"duration_seconds":1000},{"id":"foreign","user_id":"22222222-2222-4222-8222-222222222222"}]'::jsonb)$$,
  '42501', 'sync rows belong to another account', 'mixed-owner session batch is rejected before writes'
);
select is((select goal from public.sessions where id = 'session-new'), 'New legacy row', 'rejected mixed-owner batch makes no partial update');
select is(public.upsert_sessions_lww('[{"id":"session-deleted","type":"Focus","mode":"Moderate","depth":"Deep","goal":"resurrect","start_time":1000,"end_time":2000,"client_updated_at":7000,"duration_seconds":1000}]'::jsonb), 0, 'tombstone suppresses a newer session upsert');
select ok(not exists (select 1 from public.sessions where id = 'session-deleted'), 'tombstoned session stays absent');
select is(public.upsert_sessions_lww('[
  {"id":"session-plan","type":"Focus","mode":"Moderate","depth":"Deep","goal":"Batch A","start_time":1000,"end_time":2000,"client_updated_at":7000,"duration_seconds":1000,"plan_reference":{"kind":"one-off","sourceId":"plan-b","occurrenceDayKey":"2026-10-27"}},
  {"id":"session-new","type":"Focus","mode":"Moderate","depth":"Deep","goal":"Batch B","start_time":1000,"end_time":2000,"client_updated_at":7000,"duration_seconds":1000,"scheduled_rep_id":"series-c"}
]'::jsonb), 2, 'mixed-key batch updates both rows');
select ok((select scheduled_rep_id = 'series-b' and plan_reference->>'sourceId' = 'plan-b' from public.sessions where id = 'session-plan'), 'each batch row uses its own key presence');
select ok((select scheduled_rep_id = 'series-c' and plan_reference is null from public.sessions where id = 'session-new'), 'another batch row uses its own key presence');
select ok(not has_function_privilege('anon', 'public.upsert_sessions_lww(jsonb)', 'EXECUTE'), 'anon cannot execute the session writer');

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","is_anonymous":false}', true);
select is((select count(*)::integer from public.planned_reps), 0, 'a different account cannot read the owner row');

reset role;
select * from finish();
rollback;
