# Tempo legal drafts — critical comparative audit

## Current continuation

N035: The observed App Privacy label omits Purchase History, which RevenueCat's official SDK guidance says to disclose. Privacy now distinguishes RevenueCat subscription analytics from disabled PostHog analytics. Release-specific label verification and an approved App Store change remain open.

Supabase Auth SMTP readback showed Resend configured; the drafts no longer describe configuration as hypothetical. This does not prove email delivery or agreement coverage.

Store readback confirms Apple's Standard License Agreement selection; liability and governing-law interaction remain under TM-04/TM-06. Drafts distinguish free preview/beta builds from the intended paid public release and qualify Free-plan log access. The current Privacy and Terms edits have not received an independent exact-version review. Provider deletion, transfers, sensitive-data treatment, trial and release-device checks remain open; the health research lane was rate-limited. See `policy-review-open-items.md` for evidence.

## Independent source follow-up

Current working source preserves a quarantine or pre-normalization recovery copy that account deletion does not explicitly clear. Privacy §1 now discloses that possible residual copy (N034); release-build behavior and a removal method remain unverified. Provider and health research do not establish a fixed individual-user deletion deadline or a mandatory separate opt-in. Details and sources are in `policy-review-open-items.md`; final Privacy changes postdate the independent review.

## Provider evidence map

Current public provider terms and code-backed flows are mapped in `policy-review-open-items.md`. Privacy §3 now identifies Expo's published possible update-request data; actual shipping behavior and applicable agreements are not confirmed. The health-data assessment remains conditional on actual content and applicable law. No independent or legal approval of these edits is claimed.

## Current retention evidence

The Tempo Supabase dashboard showed Free Plan and no scheduled project backups included. Supabase publishes one day of API/database log access for Free. Privacy §4 discloses the dashboard-access period, not universal deletion. Manual backups, other logs and RevenueCat retention remain unresolved; see the current checklist and PM-13/N021. No deletion or legal approval is claimed.

## Health and transfer clarification

Privacy §§1 and 8 now use a proportionate description of optional labels and notes and distinguish published provider transfer terms from verified coverage of Tempo's actual transfers. The prior separate-opt-in recommendation was premature: assessment of qualifying data and a suitable legal condition is still open. See `policy-review-open-items.md`; no legal approval is claimed.

## Provider follow-up — 2026-10-28

Privacy §8 now identifies the verified Singapore Supabase project region. Public vendor documentation provides possible transfer mechanisms and RevenueCat customer deletion procedures, but does not establish every applicable agreement, transfer, deletion timeline or operational procedure. Source confirms optional labels and free-text data that may concern health; special-category treatment remains open where applicable. See the current provider follow-up in `policy-review-open-items.md`. Owner confirms the support mailbox can respond. No legal approval or publication is claimed; older hash-specific reviews do not cover this revision.

## Current status — trial wording and owner decisions

Privacy `d4170159074ca4bda2ba26169bc4da46e93a4cc37cc01c0e387d14771ed8203a`; Terms `68bcda411ac7659bbc191520e1f5b819f01deecff75d5375cc76a4dc8a714bfd`. Privacy now distinguishes a possible Apple introductory trial from a complimentary beta grant. The latest independent policy review predates this small Privacy correction; earlier reviews cover earlier hashes only. The owner accepted the liability and Philippine-law approach; legal enforceability remains unverified. Store/build/provider facts and material privacy-law bases, retention and transfer questions remain open. Not ready for publication.

## Owner decisions — 2026-10-28 second pass (historical)

Final Privacy `65a9bf9ac05d311b97111b3c173442fd5abfa8dd7ef15633ce6dcdf0d8044c19`; Terms `4910affa64ad4b42883bcc53308f85275191f9eb8a05b5f0d3ccc83cf5d6bb51`. Owner chose all App Store countries and regions, Apple's Standard EULA, and the support address `support@focustempo.app`. Terms now describe Premium as paid, state that the Standard EULA controls the App license, and offer no free Premium. Apple's Standard EULA caps the Licensor's liability at $50 for the App license, which conflicts with the payment-based cap in Terms §9; this is open as N025 for owner decision. No app, website, store, provider, commit, or publication change was made.

## Current override — practical release-focused pass closed (2026-10-28)

Final Privacy `6ef287c5af4e5809bc9d15523c8ace993cef708895dc7da45f1001f1417e6d15`; Terms `efdfc029209a9d0f77e7b58d6c00122e37bc4bdd78d106d21bc5f83f94701cb4`. The one independent report was fully read and its SHA-256 verified (`c4532ad663d7be08490ec6a618c5531e1efc9a71a2320c219919ca0057e8d8ec`); both new text findings were applied under PM-26 and PM-31/N024: Website Privacy notices and UK complaint progress updates. Final Privacy postdates that review only by these parent-verified corrections. The App monetary cap was not expanded to Website claims; owner risk acceptance remains under TM-04. Waitlist removal is an accepted drafting assumption, not an unresolved drafting blocker. Historical-record deletion, legal bases, retention, transfers, operational duties and conditional store/app-flow concerns remain unverified. Drafting pass finished; no indefinite review, publication, compliance certification or ready-to-publish verdict. Initial-pass and older history below remain evidence only for their named versions.

User authorized local practical drafting plus one finite independent review. Privacy `e70deb317310426e23227cea93fae1cfefa74e2687389618d4d511a54d69b68b`; Terms `efdfc029209a9d0f77e7b58d6c00122e37bc4bdd78d106d21bc5f83f94701cb4`. Earlier clean cycles/QA apply only to older hashes. Waitlist removal is accepted as an explicit drafting assumption, not an independently tested action; historical-record deletion is not assumed. Draft changes address rights-request clarity, nonconsent, website scope/past-only Loops, provider accountability, no zero-payment monetary cap, non-exclusive forum, privacy precedence and change notices. Free-user liability is no longer capped by the paid-amount formula; this is an exposure tradeoff, not legal certification. Details and stable-ID dispositions are in the progress/open-items registers. One independent review is pending under `deleg_49238b07`; material operational/legal unknowns remain, and there is no publication authorization or release-ready verdict. Original audit and review history below remain historical evidence, not current-hash approvals.

## Verdict and scope

**Neither draft is ready to publish unchanged.** The Privacy Policy needs material factual and transparency repairs; the Terms need targeted contract and Apple-EULA repairs. The October draft is more recent than the July copies, but newer does not establish legal sufficiency, accuracy for a released build, or approval.

This is an informational drafting and source-code audit, **not legal advice, a compliance certification, or an attorney review**. Philippine counsel and, where applicable, EU/UK privacy expertise are needed for the jurisdiction-specific conclusions.

Reviewed the uncommitted October 25 drafts in the app repository's `main` checkout (HEAD `d1bd0fa`):

- `docs/legal/privacy-policy.md` (P below)
- `docs/legal/terms-of-service.md` (T below)

