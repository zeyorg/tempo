# TEM-299 read-only data-flow inventory

**Status:** Read-only technical inventory. This is not legal advice, not policy text, and not a publication. The separate legal owner drafts and reviews policy.

**Base:** `main` at `7b46004` (2026-11-09).

**Scope:** Live Activity token registration and retention, Purchase History data flows, the privacy-policy lines affected when PostHog analytics goes live, and the open questions to hand to the legal owner.

**Review documents:** `docs/legal/tem-299-legal-review.md` (decisions and risk register), `docs/legal/app-store-privacy-answers-draft.md` (App Store draft), `docs/legal/analytics-go-live-policy-diff.md` (prepared go-live diff), and `docs/legal/posthog-dpa-review.md` (DPA review).

## 1. Live Activity token registration

### What starts a registration

The current client registers a Live Activity push token only for a signed-in user. The trigger is the native ActivityKit token event, not the ordinary notification preference.

1. A rep starts and the app calls `startLiveActivity` (`mobile/src/screens/TimerScreen.tsx:555-563`).
2. ActivityKit emits a push token through `onPushToken` (`mobile/modules/inline/LiveActivity.swift:200-204, 289-291`).
3. The JS bridge deduplicates the token and buffers it until the activity ID is known (`mobile/src/modules/liveActivity.ts:38-57`).
4. `TimerScreen` subscribes to `onLiveActivityPushToken` and calls `registerLiveActivityPushToken` when the rep is running and registration is not suppressed (`mobile/src/screens/TimerScreen.tsx:526-553`).
5. `registerLiveActivityPushToken` verifies the current Supabase user, requires that the user matches the owner at rep start, loads the device ID, and upserts the row (`mobile/src/supabase/pushTokens.ts:100-171`).

The upsert writes (`mobile/src/supabase/pushTokens.ts:133-146`):

- `activity_id`
- `user_id`
- `device_id`
- `push_token`
- `apns_environment`
- `virtual_start_date`
- `target_minutes`
- `target_at`
- `sent_at: null`
- `apns_status: null`
- `release_key_hash`, when the device has one

`apns_environment` is hardcoded to `production` (`mobile/src/supabase/pushTokens.ts:26-28`). The code comment records that every EAS profile in this project uses Ad Hoc or App Store distribution, so no EAS build is sandbox.

### Re-registration and deactivation

- **Target change:** adding or subtracting a target minute calls `rescheduleLiveActivityPush`, which upserts the same `activity_id` with a new `target_minutes` and `target_at` (`mobile/src/screens/TimerScreen.tsx:1185-1221`).
- **Pause or urge:** when the rep is not running, the app deactivates the pending row by setting `sent_at` (`mobile/src/screens/TimerScreen.tsx:649-671`). On resume, it rebases `virtual_start_date` and re-arms the row. The urge correction path does the same (`mobile/src/screens/TimerScreen.tsx:1108-1118`).
- **Rep end:** `endRepLiveActivity` ends the native activity and deactivates the server row (`mobile/src/supabase/pushTokens.ts:214-219`).
- **Sign-out:** the app deactivates the current user's row before sign-out (`mobile/src/app/AppRoot.tsx:2822-2840`). If the device is offline, it queues a release request (`mobile/src/supabase/pushTokens.ts:222-239`).
- **Account switch:** the app calls the `deactivate-live-activity-push` Edge Function with the activity ID and device ID, and can roll back (`mobile/src/app/AppRoot.tsx:1436-1451`; `mobile/src/supabase/pushTokens.ts:265-296`).
- **Account deletion:** the app deactivates the row before deletion (`mobile/src/app/AppRoot.tsx:3038-3048`). The table's `user_id` foreign key also cascades on auth user deletion (`mobile/supabase/migrations/20260708060042_live_activity_push_tokens.sql:9`).
- **Token refresh:** ActivityKit may emit a new token. The same listener re-registers it, unless the rep is paused or registration is suppressed.

### Signed-out and legacy anonymous rows

