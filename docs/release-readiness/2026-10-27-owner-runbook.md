# Tempo publication and owner-run verification runbook

**Purpose:** factual execution reference for later, explicitly approved owner actions. Owner separately authorized the reviewed PR/main merge and its existing development/preview OTA workflow. Nothing in this file authorizes a native/cloud build, backend deployment, production/beta publication, App Store Connect edit, live purge, or schedule. No backend/provider/store write was performed. The read-only Auth configuration inspection below is not a live authentication-flow test.

## 1. Source map and current evidence

| Item | Source-confirmed location/state | What remains unverified |
|---|---|---|
| Mobile app baseline | Root main baseline `de39ee289df63f933da855ae9c4a52863712fea8`; current work is the local follow-up to published feature branch `3aaf6a7`, not a main merge. `mobile/package.json` lists Expo `~57.0.31`, RN `0.86.3`, RevenueCat SDK `^10.15.0`; billing module is `mobile/src/modules/revenueCat.ts`. | Current combined verification belongs in `tasks/todo.md`; historical totals are not evidence for subsequent code. No physical-device pass is claimed. |
| EAS build profiles | `mobile/eas.json`: `development` is an internal development client and sets beta unlock false; `production` sets it false; `beta` sets it true. | EAS project environment and RevenueCat key values were not inspected. |
| Current RevenueCat client key name | `mobile/src/modules/revenueCat.ts` reads `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`. | `mobile/eas.json` does not contain its value. Owner must check the protected EAS environment; never copy the value into these files or Linear. |
| RevenueCat server webhook | Function `revenuecat-webhook`, migrations `20261027012115_revenuecat_entitlements.sql` and `20261027071829_revenuecat_snapshot_order.sql`, production subscription reader and tests exist on `claude/followup-ready-20261027`. The code reconciles supported lifecycle events and reserves database snapshot revisions before lookup. This task has not deployed them or switched the app to server entitlements. | Protected v2 provider credentials, approved production-only integration, hosted migration/function verification, live transfer/refund behavior and rollback remain separate gates. Tracker status is not changed by local implementation. |
| Unverified-account purge | `mobile/supabase/functions/purge-unverified-accounts/`; function auth setting in `mobile/supabase/config.toml` is `verify_jwt = false`; handler fails closed unless its own authorization check succeeds. | Per the task record it is not deployed or scheduled. No production status check or request was made. |
| Public legal pages | Website source is the separate read-only checkout `C:/Users/ZEY/Desktop/tempo (1)`: tracked `privacy.html`, `terms.html`, and `vercel.json`; checkout HEAD `699884e58ed41aaa85e3b34aaf093d13f3ac38cb`. Live URLs are `https://focustempo.app/privacy.html` and `/terms.html`. | The `vercel.json` only shows the `/` rewrite; it does not prove the production deployment trigger. No publish command or Vercel project settings were inspected. |
| Kept legal draft | `.worktrees/claude/TEM-276-privacy-draft/docs/legal/privacy-policy.md`, `terms-of-service.md`, and checklist are local, unpublished drafts. The worktree has uncommitted changes. | Draft is not counsel-approved and must not be copied wholesale over the website source. |

A read-only public fetch showed the published pages dated effective July 15, 2026 / last updated July 18, 2026 and still using 13+ language. The local website HTML source has the same relevant age wording. Editing Markdown copies in the app repository does not publish either page. The website checkout has a pre-existing untracked `.playwright-mcp/` path; preserve it if an owner later authorizes source work.

## 2. Native development build and sandbox check

### Existing commands (not run here)

From `C:/Users/ZEY/Desktop/tempo/mobile`, these scripts exist in `package.json`:

```sh
npm run lint
npm run typecheck:tests
npm test
npm run test:e2e
npm run build:dev:ios
```

The first four are local validation commands. `npm run build:dev:ios` invokes `eas build --profile development --platform ios` and starts a cloud build. Do not run it without the owner’s explicit cloud-build approval. `npm ci` is not needed merely to read the source and was not run.

### Preflight after approval

1. Confirm the parent has finished current code review and local test verification. Record results from the actual run; do not use historic totals.
2. From the owner-controlled EAS project, verify `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` is set in the development environment to the intended App Store-connected public SDK key. Do not paste the key into chat, files, or tickets. Stop if it is missing or a Test Store key is selected for a release configuration.
3. Confirm the build profile is `development`, channel `development`, internal distribution, with development client enabled. Do not use `beta` or `preview` for the owner Sandbox check.
4. Only after explicit approval, run `npm run build:dev:ios` from `mobile/`; record the EAS build ID and source commit.
5. The owner uses a disposable Apple Sandbox tester to check purchase, cancellation, and restore. This is separate from the existing device script, which says no purchases. Do not use a live purchase or owner’s normal Apple account.
6. Use `C:/Users/ZEY/Desktop/Tempo-device-test-script.md` for its existing device checks. It is already written with blank results; do not rewrite it. Record blocked steps as blocked rather than claiming a pass.