Compared with General-Legal/legal-templates, whose main ref resolved during this audit to `6d6805425eabd41bed86fc1e2ec51612760f716c`: GDPR-enhanced Privacy Policy, Terms of Use, Cookie Notice, and associated template descriptions. Checked selected main-branch application call paths and primary regulator/Apple sources. Also fetched both public policy URLs: they still serve July 18 / 13+ text, not the local October / 16+ draft.

No policy, code, publication, account, or configuration was changed by this audit. The only deliverable written is this report. Source inspection is not a device test or proof of deployed backend settings.

### How severity is used

- **High:** repair or resolve before publishing a policy for the affected feature/release.
- **Medium:** important precision, completeness, or contractual-operational issue; some depend on territories/features.
- **Conditional:** relevant only when a currently disabled feature is enabled or a specified build configuration is used.

A feature-specific concern does not by itself establish a current violation or imply every unrelated release must stop.

## 1. The GitHub repository is a checklist, not controlling law

Its privacy template assumes a US company; its Terms are a US-oriented **website** agreement, not a Philippine consumer iOS EULA. Both require tailoring. The template disclaimer itself says it is not legal advice and General Legal has not reviewed modifications.

Important defects/limitations in the comparison material:

- The GDPR template broadly says the US is not subject to an adequacy decision. That is overbroad without accounting for the EU–US Data Privacy Framework adopted in 2023 for participating US organizations. Do not infer any particular Tempo provider qualifies; verify the recipient, certification and covered processing.
- The Cookie Notice includes Flash cookies and optional advertising/session-replay language. These are not features Tempo should add merely to match a form.
- The Terms offer US arbitration, class/jury waivers, broad indemnity/release, and a no-support clause. None is automatically required for Tempo; the no-support clause cannot replace Apple's required developer-versus-Apple responsibility allocation.
- Default ages of 18, a US dollar liability floor, and California venue are template choices, not a legal conclusion for Tempo.
- Do not treat a generic sensitive-data sentence or accepting Terms as a substitute for a valid special-category processing basis or specific consent where required.

## 2. Privacy Policy findings

### P1 — High: the absolute health-data exclusion is not defensible as written

**Text:** P:20–37, particularly P:37: “What we do not collect … health … data.”

**Verified source:** `mobile/src/shared/constants/session.ts:26–27` offers Fatigue and Anxiety escape routes and an Anxiety urge category. `mobile/src/supabase/mapper.ts:45–55` maps reflection text, escape routes, ratings and parked thoughts into stored session records.

**Problem:** No HealthKit/sensor integration is not the same as no health-related information. User-entered labels and unrestricted reflections can reveal health information. Classification is contextual; this audit does not conclude every fatigue label is legally health data. The blanket exclusion nevertheless overpromises.

**Repair:** Describe the actual self-reported labels and free text, distinguish them from sensor/medical-record collection, warn against unnecessary sensitive disclosures, and have counsel determine GDPR Article 9 / RA 10173 Section 13 implications and appropriate controls. A non-medical-product disclaimer does not resolve the data classification.

**Template comparison:** user-generated input data; European sensitive-information provisions. RA 10173 Section 3(l) expressly includes health and education among sensitive information.

### P2 — High: the NPC exemption assertion omits a separate rule and asserts unverified facts

**Text:** P:120 says registration is mandatory “only” under listed size/risk thresholds and that Tempo meets none; P:121 treats COP designation as the general obligation.

**Primary source:** NPC Circular 2022-04 Section 5(A) separately says systems involving automated decision-making **or profiling** shall in all instances be registered. Section 2(L)'s profiling definition covers automated analysis of behavior/preferences, not just AI. Sections 6 and 8 address a submitted sworn declaration and DPO/COP roles.

**Verified source:** `mobile/src/shared/lib/recommendation.ts:191–230` evaluates session history, low-energy labels and failures to recommend recovery. `mobile/src/screens/DashboardScreen.tsx:176–177` uses the recommendation functions. `mobile/src/shared/lib/focusArchetype.ts:25–66` computes behavior-based classifications/scores.

**Problem:** This is enough to require a real profiling assessment, not enough to conclude registration is legally mandatory in this particular deployment. “Not AI” and “under 1,000 users” do not dispose of the question. Being eligible for an exemption is also not proof a sworn declaration was filed. DPO and COP are not interchangeable labels under the circular.

**Repair:** Remove the categorical exemption claim until counsel/NPC assessment and filing evidence support it. Verify the accountable person's actual designation. Keep internal threshold analysis out of the public notice unless it helps users and is accurate.

### P3 — High: future-tense uncertainty replaces required disclosure of current processing

**Text:** P:29,35,56–69,111. Website processing “depends on the active configuration”; transfer countries and safeguards likewise “depend on the provider.”

**Verified website source:** `tempo (1)/Tempo Landing.html:1214–1215` includes the Vercel insights script, and lines 20–22 request Google Fonts. Policy pages also load Google Fonts. These are concrete integrations even though source presence does not prove successful requests in every browser or establish their full processing behavior.

**Problem:** A publishable notice must describe the processing that actually happens, not tell users it still needs investigating. P:111 does not identify the actual transfer safeguards or how users can obtain them. Google's sign-in row is not an adequate explanation of third-party font delivery. Retention, hosting logs, IP/network metadata and email interaction tracking need an actual inventory.

**Repair:** Verify the served site's integrations, provider contracts/settings and network behavior; write current categories, purposes, recipients and applicable transfer mechanisms. Separate dormant future integrations into a clearly labeled limited statement or internal checklist. Do not restore the old unsupported claim that every provider has an accepted DPA or that no provider receives IP addresses.

**Template comparison:** automatic collection, communication-interaction data, Tracking & Other Technologies, European transfer safeguards. GDPR-style Article 13 transparency is the relevant benchmark where applicable.

### P4 — High: token collection is described with the wrong trigger and incomplete categories

**Text:** P:25 says a token is stored “If you enable notifications.”

**Verified source:** `mobile/src/screens/TimerScreen.tsx:486–556` starts an iOS Live Activity and registers its token without checking the app's notification preference. `mobile/src/supabase/pushTokens.ts:121–132` upserts activity ID, account ID, stable per-install device ID, token, APNs environment and timing fields. A supported native build, an issued token and a matching authenticated owner are prerequisites; anonymous users get no server row (same file:83–86,145–156).

**Repair:** Describe Live Activity-specific collection separately from ordinary notification permission. Disclose the device/activity identifiers and timing information, the purpose and applicable retention. No extra permission UI should be invented merely to fix the wording.

### P5 — High / build-dependent: “no subscription data” and “RevenueCat inactive” are too broad

**Text:** P:23,27,62; T:26,57.

**Verified source:** even the beta no-purchase branch records `onboardingPaywallChoice` (`mobile/src/app/AppRoot.tsx:478–484`). If an iOS RevenueCat key is configured, `mobile/src/modules/revenueCat.ts:300–311` loads/configures the SDK; lines 133–142 pass the account ID to `logIn`; lines 204–220 fetch customer/entitlement information. `AppRoot.tsx:408–413` calls these entitlement/customer lookups independently of the beta purchase bypass. `mobile/eas.json:24–27,34–37,44–47` has different beta/preview and production unlock settings.

