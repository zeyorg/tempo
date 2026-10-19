-- Profile saves are upserts keyed on id, so the update step names id too.
-- RLS (profiles_update_own) still requires auth.uid() = id on the old and new rows.
grant update (id) on public.profiles to authenticated;
