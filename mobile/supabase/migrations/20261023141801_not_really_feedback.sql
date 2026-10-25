-- Private 'Not really' feedback (TEM-275). Real-account users can only insert their
-- own rows; no app role can read them. The owner reads rows in the Supabase dashboard.
create table public.not_really_feedback (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  app_version text not null check (char_length(app_version) between 1 and 50),
  platform text not null check (char_length(platform) between 1 and 20),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.not_really_feedback enable row level security;

create policy "not_really_feedback_insert_own"
  on public.not_really_feedback for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );

-- No SELECT, UPDATE or DELETE for app roles. Clients write only these four columns;
-- id and created_at come from column defaults.
revoke all on public.not_really_feedback from public, anon, authenticated;
grant insert (user_id, body, app_version, platform) on public.not_really_feedback to authenticated;