- Current client: no account means no registration. `pushTokens.ts` returns before writing when `getSyncUserId()` is null (`mobile/src/supabase/pushTokens.ts:157-171`). The code comment records that the signed-out path was removed because the old endpoint accepted unauthenticated, service-role-backed writes.
- Current Edge Function: `register-live-activity-push` requires a verified JWT and takes `user_id` from the token, not the body (`mobile/supabase/functions/register-live-activity-push/index.ts:40-98`).
- Table schema: `user_id` is nullable and `device_id` is an alternate owner, because an older design allowed anonymous installs (`mobile/supabase/migrations/20260708062303_live_activity_push_tokens_anon_device.sql:6-10`). The current RLS policy blocks Supabase anonymous-auth sessions (`mobile/supabase/migrations/20260712135907_live_activity_push_tokens_anon_guard.sql:12-19`).
- Inventory note: legacy anonymous rows may exist from older builds. Current candidate behavior is signed-in only.

### Ordinary notification preference

The registration path does not read `notificationsEnabled`, `pushPermissionAsked`, or any ordinary notification setting. The only gate is that a Live Activity exists and ActivityKit issued a token.

This matches the current policy sentence at `docs/legal/privacy-policy.md:35`: "During a rep on a signed-in account, when Live Activities are available on your device, the App registers a Live Activity push token with our backend." The older issue text and the older published page said the token was stored when notifications were enabled. That sentence is no longer in the current draft.

**Technical recommendation to the legal owner:** keep the current code behavior and describe the actual trigger. Do not add an ordinary notification-preference check unless the legal owner decides the Live Activity token must be gated by that preference. The token is an ActivityKit push token for the lock-screen countdown, not an ordinary reminder token.

## 2. Live Activity retention and production pruning

### Source-defined retention

Two migrations define cleanup:

1. `20260708140506_cleanup_sent_live_activity_push_tokens.sql:4-11` schedules `cleanup-live-activity-push-tokens` daily at `03:00 UTC` and deletes rows where `sent_at < now() - interval '1 day'`.
2. `20260721070749_live_activity_scheduler_secret.sql:57-76` creates `prune_live_activity_push_tokens()` and schedules `prune-live-activity-push-tokens` daily at `04:00 UTC`. It deletes rows where either `sent_at < now() - interval '1 day'` or `target_at < now() - interval '1 day'`.

The second cleanup is broader. The first is redundant but may still exist as a separate cron job.

The sender sets `sent_at` and `apns_status` after an APNs attempt (`mobile/supabase/functions/send-live-activity-push/index.ts:229`). A row that is never sent is removed one day after `target_at`.

### Production pruning status

**Not verified.** The repository contains the schedule, but this inventory could not read the production `cron.job` table:

- The Supabase dashboard redirected to sign-in in the available browser session.
- `supabase projects list` failed with `Invalid access token`.
- No production database query was run.

The policy already says production deployment and schedule are unverified (`docs/legal/privacy-policy.md:101`). That statement is accurate for this inventory.

Exact verification queries for the owner or operations:

```sql
select jobid, jobname, schedule, active
from cron.job
where jobname in ('cleanup-live-activity-push-tokens', 'prune-live-activity-push-tokens');

select jobid, status, start_time, end_time
from cron.job_run_details
order by start_time desc
limit 20;

select count(*) as rows, min(created_at) as oldest_created, min(target_at) as oldest_target
from public.live_activity_push_tokens;
```

If both jobs are absent or inactive, rows may remain indefinitely, and the policy's "daily cleanup" sentence would not match production behavior. This is a release gate for the legal owner and TEM-333.

## 3. Purchase History data flows

### App to Apple

- Premium is an Apple In-App Purchase. Apple processes the purchase, keeps its own transaction and subscription records, and handles billing and refunds.
- Account deletion does not cancel an Apple subscription. The policy says this at `docs/legal/privacy-policy.md:95`.

### App to RevenueCat

- RevenueCat is configured only on iOS and only when `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` is present (`mobile/src/modules/revenueCat.ts:306-322`).
- The SDK is initialized with `Purchases.configure({ apiKey })`. RevenueCat receives its normal SDK payload, which its public documentation describes as including device and operating-system information. The exact payload of a Tempo build has not been verified.
- After sign-in, `applyIdentity` calls `Purchases.logIn(userId)` with the Supabase account ID. On sign-out it calls `logOut()` (`mobile/src/modules/revenueCat.ts:135-150`). Before sign-in, RevenueCat may create or use an anonymous App User ID.
- The app calls RevenueCat for offerings, purchase, restore, customer info, trial eligibility, and subscription management (`mobile/src/modules/revenueCat.ts:162-285`).
- RevenueCat's customer record is keyed by the Tempo account ID after sign-in, so its Purchase History is linked to that ID. RevenueCat also receives product identifiers, localized prices, trial eligibility, entitlement `tempo_premium`, expiration, renewal state, and period type.

