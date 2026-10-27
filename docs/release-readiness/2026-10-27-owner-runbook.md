# Tempo publication and owner-run verification runbook

**Purpose:** factual execution reference for the exact work authorized by the latest owner request, “Yep go and finish all of that end to end,” subject to the gates below. PR #169 is merged and the development/preview OTA completed. The authorization includes the listed backend deployment and one iOS development-profile cloud build, legal preparation/publication after unresolved legal prerequisites, and purge deployment plus one count-only dry run only after the retention disclosure is public. It does **not** authorize live account deletion, a purge schedule, credential rotation, App Store production/beta publication, or App Store Connect edits. This documentation lane made no external writes. Earlier read-only preflight restrictions applied to that audit lane, not as a blanket owner prohibition. The read-only Auth configuration inspection below is not a live authentication-flow test.

## 1. Source map and current evidence

| Item | Source-confirmed location/state | What remains unverified |
|---|---|---|
| Mobile app baseline | Main is `e17f2c9014e2f90f8b6cbb34f608503750b252bb` after PR #169; OTA update `40469664872` for development/preview was reported successful. `mobile/package.json` lists Expo `~57.0.31`, RN `0.86.3`, RevenueCat SDK `^10.15.0`; billing module is `mobile/src/modules/revenueCat.ts`. | Parent's final pre-merge run is historical evidence: 1,554 unit tests, 43 browser tests, 62 isolated-fixture pgTAP assertions. Root-checkout `npm ci` completed per owner note, not freshly run by this documentation lane. No physical-device pass is claimed. |
| EAS development build | `mobile/eas.json` development profile is an internal development client, channel `development`, beta unlock off. | The latest owner authorization includes one cloud development build for the Apple Sandbox check. No new build started: the EAS development key family is `test_`, not the required App Store-connected `appl_`. Existing signing credentials remain active; this build is blocked until the protected environment passes a sanitized key-family check. No credential rotation is authorized. |
| Current RevenueCat client key name | `mobile/src/modules/revenueCat.ts` reads `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`. | A sanitized EAS development check found the `test_` family, unsuitable for the requested Apple Sandbox flow; never record the key value here or in Linear. |
| RevenueCat server webhook | Function `revenuecat-webhook`, both migrations, production subscription reader and tests are merged on main in PR #169. | Hosted readback confirms both RevenueCat migrations are applied; all 29 previously matched history versions still match, RLS is enabled, the view and all three RPCs are invoker, and owner-read/service-role-write grants are verified. The later `20261027090655` grant migration is local-only in a separate Premium lane and is not part of this deployment. The webhook remains undeployed and the three required RevenueCat server secrets are absent. The earlier pre-apply finding of two local-only migrations/no drift is historical. The latest owner authorization covers the listed backend deployment; no credential rotation is approved. Client cutover and live transfer/refund verification remain separate gates. |
| Unverified-account purge | `mobile/supabase/functions/purge-unverified-accounts/`; function auth setting in `mobile/supabase/config.toml` is `verify_jwt = false`; handler fails closed unless its own authorization check succeeds. | The owner authorized deployment plus one count-only dry run only after the disclosure is public. This documentation lane did not query the purge endpoint or invoke it. Live deletion and scheduling are not authorized. |
| Public legal pages | Website source is the separate checkout `C:/Users/ZEY/Desktop/tempo (1)`; live URLs are `https://focustempo.app/privacy.html` and `/terms.html`. A read-only fetch on 2026-10-27 still showed 13+ wording and no 30-day retention notice. | The owner authorized legal preparation/publication after the unresolved minimum-age and counsel prerequisites. No website source edit or publication was made by this documentation lane. The `vercel.json` rewrite does not prove the production deployment path. |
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

The first four are local validation commands. `npm run build:dev:ios` invokes `eas build --profile development --platform ios` and starts a cloud build. The owner has already authorized one such development-profile build; do not request the same approval again. The current EAS development key is `test_` rather than the required `appl_` family, so do not submit a build until the protected environment passes the key-family preflight. Root-checkout `npm ci` was recorded as complete; this documentation lane did not run a fresh install.

### Preflight before the authorized development build

