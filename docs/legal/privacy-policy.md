# Tempo Privacy Policy

**Effective date:** To be set before publication
**Last updated:** November 9, 2026

Tempo ("Tempo," "we," "us," or "our") is operated by Vicki Yao, 2F Jupiter Place, 136-138 Jupiter Street, Makati City, Philippines. This Privacy Policy explains what information the Tempo iOS app (the "App") and the focustempo.app website collect, how we use it, who we share it with, and the choices you have.

Where the EU or UK General Data Protection Regulation applies, Tempo (operated by Vicki Yao) is the **data controller** for the personal data described below. [PRE-PUBLICATION REVIEW: PM-01]

Questions or requests: **support@focustempo.app**

**In short:** we process your email address and, if you choose email/password sign-in, the password you provide to Supabase Auth; we also handle your reps, urges, and user-entered session goals; in-app feedback we may use to review and improve Tempo; previous website waitlist/beta sign-up information, if any remains; and a Live Activity push token during a rep on a signed-in account. Your logged activity stays on your device until you sign in; after that it also syncs to our backend. When the App connects to Supabase, it also exposes your IP address and request information to Supabase and its network providers. The App may make technical requests before sign-in, including update checks and, in configured builds, RevenueCat requests [PRE-PUBLICATION REVIEW: PM-11]. We use your information for focus-archetype and rep suggestions, website operations, and subscription checks as described below. We do not use your data for third-party ads and do not sell it. PostHog app analytics is not turned on; RevenueCat uses purchase information for subscription analytics. You can delete your account in Settings; backup/provider copies and a separate on-device Apple trial reminder are addressed in Section 4, where some retention details are still being confirmed.

---

## 1. Information We Collect

**Account information.** When you create a Tempo account, we collect your email address and an authentication identifier issued by Supabase Auth. When you create or sign in to an account using email and password, you provide both to Supabase Auth; both are required for that method. Without them, you cannot create or access a signed-in account using it. Sign in with Apple is an alternative and requires completing Apple's authorization. For Apple sign-in, we receive the email and identifier associated with that account — never your Apple password. Apple may also share your name (first and last) with us the first time you sign in; we store it on your account.

**Using Tempo before you sign in.** You can use Tempo before signing in; your logged activity stays on your device, and you need a signed-in account to sync it to our backend across devices. The App may also send technical requests before sign-in, including update checks and, in configured builds, RevenueCat requests that may use a RevenueCat-generated random App User ID. If you later sign in, RevenueCat may associate that identifier with your account depending on its identity behavior and settings [PRE-PUBLICATION REVIEW: PM-11]. When you sign up or sign in, your logged activity is uploaded to our backend and kept in sync across your signed-in devices.

**Older data on your device.** When the App replaces an older on-device state whose account owner cannot be identified, it may keep one or more separate copies of that earlier state on your device. A copy can include activity and other App data described in this section. Where the App offers to add missing items, it adds only the reps and end-of-day notes your account is missing from that copy; adding the items leaves the copies on the device. The App can also delete all old copies and keep only the account. Any other copy can be kept on the device or deleted. The App does not review a copy it cannot read, but deleting all old copies also removes it. If there is nothing missing, no choice may be shown and the copies may still remain. Account deletion does not remove these copies; their retention and removal are still being confirmed. [PRE-PUBLICATION REVIEW: PM-13]

**Recovery copies on your device.** If the App encounters unreadable saved data, or needs to preserve an earlier version before adjusting its format, it may keep a separate recovery copy on your device. That copy can include activity and notes and may remain after account deletion. Its retention and removal are still being confirmed. [PRE-PUBLICATION REVIEW: N034]

**Activity data you log in the app.** Tempo's core purpose is tracking your focus practice, so your account stores:
- Rep and urge sessions — type, mode and focus depth; category and session goal; start and end times, actual and target duration, and outcome; reflection notes and tags, early-end reasons, predicted and actual escape routes, any unlogged-escape choice, ratings, ritual checklist state, pauses, parked thoughts, and, if recorded, when you dismiss a training signal
- Preferences, including your selected focus goal and focus archetype; custom rep categories (names and colors), streaks, active and completed challenges, shutdown notes, and tomorrow's task
- Onboarding progress, your onboarding plan choice (weekly, monthly, annual, or free), and subscription tier (Free / Premium)

