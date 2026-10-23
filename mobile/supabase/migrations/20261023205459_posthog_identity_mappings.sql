create table public.posthog_identity_mappings (
  user_id uuid not null references auth.users (id) on delete cascade,
  analytics_id uuid not null,
  constraint posthog_identity_mappings_pkey primary key (user_id, analytics_id),
  constraint posthog_identity_mappings_analytics_id_key unique (analytics_id)
);

alter table public.posthog_identity_mappings enable row level security;

revoke all on table public.posthog_identity_mappings from PUBLIC, anon, authenticated;
grant insert on table public.posthog_identity_mappings to authenticated;
grant select on table public.posthog_identity_mappings to service_role;

create policy "owners can register their analytics IDs"
  on public.posthog_identity_mappings
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (select (auth.jwt() ->> 'is_anonymous')::boolean) is false
  );
