# Pre-Launch Legal & Vendor Checklist

## App Store Connect update — 2026-11-12

This dated read-back supersedes older store snapshots below, but does not close policy, agreement or device-test gates:

- [x] The owner-authorized 50-locale listing was uploaded and all seven owned metadata fields read back matching the local drafts. The Content Rights selection `USES_THIRD_PARTY_CONTENT` was saved at the owner's direction; the sound source/license is still unverified.
- [x] Annual, monthly and weekly subscription review screenshots were attached and their assets read back `COMPLETE`; all three plans report `READY_TO_SUBMIT`.
- [ ] Attach and verify the intended release candidate build; version 1.0 has no attached build. Capture/upload required public App Store screenshots; en-US has no screenshot sets.
- [ ] Verify that all three subscriptions are attached to the first version and complete purchase, cancellation, restore and trial checks in sandbox against the intended candidate.
- [ ] Resolve the EU trader-status flags and verify current agreements, tax and banking. Apple reported 27 `TRADER_STATUS_NOT_PROVIDED` and 175 `CANNOT_SELL` / `AVAILABLE_FOR_SALE_UNRELEASED_APP` territory statuses; these flags do not by themselves identify every cause.
- [ ] Reconcile the live privacy policy and App Privacy label with the actual release behavior, and verify the age-rating interface. Previous checks and local draft policy text do not prove the current published configuration is correct.

Detailed read-back: `docs/research/aso-us-2026-11/asc-open-items-2026-11-12.md`; subscription screenshots and Content Rights updates: `docs/release/tem-313-asc-answers.md`. The 16-minute research schedule was stopped at the owner's request. None of these checks authorizes app submission.

## Current store and policy follow-up

- [ ] N035: The observed Apple label omits Purchase History. For RevenueCat, its disclosure guide calls for Purchase History with Analytics and App Functionality and linked-to-identity where account IDs identify users. Verify the release and tracking classification, then update the label only with authorization. https://www.revenuecat.com/docs/platform-resources/apple-platform-resources/apple-app-privacy.

- [x] Bounded independent source review returned no new substantiated contradiction on frozen Privacy `bd886d172f93c218213d0c54cd50ae492e1728144e416a5c462b1ff7ecb2d833` and Terms `cf9786af74b876b6f53627df5caa5bb9a295284f9a6be9b4500cd14f2260f13f`. The two later Resend configuration edits were checked separately against the SMTP dashboard; they were not part of the independent review. This is not legal approval.

- [x] Tempo Supabase Auth SMTP settings showed custom SMTP enabled and host `smtp.resend.com`. The local drafts identify Resend as configured. Actual delivery, message contents and governing agreement remain to be verified.

- [x] Read-only App Store Connect check: Apple Standard License Agreement is selected. Weekly, monthly and annual products are in Prepare for Submission. Weekly and annual product availability showed all countries/regions selected; the app's own availability and trial remain unverified.
- [x] Reconciled local Privacy and Terms with preview/beta configurations that can provide free Premium. The production release remains intended to be paid. No build settings changed.
- [ ] Validate App Privacy labels against the actual release, including purchase history and feedback. The current label lists Other User Content, User ID, Name, Device ID and Email Address.
- [ ] Use a candidate build containing the local warning and recovery-copy changes for the iPhone sandbox steps below. The most recent inspected production build predates these changes.
- [ ] Resolve RevenueCat account-data erasure, applicable provider agreements and retention, sensitive-data treatment and remaining legal markers. The provider terms do not establish individual deletion deadlines.
- [ ] App Store Connect showed an EU trader-status warning, no build attached to version 1.0, empty description and support URL, and automatic release selected. The account holder must handle declarations; any setting changes or submission require approval.
- [ ] After resolving publication blockers, independently review the final policy versions, set an effective date with approval, publish only with authorization, and verify the actual hosted pages. The waitlist removal is an owner-directed drafting assumption, not an observed live fact.

## N034 local cleanup update

Owned, recognized recovery copies are cleared by the local deletion path after recorded server confirmation; unknown or differently owned copies are preserved. Retry is covered when confirmation has been saved. A failure to save confirmation can leave the copy. Tests passed locally; verify the matching release build and iPhone separately. N034 remains open for device behavior and residual copies.

## Independent follow-up

- [ ] N034: Resolve the separate on-device recovery copy that the current working source does not explicitly remove during account deletion. The Privacy draft discloses it; the actual shipped build and device behavior are unverified. Do not wipe device data to test it.
- [x] Local `npm test`: 1,576 passed, 0 failed; `npm run lint` and `npm run typecheck:tests` passed. These do not verify sandbox purchases or iPhone behavior.
- [ ] Run the iPhone sandbox checklist below using only a disposable account and a matching build. The latest Privacy edits have not had independent review.

## iPhone sandbox privacy and subscription checks — not run

Prerequisites: a candidate iOS build that includes the local deletion warning, its build ID and source revision recorded, a disposable Tempo account, an Apple Sandbox tester with an eligible introductory offer, configured App Store products, and a network connection. The owner handles Apple sign-in and sandbox credentials; never record them. Do not sign out of the owner's main iCloud account or reset existing app data. A build lacking the current local changes cannot verify them. Stop if a live purchase sheet rather than a sandbox sheet appears.

1.1 **iPhone, owner:** Sign in to the disposable Tempo account, open **You**, then its Settings gear. Expected: the Settings screen shows an **Account** section and **Delete account**. Result: [ ] Pass [ ] Fail [ ] Blocked. Notes: ____

1.2 **iPhone, owner:** Open the Premium offer and select the available plan. Expected: the Apple sandbox purchase sheet shows the actual offer and renewal terms; if the tester is ineligible for a trial, do not mark the trial as verified. Result: [ ] Pass [ ] Fail [ ] Blocked. Notes: ____

1.3 **iPhone, owner:** Complete the sandbox purchase. Expected: the app grants Premium after the purchase. Record only build ID and whether the offer appeared, not Apple credentials or payment details. Result: [ ] Pass [ ] Fail [ ] Blocked. Notes: ____

1.4 **iPhone, owner:** In Settings tap **Restore purchases**. Expected: restoration reports its result and Premium remains available for the same account. Result: [ ] Pass [ ] Fail [ ] Blocked. Notes: ____

1.5 **iPhone, owner:** In the disposable account, tap **Delete account**. Expected: the first confirmation says Apple subscription billing continues until cancelled and offers **Cancel**, **Manage subscription**, and **Continue**. Result: [ ] Pass [ ] Fail [ ] Blocked. Notes: ____

1.6 **iPhone, owner:** Tap **Cancel**. Expected: the dialog closes and the disposable account remains signed in. Result: [ ] Pass [ ] Fail [ ] Blocked. Notes: ____

