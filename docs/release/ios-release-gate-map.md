# iOS release gate map (TEM-333)

This map is historical. The later release audit records that build 42 was submitted for App Review on 2026-11-14. See `docs/release/2026-11-14-ios-release-audit.md` for that submission record. Check App Store Connect for the current review state.

## App Store Connect update — 2026-11-12

This dated overlay supersedes the older App Store Connect observations below; the other release-gate rows remain historical and need their own current evidence. A read-only API check after owner-authorized metadata work established:

- **TEM-313 — listing and declaration:** 50 app-info and 50 version-localization records match the reviewed local listing drafts. The selected US name and subtitle are `Focus Training: Tempo` and `Stop Procrastination`. The Content Rights field now reads `USES_THIRD_PARTY_CONTENT` at the owner's direction; the source and license for the sound files remain unverified. Review contact and notes are present; release mode is manual. The app version remains `PREPARE_FOR_SUBMISSION` and has not been submitted.
- **TEM-332 — release candidate:** No build is attached to version 1.0. Builds 29 and 30 appeared valid and non-expired on the API read, but neither was established as the approved release candidate or verified against the required native flows and export answer. Do not attach an arbitrary build.
- **Public store screenshots:** the en-US localization returned zero public screenshot sets. Subscription review screenshots are different assets and do not satisfy this gate. Confirm the relevant screenshot issue/owner in current Linear before closing or adding one.
- **TEM-278 / TEM-297 / TEM-334 — subscriptions:** all three plans have processed review screenshots and report `READY_TO_SUBMIT`. This is not proof of first-version attachment or sandbox purchase, cancellation and restore behavior. Verify attachment and paid-flow acceptance on the intended candidate.
- **TEM-322 — DSA / agreements:** 175 app territories were selected; Apple returned `TRADER_STATUS_NOT_PROVIDED` for 27 and `CANNOT_SELL` with `AVAILABLE_FOR_SALE_UNRELEASED_APP` for all 175. The flags alone do not establish every cause. Current agreement, tax and banking state was not verified in this API pass.
- **TEM-299 / policy review:** App Privacy and published policy alignment must be verified against the shipped build; age-rating UI and any remaining review questions also need checking. Prior snapshots are not a substitute for current evidence.

See `docs/research/aso-us-2026-11/asc-open-items-2026-11-12.md` and `docs/release/tem-313-asc-answers.md` for dates and read-back detail. This overlay does not assert current Linear issue state: live tracker access must be checked separately.

**Audit date:** 2026-11-08
**Baseline:** `origin/main` at `67628d8cec69a593d72d08a7dc52528dd1152310`
**Mode:** audit only. No app code, store setting, credential, build, deployment, or Linear status was changed, apart from moving this issue and creating TEM-336 at Zey's request. App Store Connect was read only.

This document maps every current iOS release blocker to an open Linear issue and the evidence behind it. It does not record a go/no-go. The final go/no-go is Zey's signature, after criterion 3 (read 2026-11-08) and every applicable blocker is closed or covered by an explicit owner-approved scope change.

Status vocabulary used in the gate map:

- `Blocked`: open, applicable to the recorded launch scope, and not satisfied.
- `Paused`: work explicitly paused by the owner. Paid launch was confirmed on 2026-11-08, so these rows still gate launch.
- `Done`: merged or decided, with evidence in the repo.
- `Parked`: decided out of scope unless explicitly reopened.
- `Post-launch`: decided outside the launch gate. Still tracked, not required for release.
- `Open decision`: owner answer required, no ticket yet.

## Scope and tracker reconciliation

The issue set is the Linear team **Tempo** plus `tasks/active-release-goal-ledger.md`. Nothing else is treated as a tracker.

**Tempo Active tracker is an unresolved name.** No Linear document and no saved view defines it:

- `linear-mcp list_custom_views` returned `{"customViews": [], "hasNextPage": false}`.
- `linear-mcp list_documents` returned `{"documents": [], "hasNextPage": false}`.
- The repo mentions "Active tracker" only as prose in `tasks/active-release-goal-ledger.md`, and `tasks/active-release-goal-brief.md` names the Obsidian note `Areas/Tempo/Projects/Active.md`, which is outside this repo and outside this audit's scope.

The name may have referred to that Obsidian note. It is recorded here as unresolved rather than reconstructed, and no source was invented for it. If a real Tempo Active tracker exists, it should be linked here before the next gate review.

