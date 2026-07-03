# Goal: Supabase Account Wiring

You are working in the Tempo repo. Execute this end-to-end in a branch. Do the necessary end-to-end testing after.

## Branch strategy

Do NOT merge anything to main yet.

Current intended stack:

```
main
  └─ codex/reacticx-v2-tempo-auth
       └─ codex/supabase-account-wiring
```

Start from the existing Reacticx signup branch: `codex/reacticx-v2-tempo-auth`

Then create a new branch: `codex/supabase-account-wiring`

If the Reacticx branch is not available locally, stop and tell me before proceeding. Do not recreate the UI from scratch.

---

## Supabase project config (already applied — do not change these)

- Project ref: `spzhyejksfcwwzhxldjr`
- `mailer_autoconfirm: TRUE` → signup is instant, no email confirmation click needed
- `uri_allow_list: "tempo://**,exp+tempo://**"` → deep links are whitelisted
- `password_min_length: 8` → enforced server-side
- `external_anonymous_users_enabled: TRUE` → anonymous auth already works
- URL scheme `tempo` is already set in `mobile/app.json`

---

## Goal

Finish real Supabase account wiring for Tempo using the existing Reacticx V2 signup UI, plus a separate Sign In screen and a Reset Password screen. Keep Tempo local-first and preserve existing anonymous/local user data.

**Important:** The app already has Supabase scaffolding. Use it. Do not invent a second backend layer.

Existing relevant files:

- `mobile/src/supabase/client.ts`
- `mobile/src/supabase/sync.ts`
- `mobile/src/supabase/useCloudSync.ts`
- `mobile/src/supabase/mapper.ts`
- `mobile/src/supabase/merge.ts`
- `mobile/supabase/migrations/20260620051312_tempo_persistence_init.sql`
- `mobile/src/app/AppRoot.tsx`
- `mobile/src/screens/SignUpScreen.tsx`
- `mobile/src/screens/AppScreens.tsx`
- `mobile/src/screens/types.ts`

### Product direction

Tempo currently signs users in anonymously for cloud sync. Real account creation should preserve that existing user/history. Do not wipe or orphan local sessions.

### Account model

- Anonymous user = default cloud-sync identity.
- Create Account = upgrade current anonymous user into a permanent account.
- Sign In = sign into existing account, merge local state with cloud state, push merged.
- Forgot Password = Sign In screen only, never on Sign Up.
- Reset Password = separate screen, reached via deep link from password reset email.

---

## Tasks

### 1. Confirm branch and repo state
- Check current branch and git status.
- Switch to `codex/reacticx-v2-tempo-auth`. Pull if safe.
- Create `codex/supabase-account-wiring`.
- Do not touch unrelated untracked debug/test artifacts.
- Do not merge to main.

### 2. Preserve/fix Signup screen (`mobile/src/screens/SignUpScreen.tsx`)
- Keep the existing Reacticx V2 visual direction exactly. Do not redesign it.
- Keep placeholder email as `sample@gmail.com`.
- Remove Forgot Password if present (it belongs on Sign In only).
- Add controlled state: email, password, loading, error.
- Validation: email required, password required, minimum 8 chars (matches server-side min).
- Replace `showAuthPlaceholder` alerts with real Supabase behavior (see Task 5).
- Show inline error messages, not Alert popups.
- The "Already have an account? Sign In" footer link must navigate to the Sign In screen.

### 3. Add Sign In screen (`mobile/src/screens/SignInScreen.tsx`)
- Add `signIn` to AppScreen type in `mobile/src/screens/types.ts`.
- Export `SignInView` from `mobile/src/screens/AppScreens.tsx`.
- Wire it in `mobile/src/app/AppRoot.tsx`.
- Visually match the signup screen (same GridBackground, same layout, same fonts/colors).
- Include: email, password, Sign In button, Forgot Password?, "Create Account" link, back button.
- Forgot Password must only exist here, not on signup.
- Forgot Password: requires email to be filled before triggering. Show inline success/error.

### 4. Add Reset Password screen (`mobile/src/screens/ResetPasswordScreen.tsx`)
- Add `resetPassword` to AppScreen type.
- Export `ResetPasswordView` from `AppScreens.tsx`.
- Wire it in `AppRoot.tsx`.
- This screen is reached when the app opens via a `tempo://` deep link after a password reset email is clicked. It shows a "new password" + "confirm password" form.
- On submit: call `supabase.auth.updateUser({ password: newPassword })`.
- On success: navigate to profile.
- On error: show inline error.

### 5. Add deep link handler in `AppRoot.tsx`
- Add expo-linking listener (`Linking.addEventListener`) that fires on app launch and when the app is brought to foreground via a URL.
- Parse the URL with `Linking.parse()`.
- If the URL path includes `reset-password` or the URL contains a Supabase recovery token (`access_token` + `type=recovery` in hash/params), navigate to `resetPassword` screen. Supabase's `resetPasswordForEmail` redirects to:
  - `tempo://reset-password` (production)
  - `exp+tempo://reset-password` (Expo Go dev)
  The URL will carry `token_hash` and `type` query params (PKCE flow) or `access_token` in the hash (implicit flow). Call `supabase.auth.exchangeCodeForSession(url)` if needed.