No production archive, App Store submission, live purchase, or device run is authorized by the sandbox build approval.

## 3. RevenueCat webhook: protected setup and deployment still held

Owner approved current-state reconciliation for transfers and support refunds. This resolves those policy questions; it does not authorize deployment, credential provisioning, a hosted migration, or client entitlement cutover. Source and destination accounts are checked using production-filtered RevenueCat API v2 subscriptions; the app still reads its RevenueCat SDK.

The code-defined function is `revenuecat-webhook`, project reference is `spzhyejksfcwwzhxldjr`, and migrations are `20261027012115_revenuecat_entitlements.sql` then `20261027071829_revenuecat_snapshot_order.sql`. Both migrations must be applied under separate approval before deploying the updated function. The new allocator/writer RPCs are `reserve_revenuecat_snapshot_order` and `record_revenuecat_entitlement_snapshot`; the legacy writer cannot overwrite a snapshot-ordered row. Server configuration names are:

- `REVENUECAT_WEBHOOK_AUTHORIZATION`: shared private webhook Authorization value.
- `REVENUECAT_SECRET_API_KEY`: a **v2**, server-only secret with `customer_information:subscriptions:read` permission. A v1 key or public iOS SDK key is not a substitute.
- `REVENUECAT_PROJECT_ID`: provider project ID, not the Supabase project reference.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: server RPC configuration.

No credential value belongs in chat, source, a task file, test log or `EXPO_PUBLIC_*`. A presence-only local check found the three RevenueCat server variables absent from this session; that is not evidence about hosted secret settings. No provider credentials were provisioned and no authenticated RevenueCat API call was made.

After separate authorization, the remaining sequence is:

1. Finish independent review and combined local checks. Read the reader's bounds, expiry/grace and ordering limits in `mobile/supabase/README.md`; do not equate fake-transport tests with provider compatibility.
2. Provision the named server configuration through the approved protected mechanism and verify the intended provider project and least-privilege v2 permission without printing values. Keep the approved production-only webhook setting separate from the iOS Sandbox purchase plan.
3. Inspect hosted migration history, function state and grants through the Supabase CLI, reconciling drift before applying only the approved migration. Preserve a real rollback target before any deployment; no tested deployed rollback exists from this work.
4. With explicit migration/function approval, deploy only this reviewed function and migration, then read back the live source, authorization behavior and final grants. Check rejected authorization, production access, inactive access, replay and failure/retry behavior in the intended environment.
5. Independently verify purchase/restore/transfer/refund behavior and production/sandbox isolation with approved disposable test identities. Sandbox events are deliberately ignored by this production table; no production account may be revoked to demonstrate a test. Client cutover and beta grants remain a different task.

No deploy command, secret write, webhook invocation, live entitlement test or client switch was executed here.

### Email-link follow-up on iPhone

A read-only hosted Auth inspection confirmed confirmation-required email and the six Tempo redirects; email templates use ConfirmationURL placeholders. No templates/settings were changed and no email was sent. The local callback change rejects raw session fields and retains PKCE/typed token-hash verification.

After the reviewed code is available in an approved iOS build, use a disposable account to request fresh confirmation, email-change and password-reset links on that same iPhone. Open each there, confirm the intended account/flow, and check an expired/reused link is refused. Check OAuth still exchanges once. Older implicit-token links are intentionally unsupported. Do not send any link payload, password, code or token to the agent; record only pass/fail and sanitized symptoms. This supplements, and does not rewrite, the existing device checklist.

## 4. Unverified-account purge: deploy, dry run, live run, schedule are separate

### Source-confirmed behavior

