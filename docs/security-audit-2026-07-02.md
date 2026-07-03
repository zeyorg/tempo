# Tempo Security Audit — 2026-07-02

Full end-to-end audit against the vibe-coding security checklist (`docs/Security For Vibe-Coded Apps (+ Prompt).md`).

**Scope:** entire repo — `mobile/` (Expo/React Native app) + Supabase backend (project `Tempo`, ref `spzhyejksfcwwzhxldjr`). No traditional Next.js-style API server exists; the enforcement boundary is Supabase RLS + Postgres constraints, not server middleware. Sections 6 (rate limiting), 7 (CORS), 8 (file upload) are largely N/A for this architecture — noted per item below.

**Update 2026-07-02:** Findings #2 and #3 (code-level) have been fixed — see "Remediation Status" at the end of this doc. Findings #1 (Supabase Dashboard setting) and #4 (major dependency upgrade) require action outside this repo / a separate planned migration and were intentionally left alone.

---

## 1. Security Posture Rating

🟢 **STRONG** — well-secured, with only informational/low findings.

RLS is enabled on both tables with correctly-scoped `auth.uid()` policies, `WITH CHECK` clauses on every INSERT/UPDATE, and defense-in-depth role revokes (`anon` has zero privileges on `profiles`/`sessions` — verified both in migrations and live via Supabase advisors). Auth tokens are stored in `expo-secure-store` (Keychain/Keystore), never `AsyncStorage`. The service role key never appears in client code. OAuth (Google, native + web fallback) uses code exchange / native ID-token flow, not implicit grant. `npm audit --production` returns zero vulnerabilities. The team has clearly already run a security-hardening pass recently (`64a023f`, `20260702021929_security_remediation_controls.sql`, `20260702025918_revoke_anon_table_grants.sql`) — the app was audited or self-corrected before this review.

The remaining findings are hygiene items: an unused auth provider left enabled at the platform level, a fragile-but-not-exploitable query-filter pattern, raw provider error strings reaching the UI, and routine dependency drift.

---

## 2. Critical And High Findings

**None.** No CRITICAL or HIGH severity findings.

---

## 3. Quick Wins (< 10 min each)

