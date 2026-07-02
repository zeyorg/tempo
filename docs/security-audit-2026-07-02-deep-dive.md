# Tempo Security Audit — Deep Dive (2026-07-02, addendum)

Follow-up to [`security-audit-2026-07-02.md`](./security-audit-2026-07-02.md), run with the OWASP MASTG
(Mobile Application Security Testing Guide) methodology, adapted to static source review — no physical
device, Frida, or Burp was available in this environment, so runtime/binary steps (root-detection bypass,
Frida hooking, IPA/APK decompilation) were skipped in favor of full code-level analysis. This pass only
covers findings **not** already in the prior doc.

**Scope covered this pass:** OAuth/PKCE flow correctness, deep link / custom URL scheme surface, native
module (Swift/Kotlin) code, Live Activity/widget data exposure, `eas.json`/`.env` secret handling, full
`npm audit` (prod + dev deps), live Supabase advisor re-check, AsyncStorage vs SecureStore boundary,
WebView/eval/injection surface, uncommitted test files for leaked credentials.

---

## Finding #1 — OAuth flow is not actually using PKCE (HIGH)

| | |
|---|---|
| Severity | **HIGH** |
| Category | Broken Authentication / OAuth Authorization Code Interception |
| Location | `mobile/src/supabase/client.ts:32-43`, consumed by `mobile/src/supabase/auth.ts:54-75` (`signInWithOAuth`, used by both Google-web-fallback and **Apple sign-in**, confirmed live in `mobile/src/screens/authShared.tsx`) |
| OWASP MASVS | MASVS-AUTH-2, MASVS-NETWORK-1 |
| CWE | CWE-352-adjacent (RFC 8252 §8.1 — Authorization Code Interception) |
| Status | **FIXED** — `flowType: 'pkce'` added to `mobile/src/supabase/client.ts`. `tsc --noEmit` passes. **Not yet verified on-device** — Apple sign-in and the Google web-browser fallback must be exercised on a real device/simulator (not the web preview, which can't complete an OS-level OAuth redirect) before this is considered fully closed. |

**What's wrong:** The prior audit stated OAuth "uses code exchange... PKCE/state handled by
`@supabase/supabase-js`... internally." This is not correct as configured. The installed
`@supabase/auth-js` defaults `flowType` to `'implicit'`:

```js
// node_modules/@supabase/auth-js/dist/main/GoTrueClient.js:25
flowType: 'implicit',
```

`mobile/src/supabase/client.ts` creates the client with an `auth` block that sets `storage`,
`autoRefreshToken`, `persistSession`, and `detectSessionInUrl` — but **never sets `flowType: 'pkce'`**.
The PKCE code-challenge is only generated when `this.flowType === 'pkce'` (checked at every
`codeChallenge`/`codeChallengeMethod` computation site in `GoTrueClient.js`, e.g. lines 2169-2171 for
`signInWithOAuth`'s URL construction). With the default `'implicit'` flow type, `signInWithOAuth()` never
generates or stores a code-verifier.

Yet `auth.ts:72` calls `supabase.auth.exchangeCodeForSession(code)`, which internally does:

```js
// GoTrueClient.js:717-728
async _exchangeCodeForSession(authCode) {
  const storageItem = await getItemAsync(this.storage, `${this.storageKey}-code-verifier`);
  const [codeVerifier] = (storageItem ?? '').split('/');
  // POSTs to /token?grant_type=pkce with { auth_code, code_verifier }
}
```

Since no code-verifier was ever stored (because `flowType` was never `'pkce'`), `codeVerifier` resolves to
`''`. The exchange call ships an empty `code_verifier` to a `grant_type=pkce` token endpoint. One of two
things is true, and both are bad:

1. **If Supabase's server strictly enforces PKCE matching** (rejects when no `code_challenge` was
   registered against the `code` at `/authorize` time), Apple sign-in and the Google web-browser fallback
   path silently fail the token exchange — a functional bug on top of the security gap.
2. **If the server tolerates a missing/empty challenge**, the authorization `code` returned to the
   `tempo://auth-callback` redirect is a bearer credential with no proof-of-possession requirement — this
   is exactly the interception scenario PKCE exists to prevent for public mobile clients (RFC 8252 §8.1):
   anything that captures the redirect URL (e.g. a malicious app registering the same custom scheme, a
   malicious proxy, or a logging intermediary) can redeem the code itself.

Either way, the code doesn't do what its author intended (`exchangeCodeForSession` implies PKCE was the
design), and the prior audit's assumption that PKCE was active was never verified against the actual
`flowType` default.

**The fix:**

```ts
// mobile/src/supabase/client.ts
auth: {
  storage: Platform.OS === 'web' ? webAuthStorage : nativeAuthStorage,
  autoRefreshToken: true,
  persistSession: Platform.OS !== 'web',
  detectSessionInUrl: false,
  flowType: 'pkce',   // ← add this
},
```

After this change, re-verify the Apple sign-in and Google-web-fallback flows end-to-end (via the tunnel,
on a real device) since this may change currently-broken behavior into currently-working behavior, or vice
versa depending on which of the two scenarios above was actually happening in production.