1. Confirm the parent has finished current code review and local test verification. Record results from the actual run; do not use historic totals.
2. From the owner-controlled EAS project, verify `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` is set in the development environment to the intended App Store-connected public SDK key. Do not paste the key into chat, files, or tickets. Stop if it is missing or a Test Store key is selected for a release configuration.
3. Confirm the build profile is `development`, channel `development`, internal distribution, with development client enabled. Do not use `beta` or `preview` for the owner Sandbox check.
4. After the key-family preflight passes, run `npm run build:dev:ios` from `mobile/` under the existing owner authorization; record the EAS build ID and source commit. No new build has started.
5. The owner uses a disposable Apple Sandbox tester to check purchase, cancellation, and restore. This is separate from the existing device script, which says no purchases. Do not use a live purchase or owner’s normal Apple account.
6. Use `C:/Users/ZEY/Desktop/Tempo-device-test-script.md` for its existing device checks. It is already written with blank results; do not rewrite it. Record blocked steps as blocked rather than claiming a pass.

The approval covers only a development-profile build and owner-run Apple Sandbox purchase/cancellation/restore check. No production archive, App Store submission, or live purchase is authorized. The check has not run because the build is blocked by the key-family mismatch.

## 3. RevenueCat webhook: deployment is authorized; preflight and protected setup gates remain

Owner approved current-state reconciliation for transfers and support refunds. The latest end-to-end authorization covers the backend work; the migrations are complete and the function deployment remains. It does not authorize client entitlement cutover or credential rotation. Source and destination accounts are checked using production-filtered RevenueCat API v2 subscriptions; the app still reads its RevenueCat SDK.

The code-defined function is `revenuecat-webhook`, project reference is `spzhyejksfcwwzhxldjr`, and migrations are `20261027012115_revenuecat_entitlements.sql` then `20261027071829_revenuecat_snapshot_order.sql`. Both migrations are applied and verified; do not reapply them. The latest owner request already authorizes deploying the updated function; do not request that same go again. The new allocator/writer RPCs are `reserve_revenuecat_snapshot_order` and `record_revenuecat_entitlement_snapshot`; the legacy writer cannot overwrite a snapshot-ordered row. Server configuration names are:

- `REVENUECAT_WEBHOOK_AUTHORIZATION`: shared private webhook Authorization value.
- `REVENUECAT_SECRET_API_KEY`: a **v2**, server-only secret with `customer_information:subscriptions:read` permission. A v1 key or public iOS SDK key is not a substitute.
- `REVENUECAT_PROJECT_ID`: provider project ID, not the Supabase project reference.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: server RPC configuration.

No credential value belongs in chat, source, a task file, test log or `EXPO_PUBLIC_*`. The latest read-only hosted secret check found `REVENUECAT_WEBHOOK_AUTHORIZATION`, `REVENUECAT_SECRET_API_KEY`, and `REVENUECAT_PROJECT_ID` absent. No credential rotation was authorized.

The latest owner request already authorizes the listed backend deployment steps; do not request the same go again. The two RevenueCat migrations have been applied and verified; the remaining steps are protected secret readiness, function deployment, and live behavior checks:

1. Finish independent review and combined local checks. Read the reader's bounds, expiry/grace and ordering limits in `mobile/supabase/README.md`; do not equate fake-transport tests with provider compatibility.
2. Provision the named server configuration through the approved protected mechanism and verify the intended provider project and least-privilege v2 permission without printing values. Keep the approved production-only webhook setting separate from the iOS Sandbox purchase plan.
3. Verify hosted migration history, definitions and grants before function deployment. The two RevenueCat migrations are already applied and read back successfully; do not reapply them. The separate `20261027090655` grant migration is local-only in another Premium lane; do not apply it here. Stop if hosted state drifts. No tested deployed rollback exists from this work.
4. Once the protected secret gates pass, deploy only this reviewed function under the existing owner authorization, then read back the live source, authorization behavior and final grants. Check rejected authorization, production access, inactive access, replay and failure/retry behavior in the intended environment.
5. Independently verify purchase/restore/transfer/refund behavior and production/sandbox isolation with approved disposable test identities. Sandbox events are deliberately ignored by this production table; no production account may be revoked to demonstrate a test. Client cutover and beta grants remain a different task.

This documentation-only lane made no deployment, secret write, webhook invocation, live entitlement test or client switch. The parent migration lane applied and verified the two RevenueCat migrations; webhook deployment and secret provisioning remain unperformed.

### Email-link follow-up on iPhone

A read-only hosted Auth inspection confirmed confirmation-required email and the six Tempo redirects; email templates use ConfirmationURL placeholders. No templates/settings were changed and no email was sent. The local callback change rejects raw session fields and retains PKCE/typed token-hash verification.