| Fix | Time |
|---|---|
| Disable the Email/Password auth provider in Supabase Dashboard → Authentication → Providers (app is Google-OAuth-only; provider being enabled leaves an unused sign-up surface reachable directly via the public REST API) | ~2 min |
| If password auth is kept for any reason, enable "Leaked Password Protection" (currently disabled — flagged by Supabase's own security advisor) | ~2 min |
| Replace the manual `(${ids.map(id => `"${id}"`).join(',')})` string in `mobile/src/supabase/sync.ts:83` with array-safe filter construction | ~10 min |
| Map raw `error.message` from Supabase/Google auth calls to a generic user-facing string before rendering in `SignInScreen.tsx` / `SignUpScreen.tsx` | ~10 min |

---

## 4. Prioritized Remediation Plan

1. **[MEDIUM]** Disable unused Email/Password provider at the Supabase project level — 2 min (Quick Win)
2. **[LOW]** Fix unparameterized `.not('id','in', ...)` filter string in `sync.ts:83` — 10 min
3. **[LOW]** Genericize auth error messages surfaced to `SignInScreen`/`SignUpScreen` — 10 min
4. **[LOW]** Confirm `expo-asset` is actually used or remove it from `package.json` — 5 min
5. **[LOW / maintenance]** Plan an upgrade window for `@supabase/supabase-js` (2.58 → 2.110) and Expo SDK (54 → 57) — no known CVEs block current versions, so this is routine maintenance, not urgent — half day

---

## 5. What's Already Done Right

- **RLS enabled on every table**, both `profiles` and `sessions`, confirmed live via `mcp__supabase__get_advisors` (zero RLS-related lints) and in migration source.
- **Every INSERT/UPDATE policy has a matching `WITH CHECK`** tied to `(select auth.uid()) = id/user_id`, preventing ownership hijack (`20260702021929_security_remediation_controls.sql`).
- **`anon` role has zero table privileges** — explicit defense-in-depth revoke on top of RLS (`20260702025918_revoke_anon_table_grants.sql`), not relying on RLS alone.
- **Column-level grants** restrict which fields `authenticated` users can write (e.g., can't self-grant `is_pro`) — `20260702021929_security_remediation_controls.sql`.
- **Service role key never referenced in client code** (`mobile/src`) — only the publishable key ships to the app.
- **Auth tokens stored in `expo-secure-store`** (iOS Keychain / Android Keystore) on native, not `AsyncStorage`; app state (rep logs, non-sensitive) is the only thing in `AsyncStorage`.
- **OAuth uses code exchange / native ID-token flow**, not implicit grant; PKCE/state handled by `@supabase/supabase-js` and `@react-native-google-signin/google-signin` internally.
- **Every cloud sync operation is gated on a non-null, non-anonymous `userId`** derived from the authenticated session — no client-supplied user id is ever trusted (`sync.ts`, `useCloudSync.ts`).
- **The lone `SECURITY DEFINER` function** (`handle_new_user`, auth-trigger to seed a profile row) has `EXECUTE` revoked from `public`/`anon`/`authenticated` and is only reachable via the `auth.users` insert trigger — can't be called directly.
- **Extensive Postgres `CHECK` constraints** enforce enum values, JSON shape, string length, and numeric ranges on every user-writable column — this is the app's server-side validation layer, correctly placed at the database boundary instead of trusted client code.
- **`.gitignore` correctly covers `.env*`** with an explicit `.env.example` exception; verified via `git log`/`git ls-files` that no real `.env` was ever committed to history.
- **No hardcoded secrets, no `dangerouslySetInnerHTML`/raw HTML rendering, no file upload surface, `npm audit --production` clean (0 vulns), lockfile committed.**

---

## 6. Checklist Summary

```
1.1 ✅  1.2 ✅  1.3 ✅  1.4 ✅  1.5 ✅  1.6 ✅
2.1 ✅  2.2 ✅  2.3 ✅  2.4 ✅  2.5 ✅  2.6 ⬚  2.7 ⚠️  2.8 ✅
3.1 ✅  3.2 ✅  3.3 ✅  3.4 ✅  3.5 ✅  3.6 ✅  3.7 ✅  3.8 ⬚
4.1 ✅  4.2 ✅  4.3 ✅  4.4 ⬚  4.5 ⚠️  4.6 ⬚
5.1 ✅  5.2 ✅  5.3 ✅  5.4 ✅  5.5 ⚠️
6.1 ⬚  6.2 ⬚  6.3 ⬚
7.1 ⬚  7.2 ⬚
8.1 ⬚  8.2 ⬚  8.3 ⬚

Bonus (not in numbered checklist): Supabase Auth advisor — leaked password
protection disabled ⚠️ (see Finding #1)
```

---

## Findings Detail

### FINDING #1 — ~~Unused Email/Password Auth Provider Left Enabled~~ (INVALIDATED — already disabled)

| | |
|---|---|
| Severity | ~~MEDIUM~~ → Informational (no action possible or needed) |
| Category | Authentication Surface |
| Location | Supabase Dashboard → Authentication → Providers → Email |
| Status | **Checked live 2026-07-02 — Email provider toggle is already OFF.** |

**Original hypothesis (wrong):** I inferred from the `auth_leaked_password_protection` advisor lint that the Email/Password provider must still be enabled, since I assumed that lint only fires when the provider is active.

**What's actually true:** Opened Authentication → Providers → Email in the live dashboard — "Enable email provider" is already toggled off. The advisor lint fires independent of provider state; it's really about the separate "Prevent use of leaked passwords" setting under that same panel, which is **gated to the Pro plan** (this project is on Free) — greyed out and unselectable regardless of provider status. So the lint isn't actionable without a plan upgrade, and there was never an open signup surface to close.

**Effort:** 0 minutes — no fix applied, none needed.

---

### FINDING #2 — Unparameterized Filter String in Delete-Reconcile Query

| | |
|---|---|
| Severity | LOW |
| Category | Fragile Query Construction (not exploitable cross-tenant SQL injection) |
| Location | `mobile/src/supabase/sync.ts:83` |
| CWE | CWE-1284 (Improper Validation of Specified Quantity in Input) |

**What's wrong:** The delete-reconcile step builds a PostgREST filter by hand-quoting session ids into a string instead of using a parameterized array:

```ts
if (ids.length > 0) del = del.not('id', 'in', `(${ids.map(id => `"${id}"`).join(',')})`);
```

The inline comment says "ids are UUIDs, safe to quote inline," but nothing validates that `s.id` is actually UUID-shaped before it reaches this string.

**Why it matters:** This is *not* classic SQL injection — PostgREST parameterizes the underlying SQL itself, and the delete is already scoped to `.eq('user_id', userId)` plus RLS, so the blast radius is confined to the caller's own rows. The real risk is a malformed filter (an id containing `"`, `)`, or `,`) breaking the exclusion list and causing an unintended delete of the user's own session rows — a data-integrity bug, not a security boundary breach.

**The fix:**

```ts
if (ids.length > 0) del = del.not('id', 'in', `(${ids.join(',')})`);
```
(session ids are already app-generated UUIDs with no quoting needed), or validate/whitelist the id format before building the string.

**Effort:** ~10 minutes

---

### FINDING #3 — Raw Auth Provider Error Messages Surfaced to UI

| | |
|---|---|
| Severity | LOW |
| Category | Information Exposure |
| Location | `mobile/src/supabase/auth.ts:42,54,65,110` → rendered in `mobile/src/screens/SignInScreen.tsx`, `mobile/src/screens/SignUpScreen.tsx` |
| CWE | CWE-209 (Generation of Error Message Containing Sensitive Information) |

**What's wrong:** `signOut()`, `signInWithOAuth()`, and `signInWithGoogleNative()` all return `{ ok: false, message: error.message }` using the raw message from Supabase/Google SDKs, which is then rendered directly in the sign-in/sign-up screens.

**Why it matters:** Low impact here since there's no password flow (so no email-enumeration-via-signup risk) and the messages originate from Supabase/Google's own SDKs rather than raw Postgres errors — but it's still passing an un-mapped third-party string straight to the UI, which could change wording/detail without the app controlling what's shown.

**The fix:** Map known error cases to a small set of generic user-facing strings (e.g., "Sign-in failed. Please try again.") and log the raw `error.message` via `console.warn` for debugging instead of rendering it.

**Effort:** ~10 minutes

---

### FINDING #4 — Dependency Drift (Informational)

| | |
|---|---|
| Severity | LOW |
| Category | Outdated Dependencies (no known CVEs) |
| Location | `mobile/package.json` |
| CWE | N/A |

**What's wrong:** `@supabase/supabase-js` is on 2.58.0 (latest 2.110.0) and Expo SDK is on 54 (latest 57). `npm audit --production` shows 0 vulnerabilities, so nothing is actively exploitable, but the gap is large enough to be worth a planned upgrade.

**The fix:** Schedule an Expo SDK + Supabase JS upgrade window; not urgent.

**Effort:** ~half a day (separate from this audit)

---

## Remediation Status

- **Finding #1** (unused email/password provider) — **checked live in the Supabase Dashboard (Authentication → Providers → Email) and it was already disabled.** The original finding was wrong about the mechanism: the `auth_leaked_password_protection` advisor lint fires independent of whether the Email provider is enabled — it's really flagging that "Prevent use of leaked passwords" is off, and that toggle is gated to the **Pro plan** (this project is on Free), so it can't be enabled without a plan upgrade. No action taken; nothing to fix at the app layer. Downgraded from MEDIUM to informational.
- **Finding #2** (unparameterized filter in `sync.ts:83`) — **fixed**. Also corrected a wrong assumption along the way: the original code comment claimed session ids "are UUIDs," but `createId()` (`mobile/src/id.ts`) actually generates `base36timestamp-base36random` strings, not RFC4122 UUIDs. A UUID-shaped regex filter would have silently dropped every real id and caused the delete-reconcile step to wipe all of a user's cloud sessions on every push. Fixed with a charset-based validator (`SAFE_ID_RE`) matching the actual id format instead. Verified with `tsc --noEmit` and the full `npm test` suite (all passing).
- **Finding #3** (raw provider error messages in UI) — **fixed**. Added an `authError()` helper in `mobile/src/supabase/auth.ts` that logs the raw SDK error via `console.warn` and returns a generic user-facing message; applied to `signOut`, `signInWithOAuth` (both the initial call and code exchange), and `signInWithGoogleNative`. No screen-level changes needed since `SignInScreen.tsx`/`SignUpScreen.tsx` already just render `result.message`.
- **Finding #4** (dependency drift) — **not fixed**, deliberately deferred. Bumping Expo SDK 54→57 in a native-module-heavy app (Live Activity, HapticEngine, EAS build config) is a real migration project, not a quick fix, and no CVE makes it urgent.

## Notes on Sections Marked N/A

- **2.6 Storage bucket policies** — Supabase Storage isn't used; all local data lives in `AsyncStorage`/`SecureStore` on-device, cloud sync uses only the `profiles`/`sessions` tables.
- **3.8 Password reset** — app is Google-OAuth-only; the password reset screen was deliberately removed.
- **4.4 HTTP method enforcement / 4.6 Webhooks / Section 6 Rate limiting / Section 7 CORS / Section 8 File upload** — this app has no Supabase Edge Functions, no custom API routes, no webhook receivers, no paid-API-calling backend, and no file upload feature. These checklist sections assume a Next.js-style server that doesn't exist in this architecture; the equivalent surface (Supabase's own Auth/REST endpoints) is platform-managed and rate-limited by Supabase itself.
