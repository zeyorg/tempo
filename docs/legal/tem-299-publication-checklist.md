# TEM-299 publication checklist and open-marker disposition

> Historical checklist. For the current TEM-338 and TEM-342 decisions, source checks, and publication sequence, use `tem-338-342-owner-review.md`. The owner accepted review without separate counsel on 2026-11-09 and the PostHog DPA was signed; older statements below that say otherwise are superseded. The marker tables remain an evidence index, not proof that a listed issue is resolved.

**Status:** Not publishable yet. This is an AI-assisted completeness check, not legal advice.

**Base:** `main` at `7b46004`, plus the policy and Terms edits in this branch.

**Legal operator:** Zachary Yao, operating as Tempo. Vicki Yao manages the App Store account and is not the legal operator. Use Zachary Yao in the DPA, policy, Terms, and App Store privacy answers. Use Vicki Yao only where the App Store account holder must be named.

**Publication note:** The public drafts no longer contain `[OWNER REVIEW: ...]` markers. The marker tables below are an evidence checklist for launch operations, not fields you need to fill in the text.

## What the owner actually needs to do

1. Approve the final policy and Terms text.
2. Update the App Store privacy label: Purchase History (no Health row, owner decision 2026-11-13), plus analytics rows only if PostHog is on.
3. Publish through TEM-338.
4. Decide the analytics sequencing: enable analytics before publishing the analytics-on policy, or keep the policy conditional.
5. Decide whether to accept the legal risk without an attorney.

Everything else below is evidence or optional provider confirmation.

## Bottom line

The drafts are now internally consistent for the release configuration. Publication is still blocked by unresolved provider facts, production checks, legal judgments, and the unsigned PostHog DPA. The markers below are the audit trail. Do not remove a marker just to make the document look finished.

## A. Privacy Policy markers

| Marker | Topic | Status | What closes it | Blocks publication? |
|---|---|---|---|---|
| PM-01 | Controller identity and territorial scope | Open | Confirm the controller wording and EU/UK scope with the owner or an attorney. | Yes |
| PM-02 | Anxiety, Fatigue, and health-related entries | Closed 2026-11-13 | Owner decision: the labels are focus-distraction tags, not health data. No special-category condition or consent flow. | No |
| PM-03 | Subscription data and trial | Draft resolved | Confirm the App Store offer, trial eligibility, and release build. | Yes |
| PM-04 | PostHog analytics disclosure | Draft resolved | Sign the DPA, enable collection, and approve the consent UI. | Yes |
| PM-05 | Website waitlist | Open | Remove the live waitlist and verify the forms are gone. | Yes |
| PM-06 | Cloudflare RUM | Open | Confirm whether the beacon runs and what the Tempo zone logs. | No, but disclose accurately |
| PM-07 | Personalization and profiling | Open | Complete the NPC Circular 2022-04 assessment. | Yes |
| PM-08 | Expo update metadata | Open | Confirm the Expo agreement and the actual request fields. | No |
| PM-09 | Supabase and website logs | Open | Confirm populated log fields, redaction, and retention. | Yes |
| PM-10 | Business transfer | Draft resolved | Owner and attorney review of the successor clause. | Yes |
| PM-11 | RevenueCat identity and payload | Open | Confirm the SDK payload and the pre-sign-in identity behavior. | Yes |
| PM-12 | PostHog deletion residual | Draft resolved | Accept the zero-person residual and verify the live deletion flow. | Yes |
| PM-13 | Retention, backups, and local copies | Open | Document provider retention, backup retention, and local-copy cleanup. | Yes |
| PM-14 | Loops historical records | Open | Confirm whether any records remain and their retention. | Yes |
| PM-15 | Unverified-email cleanup | Open | Deploy the cleanup and schedule it, or keep the conditional wording. | No |
| PM-16 | Rights-request workflow | Open | Confirm the mailbox, verification, timelines, and no-fee route. | Yes |
| PM-17 | Legal bases | Drafted 2026-11-13, awaiting owner approval | Privacy §5 gives one basis per purpose. No attorney review; owner accepts that risk on approval. | Yes, owner approval |
| PM-18 | Other processing bases | Drafted 2026-11-13, awaiting owner approval | Live Activity, personalization, RevenueCat: contract. Feedback, logs, fonts, Expo: legitimate interest. Analytics: consent. | Yes, owner approval |
| PM-19 | CCPA/CPRA | Open | Attorney review of California scope and rights. | Yes |
| PM-20 | Children and age rating | Open | Confirm the App Store 13+ setting and the no-verification disclosure. | Yes |
| PM-21 | International transfers | Open | Confirm DPAs, SCCs, and processing locations for every provider. | Yes |
| PM-22 | NPC registration and profiling | Open | Owner and attorney review of the NPC position. | Yes |
| PM-23 | Privacy officer and NPC contact | Open | Name the privacy officer and provide the NPC contact details. | Yes |
| PM-24 | Breach notification procedure | Open | Document the incident procedure and the jurisdiction-specific tests. | Yes |
| PM-25 | Breach contact | Open | Provide the designated contact for Philippine notices. | Yes |
| PM-26 | Change notice | Open | Confirm the in-app and website notice workflow. | Yes |
| PM-27 | Resend | Open | Confirm the SMTP account, delivery, and DPA. | No, but disclose accurately |
| PM-28 | Provider scope | Open | Confirm the RevenueCat and Supabase roles and payloads. | Yes |
| PM-29 | Row-level security | Open | Verify the deployed policies and transport controls. | Yes |
| PM-30 | Live Activity pruning | Open | Verify the production cron jobs and run history. | Yes |
| PM-31 | UK complaint route | Open | Confirm mailbox monitoring and the statutory response workflow. | Yes |
| N034 | Recovery copies | Open | Verify the cleanup on a device and document the residual copies. | No, but disclose accurately |