**Issue inventory at audit time:** 11 issues carry a blocked row, 5 paused gates and 1 post-launch gate also appear, 4 parked items are confirmed out of scope, and 4 issues are `Duplicate` or otherwise not counted. The merged commits between `8404341` and `67628d8` are reconciled in `tasks/active-release-goal-ledger.md`.

## Gate map

| Blocker | Issue | Evidence | Status |
|---|---|---|---|
| Local state and rep safety: account deletion must be operation-bound, preserve unknown outcomes, and clean up only the intended owner's copies | [TEM-331](https://linear.app/tempofocus/issue/TEM-331/make-account-deletion-and-unknown-outcomes-preserve-the-correct-data) | Decisions 1 to 5 recorded 2026-11-08 in the issue body. Deletion is gated off in `mobile/src/app/AppRoot.tsx` (`deletionEnabled = false`, support fallback). Unknown-outcome preservation is not implemented; the 2026-11-06 TEM-335 comment records "Acceptance not met". | Blocked |
| Local state and rep safety: concurrent rep saves and account adoption must not drop local edits | [TEM-324](https://linear.app/tempofocus/issue/TEM-324/make-rep-saves-and-account-adoption-preserve-concurrent-local-edits) | Merge `780b6b0`, PR #173. `mobile/tests/` carries the concurrent-owner save regressions. | Done |
| Local state and rep safety: account, Premium, and offline-data architecture decision | [TEM-335](https://linear.app/tempofocus/issue/TEM-335/decide-and-execute-tempos-account-premium-and-offline-data) | Merge `bd88a53`, PR #171. Recorded in the 2026-11-06 TEM-335 comment. Its deletion and recovery acceptance items remain with TEM-331 and TEM-325. | Done |
| Recovery: preserve rep ownership and every recovery copy | [TEM-325](https://linear.app/tempofocus/issue/TEM-325/make-local-recovery-preserve-rep-ownership-and-all-recovery-copies) | Merge `11fbeb7`. Archives are written and read back before a source is removed; `tempo_user_state_archive`, `tempo_user_state_quarantine`, `tempo_active_rep_archive` are never deleted by recovery. Bounded claim: no mounted/native evidence, and the archive path has no production caller today. Candidate evidence is consumed by TEM-332. | Done |
| Recovery: archive and quarantine retention policy | [TEM-325](https://linear.app/tempofocus/issue/TEM-325/make-local-recovery-preserve-rep-ownership-and-all-recovery-copies) | `tasks/tem325-archive-retention-decision.md`: decided 2026-11-08, retain indefinitely. Removal only through a future separately approved flow, after ownership is verified. No expiry and no automatic deletion. | Done |
| Per-copy review: each legacy storage copy needs a keep or delete decision, and the bulk path needs its own confirmation | [TEM-326](https://linear.app/tempofocus/issue/TEM-326/complete-safe-per-copy-review-of-old-local-data) | Merge `633ce97`, PR #179. Removed the dead `legacyReviewDialogState` path and added `mobile/tests/legacyReviewAuthority.test.ts`. The per-copy tests guard existing behavior; they are not a RED/GREEN pair. | Done |
| Account deletion: every permanent sign-in path reaches deletion, including unverified accounts | [TEM-286](https://linear.app/tempofocus/issue/TEM-286/make-every-permanent-sign-in-path-reach-account-deletion) | In Review. A sign-in method by verification state matrix is required before completion. Anonymous sign-in was last read back as off on 2026-10-27; that is historical evidence, not current production confirmation. | Blocked |
| Account deletion: supervised support must verify identity before acting on an ambiguous deletion | [TEM-331](https://linear.app/tempofocus/issue/TEM-331/make-account-deletion-and-unknown-outcomes-preserve-the-correct-data) | Decision 2 names `support@focustempo.app` as the channel and Zey as the owner who checks server state. The verification steps, evidence to collect, and refusal script are not written. Broader rights-request verification stays with the legal owner under TEM-299. | Blocked |
| Auth: offline sign-out is refused while a rep with a Live Activity is running | [TEM-316](https://linear.app/tempofocus/issue/TEM-316/offline-sign-out-is-refused-while-a-rep-with-a-live-activity-is) | Backlog, acceptance proposed. The server push row cannot be deactivated offline without a durable retry and owner rule. Related: `mobile/src/supabase/pushTokens.ts`, `mobile/src/app/AppRoot.tsx` pre-sign-out deactivation. | Blocked |
| Auth: a delayed logout must not remove a newer sign-in session | [TEM-329](https://linear.app/tempofocus/issue/TEM-329/fence-auth-session-changes-across-delayed-logout-and-newer-sign-in) | Merge `0e38b39`, PR #175. `docs/auth-session-fence.md` records the fence and its limits. | Done |
| Reminders: stale recurring reminders must not survive opt-outs, account changes, or account deletion | [TEM-327](https://linear.app/tempofocus/issue/TEM-327/prevent-stale-recurring-reminders-across-opt-outs-and-account-changes) | Merge `169cbc3`, PR #176. Cancellation re-enumerates the platform list instead of trusting a resolved cancel call. Recurring cancellations retry without expiry. | Done |
| Reminders: orphaned idle wrap-up nudges must be recoverable without cancelling a current rep | [TEM-328](https://linear.app/tempofocus/issue/TEM-328/recover-orphaned-idle-nudges-without-cancelling-a-current-rep) | Merge `67628d8`, PR #177. Identity is durably reserved before the OS call and swept at launch. `mobile/tests/idle-nudge-ownership-harness/run.cjs` exits 1 by design while the four `safety:` cases in `ownership.test.ts` stay RED; those cases model a native layer whose cancellation never succeeds. Not device proof. | Done |
| Reminders: the Day-5 trial reminder copy must carry the real price, and trial transitions need device evidence | [TEM-181](https://linear.app/tempofocus/issue/TEM-181/7-day-trial-in-app-prompts-and-copy-for-trial-period) | The push reminder is built (PR #159, `2c07eb8`). `mobile/src/shared/lib/trialReminder.ts:22-23` now includes `trial.localizedPrice`. `mobile/src/app/AppRoot.tsx:2180,2543` cancels the reminder on account change. Remaining: owner device test of the trial transition, and confirming the copy against the configured Apple offer. | Blocked |
| Reminders: the 24-hour idle-nudge cancellation expiry is a lead proposal, not an approved value | No issue | `tasks/active-release-goal-ledger.md`, 2026-11-08 TEM-328 entry: `NUDGE_CANCEL_EXPIRY_MS` is unchanged and unapproved; indefinite retention is the conservative alternative. | Open decision |
| Celebrations and rating: celebration and review-intent retries must stay bound to the owner who earned them | [TEM-330](https://linear.app/tempofocus/issue/TEM-330/bind-celebrations-and-review-request-retry-to-the-correct-owner) | Merge `0abfc1c`, PR #178. `mobile/src/shared/lib/celebrationOwnership.ts` and `mobile/src/shared/lib/ratingIntent.ts`. Covered by `celebrationOwnership.test.ts` and `ratingIntent.test.ts`. | Done |
| Dependency risk: node-forge and zod advisories need a candidate-specific assessment and an Expo-compatible fix or a recorded accepted risk | [TEM-332](https://linear.app/tempofocus/issue/TEM-332/verify-the-reconciled-ios-release-candidate-and-native-device-flows) | `mobile/package-lock.json`: node-forge `1.4.2`, zod `3.25.76`. `docs/release-readiness/sdk57-npm-advisory-triage.md` records the upstream fix and the Expo CLI zod 3.x constraint. Installed `node_modules` and a real signing run were not verified here. | Blocked |
| Native build: the candidate needs a traceable revision, build number, archive, toolchain, and exported extension | [TEM-332](https://linear.app/tempofocus/issue/TEM-332/verify-the-reconciled-ios-release-candidate-and-native-device-flows) | `mobile/app.json`: version `0.1.0`, iOS `buildNumber` `17`, bundle `com.tempo.focustrainer`. Historical TEM-300 archive evidence is closed and applies to its old build only. Manifest and extension must be inspected in the new candidate archive. | Blocked |
| Native build: privacy manifest and Live Activity extension must be present in the candidate archive | [TEM-332](https://linear.app/tempofocus/issue/TEM-332/verify-the-reconciled-ios-release-candidate-and-native-device-flows) | `mobile/app.json` declares `NSPrivacyAccessedAPICategoryUserDefaults` with reason `CA92.1`. `mobile/modules/inline/LiveActivity.swift` and `mobile/modules/TempoWidget/` are source only; archive membership is unverified. | Blocked |
| Device verification: Live Activity and notification matrix on an approved development build | [TEM-312](https://linear.app/tempofocus/issue/TEM-312/run-the-live-activity-and-notification-device-matrix-on-a-development) | Backlog. Five checks: first push token, restored paused frame, one rescheduled nudge, no old nudge after relaunch, no pushes after completion. Requires build, device model, iOS version, and build number per result. | Blocked |
| Device verification: core rep loop, save and reopen, auth links, Apple and Google sign-in, and the Rate Tempo row | [TEM-332](https://linear.app/tempofocus/issue/TEM-332/verify-the-reconciled-ios-release-candidate-and-native-device-flows) | Backlog. The Rate Tempo row depends on a working public App Store page; the owner note in `tasks/owner-open-items.md` section 3 records no public lookup result as of 2026-10-27. | Blocked |
| App Store: current listing, category, age rating, content rights, availability, price, and build | [TEM-313](https://linear.app/tempofocus/issue/TEM-313/track-app-store-connect-answers-and-go-live-steps-for-owner-run-items) | Read 2026-11-08: subtitle, promotional text, description, keywords, support URL, marketing URL, and copyright are all empty; no primary or secondary category; age rating not set; content rights not set; availability not set; no app price; no build attached. Full observation table in "Criterion 3" below. | Blocked |
| App Store: Paid Apps Agreement, DSA trader status, tax, and banking | [TEM-322](https://linear.app/tempofocus/issue/TEM-322/apple-finish-paid-apps-agreement-dsa-tax-and-banking-before-tempo) | Read 2026-11-08: Free Apps Agreement active (Oct 20 2026 to Jun 30 2027) with a new agreement available; Paid Apps Agreement not signed and blocked on legal entity updates; DSA trader status incomplete; no tax or banking section presented. Owner-only; billing paused. | Paused |
| App Store: the updated Apple Developer Program License Agreement must be accepted before any submission | [TEM-322](https://linear.app/tempofocus/issue/TEM-322/apple-finish-paid-apps-agreement-dsa-tax-and-banking-before-tempo) | Read 2026-11-08: Apple shows the agreement was updated and says the Account Holder must review and accept it before updating existing apps or submitting new apps. This blocks submission even before a price or build exists. | Blocked |
| App Store: Standard EULA or a plain-text custom EULA | [TEM-273](https://linear.app/tempofocus/issue/TEM-273/add-custom-eula-text-to-app-store-connect-once-revenuecattempo-pro) | Backlog. The current console selection is unknown. A custom EULA must be plain text with no Markdown or internal markers; a URL is not the custom EULA field. | Paused |
| App Store: export and encryption declaration must match the shipped build | [TEM-284](https://linear.app/tempofocus/issue/TEM-284/confirm-the-encryption-export-declaration-matches-the-shipped-code) | Done. `docs/export-compliance-encryption.md` supports `ITSAppUsesNonExemptEncryption: false` in `mobile/app.json`. The App Store Connect questionnaire answer is still owner-entered under TEM-313. | Done |
| Legal and privacy: published policy and App Privacy answers must match real data flows | [TEM-299](https://linear.app/tempofocus/issue/TEM-299/align-the-published-privacy-policy-and-app-store-privacy-answers-with) | Backlog. Separately owned by the legal workstream; `docs/legal/policy-work-queue.md` records the current gaps. No legal drafting or publication is done under TEM-333. | Blocked |
| Legal and privacy: Purchase History is missing from the observed App Privacy label | [TEM-299](https://linear.app/tempofocus/issue/TEM-299/align-the-published-privacy-policy-and-app-store-privacy-answers-with) | N035 in `docs/legal/policy-review-open-items.md`: RevenueCat's guidance calls for Purchase History when the app user ID maps to an account. Observe the release-specific label before changing it. | Blocked |
| Legal and privacy: counsel review of the Anxiety and Fatigue categories and health-adjacent notes | [TEM-281](https://linear.app/tempofocus/issue/TEM-281/get-legal-review-of-the-anxiety-and-fatigue-escape-route-categories) | Todo. Separately owned. The historical archived review is not counsel approval. | Blocked |
| Purchases: launch monetization model and RevenueCat product setup | [TEM-278](https://linear.app/tempofocus/issue/TEM-278/decide-the-launch-monetization-model-and-revenuecat-product-setup) | Todo. The recorded paid model, 7-day trial, three plan identifiers, and `tempo_premium` entitlement are decisions, not verification. | Paused |
| Purchases: purchase, cancel, restore, trial eligibility, and cross-account isolation on a sandbox build | [TEM-297](https://linear.app/tempofocus/issue/TEM-297/integrate-revenuecat-purchases-and-gate-premium-on-the-verified) | In Review. Source integration is present; no owner sandbox run is recorded. | Paused |
| Purchases: server entitlement webhook and cutover | [TEM-305](https://linear.app/tempofocus/issue/TEM-305/verify-premium-entitlements-on-the-server-from-revenuecat-webhooks) | Decided 2026-11-08: RevenueCat stays the source of truth and there is no server entitlement cutover for launch. The webhook exists and `docs/legal/policy-work-queue.md` records it ACTIVE (version 1, JWT verification off), but nothing in the launch build depends on it. Kept for a possible post-launch step. | Post-launch |
| Purchases: paused iOS purchase, RevenueCat, and Premium launch readiness | [TEM-334](https://linear.app/tempofocus/issue/TEM-334/paused-verify-ios-purchases-revenuecat-and-premium-launch-readiness) | Backlog, paused by the owner. Paid launch is confirmed, so this gate applies. Consumes TEM-322, TEM-297, TEM-305, and the cutover decision below. | Paused |
| Analytics: the owner decision that PostHog ships in v1 conflicts with collection hard-off in source | [TEM-280](https://linear.app/tempofocus/issue/TEM-280/decide-the-posthog-privacy-contract-before-any-analytics-event-is) | `tasks/goal-questions.md:60`: decided 2026-10-17 that PostHog ships in v1, opt-in, anonymous, IP discarded, no session replay. `mobile/src/shared/constants/posthog.ts`: `ANALYTICS_CONSENT_UI_ENABLED = false`, `ANALYTICS_COLLECTION_ENABLED = false`. `TEM-276` is Backlog and `TEM-298` is Duplicate. Either complete the privacy gate and the implementation, or record an explicit scope change. | Blocked |
| Parked: Featurebase product-ideas board | [TEM-321](https://linear.app/tempofocus/issue/TEM-321/featfeedback-add-a-featurebase-product-ideas-board) | `mobile/src/shared/lib/featurebase.ts:7`: `FEATUREBASE_FEEDBACK_ENABLED = false`. Owner decision keeps it hidden, with no identity sync or SSO. | Parked |
| Parked: Day-5 in-app banner and the one-time downgrade paywall | [TEM-181](https://linear.app/tempofocus/issue/TEM-181/7-day-trial-in-app-prompts-and-copy-for-trial-period) | The banner and downgrade paywall are parked; the downgrade paywall was rejected. The Day-5 push reminder is a different, already-built feature. The four `downgrade` matches in `mobile/src` are rep-quality comments (`types.ts:150`, `RateSessionScreen.tsx:203,207`, `TimerScreen.tsx:700`), not a paywall path. | Parked |
| Parked: friction and "Protect this rep" | No issue | `AGENTS.md` product direction: on hold, do not port unless a Linear issue reopens it. No code exists on `main` for it. | Parked |
| Parked: live purge of unverified accounts | [TEM-286](https://linear.app/tempofocus/issue/TEM-286/make-every-permanent-sign-in-path-reach-account-deletion) | The 30-day rule is decided. Purge is not deployed or scheduled; deployment, one count-only dry run, the live run, and scheduling need separate approvals after the disclosure is published. | Parked |

## Policy checklist (criterion 4)

- [ ] **Support identity verification.** Owning issue: [TEM-331](https://linear.app/tempofocus/issue/TEM-331/make-account-deletion-and-unknown-outcomes-preserve-the-correct-data). Decision 2 (2026-11-08) names `support@focustempo.app` as the channel and Zey as the owner who checks server state and finishes or refuses an ambiguous deletion. The identity-verification steps, the evidence to collect, and the refusal script are not written. Broader rights-request verification remains with the legal owner under [TEM-299](https://linear.app/tempofocus/issue/TEM-299/align-the-published-privacy-policy-and-app-store-privacy-answers-with) (PM-16 in `docs/legal/policy-review-open-items.md`). No ticket exists for the procedure itself; that is unmatched.
- [ ] **Reported OAuth and session exposure follow-up.** Owning issue: legal follow-up under [TEM-299](https://linear.app/tempofocus/issue/TEM-299/align-the-published-privacy-policy-and-app-store-privacy-answers-with) (PM-25 incident procedure). `docs/legal/policy-review-open-items.md:65` records that a Supabase GitHub OAuth callback returned sensitive tokens to a browser tool result. No token value is recorded anywhere. The recommended action is for Zey to revoke the affected GitHub authorization and Supabase session through provider controls. Revocation is a credential action and needs explicit approval; none was requested or performed here. This is separate from the declined historical Supabase access-token rotation.
- [x] **Recovery archive retention.** Owning issue: [TEM-325](https://linear.app/tempofocus/issue/TEM-325/make-local-recovery-preserve-rep-ownership-and-all-recovery-copies). Decided 2026-11-08: keep indefinitely, until ownership is verified and a removal policy is separately approved. No expiry, size cap, bulk delete, or account-deletion hook removes `*_archive` keys. Deletion must not remove them.
- [x] **Deletion-copy ownership.** Owning issue: [TEM-331](https://linear.app/tempofocus/issue/TEM-331/make-account-deletion-and-unknown-outcomes-preserve-the-correct-data). All five decisions recorded 2026-11-08: disposable-account test environment approved; supervised-support owner decided (Zey, `support@focustempo.app`); unknown outcome preserves data and routes to support with no automatic destructive retry; preserved and ambiguous-ownership copies are kept until ownership is verified; enabling in-app deletion is deferred. Implementation is not done.
- [x] **Safe cancellation.** Owning issue: [TEM-328](https://linear.app/tempofocus/issue/TEM-328/recover-orphaned-idle-nudges-without-cancelling-a-current-rep). Identity is reserved durably before the OS schedule call, cancellation is confirmed by re-reading the platform list, and launch and account boundaries sweep leftovers. The four `safety:` cases in `mobile/tests/idle-nudge-ownership-harness/ownership.test.ts` stay RED by design because they model a native layer whose cancellation never succeeds; `run.cjs` documents exit code 1 as expected. They are intentional and must not be weakened or deleted.

Additional policy note: the trial-reminder owner identifier retained after deletion (N017) is disclosed in the policy drafts and is not changed by this audit.

## Criterion 5: parked items and trial access

- **Featurebase stays out of scope.** [TEM-321](https://linear.app/tempofocus/issue/TEM-321/featfeedback-add-a-featurebase-product-ideas-board) is In Progress but the feature flag is false in source and the owner decision keeps it hidden with no identity sync or SSO.
- **Day-5 banner stays parked.** The Day-5 push reminder is a different feature: it is already built (PR #159, `2c07eb8`, `mobile/src/shared/lib/trialReminder.ts`) and tracked by [TEM-181](https://linear.app/tempofocus/issue/TEM-181/7-day-trial-in-app-prompts-and-copy-for-trial-period). The in-app Day-5 banner, the Day-0 confirmation, the Day-7 welcome toast, and the mid-trial cancellation banner are not built. The one-time downgrade paywall was rejected and is not part of the reminder. Treating the parked banner and the push reminder as one feature would silently drop a built reminder or reopen a rejected paywall.
- **Friction and "Protect this rep" stay on hold** under `AGENTS.md`. No Linear issue reopens them.
- **Live purge stays parked.** The 30-day rule is decided; purge is undeployed and unscheduled, and the disclosure is unpublished. No live deletion, count-only dry run, or schedule is authorized here.
- **Trial access stays, with no downgrade paywall.** Recorded in `tasks/owner-open-items.md` section 5 and in the TEM-181 comments. The trial is 7 days (`mobile/src/shared/constants/paywall.ts:25`). The remaining trial gate is the copy and device check in TEM-181, not a downgrade path.

## Criterion 3: App Store Connect (read 2026-11-08)

Read-only in the owner's signed-in session. No setting was changed, no account was created, and no credential value was read. These are point-in-time observations; recheck them before submission.

| Field | Observed 2026-11-08 | Gate |
|---|---|---|
| App record | Tempo: Focus Trainer, Apple ID 6789775308, bundle and SKU both `com.tempo.focustrainer` | None |
| Version state | iOS App 1.0, Prepare for Submission | None |
| Primary language | English (U.S.) | None |
| Subtitle, promotional text, description, keywords | All empty | Blocked, TEM-313 |
| Support URL, marketing URL, copyright | All empty | Blocked, TEM-313 |
| Primary and secondary category | Neither selected | Blocked, TEM-313 |
| Age rating | Not set ("Set Up Age Ratings") | Blocked, TEM-313 |
| Content rights | Not set ("Set Up Content Rights Information") | Blocked, TEM-313 |
| License agreement | Apple's Standard License Agreement | Decided, no custom EULA |
| App Privacy | Published 4 months ago. Policy URL `https://focustempo.app/privacy.html`. Five data types, all linked and used for App Functionality: Other User Content, User ID, Name, Device ID, Email Address. No Purchase History. No user privacy choices URL. | Blocked, TEM-299 (N035) |
| Availability | Not set ("Set Up Availability") | Blocked, TEM-313 |
| Price schedule | Not set ("Add Pricing") | Blocked, TEM-313 and TEM-322 |
| Build | No build attached ("Add Build"); encryption documentation not uploaded | Blocked, TEM-332 |
| App Review | Sign-in required is on; notes empty; contact fields not verified | Blocked, TEM-332 |
| Release mode | Automatically release after App Review. A date value is present (Nov 8, 2026, 7:00 PM local). | Owner confirms before submission, TEM-332 |
| DSA trader status | Incomplete ("Complete Compliance Requirements") | Blocked, TEM-322 |
| Agreements | Free Apps Agreement active, Oct 20 2026 to Jun 30 2027, with a new agreement available. Paid Apps Agreement not signed; the page says to update legal entity information first. | Blocked, TEM-322 |
| Apple Developer Program License Agreement | Updated and not yet accepted. Apple says the Account Holder must accept it before updating existing apps or submitting new apps. | Blocked, TEM-322 |
| Tax and banking | No tax or banking section is presented on the current Business page. Not established as complete. | Blocked, TEM-322 |
| App Store server notifications | Production and sandbox URLs not set | Post-launch, TEM-305 |

What this means:

- The listing cannot be submitted in this state. Empty metadata, no category, no age rating, no content rights, no availability, no price, and no build are separately observable.
- The App Privacy label is the current live label, not a historical note. It still omits Purchase History.
- An individual legal entity is present in the Philippines. The address and phone are deliberately not recorded here.
- Tax, banking, and the app-specific shared secret were not verifiable from the page and are not marked complete.
- These observations belong to TEM-313 and TEM-322. Do not open duplicate issues for them.

## Decisions owed before a go/no-go

1. **Paid launch: decided 2026-11-08.** Zey confirmed the launch is paid. The recorded launch scope stands, so every paid gate applies: TEM-278, TEM-297, TEM-305, TEM-322, TEM-334, and TEM-273. A free-only release would now require an explicit change to this answer, with its own store and privacy review.
2. **Beta grants: decided 2026-11-08, post-launch.** No beta grants are issued at launch. They move to [TEM-336](https://linear.app/tempofocus/issue/TEM-336/post-launch-issue-beta-premium-grants-to-verified-testers), which stays dormant until a real tester cohort exists. Nothing is granted today, and no feedback cohort is defined.
3. **Server entitlement cutover: decided 2026-11-08, no cutover.** Zey chose to keep RevenueCat as the source of truth. The app keeps asking RevenueCat directly for `tempo_premium`, and no server entitlement authority is introduced. The webhook and its tables stay dormant for a possible later step. This removes TEM-305 from the launch gate; it is recorded as post-launch.
4. **Signature: the final evidence-linked go/no-go.** Not recorded by this audit. It needs criterion 3 completed and every applicable `Blocked` row closed or covered by an explicit owner-approved scope change. Ticket closure alone is not evidence. Criterion 3 was read on 2026-11-08; the results are below and they are worse than a formality.

## Boundaries and limits

- No `mobile/src` change, no app behavior change, no store setting, no build, no deployment, no credential action.
- No legal drafting. `docs/legal/` is read only, and the legal owner keeps its own gates.
- No secret, token, `.env`, or credential value was read, recorded, or changed.
- App Store Connect was not signed in to.
- The ledger and this map record evidence, not release readiness. Historical test counts, archives, and console observations are not candidate evidence.
- The existing five-case native matrix is input to TEM-332, not a replacement for the candidate gates.
- `docs/tempo-app-store-code-readiness-checklist.md` is a narrower checklist and an input here, not a substitute for this map.
