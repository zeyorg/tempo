update public.sessions
set
  mode = case when mode = 'deep' then 'Intense' else mode end,
  outcome = case when outcome = 'escaped' then 'failed' else outcome end,
  target_duration_minutes = case when target_duration_minutes = 0 then null else target_duration_minutes end
where mode = 'deep' or outcome = 'escaped' or target_duration_minutes = 0;

alter table public.profiles validate constraint profiles_paywall_choice_allowed;
alter table public.profiles validate constraint profiles_json_shapes;
alter table public.profiles validate constraint profiles_last_shutdown_date_shape;

alter table public.sessions validate constraint sessions_id_length;
alter table public.sessions validate constraint sessions_mode_allowed;
alter table public.sessions validate constraint sessions_depth_allowed;
alter table public.sessions validate constraint sessions_outcome_allowed;
alter table public.sessions validate constraint sessions_early_end_reason_allowed;
alter table public.sessions validate constraint sessions_time_bounds;
alter table public.sessions validate constraint sessions_text_lengths;
alter table public.sessions validate constraint sessions_json_shapes;
