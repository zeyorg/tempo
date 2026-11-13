# Tempo Privacy Policy

**Effective date:** November 13, 2026
**Last updated:** November 13, 2026

Tempo ("Tempo," "we," "us," or "our") is operated by Zachary Yao, 2F Jupiter Place, 136-138 Jupiter Street, Makati City, Philippines. This Privacy Policy explains what information the Tempo iOS app (the "App") and the focustempo.app website collect, how we use it, who we share it with, and the choices you have.

Where the EU or UK General Data Protection Regulation applies, Tempo (operated by Zachary Yao) is the **data controller** for the personal data described below.

Questions or requests: **support@focustempo.app**

**In short:** we process your email address and, if you choose email/password sign-in, the password you provide to Supabase Auth. We also handle your reps, urges, and session goals, in-app feedback, any website waitlist records if the form is available, and a Live Activity push token during a signed-in rep. Your logged activity stays on your device until you sign in, then syncs to our backend. Supabase receives your IP address and request information. The App may also make technical requests before sign-in, including update checks and, in configured builds, RevenueCat requests. We use your information to run and sync your account, for focus suggestions, website operations, and subscription checks. We do not use it for third-party ads or sell it. Where PostHog analytics is available, it is opt-in and can be turned off in Settings; RevenueCat uses purchase information for subscription analytics. You can delete your account in Settings. Section 4 covers backups, provider copies, and the separate on-device Apple trial reminder.

---

## 1. Information We Collect

**Account information.** When you create a Tempo account, we collect your email address and an authentication identifier issued by Supabase Auth. When you create or sign in to an account using email and password, you provide both to Supabase Auth; both are required for that method. Without them, you cannot create or access a signed-in account using it. Sign in with Apple is an alternative and requires completing Apple's authorization. For Apple sign-in, we receive the email and identifier associated with that account, never your Apple password. Apple may also share your name (first and last) with us the first time you sign in; we store it on your account.

**Using Tempo before you sign in.** You can use Tempo before signing in; your logged activity stays on your device, and you need a signed-in account to sync it to our backend across devices. The App may also send technical requests before sign-in, including update checks and, in configured builds, RevenueCat requests that may use a RevenueCat-generated random App User ID. If you later sign in, RevenueCat may associate that identifier with your account depending on its identity behavior and settings. When you sign up or sign in, your logged activity is uploaded to our backend and kept in sync across your signed-in devices.

**Older data on your device.** When the App replaces an older on-device state whose account owner cannot be identified, it may keep one or more separate copies of that earlier state on your device. A copy can include activity and other App data described in this section. Where the App offers to add missing items, it adds only the reps and end-of-day notes your account is missing from that copy; adding the items leaves the copies on the device. The App can also delete all old copies and keep only the account. Any other copy can be kept on the device or deleted. The App does not review a copy it cannot read, but deleting all old copies also removes it. If there is nothing missing, no choice may be shown and the copies may still remain. Account deletion does not remove these copies. They may remain on your device until you delete them or uninstall the App.

**Recovery copies on your device.** If the App encounters unreadable saved data, or needs to preserve an earlier version before adjusting its format, it may keep a separate recovery copy on your device. That copy can include activity and notes and may remain after account deletion. It may remain on your device until you delete all old copies in the App or uninstall the App.

**Activity data you log in the app.** Tempo's core purpose is tracking your focus practice, so your account stores:
- Rep and urge sessions: type, mode and focus depth; category and session goal; start and end times, actual and target duration, and outcome; reflection notes and tags, early-end reasons, predicted and actual escape routes, any unlogged-escape choice, ratings, ritual checklist state, pauses, parked thoughts, and, if recorded, when you dismiss a training signal
- Planned reps: the day and local time, goal, duration, mode and focus depth, category, predicted escape route, and whether a reminder is on. A reminder for a planned rep is scheduled on your device.
- Preferences, including your selected focus goal and focus archetype; custom rep categories (names and colors), streaks, active and completed challenges, shutdown notes, and tomorrow's task
- Onboarding progress and your onboarding plan choice (weekly, monthly, annual, or free). Your Premium status is not set by the plan choice. In the public release it comes from the App Store purchase and the RevenueCat entitlement described under Subscription data; some preview or beta builds may provide Premium without charge

