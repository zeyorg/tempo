# Tempo owner decision packet

> Latest owner responses: [owner answers and publication scope](2026-10-27-owner-answers.md). Android is outside this release scope. Questions below are historical where superseded by that note.

**Scope:** owner choices and approvals only. This is a local draft, not legal advice, counsel approval, a deployment request, or authorization to spend EAS build resources. Local source changes and checks are being prepared on `claude/followup-ready-20261027`; main, the website, App Store Connect, vendor settings and hosted backends were not changed by this batch.

## Current position

- The app-repo source baseline checked for this packet is `main` at `de39ee289df63f933da855ae9c4a52863712fea8` (short SHA `de39ee2`). It contains Expo `~57.0.31`, React Native `0.86.3`, RevenueCat purchase/restore code, and the unverified-account purge function.
- Last verified public Privacy Policy and Terms say **13+**. The 16+ direction is recorded, with age-related publication deferred; it is not publication approval. The kept local legal draft is unpublished and says age is not verified at signup.
- RevenueCat: the client purchase/restore code is in source, and a server-only webhook (`revenuecat-webhook`), its migration, and regression tests are committed locally on `claude/followup-ready-20261027` (29 commits above `main` `de39ee2`). They are not deployed, not connected to RevenueCat, and not used by the app. Client cutover, the owner sandbox check, and release enablement remain gated.
- Featurebase remains hidden. No account linking/SSO is approved. Public visitor requirements, the selected vendor plan, and moderation controls have not been verified.
- The 30-day unverified-email rule was already approved. Its disclosure and every execution stage remain held; this packet does **not** ask the owner to approve 30 days again.
- **Verified at `7401596` (local, final run):** 1,507 unit tests passed, 0 failed (two consecutive runs at `a5de6c5`); lint, test typecheck and Deno `handler.ts` exit 0; 43 of 43 browser tests on port 8194; cached Expo Doctor 21/21. The pgTAP suite passed 33/33 in an isolated Postgres 15 container with fixture Auth roles (last run on the SQL that is still unchanged). This verifies SQL roles and RLS only, not a hosted Supabase or RevenueCat backend.
- Audit on the current lockfile: 0 critical, 8 high entries, 0 moderate. Those entries come from two advisories with no compatible fix (node-forge, zod). Baseline before the SDK-57 patch updates was 16 entries. See [dependency triage](sdk57-npm-advisory-triage.md). No public launch or native compatibility conclusion follows from these local checks.


## Decisions and owner actions

### 1. Confirm the minimum age before legal-page changes

**Status / evidence.** The October 23 decision record says 16+, with counsel confirmation and publication pending (`tasks/goal-questions.md:216–229`). The October 26 notes defer age-related publication (`:804`); they do not establish a reversal of the minimum-age direction. Last verified public pages use 13+. The kept legal draft proposes 16+ and says signup does not collect date of birth or verify age.

**Recommended first option.** Keep 16+ as the draft direction, but treat it as unconfirmed until the owner confirms it and counsel reviews the wording for the markets Tempo serves. Do not add DOB collection or technical age verification as an implied consequence.

**What changes for users/data.** If adopted, the written eligibility minimum changes from 13 to 16. That changes who is allowed to use Tempo; it does not create a new data field. The app currently does not ask for DOB or verify age. Do not automatically delete existing accounts based on age; no such action is approved.

**Risk.** Publishing 16+ without resolving the owner’s uncertainty or reviewing the wording could make the public terms, app behavior, and App Store age answers inconsistent. An in-app statement would not technically block direct access to an external feedback portal.

**Default if unanswered.** Keep the live pages at 13+ and leave the 16+ draft unpublished. Do not change the signup flow or existing accounts.

**Exact approval needed.** Owner confirms either “keep 16+” or “retain 13+” and whether the chosen rule applies immediately to existing accounts; no grandfathering or account action is assumed. If 16+, counsel reviews the final Terms eligibility and Privacy children’s text. Only then may the owner approve edits to the website source. Publishing requires a separate explicit go.

### 2. Authorize a development build for the RevenueCat sandbox check

**Status / evidence.** RevenueCat SDK and purchase/restore paths are in source (`mobile/package.json`, `mobile/src/modules/revenueCat.ts`). `TEM-297` is In Review; its owner-side sandbox purchase/cancel/restore check is still pending. The source reads `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`; the checked-in `mobile/eas.json` does not show a value, and EAS environment values were not inspected.

