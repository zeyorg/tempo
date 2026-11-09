# Analytics go-live policy and Terms diff

**Status:** Applied to `docs/legal/privacy-policy.md`. The policy now describes the release configuration.

Do not publish the policy until all of the following are true:

1. The PostHog DPA is signed.
2. `ANALYTICS_COLLECTION_ENABLED` is true in the shipping build.
3. The consent UI is enabled and tested.
4. The owner approves this text.

This is AI-assisted drafting, not legal advice. The policy describes the release build, not the current development build.

## Changes

### Line 12, In short

**Current:** "PostHog app analytics is not turned on"

**Replacement:** "PostHog app analytics is opt-in and can be turned off in Settings"

### Line 39, Analytics data

**Current:** the full paragraph beginning "Tempo's PostHog app analytics is not turned on in the current App build."

**Replacement:**

**Analytics data.** Tempo's PostHog app analytics is opt-in and processed on the basis of your consent. You can turn it off at any time in Settings, and turning it off stops collection and clears queued events. RevenueCat also uses subscription and purchase information for its dashboard analytics, as described in its privacy documentation. The configuration uses a random analytics identifier and keeps your account identifier, name, email, and free text out of analytics events. A separate server-side record can link that identifier to your account; the link and your account identifier are not sent to PostHog. If you request account deletion and a stored mapping links your account to an analytics identifier, the deletion flow sends that identifier to PostHog for deletion. If PostHog finds no person record, related events that are not attached to a person may remain even if the request is accepted (see Section 4). The events cover app activity, screen names, onboarding progress, selected rep and urge actions, paywall interactions, feedback-submission activity, and limited JavaScript error types. Event data may also include technical information such as the analytics SDK's name and version, the App's version and build, your operating-system name and version, device type, and a session identifier. Some app-lifecycle events may include the previous App version and build. The configuration does not include screen recordings or session replay. Tempo keeps analytics events for one year. Uninstalling the App will not by itself remove analytics events already sent.

The `[PRE-PUBLICATION REVIEW: PM-04]` marker can be removed after the owner reviews this replacement. Other markers stay.

### Line 59, How we use information

**Current:** "Diagnose bugs and understand feature usage (only once analytics is turned on)"

**Replacement:** "Diagnose bugs and understand feature usage when you opt in to analytics"

### Line 79, Provider table

**Current:** "**PostHog** *(not enabled)*" and "No analytics events are sent while analytics is off. If enabled, the data described in Section 1, not account identifiers, names, emails, or free text. If a server-side mapping exists, account deletion sends the stored analytics identifier to PostHog for deletion; see Section 4 for the case where no person record is found."

**Replacement:** "**PostHog**" and "The data described in Section 1, not account identifiers, names, emails, or free text. If a server-side mapping exists, account deletion sends the stored analytics identifier to PostHog for deletion; see Section 4 for the case where no person record is found."

### Line 122, Withdraw consent

**Current:** "If analytics is later enabled, you will be able to turn it off in Settings."

**Replacement:** "You can turn analytics off at any time in Settings."

### Line 133, Legal basis

**Current:** "App analytics, if enabled: your consent, which you can withdraw at any time (Art. 6(1)(a))."

**Replacement:** "App analytics: your consent, which you can withdraw at any time (Art. 6(1)(a))."

### Line 187, Changes to this policy

**Current:** "for example if analytics is turned on or subscription processing changes"

**Replacement:** "for example if subscription processing changes"

### Terms line 59, Third-Party Services

**Current:** "... and RevenueCat (subscription management in configured builds)."

**Replacement:** "... RevenueCat (subscription management in configured builds), and PostHog (product analytics, only if you opt in)."

## No change

- Line 103 already describes the deletion flow and the zero-person residual accurately.
- Line 135 already lists the analytics link record.
- The retention section does not need a new bullet. The one-year period is stated in the analytics paragraph.