Quick Rep can start without a goal you type; if its recommendation has no goal, the App uses the default label "Focus rep." In Plan Rep, the Start button remains disabled until the goal field is nonblank. Category selection is optional, and reflection notes and tags are optional when rating a rep. Blank optional categories, notes, and tags are not saved.

**Your notes and labels.** Your entries may include distraction labels such as "Anxiety" or "Fatigue" and notes or parked thoughts. These labels describe what pulled you away from a rep. They are not health records, and Tempo does not ask for health information. Labels and notes are optional, so please do not enter health details you would rather keep private. We process entries you add to provide the features described in this Policy. You can remove them at any time. Anxiety and Fatigue can also contribute to the focus label described in Section 2. Tempo does not read data from Apple Health or any other health sensor.

**Device data.** During a rep on a signed-in account, when Live Activities are available on your device, the App registers a Live Activity push token with our backend. This lets us update the countdown on your lock screen and Dynamic Island, including while the App is in the background. The stored record includes the Live Activity identifier, your account identifier, a random identifier for your install of the App, the push token, the Apple Push Notification service environment (sandbox or production), the rep's start time, target length, target time, delivery status fields, and a one-way hash used to deactivate the record after an offline sign-out. The App also stores that stable, random install identifier on your device for Live Activity registration. Account deletion does not clear this install identifier, so it may remain on your device after account deletion. Tempo does not store a separate push token for ordinary app reminders. For a renewing trial that reaches its scheduling step, the App writes a separate device-local identifier linking the reminder to the Tempo account before it tries to schedule a notification. That identifier can remain even if the attempt does not successfully schedule a reminder. A successfully scheduled reminder can show the trial end date and localized renewal price. The reminder identifier is not cleared by account deletion. It may remain on your device until you uninstall the App (see Section 4).

**Subscription data.** Premium is an optional auto-renewing subscription offered in the public App Store release when available. Some preview or beta builds may provide Premium without charge. Apple may also offer an eligible user a free trial as described in the Terms. In builds where RevenueCat is configured, the App may send an app user identifier to RevenueCat to check for an active Premium entitlement and load App Store pricing. RevenueCat may also receive a RevenueCat-generated random App User ID before sign-in in some configured flows; it may be associated with your account after sign-in depending on RevenueCat's identity behavior and settings. RevenueCat's privacy notice also describes the device-type and operating-system information it may receive about app end users. Apple processes Premium purchases through its In-App Purchase system and keeps its own purchase records. In builds where RevenueCat is configured, RevenueCat sends subscription events to our backend, and we store your Premium entitlement status, its expiry time, and event identifiers on your account so Premium works across your devices. This record is deleted when your account is deleted.

**Analytics data.** Where PostHog app analytics is available, it is opt-in and processed on the basis of your consent. If it is available, you can turn it off in Settings, and turning it off stops collection and clears queued events. RevenueCat also uses subscription and purchase information for its dashboard analytics, as described in its privacy documentation. The configuration uses a random analytics identifier and keeps your account identifier, name, email, goals, reflections, parked thoughts, and any free text out of analytics events. A separate server-side record can link that identifier to your account; the link and your account identifier are not sent to PostHog. If you request account deletion and a stored mapping links your account to an analytics identifier, the deletion flow sends that identifier to PostHog for deletion. If PostHog finds no person record, related events that are not attached to a person may remain even if the request is accepted (see Section 4). The events cover app activity, screen names, onboarding progress, selected rep and urge actions, paywall interactions, feedback-submission activity, feature use, and limited JavaScript error types. Event data may also include technical information such as the analytics SDK's name and version, the App's version and build, your operating-system name and version, device type, and a session identifier. Some app-lifecycle events may include the previous App version and build. The configuration does not include screen recordings or session replay. Tempo keeps analytics events for one year. Uninstalling the App will not by itself remove analytics events already sent.