## B. Terms markers

| Marker | Topic | Status | What closes it | Blocks publication? |
|---|---|---|---|---|
| TM-01 | Age and capacity | Open | Attorney review of 13+ capacity and the no-verification model. | Yes |
| TM-02 | Subscription status | Open | Confirm the release build, products, and RevenueCat behavior. | Yes |
| TM-03 | Free trial | Open | Confirm the App Store offer, eligibility, and price. | Yes |
| TM-04 | Liability | Open | Attorney review of the Standard EULA interaction. | Yes |
| TM-06 | Governing law | Open | Attorney review of the Philippine law and Makati courts clause. | Yes |
| TM-07 | Change notice | Open | Confirm the in-app and website notice workflow. | Yes |
| TM-08 | Provider roles | Open | Confirm the provider roles and settings. | Yes |
| TM-09 | One-year Premium offer | Open | Remove or qualify the live website claim. | Yes |
| TM-10 | Website scope and waitlist | Open | Confirm the website scope and remove the waitlist. | Yes |

## C. Retention matrix

| Data | Where it is stored | Retention and deletion | Status |
|---|---|---|---|
| Account email, auth ID, Apple name | Supabase Auth and profile | Active account; cascades on account deletion; provider backups unverified | Partly verified |
| Reps, urges, preferences, goals, notes, parked thoughts, tomorrow's task | Supabase sessions and profile | Active account; cascades on account deletion; provider backups unverified | Partly verified |
| Feedback | Supabase feedback table | Deleted on account deletion; provider backups unverified | Source-verified |
| Live Activity token and timing fields | Supabase `live_activity_push_tokens` | Cascades on account deletion. Daily prune is one day after sent or target. Production unverified. | Partly verified |
| Server entitlement state | Supabase `user_entitlements` | Cascades on account deletion | Source-verified |
| Local account state | AsyncStorage | Cleared on successful deletion; recovery and legacy copies may remain | Device verification pending |
| Trial reminder and its local owner ID | Device-local storage | Not cleared by account deletion; retention unconfirmed | Open |
| Stable install ID | Device-local storage | Not cleared by account deletion; retention unconfirmed | Open |
| PostHog events | PostHog EU | One year; deletion is asynchronous; zero-person residual may remain | Configured, not live |
| RevenueCat customer and purchase data | RevenueCat | Not deleted by the Tempo flow; provider retention unconfirmed | Open |
| Apple purchase records | Apple | Not deleted by the Tempo flow; Apple retention | Open |
| Supabase logs | Supabase | One day of dashboard access on Free; actual retention unverified | Open |
| Website analytics and logs | Vercel, Cloudflare, Google Fonts | Provider-specific; retention unverified | Open |
| Historical waitlist records | Loops | Retention unverified | Open |
| App Store crash reports | Apple | Apple-controlled; not app collection | Not applicable |

