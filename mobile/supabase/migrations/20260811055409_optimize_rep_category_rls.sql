-- Keep category ownership checks on init plans so auth claims are evaluated
-- once per statement instead of once for every scanned row.
drop policy if exists "rep_categories_select_own" on public.rep_categories;
drop policy if exists "rep_categories_insert_own" on public.rep_categories;
drop policy if exists "rep_categories_update_own" on public.rep_categories;
drop policy if exists "rep_categories_delete_own" on public.rep_categories;

create policy "rep_categories_select_own"
  on public.rep_categories for select to authenticated
  using ((select auth.uid()) = user_id and coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false);
create policy "rep_categories_insert_own"
  on public.rep_categories for insert to authenticated
  with check ((select auth.uid()) = user_id and coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false);
create policy "rep_categories_update_own"
  on public.rep_categories for update to authenticated
  using ((select auth.uid()) = user_id and coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false)
  with check ((select auth.uid()) = user_id and coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false);
create policy "rep_categories_delete_own"
  on public.rep_categories for delete to authenticated
  using ((select auth.uid()) = user_id and coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false);
