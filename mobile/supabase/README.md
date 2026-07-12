# Supabase

Backend for Tempo (project ref `spzhyejksfcwwzhxldjr`). The app is **local-first**:
AsyncStorage is the source of truth; `src/supabase/` syncs in the background
(push-on-save + push-on-foreground, pull-and-merge on boot) **once the user has
a real account**. There is no anonymous-auth-on-boot path — `getSyncUserId()`
returns `null` for an anonymous session, so a purely local install never
touches Supabase until sign-up/sign-in.

## Schema

- `sessions` — one queryable row per rep/urge (RLS: owner only).
- `profiles` — identity + the rest of `UserState` as JSONB; auto-created by the
  `handle_new_user` trigger.

Migrations live in `migrations/`. The current schema is
`migrations/20260620051312_tempo_persistence_init.sql`.

## Changing the schema

Requires the [Supabase CLI](https://supabase.com/docs/guides/local-development)
(`npm i -g supabase`, then `supabase login` and `supabase link --project-ref spzhyejksfcwwzhxldjr`).

1. Write SQL and apply it (via the CLI or the dashboard SQL editor).
2. Save it as a new file in `migrations/` (`supabase migration new <name>`).
3. Run `npm run db:types` to regenerate `src/supabase/types.gen.ts`.
4. Run `supabase db advisors --linked` (or MCP `get_advisors`) and fix any
   security/perf lints.

## Config

Client reads `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
Local dev: `mobile/.env` (gitignored; see `.env.example`). Builds: `eas.json` `env`
per profile. The publishable key is safe to ship — RLS enforces per-user access.

## Before public launch

- Enable **CAPTCHA** on anonymous sign-in (Auth → Attack Protection) to prevent
  abuse / MAU bloat.
- Consider **Pro tier** for point-in-time recovery once real user data exists.
- Account linking (anon → Sign in with Apple / email) is **deferred** — and when
  built, its entry point is the **Profile screen, not onboarding**.
