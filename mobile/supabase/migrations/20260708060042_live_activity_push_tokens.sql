-- Stores a pending APNs push for a single Live Activity's target-crossing
-- moment (TEM-252): the send-live-activity-push Edge Function polls for rows
-- past target_at and not yet sent, signs a JWT from the APNs secrets, and
-- pushes the countdown -> overtime flip even while the phone is locked.
-- Real-account-only (RLS: authenticated owner only), matching every other
-- table here -- anonymous users don't get this yet, by design (see mobile/src/supabase/pushTokens.ts).
create table public.live_activity_push_tokens (
  activity_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  push_token text not null,
  apns_environment text not null check (apns_environment in ('sandbox', 'production')),
  virtual_start_date timestamptz not null,
  target_minutes int not null,
  target_at timestamptz not null,
  sent_at timestamptz,
  apns_status int,
  created_at timestamptz not null default now()
);

create index live_activity_push_tokens_due_idx
  on public.live_activity_push_tokens (target_at)
  where sent_at is null;

alter table public.live_activity_push_tokens enable row level security;

create policy "Users manage their own live activity push tokens"
  on public.live_activity_push_tokens
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Same defense-in-depth as the rest of the schema (see revoke_anon_table_grants).
revoke all privileges on public.live_activity_push_tokens from anon;