**Problem:** Free access and no charge do not imply no plan-choice data, entitlement processing or RevenueCat identity transfer. SDK presence alone does not prove the currently installed TestFlight build has a configured key or that real purchases work.

**Repair:** Match the actual distributed build: distinguish card/payment details, purchase transactions, stored plan choice, entitlement status and SDK identity/device data. Verify configuration without exposing credentials. Do not enable purchases or change a build flag as part of a wording repair.

### P6 — High: retention and deletion coverage remains incomplete

**Text:** P:77–81. “As long as active” and clearing waitlist entries after “a reasonable period” leave much undefined.

**Gaps:** no usable retention periods/criteria for support communications, technical logs, tokens, feedback, backups, or billing records; no clear distinction between deleting a Tempo account and removing separate waitlist/provider records; no offline-device/cache explanation. The pre-launch checklist at `docs/legal/pre-launch-checklist.md:13–14` also records an approved but undeployed unverified-email cleanup rule absent from this draft. That rule is a future deployment gate, not proof current users are being purged.

**Repair:** Establish category-specific periods or meaningful criteria, backup isolation/expiry and narrowly justified legal-retention exceptions. A no-recovery-period promise can describe the user-facing account lifecycle without claiming every backup byte immediately disappears. Add the approved email-cleanup disclosure before that process is deployed, not after.

**Conditional analytics exception:** P:79 implies successful provider submission queues linked analytics deletion. `mobile/supabase/functions/delete-account/handler.ts:58–75` accepts `persons_found === 0` without requiring queued event deletion, with an explicit comment that unidentified events may remain; Auth deletion follows at lines 197–202. PostHog collection is hard-off in `mobile/src/shared/constants/posthog.ts:12–14`. Resolve this disclosed residual/code behavior before analytics launch; do not claim current analytics collection or rerun parked live tests.

**Template comparison:** Retention, backup archives and isolation, closing accounts. Exact fixed periods are not always necessary, but meaningful criteria are.

### P7 — Medium / jurisdiction-dependent: rights are listed, but the process is incomplete

**Text:** P:85–93 and purposes P:41–48.

**Problem:** No explicit complete-copy/export request instructions, proportionate identity verification procedure, response framework, refusal/escalation handling, or practical consent-withdrawal steps. The lawful-basis summary omits some stated processing, such as feedback/support, security logs and optional device functionality. Representatives for EEA and UK processing remain unresolved; small scale alone is not the Article 27 exemption.

**Verified source:** `mobile/src/screens/SettingsScreen.tsx:1073–1128` places rep-history export behind Premium. This is not automatically unlawful: a paid convenience export can coexist with a free statutory-request route. It is not itself a complete statutory portability process, and users must not be told that exercising an applicable privacy right requires Premium.

**Repair:** State a free email route for applicable access/portability rights, what it covers, proportionate verification, relevant timelines/exceptions and complaint channels. Explain how optional processing can be declined/withdrawn without deleting an account. Map actual purposes/categories to the applicable basis. Verify EEA/UK targeting and representative requirements rather than assuming either that a representative exists or that none is needed.

**US states:** the short California paragraph is not a complete state-law supplement if those laws apply. Assess thresholds/exemptions and markets before adding collection/disclosure tables, authorized-agent, correction, appeal or non-discrimination provisions. Do not copy a long irrelevant US supplement merely to fill space.

### P8 — Medium: the breach clause merges different legal tests

**Text:** P:127 uses one “likely to cause real harm” trigger and 72-hour promise for people and regulators across PH/EU/UK.

**Problem:** GDPR Articles 33/34 distinguish supervisory-authority notification (risk test; without undue delay and where feasible within 72 hours) from individual communication (high-risk test; without undue delay). NPC Circular 16-03 has a different notifiability test and its own notification rules. A stronger voluntary notification promise is possible, but should not be described as the single legal rule.

**Repair:** Use a concise commitment to notify affected people and regulators under applicable deadlines, with an internally documented jurisdiction-specific incident plan. Do not make “real harm” an accidental higher threshold for regulator reporting.

## 3. Terms of Service findings

### T1 — High if used as a custom EULA: Apple's minimum terms are not fully reproduced

**Text:** T:81–94 expressly asserts a custom EULA.

Checked against Apple's actual minimum terms, not the generic website template. The draft lacks or narrows portions including:

- developer responsibility for App/content and prohibition on conflicting Usage Rules;
- the volume-purchasing allowance alongside Family Sharing;
- explicit acknowledgment that Apple has no maintenance/support obligation;
- developer responsibility for other warranty-related losses/claims;
- third-party, possession/use and privacy-law claims, and possession/use infringement claims;
- the “terrorist supporting” country representation;
- **developer telephone contact**, in addition to name/address/email.

**Repair:** Have counsel reconcile the full Apple checklist. A Terms URL alone does not establish a custom EULA in App Store Connect: Apple requires plain text and selected territories. If no custom EULA is supplied, Apple's Standard EULA applies. The live App Store Connect setting was not checked. The privacy link also needs to work in the chosen public/plain-text format, not remain a repository-relative Markdown path.

### T2 — High: the local draft is not what users are linked to, and assent evidence is weak

**Text/source:** T:3–14,115,129; `mobile/src/screens/SignUpScreen.tsx:35–78,228–259`.

The local draft has an unset effective date and 16+ rule. Both public pages fetched during this audit still show July dates and 13+. Signup opens those public pages. The screen's “I agree” is display text; the inspected submit/OAuth handlers do not enforce acceptance state or record a Terms version. This is an evidentiary/formation risk, not a conclusion that every clickwrap requires a checkbox.

**Repair:** Publish only the approved public version, make assent language clearly refer to each signup action, and capture the accepted version/time across email and Apple routes. Keep privacy-notice acknowledgment distinct from consent to optional analytics or sensitive processing. Internal checklists must never enter the public page/EULA.

### T3 — High legal review: minors, zero-paid-user liability and forum are unresolved

**Text:** T:14,26,69–71,100.

- The 16+ minimum permits minors, while asserting a parent/guardian has reviewed/agreed. The source does not implement a guardian-assent process. Decide the intended contractual arrangement with counsel; absence of DOB collection is not by itself a reason to collect DOB or conclude the age rule is unlawful.
- The amount-paid liability formula can leave a free user with no monetary recovery under the cap. Fraud/gross-negligence/willful-misconduct carve-outs are good, but other non-excludable statutory/consumer liabilities need review.
- Makati venue and Philippine governing law need appropriate preservation of mandatory consumer rights and legally available fora abroad. This audit does not declare the venue clause inherently invalid.

**Repair:** Counsel should settle these together. Do not import the template's US age, dollar floor, arbitration or broad waivers as a shortcut. A contractual minimum age is not the same as the App Store's content-derived age rating.

