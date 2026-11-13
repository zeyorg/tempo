# TEM-338 and TEM-342 owner review

Status: Local drafts only. Publication and a live purge are not approved.

## Review text

- Privacy Policy: `docs/legal/privacy-policy.md`.
- Terms: `docs/legal/terms-of-service.md`.
- Local HTML review copies: `publication-draft/privacy.html` and `publication-draft/terms.html`. These use the candidate website checkout's page shells and render the full Markdown, including the provider table. They carry an explicit do-not-publish banner and an unset date. They are review artifacts, not approved deployment files. `py -3 docs/legal/publication-draft/render.py` regenerates these warning-bearing copies and deliberately refuses dated input. For publication, prepare separate HTML from the finally approved, dated Markdown and compare every section before copying to the actual website source; never deploy the review copies.
- The effective date is intentionally unset. The working choice is the publication date, accepted in conversation as a recommendation. Before applying it, check whether the promised advance notice or any other requirement calls for a later effective date, then obtain approval of the dated final versions and publication.
- The privacy draft combines the two unconfirmed-account passages. Its eligibility language follows the checked-in purge handler, including both the account and email-identity age checks. It describes activation as future, not as a current schedule.
- Both drafts now describe PostHog as conditional on its availability. The Terms also identify the public Featurebase board, consistent with the Privacy Policy and app source.
- The draft no longer claims that entering a health-related note is itself consent or that Article 9 consent has already been established. The applicable basis and condition remain unresolved, so this is not a complete legal-basis disclosure.
- Privacy section 4 now tells users to contact support before retrying an uncertain account deletion. This follows the current `UNKNOWN_DELETION_MESSAGE` in `mobile/src/supabase/auth.ts`; a confirmed failure and an unknown outcome are different cases. The current release candidate and support process still need verification.
- Privacy section 1 now mentions signup-event and corrected-email metadata where the signup route sends it. The separate website checkout's `api/loops.js` sends these fields, while its browser fallback differs. Live submission and historical Loops records have not been tested.
- The 13+ minimum in both drafts follows the later owner decision recorded in `docs/release/tem-313-asc-answers.md` on 2026-11-09. Older 16+ notes in the policy register are historical; the store rating and contractual capacity still need candidate-specific review.

## Decisions and evidence still needed

1. **PM-15:** Approve the unconfirmed-account paragraph. Recheck the deployed handler and scheduler state immediately before publication and activation. Confirm whether any advance notice or other safeguard is needed before activating cleanup. The 30 days in the draft is an eligibility age, not a claim that users received 30 days of advance notice.
2. **PM-04 and analytics:** Confirm the shipping build, consent control, event configuration and retention before relying on the conditional disclosure. Current source sets both `ANALYTICS_COLLECTION_ENABLED` and `ANALYTICS_CONSENT_UI_ENABLED` to false. A source check does not prove the configuration of a shipped build. Before enabling, confirm that the opt-in and withdrawal flow actually works and update the policy as needed.
3. **PM-02 closed 2026-11-13 by owner decision:** Anxiety and Fatigue are focus-distraction labels, not health data. No consent flow and no App Store Health row. The candidate consent text below is withdrawn. PM-17 and PM-18 lawful-basis wording for other purposes stays open. Previous note: **PM-02, PM-17 and PM-18:** Establish and document the applicable basis, special-category condition and any required consent mechanism before publication. The revised draft avoids claiming consent was obtained, but does not supply the missing condition. Do not infer consent from a policy statement alone. Recommended path for owner assessment: determine where UK/EU rules apply and whether entries actually qualify as health data; if they do, assess a specific, explicit and withdrawable consent flow as a candidate condition alongside an Article 6 basis, or identify another valid condition. This may require product changes and is not a conclusion that consent is the only option. Avoid claiming a condition exists until the actual flow supports it. The UK ICO describes separate Article 6 and Article 9 requirements: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/special-category-data/what-are-the-rules-on-special-category-data/. Philippine law has its own sensitive-data conditions: https://privacy.gov.ph/data-privacy-act/.
   - If explicit consent is chosen, the ICO describes a clear statement identifying the type of sensitive information and an opt-in that can be withdrawn. Merely entering an optional note is not proof of explicit consent. https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/special-category-data/what-are-the-conditions-for-processing/.
   - Candidate wording for a future, separately implemented choice: "I agree that Tempo may process health-related information I choose to enter in my notes to provide my focus-tracking features. I can withdraw this consent." This is a discussion draft only. It needs a defined withdrawal and deletion process, treatment of existing entries, a genuine alternative, accessibility and release-specific review before use. It is not evidence that the app obtains consent today.