### RevenueCat to Supabase

- The `revenuecat-webhook` Edge Function accepts RevenueCat events such as `INITIAL_PURCHASE`, `RENEWAL`, `CANCELLATION`, `EXPIRATION`, `BILLING_ISSUE`, and `TRANSFER` (`mobile/supabase/functions/revenuecat-webhook/handler.ts:11-21`).
- It validates a shared Authorization header, then reads the current subscription and entitlement from RevenueCat API v2 (`mobile/supabase/functions/revenuecat-webhook/snapshot.ts:262-305`).
- It writes `public.user_entitlements` through `record_revenuecat_entitlement_snapshot`.

Stored fields (`mobile/supabase/migrations/20261027012115_revenuecat_entitlements.sql:2-11`; `20261027071829_revenuecat_snapshot_order.sql:10-12`):

- `user_id`
- `entitlement_id` (`tempo_premium`)
- `is_active`
- `expires_at`
- `event_timestamp_ms`
- `last_event_id`
- `updated_at`
- `snapshot_order`

The table does not store the purchase amount, product name, receipt, or full transaction history. Those remain with Apple and RevenueCat.

### App Store privacy label

The recorded observation is that the current App Store Connect label lists Other User Content, User ID, Name, Device ID, and Email Address, and does not list Purchase History (`docs/legal/pre-launch-checklist.md:5`; `docs/legal/policy-review-open-items.md:13`). RevenueCat's public disclosure guide says its SDK collects Purchase History and recommends disclosure for Analytics and App Functionality, linked to identity when the app user ID maps to an identifiable account. Tempo passes the Supabase account ID to RevenueCat, so the linked case applies.

This is a legal and owner decision. The inventory does not change the label.

### Account deletion and Purchase History

- `delete-account` has no RevenueCat call. A search of `mobile/supabase/functions/delete-account` returns no RevenueCat or purchase reference.
- Deleting the Supabase auth user cascades `user_entitlements` (`mobile/supabase/migrations/20261027012115_revenuecat_entitlements.sql:3`).
- RevenueCat customer records and Apple purchase records remain. The policy discloses this at `docs/legal/privacy-policy.md:95`.
- RevenueCat's DPA is not recorded as accepted. The current checklist marks it open (`docs/legal/pre-launch-checklist.md:158`).

## 4. Privacy-policy lines affected when analytics goes live

### Stale line reference

The issue says line 31 says analytics "may be linked to your account." That was true at the issue's evidence snapshot, `996047b`. At that commit, line 31 was the analytics paragraph and said analytics "may be linked to your account."

The file has since been rewritten. In the current file, line 31 is the Quick Rep goal sentence. The analytics section is line 39.

Line 39 already says the planned configuration uses a random analytics identifier and that "a separate server-side record can link that identifier to your account; the link and your account identifier are not sent to PostHog." That matches the TEM-280 anonymous-only decision. The old "may be linked to your account" premise is out of date.

### Exact lines and changes

These are the lines that must change when collection starts. The change type is described, not drafted, because policy drafting belongs to the legal owner.

