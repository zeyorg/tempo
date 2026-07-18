# Tempo Privacy Policy

**Effective date:** July 15, 2026
**Last updated:** July 18, 2026

> ⚠️ **Not legal advice.** This policy was drafted to match Tempo's actual data practices, referencing Apple's [User Privacy and Data Use](https://developer.apple.com/app-store/user-privacy-and-data-use/) guidelines, the Philippines' Data Privacy Act of 2012 (RA 10173) and NPC guidance, and GDPR. It has not been reviewed by an attorney — that's a known, accepted gap for now (see [pre-launch-checklist.md](./pre-launch-checklist.md)), not something blocking TestFlight.

Tempo ("Tempo," "we," "us," or "our") is operated by Vicki Yao, 2F Jupiter Place, 136-138 Jupiter Street, Makati City, Philippines. This Privacy Policy explains what information the Tempo iOS app (the "App") and the focustempo.app website (including its waitlist) collect, how we use it, who we share it with, and the choices you have.

For purposes of the EU/UK General Data Protection Regulation, Tempo (operated by Vicki Yao) is the **data controller** for the personal data described below.

Questions or requests: **support@focustempo.app**

**In short:** we collect your email to run your account (and your waitlist signup, if that's how you found us), your logged reps/urges to run the app itself, and a push token if you turn on notifications. We don't use ads, don't sell your data, and you can delete everything permanently from Settings at any time.

---

## 1. Information We Collect

**Account information.** When you create a Tempo account, we collect your email address and an authentication identifier issued by Supabase Auth. If you sign in with Google or Apple, we receive the email and identifier associated with that account — never your Google or Apple password. If you use Sign in with Apple, Apple may also share your name (first and last) with us the first time you sign in; we store it on your account.

**Activity data you log in the app.** Tempo's core purpose is tracking your focus practice, so your account stores:
- Rep and urge sessions — type, mode, duration, outcome, reflection notes, escape routes, ratings, and ritual checklist state
- Preferences, streaks, active and completed challenges, and shutdown notes
- Onboarding progress and subscription tier (Free / Pro)

**Device data.** If you enable notifications, we store a device push token so we can deliver Live Activity updates (e.g., your countdown on the lock screen and Dynamic Island).

**Subscription data.** Tempo Pro is not yet available for purchase. During the current beta/TestFlight period, every account has full access for free and no payment or subscription data is collected. When Tempo Pro launches, it will be billed through Apple's In-App Purchase system and managed via **RevenueCat**, and this section will be updated to describe that data flow before it goes live.

**Analytics data.** Tempo is not currently using any analytics SDK in its App Store release. If we enable product analytics (we plan to use **PostHog**) in a future version, it will collect device/OS information, app usage events (e.g., which screens you use), and, if you're signed in, may be linked to your account to help us understand usage patterns. We will not use analytics data for advertising or share it with data brokers, and we will update this policy when analytics goes live.

**Website waitlist & beta interest.** If you join Tempo's waitlist or express interest in the beta at focustempo.app, we collect your email address and send it to **Loops**, our email platform, to notify you about launch and beta access — tagged only with a source label and your waitlist/beta group membership, nothing else. If you resubmit a corrected email, your previous entry is deleted automatically. To be removed entirely, email support@focustempo.app.

**Cookies & website analytics.** focustempo.app does not use cookies. It uses **Vercel Web Analytics**, a cookieless analytics tool: per [Vercel's own privacy documentation](https://vercel.com/docs/analytics/privacy-policy), it identifies visitors with a hash generated per request rather than a cookie, doesn't store your IP address or any personal identifier, and automatically discards session data after 24 hours. It records anonymized page-view events (URL, referrer, approximate location, device/browser type). The Tempo iOS app is a native app, not a website, so cookies don't apply to it either. Loops (Section 3) may use cookies within its own systems, governed by [Loops' own privacy policy](https://loops.so/privacy) — not by us.

**What we do not collect:** precise GPS location, health or biometric data, microphone or camera data, or contacts.

---

## 2. How We Use Your Information

- Operate and sync your account and activity across your devices
- Notify you about launch and beta access if you join our website waitlist
- Deliver push notifications and Live Activity updates you've enabled
- Diagnose bugs and understand feature usage (once analytics is enabled)
- Respond to support requests sent to support@focustempo.app
- Comply with legal obligations

We do not use your data to serve you third-party ads, and we do not sell or rent your personal information to anyone.

---

## 3. Who We Share Data With

Tempo uses the following service providers, each of which processes data only on our behalf and only as needed to run the App:

| Provider | Purpose | What they receive |
|---|---|---|
| **Supabase** | Database, authentication, backend functions (hosted in `ap-southeast-1`, Singapore) | Account and activity data described above |
| **Resend** | Sends password reset and account verification emails | Your email address and a time-limited reset/verification token |
| **RevenueCat** *(planned, not yet active)* | Subscription management, once Tempo Pro is purchasable | Subscription/entitlement status, anonymized purchase events |
| **Apple** | App Store payments, Sign in with Apple, push notifications (APNs) | Payment processing, Apple ID identifier (if used), device push token |
| **Google** | Google Sign-In | Google account identifier and email (if used) |
| **PostHog** *(planned, not yet active)* | Product analytics | Device/usage events, account identifier if signed in |
| **Loops** | Waitlist/beta email notifications from focustempo.app | Email address, source tag, waitlist/beta group membership |
| **Vercel** | Website hosting and cookieless analytics for focustempo.app | Anonymized page-view events (URL, referrer, approximate location, device/browser type) — no cookies, IP address, or personal identifier |

We do not share your data with these providers for their own marketing purposes, and each is contractually limited to using it only to provide their service to us. Each maintains a standard Data Processing Agreement (DPA) covering GDPR/UK GDPR: [Supabase](https://supabase.com/legal/dpa), [Resend](https://resend.com/legal/dpa), [RevenueCat](https://www.revenuecat.com/dpa), [PostHog](https://posthog.com/dpa), and [Loops](https://loops.so/dpa) (Loops' DPA is accepted automatically by using their service — no separate action needed).

We may also disclose information if required by law, subpoena, or to protect the rights, property, or safety of Tempo, our users, or others.

---

## 4. Data Retention & Deletion

You can permanently delete your account and all associated data at any time from **Settings → Delete Account** inside the app. Deletion is:

- **Self-serve** — no need to email support
- **Immediate** — processed the moment you confirm
- **Permanent** — removes your account, all logged reps/urges, preferences, challenges, and push tokens via cascading deletion, with no recovery period afterward

If you don't delete your account, we retain your data for as long as your account is active, so Tempo can keep working across your devices. Waitlist entries are kept until you unsubscribe, ask us to remove you, or (if Tempo launches and you never engage with onboarding outreach) we clear inactive entries after a reasonable period.

---

## 5. Your Rights

Depending on where you live, you may have the right to access, correct, export, or delete your personal data, and to object to or restrict certain processing.

- **Access, correction, deletion:** available directly in the app (Settings), or by emailing support@focustempo.app
- **EU/UK users (GDPR):** In addition to the rights above, you have the right to data portability, to object to processing based on legitimate interest, and to lodge a complaint with your local supervisory authority (or the Philippines' National Privacy Commission, where we're based).
  - **Our legal basis for processing:** account and activity data (email, reps, urges, streaks, preferences) — necessary to perform our contract with you (Art. 6(1)(b)); subscription/billing data — necessary to perform our contract and comply with legal obligations (Art. 6(1)(b)/(c)); waitlist/beta email — your consent, withdrawable anytime (Art. 6(1)(a)); analytics data, once enabled — our legitimate interest in understanding how Tempo is used (Art. 6(1)(f)), or your consent where required by law.
  - **EU representative:** Tempo's EU processing is limited to whatever App Store users opt in from the EU/UK, is not large-scale, and does not involve special-category data — so we rely on the Article 27(2)(a) exemption from appointing a formal EU representative. We'll revisit this if our EU/UK user base grows materially.
  - **International transfers:** see Section 8.
- **California users (CCPA/CPRA):** you have the right to know what we collect, delete it, and opt out of "sale" or "sharing" — Tempo does not sell or share personal information as those terms are defined by California law.

---

## 6. Security

We use industry-standard measures to protect your data, including encryption in transit (TLS) and Supabase's row-level security policies, which restrict every account's data to that account alone. No system is 100% secure, and we cannot guarantee absolute security.

---

## 7. Children's Privacy

Tempo is not directed at children under 13, and we do not knowingly collect personal information from anyone under 13. If you believe a child under 13 has created a Tempo account, contact support@focustempo.app and we will delete it.

---

## 8. International Data

Tempo is operated from the Philippines. Your data is stored on Supabase infrastructure in Singapore (`ap-southeast-1`), and may be processed by service providers located in other countries (including the United States, for Apple, Google, Resend, RevenueCat, PostHog, and Loops). If you're in the EU/UK, this means your data leaves the EU/UK when we use these providers. We rely on each provider's Standard Contractual Clauses (SCCs) for this: RevenueCat's DPA explicitly uses SCCs (including the UK Transfer Addendum); Resend is certified under the EU-U.S. Data Privacy Framework and its UK extension; Supabase's, PostHog's, and Loops' DPAs each incorporate SCCs for EU/UK/Swiss transfers.

---

## 9. Philippines Data Privacy Act (RA 10173)

Because Tempo is operated from the Philippines, Republic Act No. 10173 (the Data Privacy Act of 2012) applies directly to us as a **Personal Information Controller**, regardless of where our users are located.

- **Your rights under RA 10173** mirror the rights described in Section 5 above: access, correction, erasure/blocking, data portability, and the right to lodge a complaint — with the Philippines' National Privacy Commission (NPC) at [privacy.gov.ph](https://privacy.gov.ph).
- **NPC registration.** Registration with the NPC is mandatory only for organizations that process sensitive personal information (health, government IDs, etc. — not the focus/activity data Tempo collects) of 1,000+ individuals, employ 250+ people, or whose processing otherwise poses a real risk to data subjects' rights. Tempo currently meets none of these thresholds, so we rely on the NPC's sworn-declaration exemption path rather than full registration. **This needs revisiting if Tempo starts collecting sensitive personal information, or grows past roughly 1,000 active users.**
- **Compliance Officer for Privacy (COP).** RA 10173's implementing rules require every Personal Information Controller, regardless of size, to designate a Compliance Officer for Privacy responsible for data protection compliance. Tempo's Compliance Officer for Privacy is reachable at support@focustempo.app; the officer's name is on file and available to the NPC or to data subjects on request, consistent with NPC guidance that this detail does not need to be published in the public policy text.

---

## 10. Data Breach Notification

If a breach involving your personal data occurs that's likely to cause you real harm (for example, exposing your email or account data through unauthorized access), we will notify the affected individuals and, where required, the National Privacy Commission and/or relevant EU/UK supervisory authority within 72 hours of becoming aware of it, consistent with RA 10173 and GDPR Article 33/34. We'll tell you what happened, what data was involved, and what we're doing about it.

---

## 11. Changes to This Policy

We may update this Privacy Policy as Tempo evolves (for example, when analytics or subscriptions go live). We'll update the "Last updated" date above, and for material changes, we'll notify you in the app or by email at least a few days before they take effect.

---

## 12. Contact Us

Tempo, operated by Vicki Yao
2F Jupiter Place, 136-138 Jupiter Street, Makati City, Philippines
**support@focustempo.app**

---

### Compliance notes (not part of the published policy)

- Referenced Apple's [User Privacy and Data Use](https://developer.apple.com/app-store/user-privacy-and-data-use/) guidelines for required content: what's collected, how it's used, third-party disclosure, retention/deletion, and consent revocation — all present above.
- This policy's language should match your App Store Connect **App Privacy** (nutrition label) answers exactly. Based on this document, expect to declare: Contact Info (email), User Content (usage data), Identifiers (device ID / account ID), and Purchases (subscription status) — all as "Linked to You," none as "Used to Track You" unless analytics/ad tracking changes.
- RA 10173 research sourced from the [National Privacy Commission](https://privacy.gov.ph/data-privacy-act/), NPC Circular 2022-04 (registration thresholds), and NPC Circular 16-03 (72-hour breach notification). Re-verified July 17, 2026 — still the current law, no 2026 replacement; the three-track framework (mandatory registration at 1,000+ customers / 250+ employees / risk-based processing, voluntary registration, or sworn-declaration exemption) matches Section 9 as written.
- Section 9's Compliance Officer for Privacy line was changed July 18, 2026 to remove the personal name from the public-facing text, after verifying with NPC guidance that the COP's name only needs to be registered with the NPC and available on request — not published in the privacy policy itself. GDPR's controller-identity requirement (intro paragraph, data controller line, Section 12 contact block) is a different, stricter requirement — a sole proprietor's actual legal identity, not just a trade name, likely is required there, so those mentions were kept. Full audit of every mention: [personal-name-mentions.md](./personal-name-mentions.md).
- DPA links verified live as of this draft: [Supabase](https://supabase.com/legal/dpa), [Resend](https://resend.com/legal/dpa), [RevenueCat](https://www.revenuecat.com/dpa), [PostHog](https://posthog.com/dpa), [Loops](https://loops.so/dpa). Loops (Astrodon Corporation, US-based) auto-accepts its DPA on service use and uses SCCs for international transfers, per [Loops' DPA](https://loops.so/dpa) and [privacy policy](https://loops.so/privacy) fetched July 17, 2026.
- The waitlist integration (`api/loops.js` in the focustempo.app project) was read directly to confirm exactly what's sent to Loops: email address, a static source tag, and waitlist/beta group membership — no name, company, or other fields, even though Loops' own systems can collect more. The site itself loads no tracking scripts (confirmed by inspecting the landing page source), so "no cookies on focustempo.app" is accurate; Loops' own cookie use (session/preference/security/advertising, per their privacy policy) is Loops' own property, not focustempo.app's, and is disclosed as such in Section 1.
- July 18, 2026 QA pass: reviewed against the `privacy-policy` skill's 14-section standard template and current external best-practice research (TermsFeed, CookieYes, IAPP plain-language guidance). Added: a top-of-document plain-English summary (readability best practice — "if a reader can't understand the key points in 90 seconds, rewrite it"), an explicit standalone Cookies disclosure (was previously folded into the waitlist paragraph), and a waitlist-specific legal basis (consent) in Section 5. Confirmed no AI/automated decision-making disclosure is needed — Tempo's recommendation/streak logic is rule-based, not machine-learning-driven, so the 2026 AI-disclosure best practice doesn't apply here.
- Remaining action items before general App Store launch (not TestFlight blockers) are tracked in [pre-launch-checklist.md](./pre-launch-checklist.md).