4. **PM-13 and PM-16:** Confirm provider retention and deletion practices, local remnants, the monitored support mailbox and the identity-verification and rights-request process. Avoid assigning exact provider deadlines without evidence.
5. **PM-05, PM-14 and PM-21:** Check the live website and waitlist, historical records, applicable provider agreements and transfer safeguards. The current draft's conditional language is not proof of provider configuration.
6. **TM-01, TM-02, TM-03, TM-04, TM-06, TM-07 and TM-10:** Confirm age and capacity, the release subscription and trial, liability and governing-law choices, the promised change-notice process, and website scope. Review the full Terms, not only the edited paragraph.
7. Choose the effective date and update both last-updated dates to match the approved publication version. Review all remaining items in `policy-review-open-items.md`; this list does not close that register.

The owner decision in `owner-review-decision.md` records review without separate counsel. It does not approve these specific drafts or resolve unknown operational facts.

## Draft support and retention procedure

This is a proposed operating procedure, not evidence the mailbox is monitored or a verified identity method exists. TEM-331 and TEM-333 own the account-recovery and release gates.

1. Monitor `support@focustempo.app` for access, correction, deletion, withdrawal and complaint requests. Record receipt date, requested action and applicable response deadline in a restricted log. Do not record passwords, verification codes, tokens or more personal data than needed. Do not promise a fixed universal response time.
2. For account-specific records, assess whether identity is already sufficiently established. Where there is reasonable doubt, use a documented, proportionate identity check tied to the account and request only the minimum additional evidence needed. Never ask for a password, one-time code or Apple credential. Pause sensitive disclosure or deletion if ownership remains uncertain, and do not delay asking for needed information. A verified procedure and monitored mailbox remain to be confirmed. ICO guidance: https://ico.org.uk/media2/opbnrux3/ic-454988-l5z0-disclosure.pdf.
3. If account deletion has an unknown outcome, tell the user to keep their local data and contact support before retrying. Do not promise the account still exists or was deleted. A designated operator investigates under the separately approved recovery procedure. Do not send a destructive retry while the outcome or ownership is uncertain.
4. Explain that account deletion does not cancel an Apple subscription and may leave provider records, backups, logs and device copies described in Privacy section 4. For RevenueCat, use a separately verified identity and alias-safe provider process before deleting any customer record. RevenueCat says deletion is asynchronous and can affect a customer with multiple aliases; its v1 get-or-create endpoint is not a safe deletion check because it may recreate a customer. Do not infer that deleting a profile cancels billing or that a provider request has finished. Where a request cannot be completed, explain the reason and available complaint route as applicable. Provider reference: https://www.revenuecat.com/docs/dashboard-and-metrics/customer-profile.
5. For website signups, assess a verified removal or unsubscribe request against the actual Loops records and settings. Do not claim prior records were erased merely because signup forms were removed. For Featurebase, assess a removal request through the board/provider process; Tempo account deletion alone does not remove board content.
6. Log actions and provider confirmations without copying request contents or identifiers into public issue comments. Review the support process, response deadlines, identity verification and retention schedule against applicable law and actual operations before treating this procedure as active.

## Retention evidence to carry forward

| Data | Supported position | Still to verify |
|---|---|---|
| Unconfirmed email accounts | The deployed handler matched local source and has a 30-day age condition and 100-deletion cap. | Public notice, any advance notice, external schedules and approval for activation. |
| Account-linked activity and feedback | The draft describes active-system deletion and source-level relationships. | Current deployment, device behavior and provider copies. |
| Old/recovery device copies and local reminders | The draft discloses possible remnants. | Final candidate behavior, owner-specific cleanup and backup retention. |
| RevenueCat and Apple purchase data | The Tempo account-deletion handler does not establish deletion of provider purchase records; canceling an Apple subscription is separate. | Provider retention, alias-safe deletion and actual release flow. |
| Website/Loops signup data | The local site route sends email, source and group and may send signup-event metadata. | Live submission, historic records and retention; do not access personal records for this review. |
| PostHog | Current source has collection and its consent UI off. The draft describes the conditional intended flow. | Shipping candidate, provider settings and retention before enabling or making unconditional claims. |
| Logs, backups and Live Activity rows | The draft qualifies provider copies and production cleanup timing. A production metadata check found active daily Live Activity pruning and seven successful runs in the prior seven days. | Actual log retention and backup scope; recheck the deployed function conditions and job health before publication. |

## Publication and dry-run sequence

