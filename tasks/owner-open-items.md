# Tempo: open items on your side

> **Historical snapshot, not the current checklist.** Entries below conflict with later work. Use `C:/Users/ZEY/Desktop/Vault/Areas/Tempo/Projects/Active.md` → “iOS release — open items” for the current tracker. Legal detail remains with the active legal review. Added 2026-10-28.

Last updated: 2026-10-27, after PR #169 merged to `main` (`e17f2c9`) and a read-only Auth and App Store re-check.

- Merged to `main`: PR #168 (`de39ee2`), PR #169 (`e17f2c9`), and PR #170 (`d1bd0fa`, dormant server Premium grants plus corrected release docs). Development and preview OTA from #169 succeeded (run 40469664872). PR #170's OTA run 40508096333 completed successfully for both development and preview at exact merge commit `d1bd0fa645aa04b7324a74b5d562c2fb206dcd65`. Cache-service and action-runtime warnings were non-fatal. OTA only; no native build.
- Checks at merge: 1,554 unit tests, 43 browser tests, 62 database assertions in an isolated fixture, lint, typecheck, and the Deno function check. No device or live provider check has been run.
- Both reviewed RevenueCat migrations (`20261027012115`, `20261027071829`) are now applied to the hosted database. Parent re-read migration history, catalog definitions and permissions: all 29 reviewed migration versions match. RevenueCat webhook and purge function remain undeployed; no account data was read or deleted. The new beta-grant migration is local only and not included in those two deployed versions.
- This file is an untracked note in `tasks/`, so it is not published or committed.
- Evidence: `docs/release-readiness/2026-10-27-owner-runbook.md`, `2026-10-27-followup-decisions.md`, `2026-10-27-tracker-reconciliation.md`, and `mobile/supabase/README.md`.

## 1. Authorized execution and prerequisites

The owner authorized the listed agent-executable follow-up end to end. Do not ask for the same deployment/build approval again; resolve the named prerequisites first. Live deletion, recurring purge scheduling and credential rotation remain separately gated.

- [x] Applied `20261027012115_revenuecat_entitlements.sql`, then `20261027071829_revenuecat_snapshot_order.sql` to `spzhyejksfcwwzhxldjr`; parent verified live history/catalog/grants.
- [ ] Deploy `revenuecat-webhook` after securely provisioning its three missing RevenueCat configuration values. Deployment is approved; missing configuration blocks it.
- [x] EAS development `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` set to the App Store-connected `appl_` key (2026-10-27, verified prefix only). iOS development build not started: the storage fix is uncommitted, so a build would not include it. Owner decision needed on committing it.
- [ ] Publish the approved retention disclosure before purge deployment and the approved count-only dry run. Age/counsel prerequisites block publication; live deletion and scheduling are not authorized.
- [ ] Publish the reconciled privacy and terms pages after final age and counsel review. Publication is authorized subject to those prerequisites. Source: `C:/Users/ZEY/Desktop/tempo (1)`.

Dormant beta-grant infrastructure and the release-doc repairs are merged in PR #170 (`d1bd0fa`). The app's Premium authority is unchanged: no beta grants assigned, `AppRoot` still uses the RevenueCat SDK, and migration `20261027090655` is not applied to the hosted project. Details: `tasks/agent-finish-plan.md`.
- [x] Applied migration `20261027090655_server_premium_beta_grants.sql` to the hosted project (2026-10-27; `migration list` shows local and remote match). Grant row count not verified: the MCP SQL tool returned a permission error.

## 2. Setup you do outside the repo

- [ ] Set server secrets by name only. Values go in the protected store, never in chat, files, or the repo: `REVENUECAT_WEBHOOK_AUTHORIZATION`, `REVENUECAT_SECRET_API_KEY` (a RevenueCat v2 secret with `customer_information:subscriptions:read`), and `REVENUECAT_PROJECT_ID`. The function also needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] In the RevenueCat dashboard, point the webhook at the function, send the same Authorization value, and enable production events only.
- [ ] In the RevenueCat dashboard, confirm no lifetime or non-renewing product maps to `tempo_premium`. You said there are none, but the dashboard check isn't done.
- [ ] Before a dev build, confirm the EAS development environment has `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` set to the App Store-connected public key, not a Test Store key.
- [x] Anonymous sign-in in production Auth is off. Rechecked read-only and recorded in TEM-286 comment `0d966355-3784-41a3-b6f2-88d71659f82b`; the posted comment was read back.
- [ ] Security: a Supabase access token is passed as a command-line argument to a running MCP server process, which is visible in process lists. I didn't read or record its value. Consider rotating it. Rotation is your call.

## 3. Device and store checks (you run these)