Quick Rep can start without a goal you type; if its recommendation has no goal, the App uses the default label “Focus rep.” In Plan Rep, the Start button remains disabled until the goal field is nonblank. Category selection is optional, and reflection notes and tags are optional when rating a rep. Blank optional categories, notes, and tags are not saved.

**Your notes and labels.** Your entries may include labels such as "Anxiety" or "Fatigue" and optional notes or parked thoughts. Depending on what you enter, these may reveal information about your wellbeing or health. Anxiety and Fatigue can also contribute to the focus label described in Section 2. Tempo does not read data from Apple Health or any other health sensor. [PRE-PUBLICATION REVIEW: PM-02]

**Device data.** During a rep on a signed-in account, when Live Activities are available on your device, the App registers a Live Activity push token with our backend. This lets us update the countdown on your lock screen and Dynamic Island, including while the App is in the background. The stored record includes the Live Activity identifier, your account identifier, a random identifier for your install of the App, the push token, the Apple Push Notification service environment (sandbox or production), the rep's start time, target length, and target time, and delivery status fields. The App also stores that stable, random install identifier on your device for Live Activity registration. Account deletion does not clear this install identifier, so it may remain on your device after account deletion. Tempo does not store a separate push token for ordinary app reminders. For a renewing trial that reaches its scheduling step, the App writes a separate device-local identifier linking the reminder to the Tempo account before it tries to schedule a notification. That identifier can remain even if the attempt does not successfully schedule a reminder. A successfully scheduled reminder can show the trial end date and localized renewal price. The reminder identifier is not cleared by account deletion; its retention after a failed scheduling attempt, delivery, or cancellation is still being confirmed (see Section 4). [PRE-PUBLICATION REVIEW: PM-13]

**Subscription data.** Premium is an optional auto-renewing subscription in the public App Store release. Some preview or beta builds may provide Premium without charge. Apple may also offer an eligible user a free trial as described in the Terms. In builds where RevenueCat is configured, the App may send an app user identifier to RevenueCat to check for an active Premium entitlement and load App Store pricing. RevenueCat may also receive a RevenueCat-generated random App User ID before sign-in in some configured flows; it may be associated with your account after sign-in depending on RevenueCat's identity behavior and settings. RevenueCat's privacy notice also describes device-type and operating-system information it may receive about app end users; the exact data sent by a Tempo build has not been verified [PRE-PUBLICATION REVIEW: PM-11]. Apple processes Premium purchases through its In-App Purchase system and keeps its own purchase records. [PRE-PUBLICATION REVIEW: PM-03]

**Analytics data.** Tempo's PostHog app analytics is not turned on in the current App build. RevenueCat also uses subscription and purchase information for its dashboard analytics, as described in its privacy documentation. If we enable PostHog app analytics in a future release, it will be opt-in and processed on the basis of your consent, and this Policy will be updated before collection starts. The planned configuration uses a random analytics identifier and keeps your account identifier, name, email, and free text out of analytics events. A separate server-side record can link that identifier to your account; the link and your account identifier are not sent to PostHog. If you request account deletion and a stored mapping links your account to an analytics identifier, the deletion flow sends that identifier to PostHog for deletion. If PostHog finds no person record, related events that are not attached to a person may remain even if the request is accepted (see Section 4). The planned events cover app activity, screen names, onboarding progress, selected rep and urge actions, paywall interactions, feedback-submission activity, and limited JavaScript error types. The planned event data may also include technical information such as the analytics SDK's name and version, the App's version and build, your operating-system name and version, device type, and a session identifier. Some app-lifecycle events may include the previous App version and build. The planned configuration does not include screen recordings or session replay. Uninstalling the App will not by itself remove analytics events already sent. [PRE-PUBLICATION REVIEW: PM-04]

**Feedback.** If you send feedback through the in-app form, we store your message (up to 1,000 characters), the time you sent it, your app version and platform, and the account that sent it. Tempo's developer reads feedback in the Supabase database to review it and improve Tempo. The App cannot read feedback back. Feedback you send through the in-app form is deleted when your account is deleted.

