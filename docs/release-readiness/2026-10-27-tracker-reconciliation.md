# Documentation and Linear reconciliation proposal

**Mode:** historical reconciliation proposal, with the current local follow-up checkpoint below. No Linear issue, website source, or external record was changed. The original source baseline was `main` at `de39ee289df63f933da855ae9c4a52863712fea8`. Use this file as a review list, not as publication approval; historical tracker statuses below were not refreshed in this follow-up.

## Current local follow-up checkpoint

- Owner approved production-state reconciliation for transfers/refunds and delegated safer email-link handling. Those choices are resolved, not questions for another owner round.
- Implemented and locally verified on the follow-up to published feature branch `3aaf6a7`: production-only bounded subscriber reconciliation and raw-session-link rejection while retaining PKCE/typed token-hash paths. See the current `tasks/todo.md` section for actual parent test evidence; older proposal statements about pending implementation/tests are historical.
- Code-defined server names and both required migrations are in `mobile/supabase/README.md`; no credentials were provisioned. Ordinary lifecycle reconciliation and database snapshot ordering are now implemented and locally tested. Provider setup, approved hosted deployment, live response/grace verification, client cutover and iPhone flows remain separate gates. Owner subsequently authorized the reviewed PR/main merge and development/preview OTA; no tracker or backend deployment is included.

## Confirmed anchors and limits

- `tasks/goal-questions.md:216–229` is the authoritative October 23 decision record; `:793–859` is the later October 26 record and owner follow-up. Preserve history. Add a concise current-status block after the latest section instead of rewriting older notes.
- `docs/legal/pre-launch-checklist.md` is a local checklist, not publication. It explicitly points to the separate website checkout and says the hosted pages remain 13+. The current website source is `C:/Users/ZEY/Desktop/tempo (1)/privacy.html` and `terms.html`; a public fetch still shows 13+ and effective July 15 / last updated July 18, 2026.
- The kept `.worktrees/claude/TEM-276-privacy-draft/docs/legal/` files are unpublished, dirty drafts. They contain 16+ wording, do not claim age verification, and are not counsel-approved. Do not copy them over website source blindly.
- `mobile/package.json`, `mobile/src/modules/revenueCat.ts`, and `mobile/eas.json` confirm billing integration is now in source. The owner Sandbox check remains pending. The branch contains a local, undeployed webhook implementation (`mobile/supabase/functions/revenuecat-webhook/`, migration `20261027012115_revenuecat_entitlements.sql`, and tests). `TEM-305` remains Backlog until that code is merged and reviewed and the owner gates are cleared.
- Linear status snapshots: TEM-181 In Progress; TEM-286 In Progress; TEM-321 In Progress; TEM-297 In Review; TEM-305 Backlog; TEM-278 Todo; TEM-322 Backlog; TEM-281 Todo; TEM-299 Backlog; TEM-273 Backlog; TEM-313 Backlog; TEM-153 and TEM-199 Backlog. TEM-318 and TEM-323 are Done. Recheck status before any later tracker edit.
- This work did not run tests or inspect credentials, `.env`, protected EAS/Supabase settings, or App Store Connect. Leave all test/build/deploy verification fields pending for the parent.

## Safe minimal document edits to propose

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

**Replacement draft for the 30-day sentence’s status, keeping the approved text itself intact:**

> The owner approved the 30-day rule on October 26. The following sentence is still proposed disclosure text, not in force: “If you sign up using only email and never verify it, we may delete your account after it has remained unverified for more than 30 days.” Do not ask the owner to re-approve the threshold. Keep deployment and scheduling held until the disclosure is reviewed and published; deployment plus dry run, live invocation, and recurring schedule each require separate explicit approval.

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
| **TEM-297 — In Review** | Refresh the evidence to say client purchase/restore code is present. Add that the owner Sandbox purchase/cancel/restore check needs an approved development build; keep result pending until run. | No secret values, no claim of successful live purchasing, no production launch, no issue closure before actual owner verification. |
| **TEM-305 — Backlog** | Keep Backlog until the local implementation (on this branch, not deployed) is merged and reviewed, and the owner gates are cleared. The implementing change defines the function slug, secret names, auth validation, migration, deploy command, sandbox test, and rollback. | Do not invent a webhook secret name or deploy the absent function. Keep the client key distinct from any server secret. |
| **TEM-181 — In Progress** | Align the issue with the current accepted scope: merged trial reminder/copy work, owner sandbox/device check still pending, Day 5 in-app banner parked. | Remove the rejected downgrade-paywall expectation; do not reopen the parked banner or change the status to Done before remaining checks. |
| **TEM-286 — In Progress** | Replace the stale “decision needed” language with the already-approved 30-day rule and exact eligibility scope. Record disclosure/counsel review and staged execution gates: deploy + dry run, then separate live-run approval, then separate schedule approval. | Do not ask again whether 30 days is approved. Do not deploy, live-run, schedule, or mark Done from this reconciliation. |
| **TEM-321 — In Progress** | Keep the feature hidden. Add the concrete iOS non-persistent WebView/account-boundary recommendation and state that visitor login/guest behavior, selected-plan moderation support, and the exact portal configuration remain unverified. | No account setup, plan purchase, portal enablement, identity sync, SSO, or assumption that moderation is included. Keep comments/submissions off until verified and separately approved. |
| **TEM-322 — Backlog** | Keep owner-only. Refresh the four business-item statuses only when the Account Holder checks App Store Connect; the issue’s last recorded incomplete status is from October 22. | Do not claim current dashboard status or enter credentials. |
| **TEM-281 — Todo** | Keep the owner’s recorded “labels stay; counsel reviews before launch” decision. Record counsel’s conclusion and link any resulting wording to the policy issue. | Do not ask to rename Anxiety/Fatigue now; no classification is inferred. |
| **TEM-299 — Backlog** | Keep pending legal/owner review of the final policy and App Store answers after the age and sensitive-category decisions. | Do not enter guessed categories or publish before sign-off. |
| **TEM-273 — Backlog** | Keep as a paid-launch owner action; align its linked checklist with the two plain-text EULA fields and current live ASC state. | Do not treat a `terms.html` URL as the custom EULA text or edit App Store Connect now. |
| **TEM-313 — Backlog** | Keep the owner-run store tracker pending. Tie each eventual answer to a reviewed source and a real owner status check. | Do not fabricate App Privacy, age-rating, export, business, or EULA answers. |
| **TEM-153 and TEM-199 — Backlog** | Mark audit outcomes **pending** until the assigned parent audits return. | Do not close, retitle, or infer missing integration work from their stale descriptions. |
| **TEM-318 and TEM-323 — Done** | No change proposed. | Do not reopen or include in the unresolved decision set. |

## Order of work after owner responses

1. Resolve age and counsel review, including the existing Anxiety/Fatigue classification question; keep labels unchanged unless counsel and owner later decide otherwise.
2. Reconcile approved legal text into the website source and app-repo copies; owner separately approves publication and verifies the live pages.
3. Complete approved development-build/Sandbox validation and capture actual results; keep server webhook work separate until implemented and reviewed.
4. Continue holding purge execution until the disclosure is live and the owner approves deployment plus dry run; request live and schedule approvals separately.
5. Complete App Store Connect owner actions and disclosures only from verified current policy/build facts.

No step above is already authorized by this proposal.