- Only add the listener; don't break existing screen logic.

### 6. Add Supabase auth helper module (`mobile/src/supabase/auth.ts`)
Use the existing client from `mobile/src/supabase/client.ts`.

Export these functions:
- `getCurrentSession()` → `supabase.auth.getSession()`
- `getCurrentUser()` → `supabase.auth.getUser()`
- `isAnonymousUser(user)` → checks `user.is_anonymous === true`
- `signUpOrLinkEmail(email, password)` → see Task 7 for full logic
- `signInWithEmail(email, password)` → `supabase.auth.signInWithPassword(...)`
- `sendPasswordReset(email)` → `supabase.auth.resetPasswordForEmail(email, { redirectTo })`, `redirectTo` should be `'tempo://reset-password'` (will hit the whitelisted URI).
- `signOut()` → `supabase.auth.signOut()`

Rules:
- Only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. No service keys.
- If Supabase is not configured (`isSupabaseConfigured === false`), return a clear error object instead of crashing.

### 7. Signup behavior (implemented in `signUpOrLinkEmail`)
Since `mailer_autoconfirm` is TRUE on this project, signup is instant — no email confirmation step needed.

**A. If current session exists and user is anonymous (`user.is_anonymous === true`):**
- Call `supabase.auth.updateUser({ email, password })`.
- This upgrades the anonymous user to a permanent account in-place, preserving their user ID and all associated data.
- On success: show "Account created!" and navigate to profile. No email verification wait.
- On error "email already registered": show "That email already has an account. Sign in instead." with a button that navigates to Sign In. Do not destroy local data.

**B. If no Supabase session exists (or user is not anonymous):**
- Call `supabase.auth.signUp({ email, password })`.
- On success: show "Account created!" and navigate to profile.
- On error "User already registered": same helpful message as above → navigate to Sign In.

### 8. Sign In behavior
- Call `supabase.auth.signInWithPassword({ email, password })`.
- On success:
  1. Pull remote state: `pullState()`
  2. Merge with local: `mergeState(localState, remoteState)` — local wins on collision
  3. Save merged state locally via `setUserState(merged)`
  4. Push merged state: `pushState(merged)`
  5. Navigate to profile.
- On error: show inline error ("Incorrect email or password").
- Never push empty/default local state over real cloud data.

### 9. Forgot Password behavior (on Sign In screen only)
- Requires email field to be non-empty. If empty, show "Enter your email first."
- Call `sendPasswordReset(email)` which uses `redirectTo: 'tempo://reset-password'`.
- Show inline success: "Password reset email sent. Check your inbox."
- Show inline error on failure.
- This is fully wired now since `uri_allow_list` includes `tempo://**` on the project.

### 10. Profile integration (`mobile/src/screens/AnalyticsScreen.tsx`)
ProfileHeader already has an `onOpenSignUp` prop and a "Create account" button. Extend it:

- Add `onOpenSignIn` prop to ProfileHeader and AnalyticsView.
- Wire `onOpenSignIn={() => navigate('signIn')}` in AppRoot.tsx where AnalyticsView is rendered.
- If user is anonymous or no session:
  - Show "Create account" button (existing)
  - Show "Sign in" button below it (new, same visual style)
- If user is signed in with email:
  - Replace those buttons with the user's email and a "Sign out" button.
  - Sign out: call `signOut()`, which drops the Supabase session. Local state is preserved. After sign out, anonymous sync resumes on next app launch (`ensureSession` creates a new anon user). Do not clear userState on sign out.
- Do not break existing analytics/profile sections.

### 11. RLS review
Inspect:
- `mobile/supabase/migrations/20260620051312_tempo_persistence_init.sql`
- `mobile/src/supabase/types.gen.ts`

Confirm:
- `profiles` and `sessions` RLS policies use `auth.uid()` ownership.
- Anonymous users (`auth.uid()` is valid for anon users) can read/write their own rows.
- After anonymous → permanent upgrade, user ID is preserved so all existing rows remain owned.
- No schema change needed since user ID is preserved on upgrade.
- If RLS has `auth.role() = 'authenticated'` anywhere, replace with `TO authenticated` (the deprecated pattern breaks for anon users since they also carry the authenticated role).

### 12. OAuth buttons (Apple/Google)
- Keep buttons visible but disabled. Label them "Coming soon" or add a disabled style.
- Do not fake working OAuth. Use existing icon-library logos (AntDesign already imported).
- Leave a TODO comment with the exact steps to wire Supabase OAuth when ready.

### 13. Lint and verify

Run:
```
cd mobile && npm run lint
```
Fix any lint errors introduced by new code.

If Expo web + Playwright is feasible:
```
npx expo start --web --port 8099
```
Write `mobile/tests/verify-reacticx-v2-signup.spec.ts`:
- viewport 375x812
- Profile → Create Account: opens signup, no Forgot Password visible
- Profile → Sign In: opens sign-in, Forgot Password visible
- Sign In → Forgot Password with empty email: shows "Enter your email first"
- Back buttons: visible and have proper top margin