## D. Legal-basis matrix

| Purpose | Data | Proposed basis | Status |
|---|---|---|---|
| Create and authenticate the account | Email, auth ID, Apple name | Contract, Art. 6(1)(b) | Confirmed in draft |
| Store and sync reps, urges, and preferences | Activity data | Contract, Art. 6(1)(b) | Confirmed in draft |
| Personalize the app and recommend reps | Focus archetype, session history, escape routes | Contract, Art. 6(1)(b) | Drafted, PM-17/18 |
| Deliver Live Activity updates | Token, activity ID, timing | Contract, Art. 6(1)(b) | Drafted, PM-18 |
| Review feedback | Feedback message and account | Legitimate interest, Art. 6(1)(f) | Drafted, PM-18 |
| Process subscriptions | Purchase and entitlement data | Contract and legal obligation | Confirmed in draft |
| Product analytics | Events, random analytics ID | Consent, Art. 6(1)(a) | Confirmed in draft |
| Health-related labels and notes | Anxiety, Fatigue, free text | None, owner treats as User Content | Closed, PM-02 |
| Website logs and analytics | IP, request metadata, page views | Legitimate interest, Art. 6(1)(f) (Vercel analytics is cookieless) | Drafted, PM-09/17 |
| Historical waitlist records | Email, source tag | Consent | Open, PM-14/17 |
| Security and fraud prevention | Logs and device data | Legitimate interest | Not stated in the draft |
| Legal compliance | Account and purchase records | Legal obligation | Confirmed in draft |

## E. Data type traceability

This table checks that every data type in the inventory appears in the policy and the App Store draft with a purpose and a retention position.

| Data type | Policy line | App Store row | Purpose | Retention | Status |
|---|---|---|---|---|---|
| Account email, auth ID, Apple name | 18, 74 | Contact Info: Email Address, Name; Identifiers: User ID | App Functionality | Active account; cascades on deletion | Consistent |
| Reps and urges | 27, 74 | User Content: Other User Content | App Functionality | Active account; cascades on deletion | Consistent |
| Session goals and focus goal | 27, 28 | User Content: Other User Content | App Functionality | Active account; cascades on deletion | Consistent |
| Reflections, tags, and escape routes | 27 | User Content: Other User Content | App Functionality | Active account; cascades on deletion | Consistent |
| Parked thoughts | 27 | User Content: Other User Content | App Functionality | Active account; cascades on deletion | Consistent |
| Shutdown notes and tomorrow's task | 28 | User Content: Other User Content | App Functionality | Active account; cascades on deletion | Consistent |
| Preferences, categories, streaks, challenges, focus archetype | 28, 61 | User Content: Other User Content | App Functionality | Active account; cascades on deletion | Consistent |
| Onboarding progress and plan choice | 29 | User Content: Other User Content | App Functionality | Active account; cascades on deletion | Consistent |
| Premium status, purchase, and entitlement | 29, 37, 78 | Purchases: Purchase History | App Functionality, Analytics | Apple and RevenueCat records; `user_entitlements` cascades | Partial |
| Feedback | 41 | User Content: Other User Content | App Functionality | Deleted on account deletion | Consistent |
| Live Activity token and metadata | 35, 74, 76, 101 | Identifiers: User ID, Device ID | App Functionality | One day after sent or target; cascades on deletion | Production unverified |
| Stable install ID | 35, 95 | Identifiers: Device ID | App Functionality | Not cleared by account deletion | Open |
| Trial reminder and local owner ID | 35, 95 | Not collected, on-device only | App Functionality | Not cleared by account deletion | Open |
| Local recovery and legacy copies | 22, 24, 95 | Not collected, on-device only | App Functionality | May remain after deletion | Open |
| PostHog events and random analytics ID | 39, 79 | Usage Data: Product Interaction; Diagnostics: Other Diagnostic Data; Identifiers: User ID | Analytics | One year | Configured, not live |
| PostHog server-side mapping | 39, 103 | Identifiers: User ID | Analytics, App Functionality | Cascades on deletion | Consistent |
| Anxiety and Fatigue labels and notes | 33 | User Content | App Functionality | Active account; cascades on deletion | Closed, PM-02 |
| Supabase request IP and metadata | 43, 74, 105 | Location: Coarse Location, if populated; otherwise Diagnostics | App Functionality, Security | Provider retention unverified | Open |
| Website analytics | 47, 81, 82 | Not app collection | Not applicable | Provider retention unverified | Open |
| Historical waitlist and Loops records | 45, 80, 107 | Not app collection | Not applicable | Provider retention unverified | Open |
| Precise location, contacts, photos, audio, browsing, search, advertising ID, payment card data | 49 | Data Not Collected | Not applicable | Not applicable | Consistent |