**Effort:** ~2 minutes to fix, ~15 minutes to re-verify both OAuth paths on-device.

---

## Finding #2 — Auth callback relies solely on a custom URL scheme, no verified Universal/App Links (LOW, defense-in-depth)

| | |
|---|---|
| Severity | LOW |
| Category | Deep Link Hijacking Surface |
| Location | `mobile/app.json:9` (`"scheme": "tempo"`), consumed by `Linking.createURL('auth-callback')` in `auth.ts:56` |
| OWASP MASVS | MASVS-PLATFORM-1 |

**What's wrong:** The app only registers a custom URL scheme (`tempo://`), with no
`ios.associatedDomains` / Android App Links (`assetlinks.json`) configured anywhere in the repo. Custom
schemes are not exclusively claimable — on Android, any other installed app can declare an
`intent-filter` for the same `tempo://` scheme and the OS will prompt the user to choose which app
handles the redirect (or, in some OEM Android skins / older versions, silently prefer a different app).
This is the transport-level half of Finding #1: even with PKCE fixed, an unverified scheme is a weaker
redirect boundary than a verified HTTPS Universal Link.

**Why it's LOW and not higher:** `WebBrowser.openAuthSessionAsync()` uses
`ASWebAuthenticationSession` (iOS) / Custom Tabs w/ ephemeral session semantics (Android) rather than a
bare `Linking` listener, which meaningfully narrows the interception window compared to a naive
deep-link-based OAuth implementation. Combined with the PKCE fix in Finding #1, this residual risk becomes
purely theoretical (an intercepted code would be useless without the code-verifier).

**The fix (optional, defense-in-depth, not urgent):** Add `associatedDomains` (iOS) and an
`assetlinks.json`-backed intent filter (Android) so the redirect resolves via a domain you control instead
of a bare scheme. Not worth doing before Finding #1 is fixed — fix the PKCE gap first, this is secondary.

**Effort:** ~1-2 hours (requires a hosted `.well-known/apple-app-site-association` and `assetlinks.json`);
defer unless doing a broader auth hardening pass.

---

## Findings confirmed clean (no action needed)

Verified and ruled out during this pass, to avoid re-litigating in a future audit:

- **Native modules** (`HapticEngine.swift`/`.kt`, `LiveActivity.swift`) — no secrets, no PII, no unsafe
  bridging; all `catch` blocks fail closed (silently no-op) rather than crashing or leaking state.
- **Live Activity / Dynamic Island / lock-screen widget content** (`TempoLiveActivityAttributes.swift`) —
  only exposes `goal` (freeform string), `repNumber`, `targetMinutes`, `startTime`, `elapsedSeconds`,
  `isPaused`. No tokens, no account identifiers, no email — safe to display on a locked device.
- **No WebView usage anywhere in `mobile/src`** — no `addJavascriptInterface`-equivalent, no
  `dangerouslySetInnerHTML`, no `eval`/`new Function`.
- **AsyncStorage usage is limited to non-sensitive app state** (`tempo_user_state`: rep/session logs,
  onboarding flag) via `mobile/src/storage/index.ts`; parsing is guarded with type predicates and
  `try/catch`, no prototype-pollution-prone dynamic merge. Auth tokens remain exclusively in
  `expo-secure-store` (confirmed in `client.ts`), matching the prior audit.
- **`eas.json` and `mobile/.env.example` contain only `EXPO_PUBLIC_*` values** — Supabase *publishable*
  key and Google OAuth client IDs, both meant to be public and protected by RLS / OAuth client
  verification, not secrets. `mobile/.env` (real, local-only) is correctly gitignored
  (`.gitignore:7` → `.env*`) and has never been committed to history (`git log --all --full-history -- .env`
  returns nothing tracked).
- **No `service_role`/secret key referenced anywhere** in `mobile/` or `docs/` outside of comments warning
  not to (`.env.example:3`).
- **Full `npm audit` (prod + dev + optional, 879 total deps): 0 vulnerabilities** at any severity — prior
  audit only checked `--production`; the full audit is clean too.
- **Live Supabase security advisor re-check** (`get_advisors`, project `spzhyejksfcwwzhxldjr`): only the
  same pre-existing, Pro-plan-gated `auth_leaked_password_protection` WARN — no new lints since the last
  audit, RLS/grants remain intact.
- **New uncommitted test files** (`mobile/tests/debug-*.spec.ts`, `verify-*.spec.ts`) — no hardcoded
  credentials, tokens, or emails found.

---

## Updated Priority List

1. **[HIGH]** Add `flowType: 'pkce'` to `mobile/src/supabase/client.ts` and re-verify Apple + Google-web
   OAuth end-to-end on device — Finding #1.
2. **[LOW / deferred]** Consider verified Universal/App Links for the auth callback instead of a bare
   custom scheme — Finding #2, only worth doing after #1 ships.
3. Everything else from the original [`security-audit-2026-07-02.md`](./security-audit-2026-07-02.md)
   remains accurate and mostly already fixed (Findings #2 and #3 there are resolved; #1 and #4 are
   deliberately deferred, unaffected by this pass).
