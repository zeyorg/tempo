# Documentation and Linear reconciliation proposal

**Mode:** historical reconciliation proposal, with the dated post-merge checkpoint below. This documentation lane made no Linear or external changes; the parent separately read and updated TEM-286 as noted below. The original source baseline was `main` at `de39ee289df63f933da855ae9c4a52863712fea8`. Use this file as a review list, not as publication approval.

## Post-merge checkpoint — 2026-10-27

- Owner approved production-state reconciliation for transfers/refunds and delegated safer email-link handling. Those choices are resolved, not questions for another owner round.
- PR #169 is merged to `main` at `e17f2c9014e2f90f8b6cbb34f608503750b252bb`; OTA update `40469664872` for development/preview was reported successful. Parent's historical pre-merge verification was 1,554 unit tests, 43 browser tests, and 62 isolated-fixture pgTAP assertions. Root-checkout `npm ci` completed per owner note; this documentation lane did not rerun it or those checks.
- The listed backend deployment is authorized by the latest owner request. Hosted readback confirms both RevenueCat migrations are applied; all 29 previously matched history versions still match, RLS is enabled, the view and all three RPCs are invoker, and owner-read/service-role-write grants are verified. The later `20261027090655` grant migration is local-only in a separate Premium lane and was not applied. The webhook remains undeployed and the three required RevenueCat server secrets are absent. The earlier pre-apply finding of two local-only migrations/no drift is historical. Credential rotation is not authorized.
- One iOS development-profile cloud build is authorized but not started: sanitized preflight found the EAS development key family is `test_`, not `appl_`; existing signing remains active. Legal preparation/publication is authorized after unresolved age/counsel prerequisites. Purge deployment plus one count-only dry run is authorized only after the disclosure is public. Live deletion, scheduling, and credential rotation are not approved; do not request duplicate approval for the exact authorized steps.

## Confirmed anchors and limits

- `tasks/goal-questions.md:216–229` is the authoritative October 23 decision record; `:793–859` is the later October 26 record and owner follow-up. Preserve history. Add a concise current-status block after the latest section instead of rewriting older notes.
- `docs/legal/pre-launch-checklist.md` is a local checklist, not publication. A read-only fetch on 2026-10-27 showed the hosted pages remain 13+ and lack the 30-day notice. The current website source is `C:/Users/ZEY/Desktop/tempo (1)/privacy.html` and `terms.html`; the 16+ draft and counsel review remain unresolved.
- The kept `.worktrees/claude/TEM-276-privacy-draft/docs/legal/` files are unpublished, dirty drafts. They contain 16+ wording, do not claim age verification, and are not counsel-approved. Do not copy them over website source blindly.
- `mobile/package.json`, `mobile/src/modules/revenueCat.ts`, and `mobile/eas.json` confirm billing integration is in source. The owner Sandbox check remains pending. The webhook is merged; `TEM-305` and `TEM-286` are In Review in the latest parent status record.
- The parent read back production anonymous sign-in as off and posted/read back a TEM-286 comment on 2026-10-27 08:50 UTC (comment `0d966355-3784-41a3-b6f2-88d71659f82b`). This documentation lane did not write to Linear.
- Historical status snapshot: TEM-181 In Progress; TEM-286 In Progress; TEM-321 In Progress; TEM-297 In Review; TEM-305 Backlog; TEM-278 Todo; TEM-322 Backlog; TEM-281 Todo; TEM-299 Backlog; TEM-273 Backlog; TEM-313 Backlog; TEM-153 and TEM-199 Backlog; TEM-318 and TEM-323 Done. Recheck other issue statuses before any later tracker edit.
- The documentation lane did not rerun tests, inspect credential values, `.env`, protected settings, or App Store Connect. Use parent verification for the historical test counts; current hosted migration, schema/grant, webhook, and secret status is recorded above and in the owner runbook.

## Historical proposal drafts — superseded by the post-merge checkpoint above

The following drafts were prepared before PR #169 merged. Do not treat their baseline, status, or approval wording as current, or copy them without a fresh check.