1.7 **iPhone, owner:** Open **Delete account** again, then tap **Manage subscription**. Expected: Apple's subscription management opens, or the app displays the fallback instructions. Return to Tempo without changing any real subscription. Result: [ ] Pass [ ] Fail [ ] Blocked. Notes: ____

1.8 **iPhone, owner:** Open **Delete account**, tap **Continue**, then **Cancel** on the second confirmation. Expected: the second dialog says **Are you sure?** and the account remains signed in. Result: [ ] Pass [ ] Fail [ ] Blocked. Notes: ____

2.1 **Destructive, disposable Tempo account only:** Confirm the displayed account is disposable and its synced data can be deleted. Tap **Delete account**, **Continue**, then **Delete account** in the second dialog; complete any Apple confirmation yourself. Expected: the disposable account is deleted or the app reports a failure; record what appears. This does not cancel Apple billing or erase RevenueCat records. Result: [ ] Pass [ ] Fail [ ] Blocked. Notes: ____

2.2 **iPhone, owner:** After successful deletion, attempt restoration only with the disposable test setup and record the visible result. Expected: record whether Premium can be restored; the outcome is not assumed, because RevenueCat keeps purchases with the original app user ID. Do not transfer a real purchase. Result: [ ] Observed [ ] Blocked. Notes: ____

Stop on a failed prerequisite or step and record the step number, build ID and visible result. These steps are not yet run; they do not verify provider backups, tactile haptics or production purchases. Apple sandbox: https://developer.apple.com/help/app-store-connect/test-in-app-purchases/overview-of-testing-in-sandbox/.

## Current provider evidence map

- [x] Mapped code-backed Supabase, RevenueCat and Expo paths, conditional Resend, website providers, and disabled/historical services in `policy-review-open-items.md`. Consulted their published terms where available.
- [ ] Confirm the applicable agreements, production services, locations and safeguards for Tempo's actual transfers. Published terms alone do not close this assessment.
- [ ] Verify Expo update data in the shipping build and resolve the conditions for any qualifying health-related entries. No mandatory opt-in has been established.

## Draft privacy request procedure — not yet tested

1. Receive the request at `support@focustempo.app`, confirm the scope and verify the requester without asking for their password or Apple credentials. Record the request date and applicable deadline securely.
2. For a RevenueCat erasure request, identify the matching App User ID and aliases before deleting any account information needed for identification. If the Tempo account is already gone and the ID cannot be established safely, do not guess: request appropriate proof or consult RevenueCat support.
3. Where deletion is appropriate, use RevenueCat's customer profile Manage action to request deletion; record the result and follow up on asynchronous processing as applicable. Do not claim Apple records or subscriptions are deleted. Refer the user to Apple's subscription management page.
4. Explain that use of the app or an active subscription can recreate a RevenueCat customer and that this may affect restoration and reporting. RevenueCat's documentation recommends logging out of its SDK; Tempo's source has a logout path, but post-deletion behavior and aliases need a sandbox test before relying on it.
5. Check the Tempo account deletion result and any applicable exceptions or provider copies. Respond within applicable deadlines and keep only the minimum record needed to demonstrate handling. No live customer record was accessed or deleted while drafting this procedure.

Evidence: https://www.revenuecat.com/docs/dashboard-and-metrics/customer-profile and https://www.revenuecat.com/blog/engineering/app-store-account-deletion.

### Provider questions prepared — not sent

- **Supabase:** For Tempo's Free project, which provider-managed copies exist besides the dashboard's scheduled backups, and what retention or deletion criteria apply to an individual user's deleted Auth record, database rows, API/Auth logs and copies? Which DPA and transfer terms govern this account, including Singapore hosting and support/log processing elsewhere?
- **RevenueCat:** If a Tempo account is deleted, how can we verify and erase the associated identified customer and anonymous aliases, including when an active Apple subscription remains? What happens after SDK logout or restore, how is asynchronous completion confirmed, and what backup or archival retention applies? Which DPA version governs this account?
- **Resend:** Which account and plan is the configured SMTP sender using, which DPA applies, and do published 30-day email/log and seven-day backup periods apply to those messages? How can one message be removed before its retention period ends?
- **Expo:** Which contractual processor and transfer terms cover EAS Update request data and installation identifiers, and what retention and end-user deletion process applies to that data?

These are drafts only. No provider message, account access request, customer deletion or agreement acceptance was performed. Get approval before sending. Never include a password, secret, or real user data in a support request.

## Confirmed Supabase Free plan

- [x] Dashboard showed Free Plan and said the plan does not include scheduled project backups. CLI reported PITR disabled and no listed physical backups; manual and device backups remain unknown.
- [x] Supabase documentation lists one day of API/database log access on Free. This is not proof of deletion across all logs or providers; recheck after a plan or configuration change.
- [ ] Validate the draft request process and RevenueCat identity/restore behavior with a sandbox account. Resolve remaining retention and transfers before publication.

## Health and transfer clarification

- [ ] Assess whether any actual processing qualifies as special-category data and which condition applies if it does. A separate opt-in is an option, not a confirmed requirement or an approved app change.
- [ ] Map actual providers, processing locations and relevant agreements; assess transfers and safeguards where applicable. Provider-published clauses alone do not establish complete coverage.
- [ ] Resolve retention and RevenueCat deletion procedures before removing review markers. Keep the effective date unset until publication.

## Current provider follow-up — 2026-10-28

- [x] Owner confirms `support@focustempo.app` can receive and respond to requests; response handling was not independently tested.
- [x] Supabase CLI identifies the active Tempo project's database region as Singapore; the draft discloses it.
- [ ] Establish actual retention for account data, backups, logs and RevenueCat customer records, and document an operable deletion process. The backup-list response is not a retention policy.
- [ ] Complete the provider transfer/contract assessment and decide and implement a lawful health-data approach where applicable. A privacy-policy statement alone does not create consent.
- [ ] Test account-deletion alerts and the subscription link on an iPhone. RevenueCat currently keeps purchases with the original App User ID; test restoration after account deletion before describing the outcome.
- [ ] Verify RevenueCat's missing App Store Connect API-key configuration is acceptable for the intended integration; test a real sandbox purchase and trial. Do not infer a failed purchase solely from the configuration flag.
- No provider settings or user records were changed. Earlier hashes and reviews below are historical.

This is a local review checklist, not legal approval or a publication. Historical vendor-planning sections below are retained; the current verified follow-up takes precedence where they conflict. The current task expressly prohibits publication. An accurate public Privacy Policy URL remains an external-TestFlight preparation item (see Hosting & App Store Connect).

## Current status — trial and owner decisions