1. Recheck the actual website deployment path, current release candidate, live pages and app links. The historical website checkout is `C:/Users/ZEY/Desktop/tempo (1)`, with remote `zeydev/tempo-web` and tracked `privacy.html` and `terms.html`. Its `vercel.json` rewrites the homepage. This identifies candidate source files, not proof of which deployment currently serves the domain. Reconcile any changes from parallel release work without editing that work here.
2. Resolve the items above, set dates, freeze the exact draft contents and obtain the owner's approval of the full text and publication. Publish both pages only after that approval. Read both live pages back and compare content and dates to the approved versions.
3. Once the notice is public, verify that the deployed purge function and its authentication match the reviewed source. TEM-342 preauthorizes one counts-only dry run after publication. Send a POST that does not set `live` to `true`; keep credentials out of command history, logs and outputs. Check the response has `dryRun: true` and `deleted: 0`. Record only `scanned`, `candidates`, `deleted`, `failed` and `skipped` on TEM-342. Do not record account identifiers or credentials.
4. Review counts and failures. The handler stops after 100 candidates or 100 pages of 100 users, so candidates are not necessarily the total eligible population. A dry run does not test deletion.
5. Obtain separate explicit approval for the schedule and live run. Only then configure and verify the approved schedule and review the first live run's counts. Never treat a synthetic test as production evidence.

## Evidence captured 2026-11-13

- Linear TEM-299 is Done. TEM-338 and TEM-342 still require owner approval and publication. Their comments say the public drafts have no internal markers, not that the final wording was approved.
- The two live legal pages returned HTTP 200 and displayed July 18, 2026 as their last-updated date. Sign-up and paywall source link to the public legal URLs.
- A fresh HTTP fetch of the homepage found two form elements and two email inputs. It did not submit either form or establish whether Loops receives data. Cloudflare's RUM script appeared in the homepage and legal-page HTML; the Vercel insights reference appeared on the homepage. This does not establish script execution or provider settings.
- The public homepage HTML includes an `/api/loops` path and a fallback form handler. The separate local website checkout has a matching server route that sends signup events and correction metadata. This is evidence of available source paths, not proof of a successful production submission, the currently deployed server code, or what historical records remain.
- On 2026-11-13, the connected Supabase MCP pointed to a different project and was not used as evidence for Tempo. The CLI project list identified the Tempo project matching `mobile/supabase/config.toml`. Its function metadata showed `purge-unverified-accounts` ACTIVE, version 2, with JWT verification disabled; the downloaded handler and entrypoint matched local source after newline normalization. Secret metadata confirmed the scheduler secret exists without exposing its value or digest. A read-only `cron.job` query found zero jobs whose name or command matched the purge; this does not exclude an external scheduler. No user records were queried, and the function was not invoked.
- A read-only production metadata query also found the Live Activity cleanup and prune jobs active daily at 03:00 and 04:00 UTC. The deployed prune function definition contains sent-time, target-time and one-day conditions; the prune job reported seven successful and zero failed runs in the preceding seven days. This confirms job metadata and recorded run status, not the exact deletion time of any account's records. No token rows were inspected.
- On 2026-11-13, EAS listed iOS production build 38, created 2026-10-21 at commit `9511a5b16782bc9e9963bdf20a3f66890e717ea9`, as the latest production build. More recent listed iOS builds were development builds. This old production build does not verify the current release candidate or its analytics behavior. Release-candidate verification belongs to TEM-332 and TEM-333.
- Independent focused source review found no further mismatch in the unconfirmed-account notice or conditional PostHog wording. It reviewed Privacy SHA-256 `EEDD74D5EEFC58FE99CDCBD17A4BFDA4B3C3D93DA9F5A3AF13A3E682AE07F972` and Terms SHA-256 `3A2501163E03FAC9FDCD30ACCFBBD1A3794B47D88A8F862EA94DE87D89F950BE`. Privacy was subsequently edited to clarify uncertain deletion outcomes and conditional website signup metadata, so that review does not cover the current Privacy hash. This scoped review does not resolve the remaining decisions or approve publication.
- A follow-up focused review checked those two subsequent Privacy edits against the current app and website source and found no concrete mismatch. It reviewed Privacy SHA-256 `52CFC6636924B0A8247735BB6AD81D2C57A286A3541C43D10A3232E175BBB76C`. It did not establish live website behavior or settle the open legal and operational decisions.
- Local source `mobile/supabase/functions/purge-unverified-accounts/handler.ts` defaults to dry run unless the request body sets `live` to exactly `true`. Its response contains counts and its live path rechecks eligibility before deletion. The deployed handler matched this source on 2026-11-13, as recorded above.
- The project checkout was on `main` and four commits behind its recorded `origin/main`, with two unrelated untracked cache directories. The owner authorized working on main and preserving unrelated work on 2026-11-13. No fetch, pull, publication, provider change, dry run or purge was performed as part of this review.

## Featurebase DPA check, 2026-11-13

- The Tempo Featurebase workspace (tempo1) is on the Free plan. The dashboard has no DPA signing or acceptance setting.
- Featurebase's published DPA (https://help.featurebase.app/articles/6556750-data-processing-agreement) says it "is incorporated into and forms part of the agreement" with any customer that "signs an order, clicks to accept online terms, or uses the Services". Tempo uses the Services, so the DPA applies without a separate signature, and it includes the EU SCCs.
- Result: the privacy policy sentence "Tempo's use of Featurebase is governed by Featurebase's data processing agreement" is supported. No text change needed.