- Function: `purge-unverified-accounts`; handler: `mobile/supabase/functions/purge-unverified-accounts/handler.ts`.
- Config: `mobile/supabase/config.toml` sets `verify_jwt = false`; the function handler then requires either the service-role bearer or the dedicated scheduler header/secret. An unset scheduler secret fails closed.
- Secret name in code: `PURGE_UNVERIFIED_SCHEDULER_SECRET`; request header: `x-tempo-scheduler-secret`. Do not record a secret value here. The separate existing Live Activity scheduler secret is not part of this operation and remains unchanged.
- Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the function runtime; the handler requires both to perform the Auth-admin lookup/deletion.
- The handler is dry-run unless JSON body contains the exact boolean `{"live":true}`. Missing, malformed, or other values remain dry-run. Logs and responses contain counts only.
- Candidate rule: has an email; not verified; not anonymous; has exactly one identity and it is email; that email identity’s `created_at` is more than 30 days old. Exactly 30 days is not eligible. Before deleting, the handler reads the account again.
- One live invocation can delete at most 100 candidates. Listing scans at most 100 pages of 100 users per invocation. The code has no purge schedule/migration. The previously accepted first-run read/check-to-delete race remains an acknowledged limit; it is not reopened here.
- `mobile/tests/purgeUnverifiedAccounts.test.ts` contains handler tests, but this packet did not run them.

### Later commands/requests — templates only, not executed

The repository has no npm deploy script for this function. If deployment is explicitly approved after disclosure review, the Supabase CLI invocation to confirm immediately before use is:

```sh
cd C:/Users/ZEY/Desktop/tempo/mobile
npx supabase functions deploy purge-unverified-accounts --project-ref spzhyejksfcwwzhxldjr
```

This is a CLI invocation, not a checked-in project script; confirm the installed Supabase CLI version and linked target before running. `verify_jwt = false` is already declared in the checked-in config; do not add a bypass flag.

If a dedicated scheduler secret is approved, provision only the code-defined name `PURGE_UNVERIFIED_SCHEDULER_SECRET` through the approved protected Supabase secret mechanism. The value is deliberately omitted. Do not put it in shell history, Linear, a repository file, or logs. A dry-run request is an authenticated `POST` to:

```text
https://spzhyejksfcwwzhxldjr.supabase.co/functions/v1/purge-unverified-accounts
```

Use the `x-tempo-scheduler-secret` header from the protected secret store and omit the body (or send `{}`). The expected response is a count-only summary with `dryRun: true`; any other result is a stop condition. This request itself requires an explicit owner go after the function deploy is approved.

A live request requires a **separate** written owner authorization for that specific run, followed by an authenticated `POST` with body exactly `{"live":true}`. Never reuse the deploy/dry-run approval as live-delete permission. A recurring schedule requires yet another separate authorization and a separately reviewed scheduler implementation; none exists now.

### Rollback and irreversible effects

A deployed function can only be rolled back by redeploying a known reviewed source revision; there is no previously deployed purge version established here, so no tested code rollback target exists. A successful account deletion is irreversible through this function and has no app-level rollback. No schedule exists to disable. Do not run a live purge until the owner has reviewed the dry-run counts and accepted the permanent data impact.

## 5. Legal-page publication and App Store Connect

### Publication source and order

1. Treat `C:/Users/ZEY/Desktop/tempo (1)/privacy.html` and `terms.html` as the website source. The website checkout’s `vercel.json` only rewrites `/` to `/Tempo Landing.html`; it does not document how production deploys. Confirm the configured Vercel Git/deploy path with the owner before publishing. No `vercel --prod`, Git push, or site deployment is authorized or documented here.
2. Reconcile the kept unpublished legal draft against those HTML source files. Do not replace either source file wholesale: the kept draft is not counsel-approved, dates are unset/for review, and product/legal terms may have diverged.
3. Obtain owner confirmation of the minimum age and counsel review of the final age and Anxiety/Fatigue wording. Set the effective/updated date only when approved.
4. Obtain a separate explicit publication go, use the verified production deployment path, then fetch both live URLs again. Confirm page title, date, eligibility wording, retention notice, and matching Privacy/Terms links. Record the observed live version; do not infer publication from a successful Git operation or dashboard message.

### App Store Connect owner steps

`docs/legal/pre-launch-checklist.md` lists adding the Privacy Policy URL to TestFlight information and preparing App Privacy answers. Do not invent App Privacy or age-rating answers; complete them only from the final approved wording and actual release build. `TEM-322` is the owner-only Paid Apps Agreement/DSA/tax/banking checklist; its last recorded status was incomplete and must be rechecked in App Store Connect.

`TEM-273` says the custom EULA is blank intentionally for the free beta and that Apple’s custom agreement fields take the **agreement text**, not a URL: TestFlight → Test Information → License Agreement and App Information → License Agreement. Recheck the live fields before paid purchasing; do not assume that linking `terms.html` satisfies those fields. No App Store Connect page was accessed or changed for this packet.