- [ ] On your iPhone, run `C:/Users/ZEY/Desktop/Tempo-device-test-script.md`. Its results are blank, and nothing is marked passed.
- [ ] Email links, on the same iPhone: request fresh confirmation, email-change, and password-reset links. Open each one. Check that expired and reused links are refused. Links from before this change are refused by design.
- [ ] Sign in with Apple and with Google on the iPhone. Each should exchange once.
- [ ] Sandbox purchase, cancel, and restore with a disposable Apple sandbox tester (TEM-297). This needs the dev build first.
- [ ] Send one RevenueCat sandbox event to the deployed function and record the result (TEM-305).
- [ ] Open the App Store page for app ID `6789775308` from the iPhone (the Rate Tempo row). The public Apple lookup still returned no result for the US or Philippines on 2026-10-27. That may just mean the app isn't live yet.
- [ ] App Store Connect: confirm the listing and app ID (TEM-199). Check Apple agreements, tax, and banking (TEM-322).
- [ ] App Privacy, age rating, and export answers (TEM-313). Leave these blank until counsel and the age decision are done.

## 4. Decisions you still need to make

- [ ] **Public age direction.** Public pages say 13+. The unpublished draft says 16+. Age publication was deferred. Pick the final wording with counsel.
- [ ] **Anxiety and Fatigue labels.** Recorded as "labels stay; counsel reviews before launch." Counsel still has to confirm.
- [ ] **EULA.** Paste a custom license text into App Store Connect, or use Apple's standard license (TEM-273).
- [ ] **Beta tester access activation.** Account-bound grant infrastructure is implemented locally. Before issuing grants, specify the eligible permanent Supabase account cohort, duration (end date or explicitly permanent), revocation rule, and how local-only testers should link accounts. No grants are assigned automatically.
- [ ] **Premium client cutover.** Server-backed implementation direction is approved; do not ask again whether to pursue it. The client remains on RevenueCat SDK authority until provider configuration/grace behavior, existing-subscriber reconciliation, beta grant policy and migration readiness are verified. The new reader is deliberately not wired into `AppRoot` yet.
- [ ] **Paywall copy.** Keep the current eligibility-aware trial, purchase, and beta wording, or go back to TEM-153's older plan-specific labels. You haven't confirmed this yet.
- [ ] **Rate Tempo row.** Keep it once the App Store page works, or hide it until the listing is live.
- [ ] **TEM-255.** Close it as a duplicate of TEM-305? TEM-305 says to decide after the merge.
- [ ] **PR #169 description.** I added a completion note after merging without asking. Keep it, or restore the original text.

## 5. Decided (reference, don't re-ask)

- Transfers: check current RevenueCat production state. Never revoke from a guess.
- Refunds: keep Premium while RevenueCat reports access. Revoke only when production state shows none.
- Email links: raw session-token links are refused. PKCE and one-time token links still work. Old implicit links must be requested again.
- RevenueCat webhook: production events only, approved. Not configured yet.
- Subscriptions only. No lifetime products are assumed.
- Android is not part of this release.
- The 30-day unverified-account rule is approved. Its disclosure is not published yet.
- Trial access stays. No downgrade paywall. The Day-5 banner stays parked.
- Featurebase stays hidden, with no identity sync or SSO.
- The Live Activity scheduler secret is unchanged.
- The 252 no-email anonymous accounts are test installs. No cleanup was requested.
- Done today: remote branch `claude/followup-ready-20261027` deleted; TEM-305 and TEM-286 moved to In Review; TEM-153 and TEM-199 left in Backlog; six lane worktrees removed; root `npm ci` run and verified.

## 6. Blocked on outside systems

- RevenueCat grace-period responses: until a live check confirms them, access without a future expiry returns a retryable error and writes nothing.
- Two dependency advisories (node-forge and zod) have no compatible fix yet.
- Native dependency patches need a new build (section 1).
- The reviewed entitlement/snapshot schema is deployed and parent-verified. RevenueCat webhook and the new beta-grant migration remain undeployed.

## 7. Housekeeping

- Removed the last lane folder, `.worktrees/claude/auth-code-links-20261027`, on 2026-10-27 after a Hermes restart. Its changes are on `main`.
- The integration worktree `followup-ready-20261027` is kept. Its branch is merged and deleted on GitHub. Remove it whenever you like.
- Removed on 2026-10-27: worktrees `codex/release-docs-20261027` (uncommitted edits saved to scratch backup `publication/worktree-backups/release-docs-20261027-uncommitted.patch`; the branch is kept), `codex/TEM-305-server-grant-prep-20261027`, and `claude/followup-ready-20261027`.
- Worktree `codex/TEM-274-reps-calendar` is not from this follow-up. I did not touch it.

## 8. Browser and CLI check, 2026-10-27 (read-only, latest)

- Grant tables: `public.beta_entitlement_grants` has 0 rows; `current_user_entitlements` returns 0 active rows. No grants assigned. (An earlier check used the wrong table name, `tempo_premium`, and failed; that was my error.)
- RevenueCat "Could not check" cause: the App Store Connect API key section (P8 upload) is empty on the Tempo iOS app. The in-app purchase key shows valid. Owner action: upload the App Store Connect API key (Key ID and Issuer ID) in RevenueCat, or leave it unset and accept "Could not check".
- App Store Connect agreements: Free Apps Agreement is Active. Paid Apps Agreement is "New" (not signed). Legal entity is an individual in the Philippines. Owner action: sign the Paid Apps Agreement and complete tax and banking (TEM-322).
- App Store Connect EU trader status: needs completing (Account Holder or Admin).
- Apple Server Notification URLs (production and sandbox): not set. RevenueCat's Apple notification URL: no notifications received.