Take screenshots as proof.

### 14. Commit and push

- Review git diff. Do not commit unrelated debug tests or `test-results/`.
- Commit message: `feat(auth): wire Supabase account + reset password screens`
- Push: `codex/supabase-account-wiring`
- Open draft PR. Do not merge to main.

---

## Acceptance criteria

- Branch: `codex/supabase-account-wiring`
- Signup screen: no Forgot Password, real Supabase call, inline errors
- Sign In screen: exists, has Forgot Password, real Supabase call
- Reset Password screen: exists, wired to deep link handler, calls `updateUser`
- Deep link handler: in AppRoot, navigates to `resetPassword` on `tempo://reset-password`
- Password reset email: uses `redirectTo: 'tempo://reset-password'` (whitelisted on project)
- Anonymous → permanent upgrade preserves user ID and all session data
- Sign In merges local + cloud before pushing
- Profile shows Sign In + Create Account when anonymous; email + Sign Out when logged in
- No `service_role` keys in app code
- RLS not weakened; `auth.role()` deprecated pattern not used
- `npm run lint` passes
- Branch pushed, draft PR open

---

## Testing & Verification Methods

You have a Supabase MCP server connected (and a Supabase PAT) — use it to verify auth behavior against the **real** project (`spzhyejksfcwwzhxldjr`), not just the UI. Verify each acceptance item with a concrete method below.

### A. Static / code-level checks
- `cd mobile && npm run lint` → must pass clean.
- `cd mobile && npx tsc --noEmit` → no new type errors from the auth files.
- Grep the app for forbidden keys: confirm **no** `service_role`, `SUPABASE_SERVICE`, or secret key string appears anywhere in `mobile/src`. Only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` may be referenced.
- Grep migrations for the deprecated pattern: `auth.role() = 'authenticated'` must **not** exist. Policies must use `TO authenticated` + `auth.uid()`.

### B. Supabase-side verification (via MCP / PAT)
Use the Supabase MCP tools against project `spzhyejksfcwwzhxldjr`:
- `list_tables` → confirm `profiles` and `sessions` exist with the expected columns.
- `execute_sql` to read `pg_policies` for those tables → confirm every policy is `auth.uid()`-scoped and `TO authenticated` (covers anon users too). Paste the policy rows as proof.
- `get_advisors` (type `security`) → confirm no new RLS/security advisories were introduced.
- After running a signup test from the app, `execute_sql` `select id, email, is_anonymous from auth.users order by created_at desc limit 5` to confirm the anonymous user was **upgraded in place** (same `id`, now has an `email`, `is_anonymous = false`) rather than a new row being created.
- Confirm the upgraded user's rows in `sessions`/`profiles` still reference the **same** `user_id` (no orphaned data).

### C. Auth-flow runtime checks (Expo web + Playwright)
Run `npx expo start --web --port 8099` from `mobile/`, then drive `mobile/tests/verify-reacticx-v2-signup.spec.ts` (viewport 375×812). Assert, with screenshots:
1. **Signup screen** opens from Profile → Create Account; **no** Forgot Password element present.
2. **Sign In screen** opens from Profile → Sign In; Forgot Password **is** present.
3. **Forgot Password, empty email** → inline "Enter your email first." (no Alert popup).
4. **Validation**: password < 8 chars on signup → inline min-length error, no network call.
5. **Back buttons** visible with correct top margin on both new screens.
6. **Profile states**: anonymous → shows both "Create account" and "Sign in"; after sign-in → shows email + "Sign out".

### D. Real account lifecycle (against live project)
Run once end-to-end using a throwaway email (e.g. `tempo-test+<timestamp>@gmail.com`). Since `mailer_autoconfirm = TRUE`, signup is instant:
1. Fresh anon session → Create Account → verify "Account created!" + navigate to profile, then verify via SQL (section B) that the anon user was upgraded in place.
2. Sign out → confirm Supabase session dropped but local `userState` preserved (check it survives reload).
3. Sign In with the same creds → confirm `pullState → mergeState (local wins) → setUserState → pushState` runs and profile shows the email.
4. Duplicate signup with an already-registered email → confirm the helpful "Sign in instead" message + nav, and that local data is **not** destroyed.
5. **Reset password**: call Forgot Password, then simulate the deep link by opening `exp+tempo://reset-password?...` (or invoke the linking handler directly in a test) → confirm it routes to the Reset Password screen and `updateUser({ password })` succeeds, then navigates to profile.

### E. Deep link handler
- Unit-style check: feed the handler a URL containing `reset-password` (and one with `type=recovery` + `access_token`) → asserts it navigates to `resetPassword` and does **not** disturb other screens for unrelated URLs.
- Clean up any throwaway `auth.users` rows created during testing via `execute_sql` (delete by email prefix) so the project stays tidy.

---

## Final response

- Branch name
- Files changed (list)
- Which auth flows are now real vs TODO
- Deep link setup status
- Lint, type-check, and Playwright test results
- Supabase-side verification results (RLS policies, advisors, upgrade-in-place proof)
- PR link
