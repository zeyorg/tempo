-- Defense-in-depth: the app never uses the anon (unauthenticated) role for data
-- access — every RLS policy on these tables is scoped `to authenticated` only,
-- so anon already gets zero rows. Revoking the default schema-level GRANTs closes
-- the surface entirely instead of relying solely on RLS to deny access.
revoke all privileges on public.profiles from anon;
revoke all privileges on public.sessions from anon;
