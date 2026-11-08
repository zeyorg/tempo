# PostHog analytics and error tracking

PostHog is Tempo's only in-app analytics and crash provider. There is no Sentry. Collection is off in every build until the owner completes the setup steps at the end of this file.

Code: `mobile/src/shared/lib/posthog.ts` (client, consent, identity, `before_send`) and `mobile/src/shared/constants/posthog.ts` (event and property allowlist). Tests: `mobile/tests/posthogAnalytics.test.ts` and `mobile/tests/posthogIdentityMapping.test.ts`.

## Current state

- `ANALYTICS_COLLECTION_ENABLED = false` and `ANALYTICS_CONSENT_UI_ENABLED = false`. No client is created and no event leaves the device.
- No project token or host is set in any environment. No event has been sent to a live project.
- SDK: `posthog-react-native` 4.82.0, on Expo SDK 57 and React Native 0.86.3.

## Event catalog

Every event name and property value comes from a static list in `CUSTOM_EVENT_PROPERTIES`. `track()` refuses any other name, key, or value, and `before_send` drops anything that is not on the list. That list is the source of truth; this table summarizes it.

| Event | Properties |
| --- | --- |
| `onboarding_started`, `onboarding_completed` | none |
| `onboarding_step_viewed`, `onboarding_step_completed`, `onboarding_exited` | `step_id` (static step list) |
| `rep_started` | `source` (quick_rep, scheduled, planned, onboarding_sample), `mode`, `planned_duration_bucket` |
| `rep_saved` | `outcome` (clean, returned, escaped, recovery), `countable`, `duration_bucket`, `urge_count_bucket` (0, 1, 2+) |
| `urge_logged` | `context` (during_rep, outside_rep) |
| `urge_surf_started`, `urge_surf_completed`, `rep_returned`, `reset_completed`, `analytics_viewed` | none |
| `paywall_viewed` | `surface` |
| `paywall_plan_selected`, `paywall_continue`, `paywall_dismissed` | `surface`, `plan` |
| `log_entry_edited`, `feedback_sent` | none |
| `analytics_consent_changed` | `choice` (granted only) |
| `feature_used` | `feature_id` (static list) |
| `$screen` | `$screen_name` from the static screen list, with params and IDs stripped |
| `$exception` | `$exception_list[].type` only, limited to the standard JS error names |
| App lifecycle (Installed, Updated, Opened, Became Active, Backgrounded) | `previous_version`, `previous_build`, `$react_native_version` |

Duration buckets: `<60s`, `60-299s`, `300-899s`, `900s+`. A countable rep is a saved rep of at least 60 seconds.

Every event also keeps these SDK envelope fields: `$lib`, `$lib_version`, `$session_id`, `$app_version`, `$app_build`, `$app_namespace`, `$os_name`, `$os_version`, `$device_type`, `$process_person_profile`, `$is_identified`, `$geoip_disable`.

Paywall events record views and plan choices. They are not purchases or revenue. Purchase events wait for a verified purchase provider.

## What never leaves the device

The app never sends goals, reflections, urge notes, parked thoughts, custom escape-route or category labels, session payloads, route params, deep-link URLs, emails, Supabase or auth IDs, or push tokens. `before_send` drops exception messages, stack frames, steps, component stacks, fingerprints, issue names, issue descriptions, and extra properties. Canary tests cover each of these.

## Identity, consent, and deletion

- **Anonymous identity.** PostHog gets a random UUID as its distinct ID. The app never calls `identify` and never sets person properties.
- **Private mapping.** The app stores the link between the auth user and the random ID only in Supabase, written through `posthogIdentityMapping.ts`. PostHog never receives the auth ID. The mapping exists so that account deletion can find and purge that user's PostHog events.
- **Consent.** Collection is opt-in, and the default is off. The app stores the choice in AsyncStorage (`tempo_analytics_consent`) and reapplies it on launch. Revoking consent opts the SDK out and clears its queued events.
- **Account boundaries.** Sign-out, account switch, and confirmed deletion call `resetAnalyticsIdentity`. That opts the SDK out, clears its queues, and resets it to a new random ID. Capture stays off until the next owner has a new mapping.
- **Deletion.** On the device, `clearAnalyticsIdentityForOwner` removes the stored identity only when it belongs to the deleted account. On the server, the `delete-account` Edge Function lists the caller's `posthog_identity_mappings` rows and calls PostHog `persons/bulk_delete` before it deletes the auth user (see `docs/account-deletion-outcome-contract.md`). That purge needs the Supabase secrets listed below.

## SDK configuration

The app sets each SDK option explicitly instead of relying on version defaults:

- Session replay is off (`enableSessionReplay: false`). Turning it on needs a separate owner decision.
- Screen and touch autocapture are off. Screens come only from `trackScreen`.
- GeoIP is off (`disableGeoip: true`).
- Feature flags, surveys, and logs are off. Console capture is `[]`.
- App lifecycle events are on and carry only version fields.
- The host must equal `https://eu.i.posthog.com` (EU region, confirmed by the owner). Any other host keeps analytics off.

## Error tracking

- `errorTracking.autocapture` captures uncaught JS exceptions and unhandled promise rejections.
- `ErrorBoundary` sends render errors it catches through `captureAnalyticsException`. Its fallback and retry UX is unchanged. Local reset in the fallback stays disabled, as it is on main.
- **No duplicates.** An error that a React error boundary catches does not reach the global JS handler in release builds, so autocapture never sees it a second time. Dev builds never create a client.
- **Nonfatal errors.** No code path reports nonfatal errors today. If one is added, it should go through `captureAnalyticsException` with a stable error type, because `before_send` keeps only the type.
- **Native crashes go to App Store Connect, not PostHog (owner decision, 2026-11-08).** `nativeCrashes` stays `false`, and `@posthog/react-native-plugin` is not installed. With that plugin, posthog-ios and posthog-android build and send native crash reports themselves, so the JS `before_send` filter never runs on them. Those reports carry the native exception message, stack frames, and the native exception-steps buffer. The Live Activity module handles the user's goal text, so an unfiltered report could leak it. Apple collects native crash reports for TestFlight and App Store builds. Read them in App Store Connect (TestFlight > Crashes) or Xcode Organizer. Reopening this needs a native-side filter and a new owner decision.

## Environment and EAS secrets

| Name | Where | Purpose |
| --- | --- | --- |
| `EXPO_PUBLIC_POSTHOG_KEY` | EAS environment variable | Project token. This is a public ingestion token, not a personal API key. Missing or empty keeps analytics off. |
| `EXPO_PUBLIC_POSTHOG_HOST` | EAS environment variable | Must be `https://eu.i.posthog.com`. |
| PostHog CLI credentials for JS source map upload | EAS secret only | Symbolication. Never put these in code, Linear, or a PR. |

| `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID` | Supabase Edge Function secrets only | Used by `delete-account` to purge a deleted user's PostHog persons. |

Never put a PostHog personal API key in the app.

## Dashboards to build

These dashboards exist in the EU project (TEM-339). They stay empty until collection is turned on.

1. **[Beta activation](https://eu.posthog.com/project/318308/dashboard/1095330).** Funnel `onboarding_started`, then `onboarding_completed`, then `rep_started`, then `rep_saved` with `countable = true`. Show time to the first countable rep, and a per-step onboarding drop-off table by `step_id`.
2. **[Rep and return loop](https://eu.posthog.com/project/318308/dashboard/1095331).** `rep_saved` count by `outcome`. The return-after-urge rate is `rep_returned` over `urge_logged` with `context = during_rep`. Also show `reset_completed` usage and the urge surf completion rate (`urge_surf_completed` over `urge_surf_started`). Returned counts as a success. Never rank users by minutes or count Clean only.
3. **[Retention](https://eu.posthog.com/project/318308/dashboard/1095332).** The cohort starts at the first countable `rep_saved`, and a return is a later countable `rep_saved`. Show Week 1 first and label cohorts that are not yet complete.
4. **[Paywall diagnostics](https://eu.posthog.com/project/318308/dashboard/1095333).** `paywall_viewed`, then `paywall_plan_selected`, then `paywall_continue` or `paywall_dismissed`, broken down by `surface`. These are not purchases.
5. **[Reliability](https://eu.posthog.com/project/318308/dashboard/1095334).** JS `$exception` volume and affected devices by `$app_version`, `$os_name`, and type. Native crashes are in App Store Connect.

Use App Store Connect for installs, TestFlight sessions and crashes, feedback, and store conversion.

## Owner steps before real collection

1. Finish TEM-280: confirm the legal basis and consent UX, retention, the DPA, IP storage in project settings, and counsel review.
2. Supply an existing EU project. Turn off session replay and IP capture in the project settings, and set billing limits.
3. Set the EAS environment variables and the Supabase secrets listed above.
4. Optional: upload Hermes source maps through the `posthog-react-native/expo` config plugin so JS stack traces are readable. This needs PostHog CLI credentials stored as EAS secrets.
5. Update the privacy policy, the pre-launch checklist, and the App Store privacy labels to match this file.
6. Turn on `ANALYTICS_CONSENT_UI_ENABLED` and `ANALYTICS_COLLECTION_ENABLED` in a reviewed PR.