### T4 — High for paid releases: account deletion and recurring billing are not joined up

**Text:** T:30 and77. `mobile/src/screens/SettingsScreen.tsx:938–959` warns about deleting data but not continued billing; subscription management is a separate block at lines 993–1017.

**Problem:** Deleting a Tempo account does not itself cancel Apple's subscription. The Terms separately describe Apple cancellation but do not explain this consequence at termination/deletion. Apple's account-deletion guidance expressly says to warn about continuing billing and help users cancel; do not unnecessarily prevent immediate deletion.

**Repair:** Add a clear statement and route to Apple's manage-subscriptions flow in the deletion journey and consistent Terms. Verify whether this affects the released build. Also replace the exclusively US Apple terms link (T:32) with an appropriate region-aware support/refund approach, preserving mandatory rights.

### T5 — Medium: core service and lifecycle provisions are thin

**Text:** T:6,45,51,57,77,109,115.

The agreement governs the iOS app but also discusses website services without a clear scope boundary. It does not clearly describe optional service changes/discontinuation, beta limitations, reasonable termination notice/urgent exceptions, access to data after suspension, or surviving provisions. The privacy notice lacks a corresponding clear approach to business transfers despite the Terms' assignment clause.

**Repair:** Add only realistic operational terms. Distinguish private journal content from submitted product feedback; if feedback will be reused to improve the product, a narrow feedback-use permission may help. Preserve the existing limited user-content license and no-training promise. Do not add an expansive perpetual license over private reflections.

### T6 — Medium: change notices need a usable process

**Text:** P:133 and T:115 say material changes receive prior notice, but timing, version availability and what users may do are unclear.

**Repair:** Choose a realistic notice rule, effective-date/version history process and handling of rejection/termination. If a change needs new consent, continuing to use the app is not a substitute for that consent. Confirm the in-app acceptance and website regeneration/deployment workflow matches the text.

## 4. Keep these strengths

- Plain language, identifiable operator and privacy contact.
- Named data categories/providers and an explicit no-sale/no-third-party-ads promise.
- User ownership and a limited service-purpose content license; no model training on logged content.
- Candid statement that age is not verified; do not silently add invasive verification.
- Separation of pseudonymous analytics IDs from account IDs in PostHog events, planned opt-in, and source-level hard-off flags.
- More realistic asynchronous deletion wording than the July “everything immediately” promise.
- Fraud/gross-negligence/willful-misconduct carve-outs and substantial Apple-specific structure.

These are useful foundations, not evidence that every legal or operational requirement is satisfied.

## 5. Recommended repair order

1. Inventory the actual released build and website data flows; resolve health-related inputs, tokens and billing/SDK status first.
2. Resolve sensitive-data basis, NPC registration/profiling and actual officer/filing status with counsel. Do not wait for an arbitrary user-count milestone.
3. Establish retention/backups, transfer mechanisms and a free privacy-rights process; write concrete disclosures from verified facts.
4. Resolve the custom-versus-standard EULA choice, Apple's missing terms, minors, consumer liability/venue and deletion/subscription handling.
5. Separate internal checklists, set an approved effective date, align both public documents and app assent paths, then publish only within the owner's approval and remaining legal gates.

Do not replace the drafts wholesale with the GitHub forms. The strongest result is shorter, accurate, product-specific language supported by real procedures.

## 6. Sources

### Comparison repository

- Repository: https://github.com/General-Legal/legal-templates
- Reviewed ref: https://github.com/General-Legal/legal-templates/tree/6d6805425eabd41bed86fc1e2ec51612760f716c
- Privacy: https://github.com/General-Legal/legal-templates/blob/6d6805425eabd41bed86fc1e2ec51612760f716c/templates/privacy-policy-gdpr/template.md
- Terms: https://github.com/General-Legal/legal-templates/blob/6d6805425eabd41bed86fc1e2ec51612760f716c/templates/terms-of-use/template.md
- Cookies: https://github.com/General-Legal/legal-templates/blob/6d6805425eabd41bed86fc1e2ec51612760f716c/templates/cookie-notice/template.md

### Primary sources opened during audit

- Apple minimum custom-EULA terms: https://www.apple.com/legal/internet-services/itunes/dev/minterms/
- App Store Connect custom EULA: https://developer.apple.com/help/app-store-connect/manage-app-information/provide-a-custom-license-agreement/
- Apple account-deletion guidance: https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/
- RA 10173: https://privacy.gov.ph/data-privacy-act/
- NPC Circular 2022-04: https://privacy.gov.ph/wp-content/uploads/2023/05/Circular-2022-04.pdf
- NPC registration FAQs: https://privacy.gov.ph/pips-and-pics/faqs/
- NPC breach rules: https://privacy.gov.ph/npc-circular-16-03-personal-data-breach-management/
- GDPR original regulation: https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng
- ICO transparency checklist: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/the-right-to-be-informed/what-privacy-information-should-we-provide/
- UK GDPR Articles 9,12,27,33,34: https://www.legislation.gov.uk/eur/2016/679/contents
- European Commission's 2023 DPF adequacy announcement: https://ec.europa.eu/commission/presscorner/detail/en/ip_23_3721

ICO guidance is marked under review following UK legislative changes. Jurisdiction-specific timelines and requirements must be checked for the actual release markets; this report does not certify an exhaustive current-law survey.

### User-facing pages fetched

- https://focustempo.app/privacy.html
- https://focustempo.app/terms.html

## Limits

No live Supabase/PostHog/RevenueCat settings, accepted DPAs, NPC filing evidence, backup/PITR settings, App Store Connect EULA/territory settings, or physical devices were inspected. No paid functionality, analytics collection, legal filing or publication was enabled. No build/tests were run because this audit changed no application behavior. Findings about code paths establish source behavior/configuration conditions, not successful network transfers in an installed build. This is not a comprehensive statutory or regulatory opinion.

## Live repair status — maintained separately from the original audit

The original audit above is preserved as historical evidence. This section tracks current dispositions and newly discovered issues; it must stay synchronized with the [detailed progress ledger](./policy-repair-progress.md) and [open-items register](./policy-review-open-items.md).