## F. Publication steps for issue 33

1. Review the evidence checklist below and accept any remaining provider or legal risk.
2. Set the effective date and update the "Last updated" date.
3. Confirm the public drafts contain no `[OWNER REVIEW: ...]` markers or placeholders.
4. Confirm the policy describes the shipping build. If analytics is still off, do not publish the analytics-on text.
5. Publish the approved Privacy Policy and Terms to focustempo.app.
6. Read back the hosted pages and compare them with the approved text.
7. Send the approved change notice from `docs/legal/policy-change-notice-draft.md`.
8. Update the App Store privacy label:
   - Purchase History, linked, Analytics and App Functionality.
   - Usage Data and Diagnostics only if PostHog is on.
9. Update the App Store description, support URL, and privacy policy URL.
10. Keep the countersigned PostHog DPA and the review documents with the release records.
11. Do not merge the policy PR until the owner approves the text.

## G. Live page replacement map

The live page is the July 2026 text. These are the main points to replace, not edit around.

| Topic | Live page says | Release draft says |
|---|---|---|
| Waitlist | The website has a waitlist and collects email. | The website no longer accepts new waitlist or beta-interest sign-ups. |
| Push token | Stored if the user enables notifications. | Stored during a signed-in rep when Live Activities are available. |
| Premium | Not purchasable; every beta account has full access for free. | Paid subscription in the public release; some preview or beta builds may provide it without charge. |
| Analytics | Planned; PostHog will receive the account identifier if signed in. | Opt-in; random analytics ID; account ID not sent to PostHog; server-side link only for deletion. |
| Google Sign-In | Supported. | Not listed. The current sign-in methods are email/password and Sign in with Apple. |
| Age | Not directed at children under 13. | 13 or older. |
| Deletion | Immediate and permanent; removes all data. | Removes active-system data; backups, local copies, trial reminders, and Apple/RevenueCat records may remain. |
| Health | Does not collect health or biometric data. | Anxiety and Fatigue are distraction labels, not health records. Tempo does not read Apple Health or sensors. |
| Website analytics | No cookies; Vercel Web Analytics only. | Cloudflare RUM, Vercel Web Analytics, and Google Fonts. |
| Providers | RevenueCat planned and not active. | RevenueCat is configured in some builds, and PostHog is opt-in analytics. |

## H. What is still on the owner or provider

- PostHog DPA: signed 2026-11-09 by Zachary Yao, trading as Tempo. The executed copy is at `docs/legal/vendor-dpas/posthog-dpa-2026-11-09.pdf`.
- Verify the production Live Activity cron jobs.
- Confirm the App Store Connect label and product status.
- Confirm the Supabase log fields and retention.
- Confirm the RevenueCat DPA and customer-deletion process.
- Confirm the website waitlist removal and hosted-page replacement.
- Decide whether to accept the residual legal risk without an attorney.

## I. Limitation

This checklist is an AI-assisted completeness review. It does not create attorney-client privilege, does not guarantee compliance, and does not replace advice from a qualified privacy attorney.
