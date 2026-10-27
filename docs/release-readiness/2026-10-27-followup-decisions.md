# Tempo owner decision packet

> Earlier owner responses: [owner answers and publication scope](2026-10-27-owner-answers.md). This checkpoint also records the later end-to-end owner request and supersedes that note for the exact listed actions below. Android is outside this release scope.

**Scope:** owner choices and approvals only. This is a local decision record, not legal advice or counsel approval. Main is now `e17f2c9`; PR #169 merged and OTA update `40469664872` for development/preview was reported successful. The latest owner request supersedes earlier holds for the exact listed backend deployment, development build, conditional legal publication, and post-disclosure purge deploy/dry run; the gates and exclusions below still apply.

## Current position

- The app-repo source baseline is now `main` at `e17f2c9014e2f90f8b6cbb34f608503750b252bb` (PR #169). It contains Expo `~57.0.31`, React Native `0.86.3`, RevenueCat purchase/restore code, the RevenueCat webhook implementation, and the unverified-account purge function.
- Last verified public Privacy Policy and Terms say **13+**. The 16+ direction is still a draft and does not settle the minimum-age choice. The kept local legal draft is unpublished and says age is not verified at signup. Conditional publication authorization is described below; the age/counsel prerequisites remain open.
- RevenueCat: the client purchase/restore code and server-only webhook are merged. Hosted readback confirms both RevenueCat migrations are applied; all 29 previously matched history versions still match, RLS is enabled, the view and all three RPCs are invoker, and owner-read/service-role-write grants are verified. The later `20261027090655` grant migration is local-only in a separate Premium lane and was not applied. The `revenuecat-webhook` remains undeployed and the three required RevenueCat server secrets are absent. The earlier pre-apply finding of two local-only migrations/no drift is historical. The latest owner request already authorizes the listed function deployment; client cutover and credential rotation are not authorized by it.
- Featurebase remains hidden. No account linking/SSO is approved. Public visitor requirements, the selected vendor plan, and moderation controls have not been verified.
- The 30-day unverified-email rule was already approved. Its disclosure is still unpublished; deployment plus one count-only dry run are authorized only after publication. Live deletion and scheduling remain unapproved. This packet does **not** ask the owner to approve 30 days again.
- **Historical parent verification before PR #169 merge:** 1,554 unit tests, 43 browser tests, and 62 pgTAP assertions in isolated fixtures passed. Root-checkout `npm ci` was recorded complete; this documentation lane did not freshly run it or rerun these checks. No hosted or device result follows from these totals.
- **Current owner authorization / gates:** the latest end-to-end request includes the listed backend deployment, one iOS development-profile cloud build, legal preparation/publication after the age and counsel prerequisites, and purge deployment plus one count-only dry run only after the disclosure is public. Do not request the same go again. Live deletion, a recurring schedule, and credential rotation are not authorized. The earlier read-only preflight's restrictions applied to that audit lane, not the owner.
- **iOS build:** one development build is authorized but has not started. The sanitized EAS check found a `test_` key family rather than the `appl_` family required for Apple Sandbox; existing signing remains active. This is a current blocker, not a reason to seek duplicate approval.
- **Legal:** live pages remain 13+ and lack the 30-day notice; 16+ remains a draft direction with age/counsel prerequisites unsettled. Publication is authorized only after those prerequisites; no publication occurred in this documentation lane.
- Audit on the current lockfile: 0 critical, 8 high entries, 0 moderate. Those entries come from two advisories with no compatible fix (node-forge, zod). Baseline before the SDK-57 patch updates was 16 entries. See [dependency triage](sdk57-npm-advisory-triage.md). No public launch or native compatibility conclusion follows from these local checks.


## Decisions and owner actions

### 1. Confirm the minimum age before legal-page changes

**Status / evidence.** The October 23 decision record says 16+, with counsel confirmation and publication pending (`tasks/goal-questions.md:216–229`). The October 26 notes defer age-related publication (`:804`); they do not establish a reversal of the minimum-age direction. Last verified public pages use 13+. The kept legal draft proposes 16+ and says signup does not collect date of birth or verify age.

**Recommended first option.** Keep 16+ as the draft direction, but treat it as unconfirmed until the owner confirms it and counsel reviews the wording for the markets Tempo serves. Do not add DOB collection or technical age verification as an implied consequence.

**What changes for users/data.** If adopted, the written eligibility minimum changes from 13 to 16. That changes who is allowed to use Tempo; it does not create a new data field. The app currently does not ask for DOB or verify age. Do not automatically delete existing accounts based on age; no such action is approved.

**Risk.** Publishing 16+ without resolving the owner’s uncertainty or reviewing the wording could make the public terms, app behavior, and App Store age answers inconsistent. An in-app statement would not technically block direct access to an external feedback portal.

**Default if unanswered.** Keep the live pages at 13+ and leave the 16+ draft unpublished. Do not change the signup flow or existing accounts.

- **Current gate.** Owner still needs to resolve “keep 16+” versus “retain 13+” and whether any adopted change applies to existing accounts; no grandfathering or account action is assumed. If 16+, counsel must review the final Terms eligibility and Privacy children’s text. The latest owner request already authorizes legal preparation/publication after these prerequisites; do not request the same publication go again. No publication is authorized before the prerequisites are complete.

### 2. Development build for the RevenueCat sandbox check — authorized, currently blocked

**Status / evidence.** `TEM-297` is In Review; its owner-side sandbox purchase/cancel/restore check is still pending. The latest owner request authorizes one EAS iOS development-profile build for that check. A sanitized EAS check found the development key family is `test_`, not `appl_`; signing remains active and no new build started.

**Authorized scope.** One EAS iOS **development-profile** build solely for an owner-run Apple Sandbox check, using a disposable Sandbox tester rather than a live purchase or production account. The authorization is already granted; the current key-family mismatch blocks submission.

**What changes for users/data.** No production account or entitlement should change. The test creates Sandbox purchase events in Apple/RevenueCat test systems and consumes EAS cloud build resources.

**Risk.** An incorrect EAS environment value or profile could make the test inconclusive or select the wrong entitlement behavior. The key value must remain in the owner-controlled EAS environment; do not paste it into chat, a ticket, or these files. The build is a cloud operation.

**Current gate.** Do not start the authorized build until the protected development environment passes the intended App Store-connected key-family check. No duplicate owner go is needed; `TEM-297` remains open pending the actual sandbox check.

**Approval status.** The latest end-to-end owner request already authorizes this listed development build and owner-run Sandbox check; do not request it again. This is not production submission or permission for a live purchase.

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

### 5. Keep the 30-day purge gated on disclosure; live run and schedule need separate approvals

**Status / evidence.** Owner approval of the 30-day rule is recorded. The code is merged; no live purge status was checked in this documentation lane. The default request is a dry run; `live: true` is required to delete. The issue’s accepted first-run read/recheck-to-delete race is not reopened here. The public pages still lack the disclosure.

**Recommended first option.** Keep deployment and the first count-only dry run held until the approved disclosure is public. The latest owner request already authorizes those exact stages after publication; do not ask for the same go again. Review counts before any live invocation. A live run and a recurring schedule each require a separate approval.

**What changes for users/data.** A live run can permanently delete an account only when it has an email, is unverified, has exactly one email identity, and that email identity is more than 30 days old. Verified, anonymous, no-email, missing-identity, and multi-identity accounts are excluded. The code caps a live invocation at 100 candidates. A successful deletion has no application rollback.

**Risk.** Account deletion is irreversible. A stale or unapproved disclosure would be a user-facing mismatch. A schedule would repeat deletion without a person reviewing each run.

**Current gate.** No deploy or dry-run request before the disclosure is public. The owner has already authorized those steps after that prerequisite. No live request or schedule is authorized. The approved 30-day threshold stands; do not re-ask it.

**Approval sequence.** (1) Complete the disclosure/legal prerequisites and publish under the existing owner authorization; (2) deploy the function and make one count-only dry-run request under the existing authorization; (3) after reviewing counts, obtain separate owner approval for a specific live run; (4) obtain separate owner approval before creating any schedule. Never treat stages 3–4 as approved by the deploy/dry-run authorization.

### 6. Complete App Store Connect items as owner-only launch work

**Status / evidence.** `TEM-322` is Backlog. Its latest recorded account checklist says the Paid Apps Agreement was “New” and DSA trader status, tax, and banking were incomplete (record last checked October 22; re-check the live account before acting). `TEM-273` says the custom EULA fields are intentionally blank for the free beta and that Apple’s custom EULA fields take agreement text, not a URL. `TEM-313` is Backlog.

**Recommended first option.** Keep App Store Connect answers as drafts until the age/legal review and current data inventory are settled. Before paid purchasing, the Account Holder completes the business agreement, DSA, tax, and banking steps; the owner then verifies the selected products and EULA path in App Store Connect.

**What changes for users/data.** These actions enable commercial availability and determine the store’s public privacy, age, and agreement disclosures. They do not change app data collection by themselves.

**Risk.** Guessing privacy categories, age answers, export answers, or agreement status would create a false store record. A custom EULA is not the same as linking to `terms.html`.

**Default if unanswered.** No App Store Connect edits, paid activation, or submission. Keep answers pending until supported by the reviewed policy and actual release build.

**Exact owner action.** Re-check and complete the owner-only business steps when the paid launch is authorized. Separately enter the final App Privacy/age answers based on counsel-reviewed wording and verified app behavior. For the custom EULA, follow the current `TEM-273` instructions and re-check the live fields; do not assume a URL is sufficient.

### 7. RevenueCat transfers without an `environment` field

**Decision resolved.** Owner approved current production-state reconciliation for both source and destination accounts. Do not ask again whether to guess a revoke from a missing event field.

**Local implementation.** The new reader requests RevenueCat API v2 subscriptions explicitly filtered to production. Transfers reconcile each distinct supported UUID on both sides; sandbox events make no lookup/write. Failed or ambiguous provider reads return retryably without guessed writes. The app still uses its RevenueCat SDK entitlements, not this table. See `mobile/supabase/README.md` for bounds and ordering limits.

**Remaining gates, not unanswered policy.** Protected provider configuration, completion/readback of the owner-authorized deployment, and a live transfer check. Local review fixes and parent automated verification are recorded in `tasks/todo.md`. Concurrent ordering now uses a database sequence and atomic snapshot revision comparison, not per-instance milliseconds. Grace expiry still needs live-provider verification before server entitlement cutover. No provider setting or live entitlement was changed by this decision record.

### 8. Lifetime or null-expiry purchases

**Status / evidence.** A handled event on `tempo_premium` with a null `expiration_at_ms` returns 400 and writes nothing. RevenueCat retries five times and then stops. Tempo's paywall lists annual, monthly and weekly plans only (`mobile/src/shared/constants/paywall.ts`).

**Recommended first option.** Confirm in the RevenueCat catalog that no lifetime or non-renewing product maps to `tempo_premium`. If confirmed, no code change.

**Default if unanswered.** 400 and no write (current code).

**Exact approval needed.** Owner confirms the catalog, or asks for a lifetime product to be handled before launch.

### 9. Customer-support refunds — current provider state approved

**Decision resolved.** Owner approved preserving Premium when RevenueCat still reports access and revoking only when a valid current production snapshot reports none. A refund is not by itself proof that access ended.

**Local implementation.** Support refunds and supported ordinary production lifecycle events use the same bounded production reader as transfers, including missing/misleading event expiry and expiry while another subscription still grants access. Provider failures do not become revocation writes. Database snapshot revisions prevent stale reads from overwriting newer recorded state; the original event timestamp stays metadata. SDK-based client access remains unchanged.

**Remaining gates.** Provider setup, completion/readback of the owner-authorized deployment, and live-refund checks, including real grace-period expiry behavior. Local review fixes and parent automated verification are recorded in `tasks/todo.md`. Do not re-present the already-approved refund rule as a question.

### 10. Production-only RevenueCat integration

**Status / evidence.** RevenueCat can send webhooks for production only. Owner approved that intended setting; no provider change was made. Ordinary lifecycle events still require a production environment. Transfer/support-refund reconciliation separately enforces production in the provider lookup.

**Recommended first option.** Configure the integration for production only, and keep the handler's environment check.

**Default if unanswered.** The handler's check is the only safeguard. Nothing is configured yet, so nothing is sent.

**Remaining action.** Provision and verify the approved production-only setting only under separate provider/deployment authorization.

### 11. Email-link session injection — hardening approved

**Decision resolved.** Owner delegated the safest choice. The local follow-up rejects raw session fields in either query or fragment before changing a session, removes implicit `setSession`, and stops logging callback URLs. PKCE exchanges, typed single-use token-hash verification, route restrictions and verified account ownership remain supported.

**Configuration evidence.** A sanitized, read-only hosted Auth inspection confirmed the six Tempo redirect routes and ConfirmationURL placeholders in the custom email templates. It did not send an email, open a link, prove its runtime payload or change settings.

**User impact / remaining check.** Old implicit-session links are intentionally refused. Request fresh PKCE links and open them on the same iPhone that initiated the flow. Verify confirmation, email change and password reset on device; do not treat automated SDK-fake tests or template inspection as that proof. No further policy choice is needed.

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