- Execution state: Incomplete; numbered Round 10 of 10 is complete. Lens A returned fix-first and Lens B block on exact frozen r19 Privacy `e54ab25548c5a8ad0e2ffcbccc46d4e376d69b389a079448ebbd909eb9b95c6c` / Terms `7e296931670d209b8d8747106f349eaebd20277b4f21d594972f0bc8db184bdf`. Reports were rehashed, fully read and parent-adjudicated. Current Privacy working copy is `fa0b3c0c5b07312549fec3d6931a1ab1bd84bb4b6a9299b86788cfb9691727fb`; Terms remains r19. The current post-review Privacy edits have not been independently reviewed. Previous `verify-post-r10.py` 78/78 applied to Privacy `4ba18f08c70a1c2aef49a9b0b8158e82b5daabb6a6a7088e573327748027bcbb`; subsequent 86/86 runs applied to earlier Privacy hashes `e406505b230982d2bba24d364d0c22c786be5600e3fbdc7138887aee7263cafb`. Current synchronized post-user-edit structural/content QA returned 86/86 on the current pair and trackers. Nine usable paired rounds (Rounds 2–10) are recorded; none is clean. The 10-round cap is exhausted; no convergence or publication is claimed.
- Every original P/T ID has an individual current disposition in the progress ledger's post-Round-10 stable-ID index. Applied draft wording is not legal approval; unresolved evidence includes lawful bases and sensitive-data condition, EU/UK scope/representative, provider settings and transfer safeguards, category retention, release configuration, EULA selection, age/capacity, assent/version evidence, stale public pages, one-year offer, website Terms scope, actual successor-transfer/notice handling, and liability review. No finding is closed merely because a marker or blocker was recorded.
- Owner clarification after Round 10: counsel is unavailable, so continue careful source-backed non-lawyer drafting without implying legal approval. Intended App Store display is 16+, and waitlist removal is planned. Apple age-rating guidance supports a higher rating reflecting an app's minimum-age policy, but the actual App Store Connect value is unverified and the rating does not verify signup age or resolve 16–17 contractual capacity. The current Privacy draft assumes no new waitlist sign-ups and discloses possible prior records; removal is not verified. A current read-only page fetch still shows a Waitlist heading/invitation, without proving a working form; the current permitted checkout lacks the earlier-cited website source files. Earlier source notes from an excluded worktree are not relied on for this update. Terms remains unchanged. Details and source links are in the progress/open-items ledgers. No Round 11 is authorized.

- Supplemental r5 Lens A retry: `review-r5-lensA-retry.md` (report SHA-256 `68bb554f6001bdc86bd84d5f9c53cff5524f94e4c7a2f9cc9dcee99032833416`) verified the exact r5 hashes and returned fix-first on Privacy only. LAR5-01's locally knowable optional-input behavior is now described in r15; its legal-basis decisions and LAR5-02…04/07…09 remain covered by PM-02/04/09/12/13/14/17/18/21/29. LAR5-05 was corrected in r6 but actual unsubscribe retention remains open; LAR5-06 and LAR5-10 were corrected in r13; LAR5-G01 adds waitlist consent/notice verification to PM-05/17; LAR5-G02/03 remain PM-01/22/23; LAR5-G04 is the new PM-30 production schedule gate; LAR5-G05 remains provider settings. The report did not substantively review Terms.
- Full paired independent review rounds completed: 9 usable pairs (Rounds 2–10); none clean. Round 6 A/B (`deleg_9518f4ae`) verified exact r14 hashes and returned full fix-first reports; r14 was superseded by r15, then r16. Round 7 A/B (`deleg_ec6a60f7`) verified exact r16 hashes and returned full reports (Lens A block; Lens B fix-first). Round 8 A/B (`deleg_858ba478`) verified exact r17 hashes and both returned fix-first. Round 9 A/B (`deleg_dc3058a0`) verified exact frozen r18 and both returned fix-first. Round 10 A/B (`deleg_273a4567`) verified exact frozen r19; Lens A returned fix-first and Lens B block. The current post-review Privacy copy was not reviewed. No usable clean paired verdict exists; consecutive clean rounds: 0. The 10-round cap is exhausted; do not dispatch another round.
- New findings N022–N024: N022 (R10-A05) is a source-confirmed app-managed legacy local-state copy; Privacy §§1/4 disclose the copy, merge/delete choices, and retry-on-next-launch behavior if local deletion fails, while PM-13 retention and released-build behavior remain open. N023 (R10-A09) is the source-confirmed stable local Live Activity install identifier that survives account deletion; Privacy §§1/4 disclose this, with retention after app removal open under PM-13. N024 (R10-A06) is the direct UK controller-complaint right; Privacy §5 identifies the support route and statutory response requirements under PM-31, but mailbox monitoring/operational handling and UK scope remain unverified. These local Privacy changes postdate r19 review and have no independent verdict.
- **Current new-finding dispositions (each N ID is explicit):** N001—Featurebase remains hidden; pre-enablement gate only. N002—Loops event/beta metadata disclosed; tracking and retention settings open. N003—homepage Vercel analytics disclosed; account settings open. N004—Cloudflare edge path/log disclosure applied; actual role, populated fields and retention open. N005—Google Fonts request metadata disclosed. N006—local state/sign-in sync/deletion reset disclosed; device-backup retention open. N007—planned analytics technical metadata disclosed; analytics remains source-disabled and shipped configuration open. N008—archetype/projection inputs distinguished; proposed tie-rule change rejected after source enumeration. N009—Quick Rep versus Plan Rep required/default input behavior corrected; legal bases remain open. N010—Cloudflare RUM categories disclosed; beacon execution/settings open. N011—feedback event disclosure applied; analytics remains disabled and release allowlist open. N012—trial-versus-immediate-charge wording corrected; actual store offer/eligibility open. N013—RUM landing URL/browser-memory metrics added; execution/settings open. N014—session-deletion tombstone ID/time disclosed; migration deployment and retention open. N015—unsupported Cloudflare own-site log attribution removed; customer-zone fields/retention unknown. N016—possible Supabase request/edge-log fields described with qualification; project fields/redaction/retention unknown. N017—local Apple trial reminder and account identifier disclosed; retention open. N018—custom-EULA plain-text preparation is a conditional internal gate; store selection unknown. N019—pre-schedule reminder-owner persistence and failed-schedule case disclosed; retention open. N020—account-deletion confirmation still overstates complete deletion; app-flow fix is out of scope. N021—absence of an in-app RevenueCat customer-deletion request disclosed; provider-side deletion/retention unknown. N022—legacy local-state copy, choices and failed-wipe retry disclosed; retention/release behavior open. N023—stable Live Activity install ID persistence after account deletion disclosed; retention after app removal open. N024—conditional UK direct complaint route and statutory response disclosed; UK scope and mailbox/process operation open. Evidence and complete owner/action detail are in the progress and open-items ledgers.
- **Round 10 A/B dispositions, individual IDs:** R10-A01 lawful-basis mapping remains counsel-gated; R10-A02 health/special-category classification and condition remain owner/counsel-gated; R10-A03 transfer map, contracts and safeguards remain unverified; R10-A04 category-specific retention remains unknown; R10-A05/N022 disclosure applied with retention open; R10-A06/N024 route disclosed with UK scope/process open; R10-A07 territorial scope/Article 27 representative remains open; R10-A08 Loops tracking configuration remains unverified; R10-A09/N023 install-ID disclosure applied with retention open. LB-01 publication-marker cleanup remains blocked; LB-02 telephone/custom-EULA choice is unknown; LB-03 Apple subscriber billing warning is an app-flow dependency; LB-04 public pages remain stale; LB-05 age/capacity needs counsel; LB-06 assent/version evidence is unverified; LB-07 one-year offer needs an owner decision; LB-08 website/waitlist Terms scope needs an owner decision; LB-09 liability-cap/consumer-rights review needs counsel. The full report evidence and exact dependencies are in the progress/open-items ledgers; none is marked fixed by this status record.
- Current root: `main` at `d1bd0fa645aa04b7324a74b5d562c2fb206dcd65`; pre-existing policy edits and untracked task files are preserved. A separate older dirty draft worktree was inspected and left untouched.
- Publication: Not authorized by this status section; both documents remain local unpublished drafts.
- Separate bounded follow-up phase: user activated a new phase, not Round 11 under the original brief. Read-only preflight completed at 2026-10-28 08:17 MPST. Cycle 1 and Cycle 2/3 were both parent-adjudicated clean on the same unchanged frozen pair; full reports, report hashes, reviewer hash evidence, and current-to-snapshot byte matches were verified. The two-consecutive-clean review-success criterion is met; no Cycle 3 was dispatched. Existing blockers remain open, and this is not legal approval or publication readiness. The 08:17 MPST preflight captured two Waitlist forms and email controls on the homepage; submission was not tested, and actual Loops records and App Store Connect rating remain unverified. Exact evidence is in the progress/open-items trackers.