After the reviewed code is available in an approved iOS build, use a disposable account to request fresh confirmation, email-change and password-reset links on that same iPhone. Open each there, confirm the intended account/flow, and check an expired/reused link is refused. Check OAuth still exchanges once. Older implicit-token links are intentionally unsupported. Do not send any link payload, password, code or token to the agent; record only pass/fail and sanitized symptoms. This supplements, and does not rewrite, the existing device checklist.

## 4. Unverified-account purge: deploy and one dry run are authorized after disclosure; live run and schedule are not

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

The repository has no npm deploy script for this function. The owner authorized deployment plus one count-only dry run after the retention disclosure is published. The disclosure is not live, so hold both stages until then; no repeated go is required for those exact stages. The Supabase CLI invocation to confirm immediately before use is:

```sh
cd C:/Users/ZEY/Desktop/tempo/mobile
npx supabase functions deploy purge-unverified-accounts --project-ref spzhyejksfcwwzhxldjr
```

This is a CLI invocation, not a checked-in project script; confirm the installed Supabase CLI version and linked target before running. `verify_jwt = false` is already declared in the checked-in config; do not add a bypass flag.

If a dedicated scheduler secret is approved, provision only the code-defined name `PURGE_UNVERIFIED_SCHEDULER_SECRET` through the approved protected Supabase secret mechanism. The value is deliberately omitted. Do not put it in shell history, Linear, a repository file, or logs. A dry-run request is an authenticated `POST` to:

```text
https://spzhyejksfcwwzhxldjr.supabase.co/functions/v1/purge-unverified-accounts
```

Use the `x-tempo-scheduler-secret` header from the protected secret store and omit the body (or send `{}`). The expected response is a count-only summary with `dryRun: true`; any other result is a stop condition. The existing owner authorization covers this one request only after the disclosure is public. A dry run still reads Auth account data.

A live request requires a **separate** written owner authorization for that specific run, followed by an authenticated `POST` with body exactly `{"live":true}`. Never reuse the deploy/dry-run approval as live-delete permission. A recurring schedule requires yet another separate authorization and a separately reviewed scheduler implementation; none exists now.

### Rollback and irreversible effects

A deployed function can only be rolled back by redeploying a known reviewed source revision; there is no previously deployed purge version established here, so no tested code rollback target exists. A successful account deletion is irreversible through this function and has no app-level rollback. No schedule exists to disable. Do not run a live purge until the owner has reviewed the dry-run counts and accepted the permanent data impact.

## 5. Legal-page publication and App Store Connect

### Publication source and order

1. Treat `C:/Users/ZEY/Desktop/tempo (1)/privacy.html` and `terms.html` as the website source. The website checkout’s `vercel.json` only rewrites `/` to `/Tempo Landing.html`; it does not document how production deploys. Confirm the configured Vercel Git/deploy path before publication. The latest owner authorization covers legal publication once the age and counsel prerequisites are met; this documentation lane did not publish.
2. Reconcile the kept unpublished legal draft against those HTML source files. Do not replace either source file wholesale: the kept draft is not counsel-approved, dates are unset/for review, and product/legal terms may have diverged.
3. Obtain owner confirmation of the minimum age and counsel review of the final age and Anxiety/Fatigue wording. Set the effective/updated date only when approved.
4. Use the verified production deployment path under the existing owner authorization once the age decision and counsel review are complete, then fetch both live URLs again. Confirm page title, date, eligibility wording, retention notice, and matching Privacy/Terms links. Record the observed live version; do not infer publication from a successful Git operation or dashboard message.

### App Store Connect owner steps

`docs/legal/pre-launch-checklist.md` lists adding the Privacy Policy URL to TestFlight information and preparing App Privacy answers. Do not invent App Privacy or age-rating answers; complete them only from the final approved wording and actual release build. `TEM-322` is the owner-only Paid Apps Agreement/DSA/tax/banking checklist; its last recorded status was incomplete and must be rechecked in App Store Connect.

`TEM-273` says the custom EULA is blank intentionally for the free beta and that Apple’s custom agreement fields take the **agreement text**, not a URL: TestFlight → Test Information → License Agreement and App Information → License Agreement. Recheck the live fields before paid purchasing; do not assume that linking `terms.html` satisfies those fields. No App Store Connect page was accessed or changed for this packet.