- [x] Owner accepted the liability and Philippine-law approach, worldwide availability, the Standard EULA, the existing trial, and no complimentary beta Premium in the public release. Do not ask again.
- [ ] Confirm the actual Apple introductory offer, release build, subscriptions, EULA, age rating, trader declaration and required contact details. Source configuration is not proof of live store settings.
- [ ] Resolve privacy bases, health-related data, retention, transfers and applicable operational duties; correct the account-deletion subscription warning in the app through separately scoped work. These drafts and public pages are not ready to publish.
- Current Privacy `d4170159074ca4bda2ba26169bc4da46e93a4cc37cc01c0e387d14771ed8203a`; Terms `68bcda411ac7659bbc191520e1f5b819f01deecff75d5375cc76a4dc8a714bfd`. Review of the prior Privacy preceded the trial clarification; older review hashes are historical.

## Owner decisions — 2026-10-28 second pass (historical)

- [x] All App Store countries and regions: owner choice recorded. The App Store Connect setting is not verified.
- [x] Apple's Standard EULA: owner choice recorded. Terms §11 rewritten. The App Store Connect License Agreement selection and the App Description Terms link are still to do (N030).
- [x] Support address: `support@focustempo.app` confirmed by owner and used in both drafts.
- [x] Policy text no longer offers free Premium or a free-year offer. The website still does (N031). The preview and beta unlock decision is open (N029).
- [ ] N025 Standard EULA $50 limit vs Terms §9 payment cap: owner decision needed; the earlier free-user explanation is corrected.
- [ ] N026 governing law of the App license, N027 DSA trader status, N028 free trial, N029 preview and beta free Premium: owner decisions.
- [ ] N031 website copy and served legal pages: needs explicit authorization because the website source is in a separate checkout.
- [ ] RevenueCat webhook deployment and secrets (TEM-305), RevenueCat DPA acceptance, and owner sandbox purchase test: unchanged gates.

## Current verified follow-up (2026-10-28) — unpublished

- The owner reports counsel is unavailable. Continue the strongest careful, source-backed local draft; this does not establish legal approval, compliance or publication readiness.
- Website source is the separate `C:/Users/ZEY/Desktop/tempo (1)` checkout, repository `zeydev/tempo-web`. The app opens `https://focustempo.app/privacy.html` and `https://focustempo.app/terms.html`; editing these Markdown copies does not publish those pages.
- Fresh read-only fetches on October 28 still show the older July-dated Privacy/Terms pages, the 13+ Terms, and no 30-day retention notice; the homepage still promotes Premium “free for a year.” These served pages do not match the current root `main` drafts or the older dirty TEM-276 worktree copies. Do not treat either local copy as a publication.
- The owner states the intended App Store display will be **16+**. The actual App Store Connect setting and regional values have not been inspected. Apple describes age ratings as content/age-suitability information supporting parental controls and permits an override to reflect an app's minimum-age policy; the rating is not signup age verification and does not resolve contractual capacity for 16–17-year-olds. The local draft remains 16+ with no DOB/age-verification claim; no publication is authorized by this checklist update.
- The kept `TEM-276-privacy-draft` worktree and archived Featurebase patch preserve older age/vendor work and remain untouched. The current root `main` Privacy working copy is post-Round-10 and unreviewed; Terms is the r19 text. Exact current hashes and checkpoint path are recorded in the live progress/open-items documents. Reconcile before adopting any older copy; do not overwrite either.
- [ ] Verify the actual App Store Connect 16+ rating/override and any regional values; recheck the questionnaire against current content, including medical/wellness topics. Apple says the rating derives from the content questionnaire and supports parental controls; developers may override higher to reflect a minimum-age policy. This does not verify each signup user's age or settle 16–17 contractual capacity. Do not claim DOB checks, age verification or guardian assent: the signup flow does not perform them.
- [ ] The current Privacy draft assumes no new waitlist/beta sign-ups and retains conditional wording for prior records. A read-only public-page fetch still shows a “Waitlist” heading/invitation, but does not establish whether a form submits; the current permitted checkout lacks the earlier-cited website source files. Before publication, verify the actual forms/routes are gone and determine whether prior Loops records remain and their retention/deletion. If the signup path remains, restore the active-flow disclosure; if no prior records remain, remove the historical-data disclosure only after verifying deletion. Website logs, fonts and other site services remain separate.
- [ ] **DRAFT — NOT PUBLISHED:** “If the account-cleanup rule is deployed, Tempo may delete a non-anonymous account that uses a single email sign-in and whose email identity has remained unverified for more than 30 days after it was created. Each run may delete up to 100 eligible accounts. This rule is not described as active before deployment.” This matches the sole-email-identity, non-anonymous, unverified, strictly-more-than-30-day eligibility rule and run-driven cap; it does not promise deletion at an exact time. The 30-day rule is already owner-approved; do not ask for that threshold again.
- [ ] Keep purge deployment and one count-only dry run held until this disclosure is public. The latest owner request already authorizes those exact steps after publication; do not request duplicate approval. A dry run still reads Auth data. Live deletion and a recurring schedule are not authorized and each require separate approval.
- [ ] Re-read the actual hosted policy and Terms only after a separately authorized publication and resolution of all current markers, owner/provider facts, owner-review gates, release/build checks, and store/site decisions—not merely the age gate. This task does not publish or authorize publication. Until then, the served 13+ text remains unchanged.

As of the October 28 read-only fetch, the public pages remain July-dated/13+ without the retention notice, and the homepage still advertises Premium free for a year. The served homepage and legal pages also contain a Cloudflare RUM beacon script; the fetch did not execute the script or observe a beacon request. This task updated local Privacy wording only; it changed no website source, publication, store-console setting, provider setting, app code, or live account data.

## Round 10 closeout — 2026-10-28 (unpublished)

- Round 10 A/B reviewed exact frozen r19 Privacy `e54ab25548c5a8ad0e2ffcbccc46d4e376d69b389a079448ebbd909eb9b95c6c` / Terms `7e296931670d209b8d8747106f349eaebd20277b4f21d594972f0bc8db184bdf`. Lens A returned fix-first; Lens B returned block. Both reports were fully read and source-adjudicated; the ten-round cap is exhausted and the two-consecutive-clean requirement is unmet. Do not dispatch another review round.
- Current working pair: Privacy `fa0b3c0c5b07312549fec3d6931a1ab1bd84bb4b6a9299b86788cfb9691727fb`; Terms `7e296931670d209b8d8747106f349eaebd20277b4f21d594972f0bc8db184bdf`. Privacy includes the post-Round-10 legacy-state, retry, install-ID and UK complaint disclosures, plus the user-directed waitlist-removal assumption and 16+ rating wording. It has not been independently reviewed. Current synchronized structural/content QA returned 86/86 on this pair and trackers, but the previous clean-review gate remains unmet. Current Terms remains the r19 text and received a block verdict.
- Retention criteria, legal bases/sensitive-data condition, transfer safeguards, territorial scope, UK complaint operations, Loops tracking settings, Apple billing warning/assent workflow, age/capacity, EULA telephone/selection, live-page updates, one-year offer, website Terms scope, liability review, and release/provider settings remain unresolved; see the stable IDs and evidence in the progress and open-items documents.
- No publication, site edit, App Store Connect change, provider/account change, app-code edit, commit, or push occurred. The exact current policy hashes and byte-matched continuation copies are in the progress ledger.

