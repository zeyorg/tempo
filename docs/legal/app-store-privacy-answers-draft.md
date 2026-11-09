# App Store privacy answers draft

**Status:** AI-assisted draft for owner review. This is not legal advice and not a submitted App Store answer. The label must match the shipping build.

**Base:** `main` at `7b46004`, plus the policy edits in this branch.

## How to read this

Apple asks two separate questions for each data type:

1. **Is it linked to the user's identity?** If the data is connected to the user's account or device, answer linked.
2. **Is it used for tracking?** Tracking means linking app data with third-party data for targeted advertising or sharing it with a data broker. Analytics that is not used for ads is not automatically tracking.

The tables below use the conservative answers. Change them only with evidence from the shipping build.

## App Store Connect summary

Use this as the top-level answer before the detailed tables.

| App Store section | Tempo answer |
|---|---|
| Data Used to Track You | None. No ATT prompt. |
| Data Linked to You | Contact Info (Email Address, Name), User Content, Health & Fitness (Health), Identifiers (User ID, Device ID), Purchases (Purchase History), and, only when analytics is on, Usage Data and Diagnostics. |
| Data Not Linked to You | None. |
| Data Not Collected | Precise Location, Contacts, Photos or Videos, Audio Data, Browsing History, Search History, Advertising Data, Sensitive Info, and Financial Info (Payment Info). Apple processes payments. |

## Current build: PostHog off, RevenueCat on

| Apple category | Tempo data | Linked | Tracking | Purpose |
|---|---|---|---|---|
| Contact Info: Email Address | Account email | Yes | No | App Functionality |
| Contact Info: Name | Apple-provided name on first sign-in | Yes | No | App Functionality |
| User Content: Other User Content | Reps, urges, goals, reflections, parked thoughts, shutdown notes, tomorrow's task, feedback | Yes | No | App Functionality |
| Health & Fitness: Health | Anxiety and Fatigue labels, notes that may reveal health information | Yes | No | App Functionality |
| Identifiers: User ID | Supabase account ID | Yes | No | App Functionality |
| Identifiers: Device ID | Stable install ID, Live Activity device ID | Yes | No | App Functionality |
| Purchases: Purchase History | RevenueCat and Apple purchase and entitlement data | Yes | No | App Functionality, Analytics |
| Usage Data: Product Interaction | RevenueCat subscription analytics, if the SDK sends it. The exact payload is unverified. | Yes | No | App Functionality, Analytics |
| Diagnostics: Crash Data | No third-party crash SDK in the current build. Apple collects its own crash reports. | Not applicable | No | Not applicable |
| Location: Coarse Location | No app-level location. Supabase request logs may contain country metadata. Project-specific fields are unverified. | Unverified | No | Unverified |
| Financial Info: Payment Info | Apple processes payments. Tempo does not receive card data. | No | No | Not applicable |
| Precise Location, Contacts, Photos, Audio, Browsing History, Search History, Advertising Data, Sensitive Info, Financial Info | Not collected | Not applicable | No | Not applicable |

## After analytics enablement: PostHog on, RevenueCat on

Add or change these rows:

| Apple category | Tempo data | Linked | Tracking | Purpose |
|---|---|---|---|---|
| Usage Data: Product Interaction | PostHog events: onboarding, rep and urge actions, paywall views, feature use, screen names | Yes | No | Analytics |
| Diagnostics: Other Diagnostic Data | JavaScript exception types, app version, OS, device type, session identifier | Yes | No | Analytics, App Functionality |
| Identifiers: User ID | The random analytics ID is linked to the account only in the server-side mapping | Yes | No | Analytics, App Functionality |

The existing Contact Info, User Content, Health, Device ID, and Purchase History rows do not change.

## Why the analytics rows are linked

PostHog receives a random analytics ID, not the account ID. Supabase stores a link between the account and the analytics ID so account deletion can find the data. Apple's "linked" answer turns on whether the developer can connect the data to the user. Because Tempo can connect it through the server-side mapping, the conservative answer is linked.

## Why the analytics rows are not tracking

The data is not used for targeted advertising, not linked with data from other companies for advertising or measurement, and not shared with a data broker. PostHog's project settings discard client IP data, and the SDK disables GeoIP. No advertising identifier is collected.

## Open items before submission

1. Confirm the shipping build has no PostHog collection. If `ANALYTICS_COLLECTION_ENABLED` is false, do not add the analytics rows.
2. Confirm the RevenueCat SDK payload. The current policy says the exact device and OS data has not been verified.
3. Confirm whether Supabase request logs produce coarse location. If they do, add Coarse Location or document why it is not app collection.
4. Confirm the Health classification for Anxiety and Fatigue. The conservative draft declares Health. A narrower reading is possible, but it is a judgment call.
5. Confirm the Purchase History row. The observed label currently omits it, while RevenueCat receives the account ID and purchase data.
6. Confirm the final label against the exact release build, not only this source tree.