**Recommended first option.** If the parent’s current code review and local verification are green, authorize one EAS iOS **development-profile** build solely for an owner-run Apple Sandbox check. Use a disposable Sandbox tester, not a live purchase or production account.

**What changes for users/data.** No production account or entitlement should change. The test creates Sandbox purchase events in Apple/RevenueCat test systems and consumes EAS cloud build resources.

**Risk.** An incorrect EAS environment value or profile could make the test inconclusive or select the wrong entitlement behavior. The key value must remain in the owner-controlled EAS environment; do not paste it into chat, a ticket, or these files. The build is a cloud operation.

**Default if unanswered.** No cloud build and no sandbox test. `TEM-297` stays open.

**Exact approval needed.** “I authorize one EAS iOS build using the `development` profile and an owner-run Sandbox purchase, cancellation, and restore check; this is not production submission or permission for a live purchase.”

### 3. Keep Featurebase hidden; decide a bounded pilot only after access checks

**Status / evidence.** `TEM-321` is In Progress and the portal remains hidden. Its Linear draft recommends no Tempo identity sync or SSO. The actual portal URL and unauthenticated visitor flow were not available for verification; guest behavior and plan-level moderation support remain unknown.

**Recommended first option.** Keep the feature hidden now. If the owner later approves a pilot, start with a public ideas portal and guest voting only, provided the read-only visitor check confirms exactly what a visitor can see/do. Keep new idea submissions and comments off until the selected plan’s moderation capability is verified in the vendor account and the moderation queue is configured. If that cannot be verified, leave submissions off. A private portal would need a separate identity/auth design; do not solve it with client-side SSO.

For iOS isolation, create a fresh WebView for each visit using a non-persistent WebKit data store (or a library-supported equivalent verified against the shipped version). Do not share cookies with Safari or Tempo authentication; do not inject Tempo IDs, email, or tokens. Destroy the view and clear its site data on close and at sign-out/account switch. Treat any vendor sign-in as a separate vendor identity, not a Tempo account. Verify this behavior on-device before enabling the route.

**What changes for users/data.** A user who opens an enabled portal may send ideas or votes to Featurebase; the vendor may also receive ordinary technical/browser/network metadata. Public ideas can be visible to other portal visitors. “Guest” does not mean data-free or anonymous. A portal URL may be reachable outside the app, so an app age screen cannot enforce age limits on direct visits.

**Risk.** The vendor’s stated audience restriction may conflict with the final Tempo minimum age. Public content, vendor metadata, moderation availability, and account-boundary behavior are not verified. Do not assume the selected plan supports moderation or that a public URL permits guest posting.

**Default if unanswered.** Keep Featurebase hidden; no organization setup, plan purchase, portal action, user-content submission, SSO, or identity sync.

**Exact approval needed.** Before enabling anything, the owner must approve the audience/visibility and participation model. The proposed pilot is “public portal, guest voting only; submissions/comments off until moderation is confirmed and configured.” Submissions/comments each require a later explicit go after plan and queue verification.

### 4. Keep Anxiety/Fatigue labels; obtain owner-arranged counsel review

**Status / evidence.** `TEM-281` records the owner’s decision to keep the labels for now, with no rename, and to obtain counsel review before launch. The app stores/syncs these user-selected categories with rep data. No legal or App Store classification was determined in the audit.

**Recommended first option.** Keep the labels unchanged. Ask counsel whether the existing “we do not collect health or biometric data” statement remains accurate and how the categories should be represented in App Store privacy answers. Do not ask to rename them in this decision packet.

**What changes for users/data.** No collection, labels, or app behavior changes now. The review may change the public description or store answer later; it does not authorize a new health-data feature.

**Risk.** Calling the categories non-health data without review could understate the nature of user-selected information; classifying them as health data without a basis could also misstate the flow.

**Default if unanswered.** Leave the labels and implementation as-is; do not publish new wording or submit guessed App Store answers.

**Exact owner action.** The owner arranges counsel review and records the conclusion in `TEM-281`. If counsel recommends a wording or product change, decide that separately; this packet does not pre-approve one.

### 5. Keep the 30-day purge held; require separate approvals for each stage