## Current observed website and app integrations (2026-10-28)

- [ ] Read-only HTTP 200 fetches of the homepage and both legal pages confirm a Cloudflare RUM beacon script in served HTML. The Cloudflare documentation describes browser-performance data when the beacon runs; no JavaScript execution or beacon request was observed. The earlier October 27 fetch documented `server`/`cf-ray` and Vercel response IDs, the homepage-only Vercel Insights script, Google Fonts resources and no `Set-Cookie` on those direct requests. None of these public observations proves account settings, browser-side storage, execution, retention, contracts or transfer safeguards; verify PM-06/PM-09 before publication.
- [ ] `mobile/src/shared/constants/posthog.ts:12–14` sets both analytics collection and consent UI to `false`. The integration/project exist according to local source and the recorded live-test history; the flags are a source-level hold, not proof of every distributed build's configuration. The current draft's planned event summary includes `feedback_sent`; verify shipped event allowlist/settings under PM-04 before any enablement. Do not enable collection or rerun the parked live deletion test.
- [ ] Featurebase public board is enabled in the TEM-321 branch: `mobile/src/shared/lib/featurebase.ts` sets `https://tempo1.featurebase.app/` and a true feature flag. The vendor side is a public board with guest voting, guest submissions, and guest commenting on, and no moderation because the Free plan does not include it. The draft Privacy Policy adds FB-01. The signed DPA is archived under `docs/legal/vendor/featurebase/`. Before release: publish the live policy and reconcile the App Store privacy answers under TEM-299, confirm the archived Featurebase DPA, run the iOS same-device isolation check (R2-Q53), fix the Android inner-frame origin gate (R2-Q55), and name a weekly triage owner.

## RevenueCat — integration merged; live verification pending

The local unpublished r19-based Privacy working copy §§1/3 and Terms §§3/7 describe subscriptions as planned/not purchasable. Privacy also discloses the Apple trial reminder/account identifier (N017/N019), the separate legacy local-state copy and its deletion retry (N022), and stable Live Activity install identifier persistence (N023); the post-r19 corrections are not independently reviewed. The SDK integration is on main, but local source does not establish the shipping build's purchase state or App Store offer terms. Reconcile the policy with the actual release configuration and App Store Connect offer before paid launch; do not publish from this checklist alone.

Before it goes live:
- [x] Create a RevenueCat account and project (project `Tempo` exists)
- [x] Integrate the RevenueCat SDK in `mobile/src`: merged to main in PR #159; later trial-reminder work is also merged. On-device sandbox verification remains a separate owner step; code presence does not prove live purchases work.
- [ ] Revalidate the recorded App Store subscriptions and their RevenueCat `tempo_premium` attachment during sandbox testing. TEM-278 records the three products and prices as configured; do not treat this unchecked runtime gate as a claim that no products were created.
- [ ] Accept/execute RevenueCat's DPA in their dashboard
- [x] Production EAS profile sets `EXPO_PUBLIC_BETA_PREMIUM_UNLOCK` to `false` (checked 2026-10-22). `PAYWALL_LIVE` is derived from that flag (`mobile/src/shared/constants/paywall.ts:8`), so it is true only in builds with the beta flag on. Do not hardcode it to `true`; that would turn beta free access on in production.
- [ ] Before paid Premium purchases are enabled, verify the release status and update the Privacy Policy and Terms to match current behavior; remove the conditional status wording when the paid flow is actually enabled and documented.
- [ ] Complete server-side entitlement/webhook follow-through (TEM-305) before paid rollout. Hosted readback confirms the two RevenueCat migrations are applied and verified; do not reapply them. The separate `20261027090655` grant migration remains local-only in another Premium lane and is not part of this release. The `revenuecat-webhook` remains undeployed and the three required server secrets are absent; the existing owner authorization covers its deployment after protected-secret gates, so do not request the same approval again. The current app checks the RevenueCat entitlement, but a client-written plan preference alone does not grant Premium when beta unlock is off (`mobile/src/shared/lib/premium.ts`); client cutover and beta-grant changes remain separate gates.

## PostHog — integration present; local collection/UI hard-off

The app integration and EU project exist; local source has `ANALYTICS_CONSENT_UI_ENABLED = false` and `ANALYTICS_COLLECTION_ENABLED = false`. A recorded live throwaway deletion test returned 502 and was cleaned up; its rerun/fix is parked. The current r19-based Privacy event summary includes `feedback_sent` as a planned event; verify each released build's environment, event allowlist and provider settings before enabling collection.

Before enabling collection:
- [ ] Keep both source gates off until the owner approves purpose/legal basis, actual event disclosure, retention, region/IP settings, mapping disclosure and deletion behavior.
- [ ] Verify the intended build configuration and provider account settings without exposing credentials; confirm the PostHog DPA and project-level IP/retention behavior.
- [ ] Resolve the documented 502 deletion-response semantics with the owner-approved check; do not rerun the live test unless separately authorized.
- [ ] Update the local Privacy Policy and App Store Connect App Privacy answers before any collection begins; no provider settings or analytics were changed by this checklist update.

## DPAs that CAN be accepted now (don't wait on the above)