**Featurebase product feedback board.** Settings → Share product feedback opens Tempo's public Featurebase board at https://tempo1.featurebase.app/. The board is for Tempo product ideas only. If you vote, post an idea, or comment, Featurebase receives that action or content directly. The board does not require a Tempo account or a Featurebase account. Tempo does not send your Tempo account identifier, email address, reps, urges, reflections, goals, or analytics to Featurebase. Featurebase may also collect your IP address, device and browser or operating-system information, portal activity, and cookie or similar data. Posts, comments, and any name you enter are public to anyone with the board link, may appear in search engine results, and publish immediately without Tempo review; Tempo may remove content afterward. Do not submit account information, goals, rep or urge details, reflections, health details, or other personal or sensitive information. Featurebase's own privacy policy, cookie policy, and terms apply to its processing; Tempo's use of Featurebase is governed by Featurebase's data processing agreement. [PRE-PUBLICATION REVIEW: FB-01]

**App network information.** When the App connects to our Supabase backend, Supabase receives your IP address and the request information needed to handle the API call. Its [published API log-field reference](https://supabase.com/docs/guides/observability/log-field-reference) lists possible request and edge-log fields, including IP-related headers, referrer, user-agent, country/location metadata, and request host, method, path, search, and URL. Supabase notes that listed fields may not be present on every event. We have not verified which fields are populated or retained in Tempo's project, whether query values are redacted, or how long the logs are retained. [PRE-PUBLICATION REVIEW: PM-09] [PRE-PUBLICATION REVIEW: PM-13]

**Past website waitlist and beta sign-ups.** The focustempo.app website no longer accepts new waitlist or beta-interest sign-ups. If any information from prior waitlist or beta-interest sign-ups remains, it may be held with Loops until deleted. To ask us to stop any related messages or remove a remaining record, email support@focustempo.app. [PRE-PUBLICATION REVIEW: PM-05] [PRE-PUBLICATION REVIEW: PM-14]

**Website technical data and cookies.** Cloudflare's published Privacy Policy excludes customer-owned websites. The log fields it lists for its own Website Visitors therefore do not establish which request-log fields Cloudflare processes for focustempo.app; Tempo-zone log categories and retention have not been verified. [PRE-PUBLICATION REVIEW: PM-09] The served homepage and both legal pages include Cloudflare's Real User Monitoring (RUM) beacon. When it runs, Cloudflare says it collects current-page browser performance data such as the landing-page URL, page-load and navigation timing, paint metrics, browser-memory measurements where available, referrer, and a page-load identifier, and sends that data to Cloudflare. Cloudflare says the beacon does not access browser storage and discards the source IP at the nearest Cloudflare data center rather than storing it in core databases or logs. The homepage also includes **Vercel Web Analytics**, which records page-view information such as the page visited, the referrer, approximate location, and device and browser information. Vercel's published documentation says visitors are identified by a hash created from each request and that visitor sessions are discarded after 24 hours. Vercel's documentation also says Web Analytics uses no third-party cookies. All three website pages load fonts from **Google Fonts**. When your browser requests a font, Google receives your IP address, the requested font address, your browser and operating system information, and the referring page. Google says it does not use this information to create profiles or for targeted advertising. Google also says the Fonts API does not set or log cookies. [PRE-PUBLICATION REVIEW: PM-06] The Tempo iOS app is a native app, so website cookies do not apply to it either. Loops may use cookies within its own systems, and its own privacy notice applies.

**What we do not collect:** precise GPS location, biometric data, microphone or camera data, or contacts.

---

## 2. How We Use Your Information

- Operate and sync your account and activity across your devices
- Review and improve Tempo using feedback you send through the in-app form or the public Featurebase board
- Administer any records remaining from past website waitlist or beta sign-ups. [PRE-PUBLICATION REVIEW: PM-05] [PRE-PUBLICATION REVIEW: PM-14]
- Deliver Live Activity countdown updates during a rep
- Diagnose bugs and understand feature usage (only once analytics is turned on)
- Respond to support and privacy requests sent to support@focustempo.app
- **Personalize the App:** we derive your focus archetype from the counts of your selected escape routes and projected returns from your selected training frequency. The Mind-Wanderer label can be assigned when Fatigue or Anxiety routes outnumber Quick-Slip routes and are at least as numerous as work routes. We suggest your next rep from your logged sessions. These calculations are performed on your device. Your selected focus goal and focus-archetype label are saved in your preferences and sync when you are signed in. [PRE-PUBLICATION REVIEW: PM-07]
- Comply with legal obligations

We do not use your data to serve you third-party ads, and we do not sell or rent your personal information to anyone.

---

## 3. Who We Share Data With

Tempo uses the following providers to operate the App and website. Some services are not currently active, and the table describes the intended data flows when a listed service is used.

| Provider | Purpose | What they receive |
|---|---|---|
| **Supabase** | Database, authentication, and backend functions, including Live Activity update scheduling | Email address and password provided to Supabase Auth for email/password account creation or sign-in, account and activity data described in Section 1, feedback you send, Live Activity push-token records, and App API request IP/metadata [PRE-PUBLICATION REVIEW: PM-09] [PRE-PUBLICATION REVIEW: PM-13] [PRE-PUBLICATION REVIEW: PM-28] [PRE-PUBLICATION REVIEW: PM-30] |
| **Resend** | Configured as the Supabase Auth email sender for password reset and account verification emails | Your email address and a time-limited reset or verification token. [PRE-PUBLICATION REVIEW: PM-27] |
| **Apple** | Sign in with Apple, Apple Push Notification service (APNs) for Live Activity updates, and App Store purchases for the Premium subscription | Apple account information you share through Sign in with Apple, the Live Activity push token and update content sent to it, and purchase records handled by Apple |
| **Expo** | Over-the-air app updates (EAS Update) | Request information needed to check for and download app updates, including your IP address. Expo says EAS Update may also collect operating-system information and a random token used to determine whether an installation has requested an update. [PRE-PUBLICATION REVIEW: PM-08] |
| **RevenueCat** *(in builds where it is configured)* | Subscription status and App Store pricing | Your app user identifier and subscription or entitlement information; in some configured flows, a RevenueCat-generated random App User ID before sign-in that may be associated with your account after sign-in depending on identity behavior and settings; device-type and operating-system information that RevenueCat may receive about app end users [PRE-PUBLICATION REVIEW: PM-11] [PRE-PUBLICATION REVIEW: PM-28] |
| **PostHog** *(not enabled)* | App analytics, only if enabled with your consent | No analytics events are sent while analytics is off. If enabled, the data described in Section 1, not account identifiers, names, emails, or free text. If a server-side mapping exists, account deletion sends the stored analytics identifier to PostHog for deletion; see Section 4 for the case where no person record is found. |
| **Loops** *(for past sign-ups, if any records remain)* | Manage records from previous waitlist/beta sign-ups | Information from previous sign-ups, if any remains [PRE-PUBLICATION REVIEW: PM-05] [PRE-PUBLICATION REVIEW: PM-14] |
| **Vercel** | Web Analytics on the homepage; its website-hosting role is not confirmed | Page-view and technical information described in Section 1 [PRE-PUBLICATION REVIEW: PM-09] |
| **Cloudflare** | Network delivery for focustempo.app and the Supabase API edge path; RUM performance measurement when the beacon is active | Website request and log information, Supabase API request metadata, and browser performance data from the RUM beacon as described in Section 1 [PRE-PUBLICATION REVIEW: PM-06] [PRE-PUBLICATION REVIEW: PM-09] [PRE-PUBLICATION REVIEW: PM-13] |
| **Google Fonts** | Fonts on focustempo.app | IP address, requested font address, browser and operating system information, and referrer |
| **Featurebase** | Hosted public product-feedback board, opened from Settings → Share product feedback | Content you submit (idea, comment, vote, and a name if you enter one), IP address, device/browser/OS information, portal activity, and cookie or similar data. Tempo does not send account identifiers, email, reps, urges, reflections, goals, or analytics. [PRE-PUBLICATION REVIEW: FB-01] |

Provider-specific processing terms and privacy notices may also apply to the services they provide. [PRE-PUBLICATION REVIEW: PM-09]

We may also disclose information if required by law, subpoena, or to protect the rights, property, or safety of Tempo, our users, or others.

If Tempo is involved in a merger, acquisition, or sale of assets, personal information may be transferred to the successor, which must honour this Policy. [PRE-PUBLICATION REVIEW: PM-10]

---

## 4. Data Retention & Deletion

**Account deletion.** You can request account deletion from **Settings → Delete account** inside the App. If you signed in with Apple, deletion asks Apple to revoke Tempo's Sign in with Apple authorization. For Apple sign-in, you will be asked to confirm with Apple first. If Apple does not confirm the revocation, deletion still completes. A setup error can stop a deletion attempt. If a later step causes an attempt to fail after Apple revocation was requested, Apple's authorization may already have been revoked. When deletion succeeds, Tempo removes your account and its linked records from its active systems. The App also attempts to clear your local account state. The older on-device copy described in Section 1 is not removed by account deletion. If a local deletion step fails, the App records a retry for its next launch. The stable install identifier used for Live Activity registration is not cleared by account deletion (see Section 1). If a local Apple trial reminder has been scheduled, account deletion does not cancel it; it can remain on the device to warn you that Apple billing may continue. The device-local identifier associated with that reminder is not cleared by the account-deletion flow. It can also remain if the notification could not be scheduled. Its retention after a failed scheduling attempt, delivery, or cancellation is still being confirmed (see Section 1). This deletion cannot be reversed through the App. Backup, provider-log, and device-backup copies may also remain; their retention and deletion periods are still being confirmed. Deleting your account does not cancel an Apple subscription (see Terms Section 3). Tempo's deletion process does not delete purchase records held by Apple or RevenueCat. In builds where RevenueCat is configured, the account-deletion flow does not request deletion of a RevenueCat customer record. Whether a separate process deletes or retains that record and its associated App User ID is still being confirmed. [PRE-PUBLICATION REVIEW: PM-11] [PRE-PUBLICATION REVIEW: PM-13]

**Deleting an individual rep.** When you delete a rep from your history, the App removes the session from the visible list but keeps a deletion record on your device and syncs that record to Supabase when you are signed in, so a stale copy on another device cannot restore it. The record includes the rep's identifier and deletion time and is associated with your account. The source database schema deletes these records when your account is deleted; the migration's production status and any other deletion or retention behavior have not been verified. [PRE-PUBLICATION REVIEW: PM-13]

**Unconfirmed email sign-ups.** If you sign up with an email address and do not confirm it, we delete that unconfirmed account 30 days after sign-up. This applies only to accounts with no confirmed email and no other sign-in method, such as Sign in with Apple. Confirmed accounts are not affected.

**Live Activity records.** Tempo's source migrations define a daily cleanup intended to remove a Live Activity push-token record once one day has passed after the earliest of its update being sent, the record being deactivated (for example, when a rep ends or you sign out), or the rep's target time. The cleanup is scheduled once a day, so removal could take up to about a further day if deployed. Production deployment and schedule have not been verified; actual removal timing is unconfirmed. [PRE-PUBLICATION REVIEW: PM-30]

**Analytics.** If a stored mapping links your account to an analytics identifier, Tempo sends that identifier to PostHog before deleting the account; your account identifier and the server-side mapping are not sent to PostHog. PostHog processes deletion requests asynchronously. If PostHog finds a person record, its response must confirm that deletion of the person, events, and recordings is queued before account deletion continues. If PostHog finds no person record, its response may be accepted without confirming that related events were queued; events not attached to a person may remain. If Tempo cannot submit the provider request, account deletion does not complete in that attempt, and you can retry or contact support. [PRE-PUBLICATION REVIEW: PM-12]

**Backups, logs, and device copies.** Copies in backups, provider logs, or device backups may remain after active-system deletion. Supabase lists one day of API and database log access for its Free plan; applicable limits and the actual deletion time for provider copies are still being confirmed. Other provider retention and deletion periods, and whether device backups contain local App data, are still being confirmed. [PRE-PUBLICATION REVIEW: PM-13]

**Past waitlist and beta records.** If we still hold a record from an earlier waitlist or beta-interest sign-up, email support@focustempo.app to ask us to remove it or stop related messages. How long any remaining records stay with Tempo or Loops is still being confirmed. [PRE-PUBLICATION REVIEW: PM-14]

**Featurebase board content.** Feedback, comments, and votes you submit on the Featurebase board are held by Featurebase and are not deleted when you delete your Tempo account. To request removal, email support@focustempo.app. Featurebase's privacy policy describes its retention periods, including deleted account data after 90 days and support tickets after 2 years. Public board content may remain until Tempo or Featurebase removes it. [PRE-PUBLICATION REVIEW: FB-01]

**Unverified accounts.** [PRE-PUBLICATION REVIEW: PM-15] Tempo may delete a non-anonymous account that uses a single email sign-in and whose email identity has remained unverified for more than 30 days after it was created. Each run may delete up to 100 eligible accounts. The cleanup is deployed but not scheduled; this rule takes effect only when the cleanup is scheduled.

If you do not delete your account, we keep your data for as long as your account is active, so Tempo can keep working across your devices.

---

## 5. Your Rights

Depending on where you live, you may have the right to access, correct, export, or delete your personal data, to object to or restrict certain processing, and to withdraw consent.

- **Delete your account:** Settings → Delete account, inside the App.
- **Export your rep history:** Settings → Export rep history. This is a Premium feature. You do not need Premium or the in-app export to make an applicable legal access or portability request by emailing support@focustempo.app.
- **Access, correction, restriction, objection, and other requests:** email support@focustempo.app. We may request additional information necessary to verify your identity before acting. We will respond within the time required by applicable law. Applicable legal rights requests do not require payment, except where a fee is expressly permitted by law. If we cannot grant a request, we will explain the reason and applicable complaint or appeal options unless the law prevents us from doing so. Where applicable law permits an authorized agent to act for you, we may verify the agent's authority and your identity. We will not discriminate against you for exercising rights protected by applicable law. Depending on where you live, additional rights may apply under local law, and nothing in this Policy limits them. [PRE-PUBLICATION REVIEW: PM-16]
- **Withdraw consent:** email support@focustempo.app to withdraw consent. Withdrawal does not affect the lawfulness of processing based on consent before withdrawal. If you previously signed up for launch or beta messages, you can also ask us to stop those messages and remove any remaining signup record. If analytics is later enabled, you will be able to turn it off in Settings.

This Policy explains our practices; reading it or accepting the Terms is not, by itself, consent to optional analytics or a substitute for any separate consent required for sensitive information. [PRE-PUBLICATION REVIEW: PM-02] [PRE-PUBLICATION REVIEW: PM-17]

**EU/UK users (GDPR and UK GDPR):** In addition to the rights above, you have the right to data portability, to object to processing where it is based on legitimate interests, and to lodge a complaint with your local supervisory authority (or, for the UK, the Information Commissioner's Office), or with the Philippines' National Privacy Commission, where we are based.

**UK users:** If UK GDPR applies to our processing, you also have the right to make a complaint directly to Tempo under Section 164A of the Data Protection Act 2018 if you believe our handling of your personal data infringes the UK GDPR. You can email support@focustempo.app to make a complaint. We must acknowledge it within 30 days, take appropriate steps without undue delay, keep you informed about progress on the complaint, and tell you the outcome. [PRE-PUBLICATION REVIEW: PM-31]

- **Our legal basis for processing** [PRE-PUBLICATION REVIEW: PM-17]:
  - Account and activity data (email, reps, urges, streaks, preferences): necessary to perform our contract with you (Art. 6(1)(b)); any separate basis or condition for health-related entries is subject to the review in Section 1.
  - Any remaining records from past waitlist or beta sign-ups: [PRE-PUBLICATION REVIEW: PM-17]
  - App analytics, if enabled: your consent, which you can withdraw at any time (Art. 6(1)(a)).
  - Subscription records for the Premium subscription: necessary to perform our contract with you and to comply with legal obligations (Art. 6(1)(b) and (c)).
  - Other processing described in Section 1 (Live Activity updates, feedback, personalization, the Apple-provided name, website logs, Google Fonts and Expo update requests, any retained Loops records, RevenueCat checks where configured, and the analytics link record): [PRE-PUBLICATION REVIEW: PM-18]
- **International transfers:** see Section 8.

**California residents (CCPA/CPRA):** If the California Consumer Privacy Act, as amended by the California Privacy Rights Act, applies to Tempo, you have the right to know what personal information we collect, to correct or delete it, and to opt out of its sale or sharing. Tempo does not sell or share personal information as those terms are defined by California law. [PRE-PUBLICATION REVIEW: PM-19]

---

## 6. Security

Our source defines Supabase row-level security policies intended to limit each account to its own records. Whether these policies and transport protections are configured and deployed in each production service has not been verified. [PRE-PUBLICATION REVIEW: PM-29] Access rules vary by data type and service, and some operations require authorized service access. No system is 100% secure, and we cannot guarantee absolute security.

---

## 7. Children's Privacy

Tempo is intended for people aged 16 or older, and the App Store listing is intended to display a 16+ age rating. The rating helps describe age suitability; it does not verify your age. We do not knowingly collect personal information from anyone under 16. The App does not ask for your date of birth or verify your age at sign-up; by using the App, you represent in the Terms that you meet the 16+ eligibility requirement. The Featurebase product-feedback board is also not intended for anyone under 16. If you believe a child under 16 has created a Tempo account, contact support@focustempo.app and we will delete it. [PRE-PUBLICATION REVIEW: PM-20] [PRE-PUBLICATION REVIEW: FB-01]

---

## 8. International Data

Tempo is operated from the Philippines. The App is intended to be available in all App Store countries and regions. Our Supabase project is hosted in Singapore. Supabase may also process information elsewhere for support, security, logs, and other services. Other providers may process information in countries other than the country where you live. Supabase and RevenueCat publish data processing terms that describe safeguards for certain international transfers, including standard contractual clauses where applicable. Featurebase is based in Estonia and may process board data in the EU and through subprocessors in other countries; its data processing agreement and subprocessor list describe the safeguards. Which safeguards apply to Tempo's processing and the other provider locations are still being confirmed. [PRE-PUBLICATION REVIEW: PM-21] [PRE-PUBLICATION REVIEW: FB-01]

---

## 9. Philippines Data Privacy Act (RA 10173)

Because Tempo is operated from the Philippines, the Data Privacy Act of 2012 (Republic Act No. 10173) applies to our processing of personal information.

- **Your rights under RA 10173** include the right to be informed about processing and receive the disclosures listed in Section 16(b); reasonable access on demand to the information and items listed in Section 16(c), including its sources, recipients, processing method, disclosure reasons, significant automated decisions, last-access and modification dates, and controller details; to dispute inaccurate information and request correction; to request suspension, withdrawal, blocking, removal, or destruction on the grounds in Section 16(e); to data portability where the legal conditions in Section 18 apply; to lodge a complaint with the National Privacy Commission (NPC) at [privacy.gov.ph](https://privacy.gov.ph); and to seek indemnification for damages in the circumstances provided by law. Where Section 17 applies, a data subject's lawful heirs or assigns may invoke these rights.
- [PRE-PUBLICATION REVIEW: PM-22]
- [PRE-PUBLICATION REVIEW: PM-23]

---

## 10. Data Breach Notification

**Philippines (RA 10173, Section 20(f), and NPC Circular 16-03).** A personal data breach requires notification to the NPC when it involves sensitive personal information, or other information that may be used to enable identity fraud, that is reasonably believed to have been acquired by an unauthorized person, and that is likely to give rise to a real risk of serious harm.

- **To the NPC:** we will notify the NPC within 72 hours after we know, or reasonably believe, that the breach has occurred, based on the information then available. We will submit a full report within five days unless the NPC allows a longer period.
- **To affected individuals:** we will notify them within 72 hours after we know, or reasonably believe, that the breach has occurred, where the breach meets the test set out above. Notification may be delayed only to the extent necessary to determine the breach's scope, prevent further disclosure, or restore the integrity of our systems. Any additional postponement or exemption requires the NPC's authorization. [PRE-PUBLICATION REVIEW: PM-24]

**EU and UK (GDPR Articles 33 and 34; UK GDPR Articles 33 and 34).**
- We will notify the relevant supervisory authority (in the UK, the Information Commissioner's Office) without undue delay and, where feasible, within 72 hours after becoming aware of a breach that is likely to result in a risk to people's rights and freedoms.
- We will tell affected individuals without undue delay where a breach is likely to result in a high risk to their rights and freedoms, subject to the exceptions in the applicable Article 34.

In each case, we will describe what happened, what data was involved, the likely consequences, any assistance we will provide, and what we are doing about it. For a Philippine notice, the designated privacy representative and contact details will be provided here: [PRE-PUBLICATION REVIEW: PM-23]. You can also contact support@focustempo.app. [PRE-PUBLICATION REVIEW: PM-25]

---

## 11. Changes to This Policy

We may update this Privacy Policy as Tempo changes, for example if analytics is turned on or subscription processing changes. We will update the "Last updated" date above. For material changes affecting App users, we will notify you in the App or by email before they take effect. For material changes affecting Website visitors, we will provide a prominent notice on the Website before they take effect. A notice or your continued use of the service does not replace any separate consent required by applicable law for changed processing. [PRE-PUBLICATION REVIEW: PM-26]

---

## 12. Contact Us

Tempo, operated by Vicki Yao
2F Jupiter Place, 136-138 Jupiter Street, Makati City, Philippines
**support@focustempo.app**