### 1. `docs/native-upgrade/plan.md`

**Stale anchors:** lines 1–6 describe Expo SDK 54 → 56 and RN 0.81.5; lines 11–22 frame native development around SDK 56; Tasks 1–3 give version bumps for SDK 55/56.

**Minimal replacement draft for the title and opening status block:**

> # Historical Native Upgrade Plan (Superseded)
> This plan documents an older Expo SDK 54 → 56 upgrade and is not current build guidance. The checked app baseline is Expo `~57.0.31` / React Native `0.86.3`. Use the current scripts in `mobile/package.json`, profiles in `mobile/eas.json`, and the existing owner device checklist. Any EAS build is a cloud operation and requires explicit owner approval. Do not execute the old SDK 54 → 56 steps.

Keep the old body as historical context or archive it; do not spend time rewriting each obsolete step. Do not change product scope or restart the deferred Expo UI evaluation.

### 2. `docs/tempo-app-store-code-readiness-checklist.md`

**Stale anchors:** lines 3–5 carry the October 17 audit date/baseline and an outdated composite verdict; lines 9, 27–38 say the purchase SDK/flow is absent; line 33 assumes a downgrade paywall path; parts of the native section were audited against the older baseline. The current source audit is not a blanket re-verification of every archived finding.

**Minimal replacement draft for the opening status:**

> **Historical source audit:** 2026-10-17 at `996047b...`; this verdict is not the status of current `main`. Current source was checked at `de39ee2` (Expo `~57.0.31`, RN `0.86.3`). Refresh any source-sensitive checklist item against the current baseline before treating it as a confirmed gap. A RevenueCat client purchase/restore integration is present; owner Sandbox validation remains pending, and the server webhook work remains open. No production archive or owner device run is established by this note.

**Minimal replacement draft for the purchase/trial items:**

> RevenueCat purchase and restore code is present in source, but owner Sandbox purchase/cancel/restore verification is still pending (`TEM-297`, In Review). Server-side webhook entitlement verification is a separate open item (`TEM-305`, Backlog). Do not treat source presence as end-to-end or production verification. Keep the paid-release gate until owner Sandbox validation and server-side work are complete and reviewed. The Day 5 in-app banner remains parked; the downgrade paywall was rejected. Do not reopen either here.

Preserve the current `eas.json` distinction in the beta gate: production has beta unlock false; beta has it true. The owner deferred the beta policy/unlock decision until near release. Record it as a future gate only; do not change the config or ask for that decision now. Leave other audit findings marked historical/unverified until a current-source or device check is actually performed. Avoid copying old test counts forward.

### 3. `docs/legal/pre-launch-checklist.md`

**Stale or incomplete anchors:**

- Lines 8–15 correctly say the legal files are unpublished and public pages remain 13+, but line 13 still frames the 30-day threshold as awaiting owner review.
- Lines 19–30 head the RevenueCat section “not set up yet,” although the app source now contains billing integration.
- Lines 50–55 describe policy deployment and App Store Connect follow-up; line 53 says to link `terms.html` in the EULA field, which conflicts with `TEM-273`’s owner checklist that says the custom EULA fields take plain agreement text.
- Lines 56–60 say broad attorney review is not currently being pursued; clarify this separately from the specific counsel review needed for minimum-age and Anxiety/Fatigue wording.

**Historical wording proposal — superseded by the unpublished draft in `docs/legal/pre-launch-checklist.md`:**

> The owner approved the 30-day rule. The current exact disclosure draft is in `docs/legal/pre-launch-checklist.md` and remains **not published**. The latest owner request authorizes deployment plus one count-only dry run only after publication; do not request the same approval again. Live invocation and recurring schedule still require separate approval.

**Replacement draft for the RevenueCat heading/status:**

> ## RevenueCat — client integration present; owner validation and launch setup remain
> The app source now contains the RevenueCat SDK, entitlement lookup, purchase and restore paths. This does not prove configured Apple products, Sandbox behavior, or production readiness. `TEM-297` remains In Review pending the owner Sandbox check on an approved development build. `TEM-305` remains Backlog for server-side webhook verification. Keep paid activation held until the applicable owner checks and server work are complete.