- [ ] [Supabase DPA](https://supabase.com/legal/dpa) — accept in dashboard
- [ ] [Resend DPA](https://resend.com/legal/dpa) — accept in dashboard
- [x] Loops DPA — auto-accepted by using their service, no action needed (verified July 17, 2026)

## Hosting & App Store Connect

- [ ] Publish the reconciled `privacy.html` / `terms.html` to focustempo.app only after every publication marker and owner/provider/store fact is resolved, all applicable owner reviews (including lawful bases, sensitive-data classification, transfers, retention, age/capacity, consumer terms and rights) are complete, and the final pair has passed the required review gate. This task expressly does not publish. Verify the live pages only after a separate authorized release.
- [ ] Add the Privacy Policy URL to App Store Connect → TestFlight → Test Information (needed before adding external testers)
- [ ] Fill in App Store Connect's App Privacy ("nutrition label") form to match the published policy
- [ ] If the owner chooses a custom EULA for paid launch, prepare a plain-text copy from the approved Terms, remove Markdown formatting and every internal review marker/placeholder, then compare the exact text with the App Store Connect stored/hosted version (TEM-273). A `terms.html` URL is not the custom agreement text. The console choice remains unknown; no console change is authorized here.
- [ ] Beta App Description + feedback email in Test Information

## Attorney review

A broad read of the full Terms document was performed by independent Lens B on snapshot r3; Round 10 Lens B separately reviewed the exact r19 Terms and returned block. Neither is counsel approval. Targeted owner review of age/capacity, Anxiety/Fatigue classification, lawful bases, transfers, retention, consumer rights, assent, forum, warranty and liability remains required, with AI-prepared evidence. Both documents' existing "not reviewed by an attorney" disclaimer stays in place; this checklist records no legal conclusion. Broader legal review remains a separate launch follow-up, particularly:
- [ ] Terms of Service §§8, 9, 12 (warranty disclaimer, liability cap, governing law) — RA 7394 and RA 386 were researched in Round 10, but application/enforceability and mandatory consumer remedies remain for owner review.
- [ ] General pass over both documents once RevenueCat/PostHog go live and the documents shift out of beta-tense language

## 2026-10-28 round 1 reconciliation (unpublished drafts)

- The root policy drafts were revised on snapshot r1 (privacy `59bc41a2f3605513c9b3ab720592fde3c65930bfcb2fad472d2ef974b4f6d387`; terms `b01fff69f55d1fc0bf92dde6e8fc6cc9e2794a9735e1af7a1eae727824081512`). They remain unpublished 16+ drafts. The live pages were not changed and still show the July 2026 / 13+ text as of the 2026-10-27 read-only fetch.
- The internal checklists were removed from both policy bodies. Their content moved to `policy-review-open-items.md`, section "Migrated internal checklist items". The checklist items above are unchanged.
- Vercel Web Analytics is present on the live homepage only. Google Fonts and Cloudflare edge headers appear on all three live pages. The revised draft discloses these. Account settings, retention and transfer safeguards remain unverified.
- RevenueCat: the revised drafts describe the SDK as configured only in some builds and say purchasing is not yet available. The build-level configuration is open (P5b). The "RevenueCat is not active" statement in the Providers entry above conflicts with that open question and needs owner confirmation before publication.
- Terms: the Apple EULA section (Terms §11) is conditional on the custom-EULA choice. The developer telephone number is a placeholder. The App Store Connect license setting remains owner-only.
- No publication, website change, App Store Connect change, provider setting change, DPA acceptance or app-code change was performed.

## 2026-10-28 reconciliation at snapshot r3 (unpublished drafts)

- Drafts: privacy r3 `0d70fa1a57ea3fd5a310eca41b48e1451b30dd1a0d856f5b6c4ea699627c09d0`; terms r3 `c38de41687e9ca8b1e164c9c0ce9b62319b232cd454ce69102184b5029215e08`. Both remain unpublished, with the effective date unset and no counsel approval.
- Stale-entry reconciliation: the drafts no longer name Google sign-in (the only current Google reference is Google Fonts). Expo is disclosed as an update provider. Relative `.md` links in the Terms now point at `https://focustempo.app/privacy.html`; that hosted page still shows the served 13+ text until publication, so the link is correct only after the hosted page is replaced.
- Owner items recorded in the open-items register and still open: Supabase Auth Google provider state (O-3), Expo update settings (O-4, O-11), Loops tracking (O-10), RevenueCat deletion and pre-sign-in behavior (O-9), Cloudflare cookies (O-11), App Store Connect EULA setting (T1b), developer telephone (Terms placeholder), and website scope (T5a).
- Publication gate (required before any publication; a manual checklist step, not automated): (1) remove every `[OWNER REVIEW: ...]` token (PM-xx, TM-xx) and every `[OWNER TO PROVIDE ...]` placeholder, resolving each item in the open-items register first; (2) confirm no `[PUBLISH` text remains; (3) set the effective date; (4) confirm the minimum age and the owner-review items; (5) confirm the live pages are replaced with the final text.
- No publication, website, store-console, provider, or app-code change was made in this update.

## 2026-10-28 reconciliation at snapshot r5 (unpublished drafts)

- Draft hashes: Privacy `abcd3a6176770231a0c9d7427e22de40efe9ebf3e318141444cf4dfcbe5ef7bb`; Terms `5df39e1b33d49ecd47b2e3748b7a8a5886ebabcca402d67e8344a1b92131dd49`. Both policy files remain local unpublished drafts; the effective date is unset. Round-3 independent reviews were fix-first; two new independent reviewers have been dispatched on these exact hashes, so there is no clean round yet.
- Round-3 supported corrections and the added statutory-rights detail are recorded in `policy-repair-progress.md`. The new Privacy §9 rights text is grounded in RA 10173 §§16–18; it is not a counsel approval or legal-compliance conclusion.
- Publication gate at the r5 checkpoint was manual: resolve every body marker (PM-01…PM-28; TM-01…TM-08) and the Terms developer-telephone placeholder, set the effective date, complete age/counsel review, and confirm the served page update before publication. No owner/provider/store settings were changed by that checklist entry.
- The more-than-30-day cleanup paragraph is conditional on deployment and does not claim the rule is active. Under the existing owner-authorized sequence, publish that conditional disclosure only after age/owner-review prerequisites; keep deployment and the count-only dry run held until the disclosure is public. Do not run live deletion or create a schedule under this repair.
- Before paid Premium purchasing is enabled, revalidate the release/TestFlight profile, trial and purchase terms, RevenueCat behavior and all affected policy clauses against the actual shipping build. Owner-only settings remain in the open-items register.
- No app code, provider account, store setting, live service, or website page was changed; no policy was published, and no commit or push was made.

## 2026-10-28 historical reconciliation at snapshot r8

- At that checkpoint, the draft hashes were Privacy `3fdad8f99552b7f12e114266afe8c32b572b36b574d55387d6b26612816058d6` and Terms `2035c51b2f333ebf0075674091caa648b96fdf3ce5bbcc9aca9ad8c14e05938d`. Privacy had markers PM-01…PM-29; Terms had TM-01…TM-10 plus the telephone placeholder. Both were unpublished drafts.
- Round 4 on frozen r5 was a paired fix-first review. Round 5 A/B was dispatched on r8; both full reports have since returned fix-first, as recorded below. Neither review pair verifies the later r12/r13 drafts.
- R5B-01: the local landing page and live homepage promise Premium “free for a year,” while Terms §§3 and 10 leave the duration unresolved amid beta-change discretion. The owner must decide whether the one-year duration is guaranteed, supply the eligibility/start/end rules if so, and align Terms and website wording. TM-09 is a marker only; no offer terms or website text were changed.
- Existing B-10/T5a: the Terms' App-only preamble, §7's website provider list, and the landing page's waitlist/Terms link leave coverage unclear. The owner must choose the scope and align the website link; TM-10 is a marker only. No website or app code was changed.
- N007: Privacy §1 now describes planned technical event metadata (SDK/app versions and build, OS, device type, session identifier, and limited previous-version metadata) based on the source allowlist. Analytics collection remains hard-off in source; PM-04 still requires the actual shipping settings and event list to be verified before enablement. No analytics setting was changed.
- R4A-02: Privacy §4 no longer claims unsubscribe ends retention. Actual Loops unsubscribe and inactive-contact retention remain to be confirmed under PM-14.
- R4A-03: Privacy §6 no longer represents source-defined RLS as verified production state. Confirm the deployed Supabase policies and transport settings under PM-29 before removing the marker or publishing a security-controls claim.
- Read-only fetches on 2026-10-28 confirmed the hosted legal pages still showed their July 2026 effective/update dates and the old 13+ Terms; the homepage also advertised Premium “free for a year.” The r8 drafts were not published. No app code, provider setting, store setting or hosted page was changed; no commit or push was made.

## 2026-10-28 historical reconciliation at snapshot r12 (superseded by r13)

- Current draft hashes: Privacy `9dcef1e6266b9c7776e31b2d7189a942b44e893c4a307f12f370ca3448198de2` (181 CRLF lines); Terms `2035c51b2f333ebf0075674091caa648b96fdf3ce5bbcc9aca9ad8c14e05938d` (127 CRLF lines). Scratch copies byte-match. Privacy still has PM-01…PM-29; Terms still has TM-01…TM-10 plus the owner telephone placeholder. Both remain unpublished drafts.
- R8A-01…04 are applied in Privacy §§1–3: user-entered session goals; Supabase App API IP/request metadata and documented Cloudflare edge routing; RevenueCat's potential device/operating-system category in configured flows; and the feedback review/improvement purpose aligned with Terms §5. Project-specific logging/retention, transfer safeguards, SDK payload, and lawful basis remain open under PM-09/11/13/17/18.
- The four completed paired rounds at that checkpoint were all fix-first. Round 5 reviewed r8 only. Round 6 A/B was initially dispatched on r12; its r13 re-targeting is recorded below. No clean round was recorded.
- R5B-01/TM-09 and B-10/T5a/TM-10 remain owner decisions; R8B-01/R8B-07 require app/product/counsel action; R8B-02–06/R8B-08 remain owner-review and publication gates. The last read-only public fetch (2026-10-28) showed the older July/13+ pages and one-year Premium homepage offer; local policy edits do not publish them.
- No app code, separate website checkout, provider account/setting, store setting, live service, or policy publication was changed; no commit or push was made. Existing dirty/untracked work is preserved.

## 2026-10-28 historical reconciliation at snapshot r13 (superseded by r14)

- Current unpublished drafts: Privacy `0bf08fb73ff59553a5544cd8312f67cfc78d9000d1457b3103108a840510ae99`; Terms `2035c51b2f333ebf0075674091caa648b96fdf3ce5bbcc9aca9ad8c14e05938d`. Privacy has markers PM-01…PM-30; Terms has TM-01…TM-10 and the developer-telephone placeholder. The r5 retry corrected the session-data inventory and Premium-export/right-request distinction; that correction does not clear owner/counsel evidence gates.
- Before publication, verify waitlist notice, affirmative choice and consent evidence at signup (PM-05/17), the no-fee rights-request route and scope (PM-16), and the deployed Live Activity token-cleanup schedule and retention behavior (PM-30). Source migrations alone do not prove the schedule is active in production.
- Round 6 reviewers were initially queued to review r13 after r12 was superseded; r13 was later superseded before any verdict was accepted. The current review target is recorded below.
- The live served pages remain a separate publication step; this repair did not change the website, app code, provider/store settings, or deployed services. No publication, commit, or push occurred.

## 2026-10-28 historical reconciliation at snapshot r14 (superseded)

- Current unpublished drafts: Privacy `1a311d72d9f48063f11ca22f6c0f93e90eb6d497d9bd39dac926f35fd758ba1f`; Terms `2035c51b2f333ebf0075674091caa648b96fdf3ce5bbcc9aca9ad8c14e05938d`. Privacy has markers PM-01…PM-30; Terms has TM-01…TM-10 and the developer-telephone placeholder.
- At r14, Privacy §1 stated too broadly that a goal/category is not required for all reps. Round 6 found Plan Rep requires a nonblank goal; r15 now distinguishes Plan Rep from Quick Rep's default label. No legal basis or other providers' required-data consequence is decided; counsel review remains under PM-17/18.
- Before publication, verify waitlist notice, affirmative choice and consent evidence at signup (PM-05/17), the no-fee rights-request route and scope (PM-16), and the deployed Live Activity token-cleanup schedule and retention behavior (PM-30). Source migrations alone do not prove the schedule is active in production.
- Round 6 A/B later reviewed the exact r14 hashes and both returned fix-first. R15 superseded r14, but was itself superseded by r16 before dispatch; no clean round is claimed.
- The live served pages remain a separate publication step; this repair did not change the website, app code, provider/store settings, or deployed services. No publication, commit, or push occurred.

## 2026-10-28 historical reconciliation at snapshot r15 (superseded before dispatch)

- At that interim checkpoint, local drafts were Privacy SHA-256 `f820d65c63b6822eb519be0a53ab4f54bdb94f933e6db60d10950d9499f0eee0` and Terms SHA-256 `5e0c9b202ad0bc1b06567438b691d4987a38acb7f76ab12cfea6166903d90ac4`. They were unpublished and had unresolved body markers PM-01…PM-30, TM-01…TM-10, and the developer-telephone placeholder. Round 6 reviewed r14, not r15; both lenses were fix-first. R15 was not independently reviewed and was superseded by r16 before dispatch. No clean round is recorded.
- The r15 wording corrections separated personalization inputs and per-flow goal requirements, disclosed Cloudflare RUM and `feedback_sent`, and clarified free-trial billing timing. N013's RUM field-inventory supplement was then added in r16. No App Store offer terms were inferred.
- Remaining launch gates: owner/counsel age and sensitive-data review; App Store EULA and developer telephone; actual RevenueCat offer eligibility/duration/price and shipping-build configuration; PostHog build/event/provider settings; Cloudflare RUM execution/account settings and vendor terms/retention/transfers; account-deletion billing warning/product flow; legal-page scope, assent and replacement publication. Resolve each in `policy-review-open-items.md`; removing a marker requires evidence and approval, not merely a tracker edit.
- Before publication, re-run the manual publication gate: resolve every policy marker and telephone placeholder; set an approved effective date; verify the minimum-age/counsel dependencies; reconcile the approved site copy; then publish only under applicable owner authorization and read back the exact hosted pages. No app code, website, provider or store settings, live service, publication, commit, or push was changed in this repair.

## 2026-10-28 historical reconciliation at snapshot r16 — superseded

- Historical r16 local drafts: Privacy SHA-256 `e95fb21c8183869982d42c27a35111010ba9c65c675be4a33543c8dbd3372f10`; Terms SHA-256 `5e0c9b202ad0bc1b06567438b691d4987a38acb7f76ab12cfea6166903d90ac4`. They were unpublished and carried unresolved markers PM-01…PM-30, TM-01…TM-10, and the developer-telephone placeholder. Round 7 A/B returned Lens A block and Lens B fix-first on those exact hashes; both reports are parent-verified. The next local draft is r17 below.
- N013 adds the Cloudflare-documented landing-page URL and browser-memory metric examples to Privacy §1's RUM description. Round 7 identified three further local Privacy corrections for review: disclose synced per-rep deletion tombstones (N014), remove the unsupported attribution of Cloudflare own-site log fields to Tempo-zone logs (N015), and make Supabase API-log field categories more intelligible without claiming account-specific settings (N016). The internal PM-16 note in §5 also needs removal. Parent source checks confirm those textual/source issues; production migration, provider settings, actual request fields, retention and rights-request operation remain unverified.
- Round 7 reconfirmed Apple's deletion-flow warning: r16 Terms §3's “before or after” wording was ambiguous; r17 now clarifies that account deletion does not stop active Apple billing. The required in-flow warning/cancellation prompt remains an app-code change outside this repair. Other age/capacity, EULA/phone, offer-duration, assent, website-scope, liability, lawful-basis, transfer, retention and breach-contact gates remain owner/counsel/provider decisions; no marker is a resolution.
- Actual Cloudflare RUM execution, account settings and any RUM request remain unverified under PM-06; HTML presence alone is not runtime evidence. Round-6 corrections are carried forward, including `feedback_sent` in the future analytics event summary and corrected free-trial billing timing.
- Remaining launch gates: owner/counsel age and sensitive-data review; App Store EULA and developer telephone; actual RevenueCat offer eligibility/duration/price and shipping-build configuration; PostHog build/event/provider settings; Cloudflare RUM execution/account settings and vendor terms/retention/transfers; account-deletion billing warning/product flow; legal-page scope, assent and replacement publication. Resolve each in `policy-review-open-items.md`; removing a marker requires evidence and approval, not merely a tracker edit.
- Before publication, re-run the manual publication gate: resolve every policy marker and telephone placeholder; set an approved effective date; verify the minimum-age/counsel dependencies; reconcile the approved site copy; then publish only under applicable owner authorization and read back the exact hosted pages. No app code, website, provider or store settings, live service, publication, commit, or push was changed in this repair.

## 2026-10-28 r18 pre-Round-9 reconciliation — historical; unpublished

- At this pre-Round-9 checkpoint, the latest reviewed local snapshot was r18: Privacy SHA-256 `6c91b109655331e8cc73a272875fe406ffe46621c5fe0601f84d2eb0b6b861a4`; Terms SHA-256 `3374d344a1f956a0d60bdd9caf77153ebc50d8a19e169b25ec73b52e1ada2f92`. Both were unpublished with unresolved markers PM-01…PM-30, TM-01…TM-10, and the developer-telephone placeholder. Eight paired rounds were complete and none was clean; Round 8 A/B returned fix-first on r17 and Round 9 A/B returned fix-first on exact frozen r18. r18 applied N017's reminder/account-identifier disclosure; cleanup/retention remained open under PM-13. The latest synchronized structural QA at that checkpoint returned 58/58, exit 0; it did not resolve owner/counsel/deployment gates. N019–N021 were then awaiting source adjudication; their current dispositions are recorded in the Round 9 section below.
- R17 applies the locally supported Round 7 corrections: Privacy discloses the synced per-rep deletion tombstone and source-only account-deletion cascade (N014), limits the Cloudflare own-site log description so it is not attributed to Tempo's customer zone (N015), documents possible Supabase request-log fields without claiming project-specific logging/retention (N016), and removes the internal PM-16 wording. Terms clarifies that account deletion does not stop an active Apple subscription. The in-app billing warning/cancellation prompt remains an app-code dependency and is not fixed here.
- Current evidence does not establish Supabase or Cloudflare project settings, actual log retention, migration deployment, backup/provider/device cleanup, rights-request operation, offer configuration, EULA selection, assent capture, age/capacity decisions, transfer safeguards, or incident contacts. Keep the affected markers and publication gate open; exact dependencies are recorded in `policy-review-open-items.md`.
- Final publication checklist still requires owner/counsel approval, approved effective date, resolved markers/placeholders, reconciliation to the separate website source, and authorized publication followed by a read-back of hosted pages. No app code, website source, provider/store configuration, live service, publication, commit, or push was changed.

## Round 8 evidence — unpublished drafts, 2026-10-28

- Fresh reads again show the served Privacy and Terms pages remain July 2026 text, the served Terms remain 13+, and the homepage still promises Premium free for a year. T2a and TM-09 remain open; no site file or deployment was changed.
- **N017:** the app source leaves a device-local trial-billing reminder and associated account identifier after account deletion. Privacy r18 §§1 and 4 now disclose the reminder, its trial-end/price content, and the uncleared identifier. PM-13 still requires an owner-verified retention/cleanup criterion. No device run was performed and no app-code edit is permitted.
- **N018 / TM-05:** if App Store Connect uses a custom EULA, prepare a plain-text EULA from the approved Terms, remove Markdown formatting and all internal markers/placeholders, and compare it with the stored/hosted version. Apple’s current help says the custom field accepts plain text and only line breaks. The current custom-versus-standard selection remains unknown.

## Round 9 evidence — unpublished drafts, 2026-10-28

- Both independent reviewers returned fix-first on the exact r18 hashes; full report hashes and parent source adjudication are in `policy-repair-progress.md`. Eight paired rounds are complete; clean rounds: 0.
- **N019 / PM-13:** source confirms the reminder-owner account ID is written before the notification scheduling result and may remain when no reminder is created. Privacy §§1/4 disclose this and the uncleared identifier. At this Round 9 checkpoint, frozen r19 had passed structural/content self-QA at 75/75 and Round 10 was pending; the report outcomes are recorded in the Round 10 closeout above. The owner still must define post-failure/delivery/cancellation retention. No device run or app-code edit occurred.
- **N020 / R8B-01:** source confirms the in-app deletion confirmation still says all account data is permanently deleted while the local trial reminder and linked identifier remain; it also omits Apple's active-subscription billing warning/cancellation request. These require authorized app-flow work, not policy prose. No app code was changed.
- **N021 / PM-11:** source and current RevenueCat documentation confirm the account-deletion flow does not request customer-profile deletion, while RevenueCat documents a separate asynchronous customer-delete endpoint. Privacy §4 now distinguishes that profile from Apple/RevenueCat purchase records and leaves any separate cleanup and retention unverified. No RevenueCat settings, contract or record was inspected.
- **TM-03:** local paywall source displays a 7-day trial when eligible. Before paid launch, compare actual App Store trial duration, eligibility and prices with all purchase surfaces. App Store Connect state is not verified; no current mismatch is claimed.
- Round 8 also reconfirmed the open Apple deletion billing warning, assent/version, age/capacity, liability/forum, website scope, transfer, retention, lawful-basis, representative, NPC, rights-route, RevenueCat, analytics, waitlist and incident-contact gates listed in `policy-review-open-items.md`. No policy is approved for publication.
- **Frozen r19 state at Round 10 dispatch (historical):** Privacy contained source-supported N019/N021 wording, and Terms §10 cross-referenced possible device-local/provider/backup/log remnants in Privacy §4. The frozen pair passed 75/75 structural/content self-QA before dispatch. Round 10 later returned fix-first/block; current working hashes, local corrections and unresolved gates are recorded in the Round 10 closeout at the top. Keep all markers, the effective-date placeholder, stale-publication and owner/counsel/provider gates in place.

## Practical release-focused pass — final disposition (2026-10-28)

- [x] One independent review completed and parent-hash-verified; both text findings applied (Website Privacy notice; UK complaint progress updates). No further automatic review loop.
- Final Privacy `6ef287c5af4e5809bc9d15523c8ace993cef708895dc7da45f1001f1417e6d15`; Terms `efdfc029209a9d0f77e7b58d6c00122e37bc4bdd78d106d21bc5f83f94701cb4`. Prior review/QA below does not approve these final hashes.
- [x] Accept new waitlist removal as the user's drafting assumption. Do not repeat historic live-form observations as a drafting blocker. Historical Loops records are not assumed deleted.
- [ ] Resolve actual bases/health-data classification, retention/transfer facts, rights/contact/incident operations, age/capacity and applicable active-build/store/assent questions before describing the drafts as ready to publish. Developer phone is conditional on custom-EULA selection; disabled analytics/cleanup require verification before future enablement, not forced enablement now.
- No changes published. Remove markers/placeholders only after their actual issues are resolved; setting dates or deleting review tokens alone is not completion. Owner should understand Section 9 leaves Website and no-payment App claims without a total monetary cap under that clause.

## Bounded follow-up review phase — historical review criterion met (2026-10-28)

**Superseded current-state note:** A new practical release-focused drafting pass is now authorized. Current Privacy `e70deb317310426e23227cea93fae1cfefa74e2687389618d4d511a54d69b68b`; Terms `efdfc029209a9d0f77e7b58d6c00122e37bc4bdd78d106d21bc5f83f94701cb4`. One independent review pending (`deleg_49238b07`); old clean-cycle/QA results below do not clear these hashes. Accept waitlist removal as user drafting assumption, not proof of historical Loops-record deletion. Remaining actual practice/legal gaps cannot be replaced by assumptions. Changes and exposure tradeoffs are recorded in the current override of the progress/open-items registers. No publication, app/site or setting change has occurred.

- This is a separate phase, not Round 11; the original 10-round run remains closed. The hard limit is 3 paired A/B cycles; success requires two consecutive clean pairs on the same unchanged snapshot. Any substantive edit resets the clean streak; stop incomplete after cycle 3 with no auto-extension.
- [x] Available-evidence preflight completed: refreshed public text and raw HTML/headers for the homepage and both legal pages; checked permitted-root source locations and searched mobile source for age language. Details and exact outputs are recorded in `policy-repair-progress.md`.
- [ ] Verify waitlist routes/forms are actually removed and determine whether prior Loops records remain and their retention. The bounded preflight observed two form elements and email controls but did not test submission; route behavior and account records remain unverified.
- [ ] Verify the actual App Store Connect 16+ setting and regional values; no store setting was inspected.
- [x] Local-draft reconciliation completed with no policy edit: Terms already states 16+; the Privacy waitlist text remains the owner's requested future-state assumption, not a verified live fact. Keep its review markers and publication gate open.
- [x] Complete Cycle 1 paired review and parent adjudication on the frozen pair. Both report files and SHA-256 values were verified; both lenses found no new substantiated, actionable issue, and all reported existing blockers map to tracked items. The pair remains unchanged. Cycle 1 is clean (1/3 cycles; clean streak 1/2), not legal approval or publication readiness.
- [x] Freeze Cycle 2 snapshot at `C:/Users/ZEY/AppData/Local/hermes/cache/scratch/tempo-policy-repair-20261028-000257/bounded-phase-20261028-0817/cycle-2/`; Privacy `fa0b3c0c5b07312549fec3d6931a1ab1bd84bb4b6a9299b86788cfb9691727fb`, Terms `7e296931670d209b8d8747106f349eaebd20277b4f21d594972f0bc8db184bdf`. Snapshot bytes match the unchanged working pair.
- [x] Complete Cycle 2 paired review and parent adjudication on the frozen unchanged pair. Lens A and Lens B reports were read and hash-verified; both found no new actionable in-scope issue. Lens A's report header has a Privacy-hash transcription typo, but its pre/post hash transcript and the parent's independent snapshot check confirm the correct target. Lens B's BLOCK reflects existing blockers. Cycle 2 is clean under the defined criterion (2/3 cycles, clean streak 2/2); existing blockers remain open.
- [x] Bounded-phase success condition met after two consecutive clean paired cycles on the same unchanged pair. Stop after Cycle 2/3; no Cycle 3 is needed. This does not clear any publication gate or constitute legal approval.
- [x] Bounded-phase success condition met after two consecutive clean paired A/B cycles on the same unchanged drafts. Stop at Cycle 2/3; no Cycle 3 is necessary and no extension is authorized. The original Round 10 cap remains closed; publication blockers remain open.
- Preflight snapshot (2026-10-28 08:17 MPST): homepage showed the Waitlist invitation and beta “free for a year” offer; served Privacy included website/waitlist and July 2026 dates; served Terms showed 13+ and July 2026 dates. No later live-page fetch was performed in this phase. Header values and script/style host evidence are in the progress ledger. Do not publish or modify website source, app code, App Store/provider settings or live data under this phase.