## Agent pre-approval, 2026-11-13

Claude completed a full read of both documents and found no open markers, contradictions, or unsupported claims after the fixes above. Agent approval of privacy-policy.md (sha256 341734681fbd...) and terms-of-service.md (sha256 3a2501163e03...). This is not legal advice or attorney review. Owner approval and the effective date are still required before publication.

## Lawyer-style best-practice audit, 2026-11-13

Supersedes the agent pre-approval above (files changed after it).

Applied:
- GDPR Art. 13(2)(f) and RA 10173 s.16(c): added a statement that no solely automated decisions with legal or similarly significant effects are made.
- RA 10173 IRR s.26 and NPC Circular 2022-04: every personal information controller designates a DPO. Replaced "has not appointed a separate DPO" with Zachary Yao as Data Protection Officer.
- GDPR Art. 13(1)(f): added a route to request information on transfer safeguards.

Owner decisions open:
- GDPR Art. 27 / UK GDPR Art. 27: a non-EU/UK controller offering the app to EU/UK users must appoint a representative unless processing is occasional. Continuous sync is not occasional. Options: appoint a paid representative and name it in Section 5, or accept the risk.
- GDPR Art. 8: where analytics relies on consent, some EU states set the consent age at 14 to 16. Tempo accepts users from 13. Options: keep analytics off by default for all (current opt-in) and accept the residual risk, or add an age check before the analytics toggle.

Owner decisions, 2026-11-13:
- Art. 27 EU/UK representative: owner accepts the risk for launch. No representative appointed. Revisit if EU/UK usage grows.
- Art. 8 analytics consent age: owner accepts the risk. Analytics stays opt-in.

Agent approval after audit: privacy-policy.md (sha256 95aa821146a3...) and terms-of-service.md (sha256 3a2501163e03...). No open review items remain in the text. Not attorney review. Owner approval and effective date still required.

## Final source-checked pass, 2026-11-13

Sources verified:
- UK DPA 2018 s.164A complaints: in force in full from 19 June 2026 (S.I. 2026/82); 30-day acknowledgement confirmed. https://www.legislation.gov.uk/ukpga/2018/12/section/164A
- GDPR Art. 13(1)-(2): every item is covered in the policy, including the DPO contact, safeguards copy route and Art. 22 statement. https://gdpr-info.eu/art-13-gdpr/
- NPC Circular 16-03 s.17: 72-hour notice to NPC and data subjects; full report within 5 days. https://privacy.gov.ph/wp-content/uploads/2022/01/sgd-npc-circular-16-03-personal-data-breach-management.pdf
- RA 10173 IRR s.26(a): every controller designates a DPO (secondary sources; official IRR page returned 403). NPC registration not triggered at Tempo's size.
- CCPA thresholds (5M revenue, 100k consumers, 50% from sale) per CA AG page updated 2026-08-28; Tempo is below them, so conditional wording is right. https://oag.ca.gov/privacy/ccpa
- Apple guideline 5.1.1(i): requires confirmation that third parties give the same or equal protection. Gap found and fixed in Section 3, with Apple and Google Fonts named as independent companies. https://developer.apple.com/app-store/review/guidelines/

Agent approval: privacy-policy.md (sha256 1ef6a0d75fa2...), terms-of-service.md (sha256 3a2501163e03...). Not attorney review.

## Final approval read, 2026-11-13

Full re-read of privacy-policy.md; terms-of-service.md unchanged since its full read. No new findings, no contradictions between the two documents, no open markers. Agent approval: privacy 1ef6a0d75fa2..., terms 3a2501163e03.... Not attorney review.

## Deep evidence pass, 2026-11-13 (code, production Supabase metadata, PostHog settings; no user rows read)

- Purge function code matches Section 4 wording: non-anonymous, email present, unconfirmed, exactly one email identity older than 30 days, 100 per run, dry run unless live:true. No purge cron job exists.
- Live Activity: deployed prune deletes when sent_at or target_at is over 1 day old; deactivation sets sent_at, so the "deactivated" trigger in the policy is accurate. Cron jobs active daily.
- All 9 public user tables cascade on auth user deletion, matching "linked records removed".
- Gap fixed: planned_reps (synced scheduled reps) were undisclosed. Added to Section 1.
- Gap fixed: user_entitlements (RevenueCat webhook entitlement status) were undisclosed. Added to Section 1 and the Supabase row.
- PostHog project: EU host, IP anonymization on, session recording off, autocapture off, no events ingested yet. Added "hosted in the EU" to Section 8.
Agent approval: privacy 7241d8188b63..., terms 3a2501163e03.... Not attorney review.