| Line | Current text, excerpt | Why it changes | Change type |
|---|---|---|---|
| 12 | "PostHog app analytics is not turned on" | Analytics is live. | Present tense. |
| 39 | "Tempo's PostHog app analytics is not turned on in the current App build." | Analytics is live. | Present tense. |
| 39 | "If we enable PostHog app analytics in a future release, it will be opt-in ... and this Policy will be updated before collection starts." | The future condition is now current. | Remove the future condition and the promise to update before collection. |
| 39 | "The planned configuration uses ..." | The configuration is active. | Remove "planned." |
| 39 | "The planned events cover ..." | The events are active. | Remove "planned." |
| 39 | "The planned event data may also include ..." | The event data is active. | Remove "planned." |
| 39 | "The planned configuration does not include screen recordings or session replay." | The configuration is active. | Remove "planned." |
| 59 | "Diagnose bugs and understand feature usage (only once analytics is turned on)" | Analytics is on. | Remove the parenthetical. |
| 79 | "**PostHog** *(not enabled)*" | The provider is active. | Remove "not enabled." |
| 79 | "No analytics events are sent while analytics is off. If enabled, the data described in Section 1 ..." | Analytics is on. | Present tense. |
| 103 | "If a stored mapping links your account to an analytics identifier ..." | The deletion flow is now reachable. | Review the conditional for accuracy; the zero-person residual remains. |
| 122 | "If analytics is later enabled, you will be able to turn it off in Settings." | Analytics is on. | Present tense. |
| 133 | "App analytics, if enabled: your consent ..." | Analytics is on. | Remove "if enabled." |
| 135 | "... and the analytics link record" | The link record is active. | Review the list item; no factual change to the mapping. |
| 187 | "... for example if analytics is turned on or subscription processing changes." | Analytics is already on. | Replace or remove the example. |

Line 39 also says "Uninstalling the App will not by itself remove analytics events already sent." That remains accurate.

Line 103's zero-person residual remains accurate only if the owner keeps the accepted residual. If the owner changes the deletion behavior, this line changes.

### Related gaps not resolved by this inventory

- **Plan choice versus purchase:** `docs/legal/privacy-policy.md:29` says "onboarding plan choice ... and subscription tier (Free / Premium)." The plan choice is not a purchase. TEM-279 is canceled; its cancellation is not proof that this wording is resolved.
- **Anxiety and Fatigue:** the labels and free text still need the counsel review tracked by TEM-281. Its archive status is not approval.
- **Synced user-written fields:** goals, parked thoughts, tomorrow's task, and other free text are mapped in `mobile/src/supabase/mapper.ts:31-62, 185-199`. The broader policy review for those fields is outside this inventory.

### Policy contradiction check

Checked against current source on `main` at `7b46004`. Statuses are `consistent`, `mismatch`, or `unverified`.

| Line | Statement | Source evidence | Status |
|---|---|---|---|
| 12 | PostHog analytics is not turned on | `ANALYTICS_COLLECTION_ENABLED = false` | Consistent |
| 29 | Premium status comes from the App Store purchase and the RevenueCat entitlement | The policy now says this. Premium is derived from the RevenueCat entitlement (`mobile/src/shared/lib/premium.ts:3-8`). `user_entitlements` stores the server state. | Consistent after the policy edit |
| 35 | Live Activity trigger and stored fields | Trigger and fields match. The policy now names the one-way hash used for offline sign-out. | Consistent after the policy edit |
| 37 | RevenueCat is configured in some builds | SDK loads on iOS when the key is present (`mobile/src/modules/revenueCat.ts:306-322`). Exact payload unverified. | Consistent |
| 39 | Analytics is off and planned | Current source matches. Becomes stale when analytics is on. | Consistent now |
| 41 | Feedback fields | `feedback.ts:38-43` stores account, body, app version, and platform. The table supplies the timestamp. | Consistent |
| 59 | Diagnostics only once analytics is on | Current source matches. | Consistent |
| 79 | PostHog not enabled | Current source matches. | Consistent |
| 95 | Deletion leaves Apple, RevenueCat, install ID, and trial reminder | `delete-account` has no RevenueCat call. Install ID and reminder are not cleared. | Consistent |
| 101 | Daily Live Activity cleanup | Two schedules exist. Production activation is unverified. | Unverified |
| 103 | Analytics deletion behavior | Handler matches, including the zero-person branch. | Consistent |
| 122 | Analytics can be turned off later | Consent toggle exists and persists. | Consistent |
| 133 | Analytics basis is consent if enabled | SDK is opt-in and consent-based. | Consistent |
| 135 | The analytics link record exists | `posthog_identity_mappings` exists. | Consistent |
| 187 | Example: analytics is turned on | Current source matches the conditional example. | Consistent |

Concrete findings:

1. **Line 29 is fixed.** The policy now says Premium comes from the App Store purchase and the RevenueCat entitlement, not the plan choice. The profile still stores the plan choice, and the policy describes it as a preference.
2. **Line 35 now names the hash.** The policy now includes the one-way hash used for offline sign-out (`mobile/src/supabase/pushTokens.ts:128-146`; `mobile/supabase/migrations/20261108120000_live_activity_release_key.sql`). It is a hash, not the key. The disclosure is conservative.
3. **Line 101 says one daily cleanup.** The source defines a 03:00 cleanup and a broader 04:00 prune. The 04:00 job is the effective one. Production is unverified.
4. **The live page is older than the repository draft.** It contains the contradictions listed in Section 5.

### Status of the issue's six gaps

Several gaps in the issue were written against an older draft. This is the current status.

| Issue gap | At 996047b | Current status |
|---|---|---|
| 1. Synced user-written fields not listed | Lines 22-27 listed sessions but not goals, parked thoughts, or tomorrow's task. | Addressed. Current lines 27-28 name session goals, parked thoughts, and tomorrow's task. The broader legal review of the field list remains. |
| 2. Live Activity token stored when notifications are enabled | Line 27 said "If you enable notifications, we store a device push token." | Addressed. Current line 35 describes the signed-in rep and Live Activities trigger. The code does not check the notification preference. The product decision remains. |
| 3. Stored metadata and pruning | No field list or retention detail. | Partial. Current line 35 now names all stored fields, including the one-way hash. Line 101 describes daily cleanup. Production activation is unverified. |
| 4. PostHog wording conflicts with the decision | Line 31 said analytics "may be linked to your account." | Partial. Current line 39 matches the anonymous-only model. The conditional language remains until analytics is enabled; the go-live diff is prepared. |
| 5. Plan choice is not a purchase | Line 29 said "subscription tier." | Addressed. Current line 29 says Premium comes from the App Store purchase and the RevenueCat entitlement. The plan choice is a preference. |
| 6. Account deletion timing by store | The old text described immediate permanent deletion. | Partial. Current line 95 discloses the known limits. Apple and RevenueCat timing remains unconfirmed. |

## 5. Published page vs candidate draft

The live page at `https://focustempo.app/privacy.html` was fetched read-only on 2026-11-09. It is the July 15, 2026 text, last updated July 18, 2026. It is not the repository draft.

The live page still says:

- The website has a waitlist and collects email for it.
- A push token is stored if the user enables notifications.
- Tempo Pro is not purchasable, and every beta account has full access for free.
- No analytics SDK is in use, PostHog is planned, and PostHog will receive "your account identifier if signed in."
- Google Sign-In is a supported method.
- The app is not directed at children under 13.
- Account deletion is immediate and permanent, and removes all associated data.
- The app does not collect health or biometric data.
- The website uses no cookies and only Vercel Web Analytics.

The repository draft says the opposite or a more limited version for most of these points. It removes the waitlist, describes the signed-in Live Activity trigger, treats RevenueCat as configured, keeps PostHog anonymous, uses 16+, discloses backup and provider copies, discloses the Anxiety and Fatigue labels, and adds Cloudflare RUM and Google Fonts.

The issue's "line 31" reference matches the old `996047b` draft, not current main. At `996047b`, line 31 was the analytics paragraph and said analytics "may be linked to your account." The live page also has a similar "account identifier if signed in" statement. Current main moved the section to line 39 and changed the wording to the anonymous-only model.

Consequence: replacing the published page is a full-document publication, not a one-line analytics edit. The legal owner should review the whole live page against the candidate draft.

## 6. Decision brief and review positions

These are product and technical recommendations. They are not legal advice or legal conclusions. The final positions and risk ratings are in `docs/legal/tem-299-legal-review.md`.

### 1. DPA

- **Facts:** PostHog's Legal page shows no generated legal documents. Analytics is off.
- **Options:** Sign the DPA before enablement, or keep analytics off.
- **Recommendation:** Sign it. There is no compliant middle state where collection starts before the processor contract exists.
- **Legal decision:** Confirm the DPA covers the EU project and its subprocessors.

### 2. Legal basis

