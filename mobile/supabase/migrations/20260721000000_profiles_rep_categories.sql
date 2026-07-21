-- Custom rep categories were stored only on-device (userState.repCategories),
-- so reinstalling or signing in on a second device lost them and every rep that
-- referenced one fell back to Uncategorised.
--
-- Stored as an ordered JSON array of {id, name, color}. Order is meaningful
-- (it is the order the user arranged them in), so this is deliberately a single
-- array column rather than a child table with its own arbitrary row order.
alter table public.profiles
  add column if not exists rep_categories jsonb not null default '[]'::jsonb;

comment on column public.profiles.rep_categories is
  'Ordered array of the user''s custom rep categories: [{"id","name","color"}]. '
  'Merged client-side with the local list authoritative; see mobile/src/supabase/merge.ts.';