Then replace the old “add SDK” item with the Sandbox owner check and keep dashboard/product configuration explicitly unverified unless the owner confirms it. Do not mark the client integration as live purchase readiness.

**Replacement draft for the EULA bullet:**

> Before paid purchasing goes live, follow `TEM-273`: paste the approved custom EULA text into the TestFlight → Test Information → License Agreement and App Information → License Agreement fields, if the owner still chooses a custom EULA. These are text fields, not a URL field. Recheck current App Store Connect state first. The free beta’s current Standard License Agreement status was only last recorded in the issue; it was not live-checked here.

Keep the privacy URL, App Privacy, age-rating, and legal review items pending; do not invent answers. Keep the website source path explicit. Preserve the existing separate deploy and purge approvals.

### 4. `docs/legal/privacy-policy.md` and the kept legal draft

The app-repo Markdown policy is a review copy, not the hosted source. It still has 13+ language, while the kept draft has 16+ language. Do not treat either as final or publish the Markdown file. After owner/counsel decisions, reconcile the approved text across the website HTML and the app-repo copies in one reviewed change.

**Proposed age sentence for counsel review only (not approved for publication):**

> Tempo is not directed at children under 16, and we do not knowingly collect personal information from anyone under 16. The App does not ask for your date of birth or verify your age at sign-up; eligibility is based on your representation in the Terms. If you believe a child under 16 has created a Tempo account, contact support@focustempo.app and we will delete it.

**Proposed Terms eligibility sentence for counsel review only:**

> You must be at least 16 years old to use Tempo. Tempo does not ask for your date of birth or verify your age when you sign up. By using the App, you represent that you meet this requirement and, if you are under the age of majority in your jurisdiction, that a parent or guardian has reviewed and agreed to these Terms on your behalf.

These sentences are draft inputs from the kept worktree, not legal advice or approval. Do not publish them until the owner resolves 13+ vs 16+ and counsel reviews the final wording. Do not add age verification or DOB collection without a separate decision.

### 5. `tasks/goal-questions.md`

Do not rewrite historical answers in `:216–229` or `:793–859`. Add one short “Current owner gates” block after the latest historical section so the next run has a single current pointer. Suggested draft:

> - Age: 16+ is the recorded unpublished draft direction; age-related publication was deferred, not newly rejected. Public pages remain 13+. Final wording/publication remains held. No signup DOB/verification exists.
> - Unverified accounts: 30-day rule approved; disclosure/publication still pending. Purge is undeployed and unscheduled. Deployment plus dry run, live run, and schedule have separate approvals.
> - RevenueCat: client integration is present; owner Sandbox validation is pending. Server webhook implementation remains open.
> - Featurebase: keep hidden; no Tempo identity sync/SSO. Participation and moderation controls are not verified.
> - App Store Connect owner steps and legal/store answers remain pending; no answers inferred here.
> - Device/build/test results remain pending until actually run.

Do not add a new test count or update the historical status of other worktrees/branches from this packet.

## Proposed Linear reconciliation (read-only proposal; no tracker writes)