- **Facts:** SDK is off by default, opt-in is explicit, withdrawal opts out and clears queued events. Events are product analytics plus JavaScript exception types.
- **Options:** Consent for all events; consent for analytics plus a separate basis for diagnostics; legitimate interest for all.
- **Recommendation:** Consent for all events. It matches the current UI and policy and avoids a second basis. If counsel treats crash diagnostics separately, keep those events off until a separate basis is documented.
- **Legal decision:** Whether consent is valid for every allowlisted event and whether `$exception` is analytics or diagnostics.

### 3. Anonymous plus server-side mapping

- **Facts:** PostHog gets a random UUID and never the account ID. Supabase stores a link between the account and the analytics ID. The link is not sent to PostHog, but Tempo can use it.
- **Options:** Treat the data as anonymous and disclose the link; treat it as linked or pseudonymous and answer Apple as linked; remove the mapping and lose deletion.
- **Recommendation:** Use the conservative answer: keep the PostHog payload anonymous, disclose the server-side link, and answer "linked" where Apple asks. The mapping is necessary for deletion.
- **Legal decision:** Apple's "linked" classification, CCPA/CPRA "sale or share" analysis, and GDPR identifiability.

### 4. IP and GeoIP

- **Facts:** Project "Discard client IP data" is on. SDK `disableGeoip` is true. The project setting warns that GeoIP transformations can use the IP before discard. No separate GeoIP toggle was visible.
- **Options:** Confirm server-side GeoIP is off; or disclose approximate location if it is on.
- **Recommendation:** Confirm with PostHog support or the project settings. If it cannot be disabled, disclose approximate location.
- **Legal decision:** Whether IP discard is sufficient and whether any GeoIP output must be disclosed.

### 5. Retention

- **Facts:** One year on the current free plan. Event deletion is asynchronous.
- **Options:** One year; a shorter period if available; a longer period.
- **Recommendation:** One year, the shortest available. Recheck if the plan changes.
- **Legal decision:** Whether one year is proportionate and consistent with the policy and the DPA.

### 6. Zero-person deletion residual

- **Facts:** The handler accepts `persons_found === 0` and continues. Unidentified events may remain. The owner accepted this.
- **Options:** Accept and disclose; block account deletion when no person is found; add a fallback deletion by distinct ID.
- **Recommendation:** Accept and disclose. Blocking account deletion is worse for users and conflicts with Apple's in-app deletion requirement.
- **Legal decision:** Whether the current disclosure is adequate for erasure rights and whether the residual is acceptable.

### 7. Screen names and exception types

- **Facts:** Only static screen names and standard JavaScript error types leave the device. Params, messages, stack frames, and URLs are stripped.
- **Options:** Keep the current list; drop `$exception`; drop screen names.
- **Recommendation:** Keep the current list. The risk is low, and the allowlist is testable.
- **Legal decision:** Whether any screen name or error type reveals sensitive information in context.

### 8. Live Activity trigger

- **Facts:** The code registers a token for any signed-in rep when ActivityKit issues one. It does not check the ordinary notification preference. Policy line 35 describes that trigger.
- **Options:** Keep the code and describe it; gate it on the notification preference; remove server-side push and rely on the native stale date.
- **Recommendation:** Keep the code and describe it. The token is an ActivityKit token for the lock-screen countdown, not an ordinary reminder token. Gating it on the notification preference would break the overtime flip for users who allow Live Activities but not notifications.
- **Legal decision:** Whether the current disclosure is sufficient. Product decision for TEM-333.

### 9. Production pruning

- **Facts:** The source defines a 03:00 UTC cleanup and a broader 04:00 UTC cleanup. Production activation is unverified.
- **Options:** Verify and keep; verify and remove the redundant 03:00 job; deploy if absent.
- **Recommendation:** Verify, then remove the redundant 03:00 job if both exist. The 04:00 job also removes rows one day past target.
- **Legal decision:** None. This is operational and belongs in TEM-333.

### 10. Purchase History label

- **Facts:** RevenueCat receives the Supabase account ID through `logIn`, plus product, price, trial eligibility, entitlement, expiry, and renewal state. The observed App Privacy label omits Purchase History.
- **Options:** Add Purchase History, linked, for Analytics and App Functionality; add it only if the release build has purchases; leave it and accept the risk.
- **Recommendation:** Add it. The SDK is on main and the account ID is passed to RevenueCat, so the linked case applies. Approve only after the release build is confirmed.
- **Legal decision:** Apple's category and linkage classification. Owner approval for the label.