**Status / evidence.** Owner approval of the 30-day rule is recorded in the October 26 notes. The code is merged but, per the current task record, undeployed and unscheduled. The default request is a dry run; `live: true` is required to delete. The issue’s accepted first-run read/recheck-to-delete race is not reopened here.

**Recommended first option.** Do not deploy yet. First settle and publish the approved disclosure. Then request one explicit approval covering deployment plus a first dry run. Review the counts before any live invocation. Get a different explicit approval for a live run, and another for any recurring schedule.

**What changes for users/data.** A live run can permanently delete an account only when it has an email, is unverified, has exactly one email identity, and that email identity is more than 30 days old. Verified, anonymous, no-email, missing-identity, and multi-identity accounts are excluded. The code caps a live invocation at 100 candidates. A successful deletion has no application rollback.

**Risk.** Account deletion is irreversible. A stale or unapproved disclosure would be a user-facing mismatch. A schedule would repeat deletion without a person reviewing each run.

**Default if unanswered.** No deploy, no dry run, no live request, no schedule. The approved 30-day threshold stands; do not re-ask it.

**Exact approval sequence.** (1) Counsel/disclosure review and publication; (2) explicit owner go for function deployment plus one dry run; (3) after reviewing its counts, separate owner go for a specific live run; (4) separate owner go before creating a schedule. Never combine steps 2–4 into one blanket approval.

### 6. Complete App Store Connect items as owner-only launch work

**Status / evidence.** `TEM-322` is Backlog. Its latest recorded account checklist says the Paid Apps Agreement was “New” and DSA trader status, tax, and banking were incomplete (record last checked October 22; re-check the live account before acting). `TEM-273` says the custom EULA fields are intentionally blank for the free beta and that Apple’s custom EULA fields take agreement text, not a URL. `TEM-313` is Backlog.

**Recommended first option.** Keep App Store Connect answers as drafts until the age/legal review and current data inventory are settled. Before paid purchasing, the Account Holder completes the business agreement, DSA, tax, and banking steps; the owner then verifies the selected products and EULA path in App Store Connect.

**What changes for users/data.** These actions enable commercial availability and determine the store’s public privacy, age, and agreement disclosures. They do not change app data collection by themselves.

**Risk.** Guessing privacy categories, age answers, export answers, or agreement status would create a false store record. A custom EULA is not the same as linking to `terms.html`.

**Default if unanswered.** No App Store Connect edits, paid activation, or submission. Keep answers pending until supported by the reviewed policy and actual release build.

**Exact owner action.** Re-check and complete the owner-only business steps when the paid launch is authorized. Separately enter the final App Privacy/age answers based on counsel-reviewed wording and verified app behavior. For the custom EULA, follow the current `TEM-273` instructions and re-check the live fields; do not assume a URL is sufficient.

### 7. RevenueCat transfers without an `environment` field

**Status / evidence.** RevenueCat's Transfer fields table lists `environment` as "Sometimes". The webhook rejects a TRANSFER without it (400, no write), so the source account keeps `tempo_premium` until its recorded expiry. Sample payloads differ on whether the field is always present (`mobile/supabase/README.md`).

**Recommended first option.** Keep fail-closed. Confirm the field's presence in a real sandbox transfer before changing anything.

**What changes for users/data.** Revoking when the field is missing could remove production access because of a sandbox transfer. Keeping fail-closed can leave a real transfer's source with access until expiry.

**Default if unanswered.** Fail-closed (current code).

**Exact approval needed.** Either "keep fail-closed" or "revoke when `environment` is absent". Both depend on the sandbox check.

### 8. Lifetime or null-expiry purchases

**Status / evidence.** A handled event on `tempo_premium` with a null `expiration_at_ms` returns 400 and writes nothing. RevenueCat retries five times and then stops. Tempo's paywall lists annual, monthly and weekly plans only (`mobile/src/shared/constants/paywall.ts`).

**Recommended first option.** Confirm in the RevenueCat catalog that no lifetime or non-renewing product maps to `tempo_premium`. If confirmed, no code change.

**Default if unanswered.** 400 and no write (current code).

**Exact approval needed.** Owner confirms the catalog, or asks for a lifetime product to be handled before launch.

### 9. Customer-support refunds revoke at once