### Repair change history

- Preparation: Created the live status section and links. No policy repair or independent review was performed by that preparation step.
- 2026-10-27, repair-loop intake: updated execution state and linked the initial P/T/subfinding ledger; no original finding disposition or policy change is claimed.
- 2026-10-27, round 1 source refresh: recorded current code, NPC/Apple primary-source and live-HTML evidence in the detailed ledger; added N001/N002. No policy edits or review verdicts are claimed.
- 2026-10-27, 23:47 MPST, round 1 evidence delta: corrected N001 to a future/pre-enablement gate after verifying `FEATUREBASE_FEEDBACK_ENABLED = false` and an empty portal URL; refined N002 and added N003–N005 from live HTTP headers/HTML and current vendor privacy documentation. No policy edit, verification or review verdict is claimed.
- 2026-10-27, later round 1 source delta: checked exact NPC/GDPR breach articles and current deletion/local-cache paths; updated P8a evidence and added N006. No policy edit or review verdict is claimed.
- 2026-10-28, round 1 drafting: applied the round 1 dispositions in policy-repair-progress.md to snapshot r1 (privacy 59bc41a2..., terms b01fff69...). Applied as drafting corrections (not verified by independent review): P1a, P2b, P2c, P3a, P3c, P4a, P4b, P5a, P6a, P6b (conditional clause), P6c, P6d (pre-enablement wording), P7a, P8a, T1a, T2c, T3a, T3b, T4a, T4b, T5b, T6a, N002-N006. Still open or gated: P1b, P2a applicability, P3b, P5b, P7b, P7c, T1b, T2a, T2b, T3c, T5a, T5c, N001. Review verdicts: none yet. No finding is closed.
- 2026-10-28, round 2 review: independent lenses A/B reviewed r2 (`deleg_328d775e`); both verdicts were fix-first. Findings and source checks are recorded in the progress ledger; edits proceeded to r3.
- 2026-10-28, round 3 review: independent lenses A/B reviewed r3 (`deleg_e539161d`); both verified their exact snapshot hashes and returned fix-first. R3A-01–R3A-19 and R3B-01–R3B-12 were individually adjudicated; supported local changes are in r5, while remaining owner/counsel/provider gates remain open.
- 2026-10-28, r5 revalidation: RA 10173 §§16–18 were read from the statutory text and Privacy §9 was expanded (R4A-01). Both policy files were rehashed and saved as `snapshot-r5/`; independent lenses A/B were dispatched as `deleg_dff6ecbb`. Reports pending. No publication, app-code change, commit or push.
- 2026-10-28, r6 evidence delta: reviewed the Loops waitlist handler and the documented pending production RLS check; narrowed the waitlist-retention and deployed-security claims (R4A-02/R4A-03) and added PM-29. Read-only fetches of the live Privacy/Terms pages confirmed the July 2026/13+ copy remains served. R6 hashes are in the live status; r5 review remains on the older frozen target and cannot count for r6.
- 2026-10-28, round-4 Lens B response on frozen r5 (`deleg_dff6ecbb`): verified report hashes and source evidence; verdict fix-first. Added R5B-01 for the live/local one-year Premium offer versus beta-removal discretion and reconfirmed the existing B-10/T5a website/waitlist scope decision. Owner intent remains unknown; no website copy, offer terms, or scope were changed. Added Terms markers TM-09/TM-10 only, producing r7 (Privacy `40a02c3bf737df4a8f8e3d7d229489fcb3d96129d8186b356803f8a25c590071`; Terms `2035c51b2f333ebf0075674091caa648b96fdf3ce5bbcc9aca9ad8c14e05938d`). Lens A's report remains outstanding; no paired verdict.
- 2026-10-28, r7→r8: added the source-supported future-analytics technical metadata disclosure (N007) to Privacy §1 after verifying the event allowlist and consent/identity gate; the analytics collection flag remains false. R8 hashes are in the live status; the snapshot is not independently reviewed. The initial Lens A response on r5 was found truncated with no report artifact, so Lens A alone was re-dispatched as `deleg_c6b8fa4c`.
- 2026-10-28, Round 5: read-only independent lenses A/B were confirmed dispatched as `deleg_a1a15bbb` on Privacy `3fdad8f99552b7f12e114266afe8c32b572b36b574d55387d6b26612816058d6` and Terms `2035c51b2f333ebf0075674091caa648b96fdf3ce5bbcc9aca9ad8c14e05938d`. Full report artifacts are pending at the r8 Lens A/B paths in the progress ledger; this round is not a clean verdict yet.
- 2026-10-28, Round 4 Lens A report recovery: the full fix-first report arrived in the completed `deleg_dff6ecbb` notification, although no separate report file exists. Parent reverified both frozen r5 hashes; R5A-01–R5A-11 and R3A-14 were source-adjudicated in the progress ledger. Round 4 is now a paired fix-first review, not clean.
- 2026-10-28, Round 5 r8 report adjudication: verified full A/B report hashes and exact r8 snapshot hashes; both lenses returned fix-first. Applied R8A-01–04 to the Privacy Policy in r12 after verifying the session goal/sync source path, Supabase Logging documentation, RevenueCat privacy disclosure and feedback-purpose consistency. R8B-01/07 remain app/product/counsel dependencies; R8B-02–06/08 remain owner/counsel gates. R12 self-QA: Privacy `9dcef1e6266b9c7776e31b2d7189a942b44e893c4a307f12f370ca3448198de2`, Terms `2035c51b2f333ebf0075674091caa648b96fdf3ce5bbcc9aca9ad8c14e05938d`; both CRLF; scoped `git diff --check` and structural marker/content checks passed. Round 6 pending; no clean round or publication.
- Round 6 dispatch: independent Lens A/B (`sa-0-aa196473`, `sa-1-af4c2e41`) were dispatched in `deleg_9518f4ae` on r12, then redirected to r14 before either verdict was accepted. Full r14 reports were later received and are adjudicated in the current status. The original r12 dispatch itself is not a verdict on r12 or r13.
- 2026-10-28, delayed Round-4 Lens A retry and r13 update: rehashed frozen r5 Privacy/Terms and the full retry report; report hash `68bb554f6001bdc86bd84d5f9c53cff5524f94e4c7a2f9cc9dcee99032833416`, fix-first on Privacy only. Adjudicated LAR5-01…10 and LAR5-G01…05; applied the session-field inventory and Premium-export/right-request clarity in Privacy, qualified the source-defined cleanup schedule, added PM-30, and expanded PM-05/16/17/18. Saved r13: Privacy `0bf08fb73ff59553a5544cd8312f67cfc78d9000d1457b3103108a840510ae99`; Terms unchanged `2035c51b2f333ebf0075674091caa648b96fdf3ce5bbcc9aca9ad8c14e05938d`. Both files remain CRLF and unpublished. Round-6 r13 steering was queued for both live reviewers; acceptance/reports are pending. Four paired reviews remain complete, all fix-first; clean rounds 0.
- 2026-10-28, Round 6 reports and r15 corrections: both independent r14 reports were verified by SHA-256 (Lens A `81b4192c57b58dd6d8d2fd29d42ecd58fbb2df43447cdb0fa569a619b9e22978`; Lens B `4fda676523df828ce8d51fc1b4556b479c65a5e3914049bbb8202007ad5fc64c`) and both returned fix-first on exact r14 hashes. Parent source-checked each finding. Applied r15 corrections for separated archetype/projection inputs (N008), Plan Rep versus Quick Rep goal behavior (N009), Cloudflare RUM disclosure and provider rows (N010), planned `feedback_sent` event (N011), and trial charge timing (N012). Rejected only the reviewer-proposed Mind-Wanderer tie-rule change because the earlier Quick-Slip branch has precedence; 125 count combinations matched the retained wording. Reconfirmed the deletion-warning, developer-phone, stale-public-pages, one-year-offer, website-scope, and native-assent findings as existing owner/product/publication dependencies; no app code, website, provider setting, store setting, publication, commit, or push was changed.
- r15 source/self-QA checkpoint: Cloudflare RUM documentation and Apple subscription, account-deletion, cancellation and Minimum Terms pages were read on 2026-10-28. Raw public HTML GETs returned HTTP 200 and showed the Cloudflare beacon script on the homepage and both legal pages; no JavaScript or RUM request was observed. Current public Privacy/Terms fetches still show July 15/18 text and the 13+ Terms. Privacy hash `f820d65c63b6822eb519be0a53ab4f54bdb94f933e6db60d10950d9499f0eee0`; Terms hash `5e0c9b202ad0bc1b06567438b691d4987a38acb7f76ab12cfea6166903d90ac4`. Both are 183/127 CRLF lines and match `snapshot-r15/`. Targeted content checks passed. Round 7 remains to be dispatched; no clean round or publication is claimed.
- 2026-10-28, r16/N013: after reading Cloudflare's official RUM field inventory, added the landing-page URL and browser-memory metrics (where available) to Privacy §1. This is a source-backed completeness correction; beacon execution and account settings remain unverified under PM-06. Privacy `e95fb21c8183869982d42c27a35111010ba9c65c675be4a33543c8dbd3372f10`; Terms `5e0c9b202ad0bc1b06567438b691d4987a38acb7f76ab12cfea6166903d90ac4`; both 183/127 CRLF lines, matching `snapshot-r16/`. Round 7 remains undispatched; clean rounds 0. Post-r16 targeted checks and tracker synchronization are recorded in the progress ledger.
- 2026-10-28, Round 7 dispatch: read-only independent lenses A/B were dispatched as `deleg_ec6a60f7` (`sa-0-cbe74dad`, `sa-1-911e5bd3`) on the exact r16 hashes. Full reports and report-hash verification are pending; no verdict or clean round is claimed.
- 2026-10-28, Round 7 report receipt: the full A/B report artifacts were rehashed and read; both echo the exact r16 policy hashes. Lens A `review-r16-lensA.md` SHA-256 `c4b7ad24a0eaa7bd7dfdcbf2c4a072b35acd51bbc6c829bb2f28bed28f9dd93b` returned block; Lens B `review-r16-lensB.md` SHA-256 `7b3e97ad7060e88db46fec8d1674c89459008270c40431384dc5f4c691ebc822` returned fix-first. Parent verified the tombstone implementation/migration, Supabase log field reference, Cloudflare Privacy Policy scope, Privacy's internal PM-16 note and Apple's deletion guidance. Source-supported corrections are being applied in the next local snapshot; all remaining account, counsel, live-publication and app-flow gates remain open. No convergence, app-code edit, site change or publication.
- 2026-10-28, r17 correction checkpoint: parent adjudicated all Round 7 findings and applied source-supported edits for N014–N016 and R7A-08/R7B-02. Current hashes are Privacy `d17461a8bd9b3eec9a6babcc5569e3369e5ace75975112bc8d6c11be23f251b6` and Terms `3374d344a1f956a0d60bdd9caf77153ebc50d8a19e169b25ec73b52e1ada2f92`; the frozen r17 copies match. Six paired reviews remain complete, none clean; Round 8 pending. All counsel, provider, owner and app-flow blockers remain open; no publication or convergence is claimed.
- 2026-10-28, Round 8 dispatch and receipt: two read-only independent lenses were dispatched as `deleg_858ba478` (`sa-0-cf2ddc45`, `sa-1-c562bfda`) on the exact frozen r17 policy hashes. Parent read both complete reports and verified their SHA-256 values: Lens A `f26bb69d26d35478cf409f81dcd054dc75a42fae6e7cc16093381c676399773c`; Lens B `0d3809ecff5e8880ce5bddc3a0ed62bd4d0bfdbf5470f42879281f8cc65c81ef`. Both returned fix-first. The duplicate label N017 was resolved as N017 (trial reminder/account identifier left after deletion) and N018 (conditional custom-EULA plain-text output gate). Parent verified the local source path, Apple's current App Store Connect custom-EULA instructions, account-deletion guidance, current live policy pages, and the source-backed seven-day paywall copy; details are in the progress ledger. The N017 Privacy correction is applied in r18; cleanup/retention under PM-13 remains open, and TM-03 remains unverified against actual store offer settings. Seven paired rounds are complete; clean rounds: 0. No publication or convergence is claimed.
- 2026-10-28, Round 9 report receipt: independent lenses A/B reviewed the exact frozen r18 hashes under `deleg_dc3058a0` (`sa-0-e1f581b1`, `sa-1-85d80041`). Parent rehashed both complete artifacts and read them in full: Lens A `review-r18-lensA.md`, `bd5ab286641a0af0e5b5759eadbd1abb705b71bc32c7d86f278c2a1c8e21922a`; Lens B `review-r18-lensB.md`, `afabca540313a16ebb55c0f565ca039c59ba1cb1c8a9107b7e852a547c08844b`. Both echo the exact r18 file hashes and returned **fix-first**. New provisional N019–N021 are mapped in the progress ledger; full source adjudication and any supported policy correction remain pending. Eight paired rounds complete, none clean. No policy/app/site/store/provider changes, publication, commit, or push resulted from report receipt.
- 2026-10-28, Round 9 parent source adjudication and r19 draft: verified N019's pre-scheduling device-local owner-ID write and failure persistence in `AppRoot.tsx`, `trialReminder.ts`, and `trialNotices.ts`; applied a conditional disclosure in Privacy §§1/4, retaining PM-13 because cleanup timing remains unknown. Verified N021's separate RevenueCat customer-deletion gap from the account-deletion handler, SDK identity path, scoped source searches and current RevenueCat API/privacy documentation; added a narrow Privacy §4 disclosure while leaving provider settings/contract/lifecycle unresolved under PM-11. Narrowed Terms §10 by naming possible device-local, provider, backup and log copies and cross-referencing Privacy §4, without resolving their retention. Confirmed N020 and R8B-01 are in-app deletion-flow issues; no app code changed. Frozen r19 hashes are recorded above and byte-match; full r19 self-QA passed 73/73; independent review remains pending.
- 2026-10-28, r19 self-QA: after correcting the live audit's r18 Terms digest and reconciling current tracker sections, `verify-r19.py` returned `SUMMARY: 75/75 checks passed`, exit 0, on the frozen Privacy `e54ab25548c5a8ad0e2ffcbccc46d4e376d69b389a079448ebbd909eb9b95c6c` / Terms `7e296931670d209b8d8747106f349eaebd20277b4f21d594972f0bc8db184bdf` pair. Full check categories and output path are in the progress ledger. This does not constitute independent review or legal approval; Round 10 review is the next gate.
- 2026-10-28, Round 10 dispatch: read-only independent A/B lenses were dispatched as `deleg_273a4567` (`sa-0-5ba254cd`, `sa-1-e77684a6`) on the exact frozen r19 hashes recorded above. Lens A covers Privacy/data-flow/statutory transparency; Lens B covers Terms/Apple/consumer rights/cross-document consistency. Both are instructed to perform fresh broader gap searches beyond the original audit, read current primary sources, write full scratch reports, and make no edits. The dispatch was confirmed; both reports/verdicts remain pending.
- 2026-10-28, Round 10 report receipt: both artifacts were rehashed and read in full; they echo the exact frozen r19 Privacy/Terms pair. Lens A `review-r19-lensA.md` SHA-256 `2ed13577d94b5a33c39102bd75ef310cd7e2c8bb7da5c67818a32cb307763cd2` returned **fix-first**; Lens B `review-r19-lensB.md` SHA-256 `9c06bebd6331c1a547cc7e5dda1dd3bf33f42981ecd1dcf42f2cdcf84d2085a8` returned **block**. No clean verdict resulted.
- 2026-10-28, Round 10 parent source adjudication: applied supported Privacy disclosures for N022 (retained legacy local-state copy and local-wipe retry), N023 (stable Live Activity install identifier persisting after account deletion), and N024 (direct UK controller-complaint route with PM-31 process gate). Checked the local source paths and UK GDPR/DUAA/DPA commencement sources. Expanded PM-13 to include local-copy/install-ID retention. R10-A01–A04, A07–A08 and LB-01–LB-09 remain blocked or dependent on owner/counsel/provider/store/app-flow evidence as detailed in the progress/open-items trackers. Current Privacy hash differs from reviewed r19 and is not independently reviewed; Terms still received a block verdict. Round 10 exhausts the cap; no Round 11, publication, app-code edit, website edit, commit or push.
- 2026-10-28, post-Round-10 owner clarification: user states intended App Store display is 16+ and that the waitlist will be removed. Added the distinction between an intended Apple age-rating override, unverified App Store Connect configuration, and unresolved 16–17 contractual capacity; recorded waitlist removal as future work, not completed. No original audit text or policy body was changed; Round 10 cap remains exhausted.
- 2026-10-28, user-authorized Privacy update: current Privacy hash is `e406505b230982d2bba24d364d0c22c786be5600e3fbdc7138887aee7263cafb`. It assumes no new waitlist/beta sign-ups, retains a conditional prior-record disclosure, and states the intended 16+ App Store display without implying age verification. The current edit is post-review; focused QA passed 11/11, while the prior 78/78 gate is stale for this hash. Terms and website source were not changed; no Round 11 is authorized.
- 2026-10-28, bounded follow-up phase preparation: the user asked for a separate finite review phase and a prompt to run it. Proposed ceiling is 3 full paired A/B cycles, with two consecutive clean cycles on the same unchanged pair required for success; stop incomplete at cycle 3 with no auto-extension. This does not change the original 10-round brief or authorize Round 11 within that run. No reviewer has been dispatched. The fresh live-page baseline and constraints are recorded in the progress, open-items and pre-launch checklist.
- 2026-10-28 08:17 MPST, separate bounded follow-up phase started: baseline hashes matched; public HTML preflight found two waitlist form elements and email controls, but submission was not attempted. Store/Loops account facts remain unverified, and no policy text changed. Cycle 1 was dispatched as `deleg_fbefa120` to Lens A `sa-0-45741517` and Lens B `sa-1-33229096`; reports were pending at that checkpoint. The original Round 10 cap remains closed.
- 2026-10-28 08:34 MPST, Cycle 1 parent adjudication: both full reports were read and their SHA-256 values verified (Lens A `671e3bec353da44abf3bb9cb599c599f7e8bd2f70c3fac3cbe0710af6d012be7`; Lens B `dca391ecfb3724ebe5e06ed982b7002a511874af29cc8a356c0d72bce5475e25`). Both reviewed the exact frozen Privacy/Terms hashes; current policy bytes still match the snapshot. Neither found a new substantiated actionable issue, and all 60 matched stable IDs in the reports were already in the open-items register. Cycle 1 counts clean (1/3 cycles, streak 1/2); no policy text changed. Previously tracked blockers remain open; no legal approval or publication readiness is claimed.
- 2026-10-28 08:49 MPST, Cycle 2 parent adjudication: both full reports and report SHA-256 values were verified; reviewers' pre-review and post-review hash evidence confirms the exact same frozen pair as current policy bytes. Lens A's report header contains a transcribed Privacy hash typo, but its transcript shows the correct hash before review and after report creation; no issue was hidden or substituted. Both lenses found no new actionable in-scope issue, and all 63 matched IDs in the reports already exist in the open-items register. Lens B's `BLOCK` refers to pre-existing blockers, not a new finding. Cycle 2 counts clean (2/3 used, clean streak 2/2); bounded review-success criterion met, so no Cycle 3 was dispatched. Existing blockers remain open; this is not legal approval or publication readiness.