### 11. RevenueCat deletion and DPA

- **Facts:** `delete-account` has no RevenueCat call. The RevenueCat DPA is not recorded as accepted. Apple subscriptions are not canceled by account deletion. `user_entitlements` cascades.
- **Options:** Accept the DPA and add a manual deletion process now; automate deletion before paid launch; disclose no deletion.
- **Recommendation:** Accept the DPA and add a documented manual process now. Automate only after alias ownership and unknown outcomes are resolved.
- **Legal decision:** Whether the current disclosure is adequate and what erasure process is required.

### 12. Account deletion timing

- **Facts:** Supabase rows cascade when the auth user is deleted. Live Activity rows cascade. Apple and RevenueCat records remain. Trial reminders and local recovery copies may remain.
- **Options:** State only verified facts; promise immediate deletion for all records; leave timing unconfirmed.
- **Recommendation:** State only verified facts. Do not promise immediate deletion of Apple or RevenueCat records.
- **Legal decision:** Which timing statements are accurate and required for each store and jurisdiction.

### 13. Health-related entries

- **Facts:** Anxiety and Fatigue labels, notes, parked thoughts, and goals may reveal health information. The archived TEM-281 is not approval.
- **Options:** Keep the current proportional disclosure; require a separate opt-in; remove the labels.
- **Recommendation:** Keep the current disclosure and let counsel decide whether a separate condition is required. Do not claim that no health data is collected.
- **Legal decision:** Special-category classification and the applicable condition.

### 14. Published page replacement

- **Facts:** The live page is the July 2026 text and contradicts current behavior on the waitlist, notifications, RevenueCat, PostHog identity, Google Sign-In, age, deletion timing, health data, and website analytics.
- **Options:** Replace the whole page with the candidate draft; publish only an analytics addendum; leave the page.
- **Recommendation:** Replace the whole page after legal review. An analytics-only edit would leave the other contradictions live.
- **Legal decision:** Review the full replacement text, not just the analytics section.

## 7. Questions and review positions

The decisions for these questions are in `docs/legal/tem-299-legal-review.md`. This list remains as the audit trail of what was asked.

1. **DPA:** PostHog's Legal documents page shows no generated documents. Who will generate and countersign the DPA, and by when? Analytics must stay off until it is signed.
2. **Legal basis:** Is consent under Art. 6(1)(a) sufficient for every allowlisted event, including JavaScript `$exception` types and app-lifecycle events? Does the answer change for any event that is diagnostic rather than product analytics?
3. **Anonymous plus server-side mapping:** PostHog never receives the account ID, but Tempo can link the random analytics ID to the account through `posthog_identity_mappings`. Under Apple's "linked" definition, CCPA/CPRA, and GDPR, does that make the analytics data "linked" or otherwise identifiable? Does the policy need to say the controller can link it even though PostHog cannot?
4. **IP and GeoIP:** The project setting "Discard client IP data" is on, and the SDK sets `disableGeoip: true`. The project setting warns that GeoIP transformations can still use the IP before discard. Has server-side GeoIP enrichment been disabled? If not, what is the disclosure?
5. **Retention:** Is one year acceptable for the allowlisted events? PostHog deletes event data asynchronously. What does the DPA say about subprocessors, backups, and deletion completion?
6. **Zero-person deletion residual:** The owner accepted the case where PostHog finds no person and unidentified events may remain. Is the current disclosure at line 103 adequate? Should it say those events remain until the retention period ends, or only that they may remain?
7. **Screen names and exception types:** Could the static screen names (`settings`, `signIn`, `rate`, and similar) or the standard JavaScript error types reveal sensitive information in context? The allowlist strips params, messages, and stack frames.
8. **Live Activity trigger:** The code registers a token for any signed-in rep when ActivityKit issues one, without checking the ordinary notification preference. The policy at line 35 describes that trigger. Is the policy description sufficient, or must the code respect the notification preference? Record the answer for TEM-333.
9. **Live Activity retention:** The source defines daily pruning, but production activation is unverified. If the cron jobs are not active, rows may persist indefinitely. Who will run the verification queries in Section 2 and record the result?
10. **Purchase History label:** RevenueCat receives the account ID and purchase data. The observed App Privacy label omits Purchase History. Should the label add Purchase History for Analytics and App Functionality, linked to identity? This needs legal and owner review before the label changes.
11. **RevenueCat deletion and DPA:** Account deletion does not request deletion of the RevenueCat customer record, and the RevenueCat DPA is not recorded as accepted. What deletion process and contract position should the policy describe?
12. **Account deletion timing by store:** Supabase rows (sessions, profile, `user_entitlements`, Live Activity rows) cascade when the auth user is deleted. Apple and RevenueCat records remain. The policy says some retention is unconfirmed at line 95. Which store-specific timing can be stated, and which must remain unconfirmed?
13. **Health-related entries:** The Anxiety and Fatigue labels and optional notes still need the separate sensitive-data review. Do not treat the archived TEM-281 as approval.
14. **Published page replacement:** The live page is the July 2026 text. Who owns replacing the full page, and what is the review sequence for the full text rather than only the analytics section?