**Status / evidence.** A `CANCELLATION` with `cancel_reason` `CUSTOMER_SUPPORT` ends access immediately. RevenueCat says a refund can leave the subscription active and recommends a `GET /subscribers` status check. No code reads the table to grant access today; the app uses the RevenueCat SDK.

**Recommended first option.** Keep immediate revocation. Add the status check before any code grants access from this table.

**Default if unanswered.** Immediate revocation (current code).

**Exact approval needed.** Accept immediate revocation for now, or require the status check before launch.

### 10. Production-only RevenueCat integration

**Status / evidence.** RevenueCat can send webhooks for production only. The handler still rejects a missing `environment` (400) as a second safeguard.

**Recommended first option.** Configure the integration for production only, and keep the handler's environment check.

**Default if unanswered.** The handler's check is the only safeguard. Nothing is configured yet, so nothing is sent.

**Exact approval needed.** Owner confirms the production-only setup before any RevenueCat webhook is connected.

### 11. Implicit session tokens on two other auth routes

**Status / evidence.** `tempo://auth/callback` and `tempo://reset-password` still accept URL-fragment session tokens. This predates this batch, and an existing test pins it. The OAuth route was restricted to PKCE codes only.

**Recommended first option.** Restrict fragment-token acceptance on these routes too, after confirming that the Supabase email templates use PKCE or `token_hash`.

**What changes for users/data.** A link with session tokens in its fragment could otherwise set a session on the device.

**Default if unanswered.** Unchanged. Not tested on device.

**Exact approval needed.** Owner approves the change, which needs a device run of the email confirmation and password reset flows.

### 12. Android OAuth device behavior — excluded from this release

Owner clarified that Tempo is not being built for Android for this release. The checks below are future-platform notes, not current release requirements.

**Status / evidence.** The double-exchange guard is unit-tested only. Device review raised three open points: the browser result and the deep-link listener may both deliver the callback; a successful Android sign-in may show "Email confirmed"; and a denial may show two error alerts.

**Recommended first option.** Do not ship Android sign-in until a device run confirms one exchange and the right copy.

**Exact approval needed.** Owner chooses the copy for a successful OAuth sign-in, or accepts the current copy after the device run.

### 13. Rate Tempo row and the live App Store listing

**Status / evidence.** The iOS row passes the write-review URL for ID `6789775308` to Linking.openURL. The ID matches repository submit profiles and recorded account metadata. The earlier public fetch did not establish Apple's listing status: a third-party extractor error is not an Apple 404 or an empty Apple lookup result. A successfully opened URL alone does not prove the review page is available.

**Recommended first option.** Confirm the ID in App Store Connect and check the write-review page on a release build before release.

**Default if unanswered.** The row ships as coded.

**Exact approval needed.** Owner confirms the App Store ID, or hides the row until the listing is live.

## Engineering follow-ups (no owner decision needed)

- `recommendation.ts` still reads `new Date()` in its mode check. The sharedLogic tests pin `Date.now`, and the asserted fields do not depend on the mode check.
- `getRecommendedSession`'s non-recovery return has no `kind` field. Confirm whether that is intended.
- The runner now restores the host time zone after each test (`7de2d0e`). This fixed the clock-dependent sharedLogic failures, which came from a New York zone leak.

## Decisions/holds not reopened by this packet

- The 30-day retention rule is approved; only its disclosure and staged execution gates remain.
- Featurebase stays hidden; no identity sync or SSO.
- Beta access/unlock policy remains deferred to the near-release decision. No build-profile or entitlement change is requested here.
- The Day 5 in-app banner remains parked; the downgrade paywall was rejected. Do not revive either as part of this packet.
- The existing Live Activity scheduler secret stays as-is; no rotation or Vault move is requested.
- The owner confirmed the 252 no-email anonymous accounts were test installs; no cleanup is requested.
- TEM-153: current trial/purchase/beta/loading copy was audited and left intact instead of replacing more accurate disclosure with older generic plan labels. TEM-199: numeric ID `6789775308` matches both submit profiles and recorded account metadata, is wired locally, and is covered by URL/error tests. Public listing status was not established; real review-page/device acceptance remains pending. No issue status was changed.
- The device script at `C:/Users/ZEY/Desktop/Tempo-device-test-script.md` already exists. Reference it; do not rewrite it.
- TEM-318 and TEM-323 are Done; no changes are proposed.