| Issue / current status | Safe update proposal | Preserve / do not do |
|---|---|---|
| **TEM-278 — Todo** | Replace the stale evidence snapshot that says there is no SDK with current source facts. Record only the remaining owner confirmations (Premium feature list, project region, and paid-launch setup) and link the current sandbox/webhook gates. | Keep the recorded paid model, 7-day trial, three plan identifiers/prices, entitlement `tempo_premium`, and original-App-User-ID restore/transfer choice. Do not reopen these recorded choices or close while required owner confirmations remain. |
| **TEM-297 — In Review** | Client purchase/restore code is present. The latest owner request already authorizes one iOS development-profile build and Sandbox check; sanitized preflight found the EAS development key family is `test_`, not `appl_`, so no build has started. | No secret values, no claim of successful live purchasing, no production launch, no issue closure before actual owner verification. Do not request the same build approval again. |
| **TEM-305 — In Review** | Implementation is merged in PR #169. Both RevenueCat migrations are applied and verified; the webhook remains undeployed and the three required server secrets are absent. The later `20261027090655` grant migration is local-only in a separate Premium lane and was not applied. The earlier pre-apply result is historical. | Do not record secret values or reapply the two verified migrations. Credential rotation is not authorized; keep client cutover and the separate grant migration out of scope. |
| **TEM-181 — In Progress** | Align the issue with the current accepted scope: merged trial reminder/copy work, owner sandbox/device check still pending, Day 5 in-app banner parked. | Remove the rejected downgrade-paywall expectation; do not reopen the parked banner or change the status to Done before remaining checks. |
| **TEM-286 — In Review** | Record the approved 30-day rule and exact eligibility scope. The latest owner request authorizes purge deployment plus one count-only dry run after the disclosure is public; the live run and schedule still need separate approval. Parent read back production anonymous sign-in as off and posted/read back comment `0d966355-3784-41a3-b6f2-88d71659f82b` at 2026-10-27 08:50 UTC. | Do not ask again whether 30 days or the exact deploy/dry-run steps are approved. Do not live-run, schedule, or mark Done from this reconciliation. |
| **TEM-321 — In Progress** | Keep the feature hidden. Add the concrete iOS non-persistent WebView/account-boundary recommendation and state that visitor login/guest behavior, selected-plan moderation support, and the exact portal configuration remain unverified. | No account setup, plan purchase, portal enablement, identity sync, SSO, or assumption that moderation is included. Keep comments/submissions off until verified and separately approved. |
| **TEM-322 — Backlog** | Keep owner-only. Refresh the four business-item statuses only when the Account Holder checks App Store Connect; the issue’s last recorded incomplete status is from October 22. | Do not claim current dashboard status or enter credentials. |
| **TEM-281 — Todo** | Keep the owner’s recorded “labels stay; counsel reviews before launch” decision. Record counsel’s conclusion and link any resulting wording to the policy issue. | Do not ask to rename Anxiety/Fatigue now; no classification is inferred. |
| **TEM-299 — Backlog** | Keep pending legal/owner review of the final policy and App Store answers after the age and sensitive-category decisions. | Do not enter guessed categories or publish before sign-off. |
| **TEM-273 — Backlog** | Keep as a paid-launch owner action; align its linked checklist with the two plain-text EULA fields and current live ASC state. | Do not treat a `terms.html` URL as the custom EULA text or edit App Store Connect now. |
| **TEM-313 — Backlog** | Keep the owner-run store tracker pending. Tie each eventual answer to a reviewed source and a real owner status check. | Do not fabricate App Privacy, age-rating, export, business, or EULA answers. |
| **TEM-153 and TEM-199 — Backlog** | Mark audit outcomes **pending** until the assigned parent audits return. | Do not close, retitle, or infer missing integration work from their stale descriptions. |
| **TEM-318 and TEM-323 — Done** | No change proposed. | Do not reopen or include in the unresolved decision set. |

## Remaining work under the current authorizations

1. Resolve the minimum age and counsel review, including the existing Anxiety/Fatigue wording; keep labels unchanged unless counsel and owner later decide otherwise.
2. Reconcile approved legal text into the website source and app-repo copies. The latest owner request already authorizes publication after the legal prerequisites; verify the live pages afterward. No publication occurred in this reconciliation lane.
3. Complete the authorized development-build/Sandbox validation only after the protected key-family check passes. For RevenueCat, provision the three missing server secrets through the protected route and deploy only the webhook under the existing authorization; the two migrations are applied and verified, so do not reapply them. Capture the function and live-behavior readbacks.
4. Continue holding purge execution until the disclosure is live. Deployment plus one count-only dry run are already authorized after that prerequisite; request separate approval only for a live run and any schedule.
5. Complete App Store Connect owner actions and disclosures only from verified current policy/build facts.

This proposal itself grants no authority. The latest owner request separately authorizes the exact backend/development-build work, legal publication after prerequisites, and purge deployment plus one dry run after publication; it does not authorize live deletion, scheduling, or credential rotation.