## 8. Verification gaps

- Production cron jobs and run history were not read.
- The RevenueCat webhook's live source, secret, delivery, and entitlement reconciliation were not re-verified. The recorded readback says the function is ACTIVE, version 1, with JWT verification off.
- The App Store Connect App Privacy label was not re-read. The inventory uses the recorded observation.
- No build, device, provider, store, or policy publication action was performed.
- No PostHog SDK, key, event, or provider setting was changed.

## 9. App Privacy inventory draft

This table is a factual inventory for legal review. It is not a submitted App Privacy answer, and the "Tracking" column is not a legal conclusion.

| Data type | Examples in Tempo | Storage or destination | Linked, factual | Tracking | Purpose | Retention |
|---|---|---|---|---|---|---|
| Contact info | Email address, Apple-provided name | Supabase Auth, profile | Yes, account ID | Counsel to confirm | Account and authentication | Account lifetime; cascades on deletion |
| User content | Reps, urges, goals, reflections, parked thoughts, shutdown notes, tomorrow's task, feedback | Supabase sessions, profile, feedback table | Yes, account ID | Counsel to confirm | App functionality, personalization, support | Account lifetime; feedback deleted on account deletion; local recovery copies may remain |
| Identifiers | Supabase user ID, stable install ID, RevenueCat App User ID, PostHog analytics ID | Supabase, RevenueCat, PostHog | Yes for account and RevenueCat IDs; analytics ID linked only in Supabase | Counsel to confirm | Account, sync, subscriptions, analytics deletion | Account lifetime; analytics ID one year in PostHog; mapping cascades |
| Usage data | Onboarding events, rep and urge events, paywall events, feature use, screen names | PostHog | Counsel to confirm due to the server-side mapping | Counsel to confirm | Product analytics | One year |
| Diagnostics | JavaScript exception types, app version, OS, device type | PostHog | Counsel to confirm due to the server-side mapping | Counsel to confirm | Stability and analytics | One year |
| Purchases | Purchase History, `tempo_premium` entitlement, expiry, renewal state | Apple, RevenueCat, `user_entitlements` | Yes, RevenueCat App User ID is the Supabase account ID | Counsel to confirm | Premium access, subscription checks, analytics | Apple and RevenueCat per their records; `user_entitlements` cascades |
| Device data | Live Activity push token, activity ID, APNs environment, device ID, virtual start, target time, send status | Supabase `live_activity_push_tokens`, Apple APNs | Yes, `user_id` | Counsel to confirm | Lock-screen and Dynamic Island countdown | Up to one day after sent or target, if pruning runs; cascades on deletion |
| Health and fitness | Anxiety and Fatigue labels, notes that may reveal health information | Supabase sessions and profile | Yes, account ID | Counsel to confirm | App functionality and personalization | Account lifetime |
| Website data | Page views, referrer, approximate location, device and browser, RUM performance | Vercel, Cloudflare | Not linked to the app account | Counsel to confirm | Website analytics and performance | Vercel session data 24 hours; Cloudflare retention unverified |
| Not collected | Precise GPS, biometrics, microphone, camera, contacts, advertising ID | None | Not applicable | Not applicable | Not applicable | Not applicable |