**Feedback.** If you send feedback through the in-app form, we store your message (up to 1,000 characters), the time you sent it, your app version and platform, and the account that sent it. Tempo's developer reads feedback in the Supabase database to review it and improve Tempo. The App cannot read feedback back. Feedback you send through the in-app form is deleted when your account is deleted.

**Featurebase product feedback board.** Settings → Share product feedback opens Tempo's public Featurebase board at https://tempo1.featurebase.app/. The board is for Tempo product ideas only. If you vote, post an idea, or comment, Featurebase receives that action or content directly. The board does not require a Tempo account or a Featurebase account. Tempo does not send your Tempo account identifier, email address, reps, urges, reflections, goals, or analytics to Featurebase. Featurebase may also collect your IP address, device and browser or operating-system information, portal activity, and cookie or similar data. Posts, comments, and any name you enter are public to anyone with the board link, may appear in search engine results, and publish immediately without Tempo review; Tempo may remove content afterward. Do not submit account information, goals, rep or urge details, reflections, health details, or other personal or sensitive information. Featurebase's own privacy policy, cookie policy, and terms apply to its processing; Tempo's use of Featurebase is governed by Featurebase's data processing agreement.

**App network information.** When the App connects to our Supabase backend, Supabase receives your IP address and the request information needed to handle the API call. Its [published API log-field reference](https://supabase.com/docs/guides/observability/log-field-reference) lists possible request and edge-log fields, including IP-related headers, referrer, user-agent, country/location metadata, and request host, method, path, search, and URL. Supabase notes that listed fields may not be present on every event. The fields that are populated depend on the request and the project configuration. Supabase's documentation describes its log retention.

**Website waitlist and beta sign-ups.** The focustempo.app website may show a waitlist or beta-interest form. If you submit it, we collect your email and send it to Loops, along with a source label and your waitlist or beta-interest status. Depending on the signup route, Loops may also receive a signup event and whether you corrected an earlier email address. If any information from earlier sign-ups remains, it may be held with Loops until deleted. To ask us to stop any related messages or remove a remaining record, email support@focustempo.app.

**Website technical data and cookies.** Cloudflare's published Privacy Policy excludes customer-owned websites. The log fields it lists for its own Website Visitors therefore do not establish which request-log fields Cloudflare processes for focustempo.app; Cloudflare's own documentation does not describe customer-zone log retention. The served homepage and both legal pages include Cloudflare's Real User Monitoring (RUM) beacon. When it runs, Cloudflare says it collects current-page browser performance data such as the landing-page URL, page-load and navigation timing, paint metrics, browser-memory measurements where available, referrer, and a page-load identifier, and sends that data to Cloudflare. Cloudflare says the beacon does not access browser storage and discards the source IP at the nearest Cloudflare data center rather than storing it in core databases or logs. The homepage also includes **Vercel Web Analytics**, which records page-view information such as the page visited, the referrer, approximate location, and device and browser information. Vercel's published documentation says visitors are identified by a hash created from each request and that visitor sessions are discarded after 24 hours. Vercel's documentation also says Web Analytics uses no third-party cookies. All three website pages load fonts from **Google Fonts**. When your browser requests a font, Google receives your IP address, the requested font address, your browser and operating system information, and the referring page. Google says it does not use this information to create profiles or for targeted advertising. Google also says the Fonts API does not set or log cookies. The Tempo iOS app is a native app, so website cookies do not apply to it either. Loops may use cookies within its own systems, and its own privacy notice applies.

**What we do not collect:** precise GPS location, biometric data, microphone or camera data, contacts, advertising identifiers, browsing history, or search history.

---

## 2. How We Use Your Information

- Operate and sync your account and activity across your devices
- Review and improve Tempo using feedback you send through the in-app form or the public Featurebase board
- Administer waitlist or beta-interest records, if any.
- Deliver Live Activity countdown updates during a rep
- Diagnose bugs and understand feature usage when you opt in to analytics
- Respond to support and privacy requests sent to support@focustempo.app
- **Personalize the App:** we derive your focus archetype from the counts of your selected escape routes and projected returns from your selected training frequency. The Mind-Wanderer label can be assigned when Fatigue or Anxiety routes outnumber Quick-Slip routes and are at least as numerous as work routes. We suggest your next rep from your logged sessions. These calculations are performed on your device. Your selected focus goal and focus-archetype label are saved in your preferences and sync when you are signed in. Tempo does not make decisions based solely on automated processing that have legal or similarly significant effects on you.
- Comply with legal obligations

We do not use your data to serve you third-party ads, and we do not sell or rent your personal information to anyone.

---

## 3. Who We Share Data With

Tempo uses the following providers to operate the App and website. Some services are active only in configured builds, and the table describes the data flows when a listed service is used.

| Provider | Purpose | What they receive |
|---|---|---|
| **Supabase** | Database, authentication, and backend functions, including Live Activity update scheduling | Email address and password provided to Supabase Auth for email/password account creation or sign-in, account and activity data described in Section 1, Premium entitlement status received from RevenueCat, feedback you send, Live Activity push-token records, and App API request IP/metadata |
| **Resend** | Configured as the Supabase Auth email sender for password reset and account verification emails | Your email address and a time-limited reset or verification token. |
| **Apple** | Sign in with Apple, Apple Push Notification service (APNs) for Live Activity updates, and App Store purchases for the Premium subscription | Apple account information you share through Sign in with Apple, the Live Activity push token and update content sent to it, and purchase records handled by Apple |
| **Expo** | Over-the-air app updates (EAS Update) | Request information needed to check for and download app updates, including your IP address. Expo says EAS Update may also collect operating-system information and a random token used to determine whether an installation has requested an update. |
| **RevenueCat** *(in builds where it is configured)* | Subscription status and App Store pricing | Your app user identifier and subscription or entitlement information; in some configured flows, a RevenueCat-generated random App User ID before sign-in that may be associated with your account after sign-in depending on identity behavior and settings; device-type and operating-system information that RevenueCat may receive about app end users |
| **PostHog** | App analytics, in configured builds and only if you opt in | The data described in Section 1, not account identifiers, names, emails, goals, reflections, parked thoughts, or any free text. If a server-side mapping exists, account deletion sends the stored analytics identifier to PostHog for deletion; see Section 4 for the case where no person record is found. |
| **Loops** | Waitlist and beta-interest emails | Your email address, a source tag, and waitlist or beta group membership, if you submit the form |
| **Vercel** | Web Analytics on the homepage | Page-view and technical information described in Section 1 |
| **Cloudflare** | Network delivery for focustempo.app and the Supabase API edge path; RUM performance measurement when the beacon is active | Website request and log information, Supabase API request metadata, and browser performance data from the RUM beacon as described in Section 1 |
| **Google Fonts** | Fonts on focustempo.app | IP address, requested font address, browser and operating system information, and referrer |
| **Featurebase** | Hosted public product-feedback board, opened from Settings → Share product feedback | Content you submit (idea, comment, vote, and a name if you enter one), IP address, device/browser/OS information, portal activity, and cookie or similar data. Tempo does not send account identifiers, email, reps, urges, reflections, goals, or analytics. |

Providers that process personal data on our behalf do so under data processing terms that require them to protect it with the same or equal protection as this Policy, and only for the purposes described here. Apple and Google Fonts process the data they receive as independent companies under their own privacy policies. Provider-specific processing terms and privacy notices may also apply to the services they provide.

We may also disclose information if required by law, subpoena, or to protect the rights, property, or safety of Tempo, our users, or others.

If Tempo is involved in a merger, acquisition, or sale of assets, personal information may be transferred to the successor, which must honor this Policy.

---

## 4. Data Retention & Deletion

**Account deletion.** You can request account deletion from **Settings → Delete account** inside the App. If you signed in with Apple, deletion asks Apple to revoke Tempo's Sign in with Apple authorization. For Apple sign-in, you will be asked to confirm with Apple first. If Apple does not confirm the revocation, deletion still completes. A setup error can stop a deletion attempt. If a later step causes an attempt to fail after Apple revocation was requested, Apple's authorization may already have been revoked. When deletion succeeds, Tempo removes your account and its linked records from its active systems. The App also attempts to clear your local account state. The older-data and recovery copies on your device described in Section 1 are not removed by account deletion. If a local deletion step fails, the App records a retry for its next launch. The stable install identifier used for Live Activity registration is not cleared by account deletion (see Section 1). If a local Apple trial reminder has been scheduled, account deletion does not cancel it; it can remain on the device to warn you that Apple billing may continue. The device-local identifier associated with that reminder is not cleared by the account-deletion flow. It can also remain if the notification could not be scheduled, and it may remain on your device until you uninstall the App (see Section 1). This deletion cannot be reversed through the App. Backup, provider-log, and device-backup copies may also remain for the periods described in the providers' privacy notices. Deleting your account does not cancel an Apple subscription (see Terms Section 3). Tempo's deletion process does not delete purchase records held by Apple or RevenueCat. In builds where RevenueCat is configured, the account-deletion flow does not request deletion of a RevenueCat customer record. You can contact support to ask about deletion of that record.

**Deleting an individual rep.** When you delete a rep from your history, the App removes the session from the visible list but keeps a deletion record on your device and syncs that record to Supabase when you are signed in, so a stale copy on another device cannot restore it. The record includes the rep's identifier and deletion time and is associated with your account. The source database schema deletes these records when your account is deleted.

**Unconfirmed email accounts.** Once Tempo activates its cleanup process, it may delete a non-anonymous account that has an email address, has no confirmed email, and has exactly one sign-in identity, which is an email identity. Both the account and its email identity must be more than 30 days old. Accounts with a confirmed email or another sign-in method are not eligible. Each cleanup run may delete up to 100 eligible accounts.

**Live Activity records.** Tempo's source migrations define a daily cleanup intended to remove a Live Activity push-token record once one day has passed after the earliest of its update being sent, the record being deactivated (for example, when a rep ends or you sign out), or the rep's target time. The cleanup is designed to run daily, so removal could take up to about a further day. Actual removal timing depends on the deployed schedule.

**Analytics.** If a stored mapping links your account to an analytics identifier, Tempo sends that identifier to PostHog before deleting the account; your account identifier and the server-side mapping are not sent to PostHog. PostHog processes deletion requests asynchronously. If PostHog finds a person record, its response must confirm that deletion of the person, events, and recordings is queued before account deletion continues. If PostHog finds no person record, its response may be accepted without confirming that related events were queued; events not attached to a person may remain. If Tempo cannot confirm whether your account was deleted, your local data is kept and you should contact support@focustempo.app before trying again. If Tempo confirms that account deletion did not complete, follow the message in the App or contact support.

**Backups, logs, and device copies.** Copies in backups, provider logs, or device backups may remain after active-system deletion. Supabase lists one day of API and database log access for its Free plan. Provider backups and logs may remain for the periods described in their privacy notices.

**Waitlist and beta records.** If we hold a record from a waitlist or beta-interest sign-up, email support@focustempo.app to ask us to remove it or stop related messages.

**Featurebase board content.** Feedback, comments, and votes you submit on the Featurebase board are held by Featurebase and are not deleted when you delete your Tempo account. To request removal, email support@focustempo.app. Featurebase's privacy policy describes its retention periods, including deleted account data after 90 days and support tickets after 2 years. Public board content may remain until Tempo or Featurebase removes it.

If you do not delete your account, we keep your data for as long as your account is active, so Tempo can keep working across your devices.

---

## 5. Your Rights

Depending on where you live, you may have the right to access, correct, export, or delete your personal data, to object to or restrict certain processing, and to withdraw consent.

- **Delete your account:** Settings → Delete account, inside the App.
- **Export your rep history:** Settings → Export rep history. This is a Premium feature. You do not need Premium or the in-app export to make an applicable legal access or portability request by emailing support@focustempo.app.
- **Access, correction, restriction, objection, and other requests:** email support@focustempo.app. We may request additional information necessary to verify your identity before acting. We will respond within the time required by applicable law. Applicable legal rights requests do not require payment, except where a fee is expressly permitted by law. If we cannot grant a request, we will explain the reason and applicable complaint or appeal options unless the law prevents us from doing so. Where applicable law permits an authorized agent to act for you, we may verify the agent's authority and your identity. We will not discriminate against you for exercising rights protected by applicable law. Depending on where you live, additional rights may apply under local law, and nothing in this Policy limits them.
- **Withdraw consent:** email support@focustempo.app to withdraw consent. Withdrawal does not affect the lawfulness of processing based on consent before withdrawal. If you previously signed up for launch or beta messages, you can also ask us to stop those messages and remove any remaining signup record. If analytics is available, you can turn it off in Settings.

This Policy explains our practices; reading it or accepting the Terms is not, by itself, consent to optional analytics.

**EU/UK users (GDPR and UK GDPR):** In addition to the rights above, you have the right to data portability, to object to processing where it is based on legitimate interests, and to lodge a complaint with your local supervisory authority (or, for the UK, the Information Commissioner's Office), or with the Philippines' National Privacy Commission, where we are based.

**UK users:** If UK GDPR applies to our processing, you also have the right to make a complaint directly to Tempo under Section 164A of the Data Protection Act 2018 if you believe our handling of your personal data infringes the UK GDPR. You can email support@focustempo.app to make a complaint. We must acknowledge it within 30 days, take appropriate steps without undue delay, keep you informed about progress on the complaint, and tell you the outcome.

- **Our legal basis for processing (EU/UK)**:
  - Account and activity data (email, reps, urges, streaks, preferences): necessary to perform our contract with you (Art. 6(1)(b)).
  - Personalization, Live Activity updates, the Apple-provided name, and RevenueCat subscription checks: necessary to perform our contract with you (Art. 6(1)(b)). These are part of the features you sign up for.
  - Subscription records for the Premium subscription: necessary to perform our contract with you and to comply with legal obligations (Art. 6(1)(b) and (c)).
  - Feedback you send us: our legitimate interest in answering you and improving Tempo (Art. 6(1)(f)). Sending feedback is optional.
  - Website logs, Google Fonts, Expo update requests, Vercel Web Analytics, the Cloudflare RUM beacon, and the Featurebase board: our legitimate interest in operating, securing, and improving the service (Art. 6(1)(f)).
  - Answering privacy requests, keeping required records, and breach notices: to comply with legal obligations (Art. 6(1)(c)).
  - App analytics and the analytics link record: your consent, which you can withdraw at any time in Settings (Art. 6(1)(a)).
  - Any remaining records from past waitlist or beta sign-ups: your consent at sign-up, which you can withdraw (Art. 6(1)(a)).
- **International transfers:** see Section 8.

**California residents (CCPA/CPRA):** If the California Consumer Privacy Act, as amended by the California Privacy Rights Act, applies to Tempo, you have the right to know what personal information we collect, to correct or delete it, and to opt out of its sale or sharing. Tempo does not sell or share personal information as those terms are defined by California law.

---

## 6. Security

We use account-level access rules intended to limit each account to its own records, and transport encryption. Access rules vary by data type and service, and some operations require authorized service access. No system is 100% secure, and we cannot guarantee absolute security.

---

## 7. Children's Privacy

Tempo is intended for people aged 13 or older, and the App Store listing is intended to display a 13+ age rating. The rating helps describe age suitability; it does not verify your age. We do not knowingly collect personal information from anyone under 13. The App does not ask for your date of birth or verify your age at sign-up; by using the App, you represent in the Terms that you meet the 13+ eligibility requirement. The Featurebase product-feedback board is also not intended for anyone under 13. If you believe a child under 13 has created a Tempo account, contact support@focustempo.app and we will delete it.

---

## 8. International Data

Tempo is operated from the Philippines. The App is intended to be available in all App Store countries and regions. Our Supabase project is hosted in Singapore. PostHog analytics data is hosted in the EU. Supabase may also process information elsewhere for support, security, logs, and other services. Other providers may process information in countries other than the country where you live. Supabase, RevenueCat, and PostHog publish data processing terms that describe safeguards for certain international transfers, including standard contractual clauses where applicable. Featurebase is based in Estonia and may process board data in the EU and through subprocessors in other countries; its data processing agreement and subprocessor list describe the safeguards. You can email support@focustempo.app to ask for information about the safeguards that apply to a transfer.

---

## 9. Philippines Data Privacy Act (RA 10173)

Because Tempo is operated from the Philippines, the Data Privacy Act of 2012 (Republic Act No. 10173) applies to our processing of personal information.

- **Your rights under RA 10173** include the right to be informed about processing and receive the disclosures listed in Section 16(b); reasonable access on demand to the information and items listed in Section 16(c), including its sources, recipients, processing method, disclosure reasons, significant automated decisions, last-access and modification dates, and controller details; to dispute inaccurate information and request correction; to request suspension, withdrawal, blocking, removal, or destruction on the grounds in Section 16(e); to data portability where the legal conditions in Section 18 apply; to lodge a complaint with the National Privacy Commission (NPC) at [privacy.gov.ph](https://privacy.gov.ph); and to seek indemnification for damages in the circumstances provided by law. Where Section 17 applies, a data subject's lawful heirs or assigns may invoke these rights.
- **Data Protection Officer:** Zachary Yao, support@focustempo.app.

---

## 10. Data Breach Notification

**Philippines (RA 10173, Section 20(f), and NPC Circular 16-03).** A personal data breach requires notification to the NPC when it involves sensitive personal information, or other information that may be used to enable identity fraud, that is reasonably believed to have been acquired by an unauthorized person, and that is likely to give rise to a real risk of serious harm.

- **To the NPC:** we will notify the NPC within 72 hours after we know, or reasonably believe, that the breach has occurred, based on the information then available. We will submit a full report within five days unless the NPC allows a longer period.
- **To affected individuals:** we will notify them within 72 hours after we know, or reasonably believe, that the breach has occurred, where the breach meets the test set out above. Notification may be delayed only to the extent necessary to determine the breach's scope, prevent further disclosure, or restore the integrity of our systems. Any additional postponement or exemption requires the NPC's authorization.

**EU and UK (GDPR Articles 33 and 34; UK GDPR Articles 33 and 34).**
- We will notify the relevant supervisory authority (in the UK, the Information Commissioner's Office) without undue delay and, where feasible, within 72 hours after becoming aware of a breach that is likely to result in a risk to people's rights and freedoms.
- We will tell affected individuals without undue delay where a breach is likely to result in a high risk to their rights and freedoms, subject to the exceptions in the applicable Article 34.

In each case, we will describe what happened, what data was involved, the likely consequences, any assistance we will provide, and what we are doing about it. For a Philippine notice, contact Zachary Yao at support@focustempo.app.

---

## 11. Changes to This Policy

We may update this Privacy Policy as Tempo changes, for example if subscription processing changes. We will update the "Last updated" date above. For material changes affecting App users, we will notify you in the App or by email before they take effect. For material changes affecting Website visitors, we will provide a prominent notice on the Website before they take effect. A notice or your continued use of the service does not replace any separate consent required by applicable law for changed processing.

---

## 12. Contact Us

Tempo, operated by Zachary Yao
2F Jupiter Place, 136-138 Jupiter Street, Makati City, Philippines
**support@focustempo.app**
