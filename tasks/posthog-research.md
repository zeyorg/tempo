# PostHog base stack for Tempo v1 (research memo)

- Date: 2026-10-23 (Asia/Manila). Every source below was fetched or searched that day.
- Scope: research only. No PostHog project, key, event, package, code, Linear, git or store change was made. This file is the only write.
- Inputs: TEM-280 decisions (2026-10-17) as recorded in `tasks/goal-questions.md` Q7; TEM-276 event list; repo rule that Returned is a success.
- Labels: **Verified** = read in a primary source on 2026-10-23. **Reported** = vendor, creator or third-party claim. **Unverified** = needs a dev build, a sandbox PostHog project, or the owner's account.

---

## 1. Bottom line

1. **Region:** PostHog Cloud EU (`host: https://eu.i.posthog.com`). Moving US to EU needs a paid plan and a support ticket; Expo's wizard says region cannot change after connecting.
2. **Plan:** Free for v1 (1 project, 1-year retention, usage stops at the free tier, no card). Use `disabled: __DEV__` so dev builds send nothing.
3. **Consent:** `defaultOptIn: false`. Create the PostHog client only after an explicit opt-in (verify on device that nothing is written before). Re-apply the stored consent after every `reset()`.
4. **Identity:** anonymous only. Never call `identify()`, no person properties. `reset()` on sign-out, account switch and deletion (TEM-280).
5. **Capture:** SDK lifecycle events only (installed, updated, opened). Off: screens, touches, session replay, GeoIP, feature flags, surveys, experiments, logs. Project setting: discard client IP.
6. **Errors:** JS exceptions only (uncaught and unhandled rejections), `console` capture off, `before_send` redacts messages. Native crashes off in v1 (no native plugin; use Apple and Google crash data).
7. **Events:** six custom events: `onboarding_started`, `onboarding_step_completed`, `onboarding_completed`, `rep_started`, `rep_saved`, sanitized `$exception`. Cut urge events, `reset_completed`, `analytics_viewed`, paywall events; cut `rep_returned` unless it fires at a different moment.
8. **Week 1 retention:** share of onboarding-completed users with at least one `rep_started` on days 1-7 after day 0 (UTC), complete cohorts only. Raroque's Week 1 claim is verified as what he says, not as a proven top metric; his videos are sponsored by PostHog.
9. **Owner still decides:** DPA countersign, consent wording and legal basis, deletion mapping, and the privacy policy and store answers. The current policy draft conflicts with TEM-280 (see section 6, Q16).

---

## 2. Settings table

Key: "Default" = PostHog default as documented. "Unverified" = not stated in the sources read. Source paths are `posthog.com/docs/...` unless marked otherwise.

### A. Region, plan, IP, GeoIP

| Setting | Where it lives | PostHog default | Tempo v1 recommendation | Why | Source |
|---|---|---|---|---|---|
| Cloud region | Organization, chosen at sign-up (Expo `connect` asks US or EU) | US is the SDK default host (`us.i.posthog.com`); sign-up default unverified | EU Cloud, SDK `host: https://eu.i.posthog.com` | PostHog recommends EU Cloud for robust GDPR compliance; EU orgs default IP capture off; US to EU move is paid-plan-only via support ticket | product-analytics/privacy.md; privacy/gdpr-compliance.md; docs.expo.dev/guides/using-posthog/ |
| Plan | Organization billing | Free: 1 project, 1-year retention, usage stops at free tier | Free for v1 | Paid plans raise retention to 7 years and allow more projects; both cut against minimal collection | posthog.com/pricing; settings/projects.md; data/events-retention.md |
| IP data capture | Project: Settings > Project > IP data capture configuration > "Discard client IP data". Org default: Settings > Organization > General | Not stated for US orgs; EU orgs default disabled | Discard ON | A raw IP is personal data in PostHog's own DPA categories; discarding IP does not stop GeoIP (row A4) | privacy/data-storage.md; settings/projects.md; privacy/gdpr-compliance.md; posthog.com/dpa |
| GeoIP | SDK `disableGeoip` (RN); project GeoIP enrichment transformations (server) | SDK: false (on). Project: default enrichment on (docs say "disabling default GeoIP enrichment transformations") | Disable both | TEM-276 needs no location. Stored country or city is Apple "Coarse Location", which must be declared | libraries/react-native.md (config table); privacy/data-storage.md; developer.apple.com/app-store/app-privacy-details/ |

### B. Consent, identity, reset, storage

| Setting | Where | PostHog default | Tempo v1 recommendation | Why | Source |
|---|---|---|---|---|---|
| Default opt-in | SDK `defaultOptIn` | true | false | TEM-280. Nothing is sent until `optIn()` | libraries/react-native.md (config; opt in/out); product-analytics/privacy.md (RN example) |
| When the client exists | App code (`PostHogProvider` mounts at launch; or `new PostHog()` later) | Not a setting | Create the client only after explicit consent (ReadyNative pattern). Device test: confirm no storage write before consent | PostHog's web guidance loads the SDK opted out and opts in later. ReadyNative creates no client before consent. Owner decides (Q4) | privacy/data-collection.md (consent section); readynative.app/docs/features/analytics/posthog/ |
| Opt-out persistence | SDK | Opt state persists until `optIn` or `optOut` is called again, or `reset` is called | Re-apply the stored consent after every `reset()` | ReadyNative reports PostHog's `reset()` clears the persisted opt-out. The RN doc is ambiguous. **Unverified** until a device test | libraries/react-native.md (opt in/out); readynative (reported) |
| `identify()` | SDK | Not called. Identified-only person profiles are the documented default on web, iOS, Android and Flutter (RN not listed) | Never call. No person properties | TEM-280. Anonymous events cannot carry person properties, cohorts or lifecycle insights, and can cost up to 4x less | data/anonymous-vs-identified-events.md; posthog.com/pricing |
| `reset()` | SDK | Creates a new anonymous ID and unlinks the person | Call on sign-out, account switch and deletion (TEM-280) | Each reset makes one person look like two IDs, which understates Week 1 retention (section 5.1) | libraries/react-native.md (reset); anonymous-vs-identified FAQ |
| Persistence | SDK `persistence` | `file` | Keep `file` | Offline events queue on device (`maxQueueSize` 1000; oldest dropped first) | libraries/react-native.md (config; offline behavior) |
| Session ID across restarts | SDK `enablePersistSessionIdAcrossRestart` | false | Keep false | No session linkage across restarts | libraries/react-native.md (config) |
| Tracing headers | SDK `addTracingHeaders` | undefined | Leave undefined. Never list the Supabase host | Adds `X-POSTHOG-DISTINCT-ID` to backend requests, linking account traffic to the analytics ID | libraries/react-native.md (config) |

### C. Capture on mobile

| Setting | Where | PostHog default | Tempo v1 recommendation | Why | Source |
|---|---|---|---|---|---|
| App lifecycle events | SDK `captureAppLifecycleEvents` | true (since 4.39.0): Installed, Updated, Opened, Became Active, Backgrounded | Keep true | Installed and Updated show version adoption; Opened is the only generic activity signal (used as sensitivity return). No user content. All-or-nothing toggle | libraries/react-native.md (config; autocapture) |
| Screen capture | SDK, `PostHogProvider` `autocapture.captureScreens` | true | false. No manual `screen()` in v1 | TEM-280. Screen events can carry params; the RN expo-router example passes `params`, which must never leave the device | libraries/react-native.md (screens; autocapture config) |
| Touch capture | SDK, `autocapture.captureTouches` | false | false (explicit) | TEM-280. Touch capture snapshots view-hierarchy labels | libraries/react-native.md (autocapture) |
| Mobile autocapture summary | Docs | Autocapture page summary says React Native "disabled by default". The RN page says lifecycle and screens are on | Set each option explicitly in code | Docs conflict. Resolve in a dev build (**Unverified**) | product-analytics/autocapture.md; libraries/react-native.md |
| Project autocapture and heatmaps | Project: Settings > Project > Autocapture & heatmaps | Not stated for mobile | Off | Heatmaps, dead clicks and web analytics are web features | product-analytics/autocapture.md; privacy/data-collection.md |

### D. Session replay

| Setting | Where | PostHog default | Tempo v1 recommendation | Why | Source |
|---|---|---|---|---|---|
| Replay in SDK | SDK `enableSessionReplay` | false | false | TEM-280. Needs `@posthog/react-native-plugin` and a dev build (not Expo Go) | session-replay/installation/react-native.md |
| Replay project switch | Project settings | Must also be enabled per the RN doc; default unstated | Off | Two locks; keep both off | session-replay/installation/react-native.md |
| Masking if ever enabled | SDK `sessionReplayConfig` | maskAllTextInputs true; maskAllImages true | Keep the defaults | Only matters if replay is turned on later | session-replay/installation/react-native.md; session-replay/mobile.md |

### E. Error tracking

| Setting | Where | PostHog default | Tempo v1 recommendation | Why | Source |
|---|---|---|---|---|---|
| JS exception autocapture | Project "Enable exception autocapture" (gates JS and native) + SDK `errorTracking.autocapture.uncaughtExceptions` and `unhandledRejections` | Project and SDK defaults unstated; docs examples set both true | On, both | Stability question (TEM-276). JS only | error-tracking/installation/react-native.md; error-tracking/start-here.md; docs.expo.dev/guides/using-posthog/ |
| Console capture | SDK `errorTracking.autocapture.console` | Unstated; example uses `['error','warn']` | `[]` (off) | Console text can carry user content; duplicates errors with the error boundary | error-tracking/installation/react-native.md; error-tracking/capture.md |
| Native crash capture | SDK `nativeCrashes` + `@posthog/react-native-plugin` + native symbols + project setting | Off unless plugin installed | Off in v1 | Plugin not installed (TEM-280). `tasks/goal-questions.md` Q7 puts native crash work beyond v1. Apple and Google crash consoles cover native crashes without new collection | error-tracking/installation/react-native.md; repo tasks/goal-questions.md |
| `before_send` | SDK option (RN) | Not set | Set it: allowlist events; redact `$exception` message and values; drop `$exception_steps`; drop unlisted properties | TEM-276 "sanitized exceptions only". RN docs support `before_send`. The data-collection page says web-only (**conflict**; confirm in installed SDK types) | libraries/react-native.md (config; patterns); error-tracking/capture.md; privacy/data-collection.md |
| Exception steps (breadcrumbs) | Error tracking `addExceptionStep` | Opt-in per docs; RN default unstated; 32 KB buffer | Never call. Verify no `$exception_steps` on device | Breadcrumbs carry user-influenced text | error-tracking/capture.md |
| Dev traffic | SDK `disabled` | false | `disabled: __DEV__` | Free plan allows one project; dev builds would pollute production | docs.expo.dev/guides/using-posthog/; settings/projects.md |

### F. Feature flags, surveys, experiments, logs

| Setting | Where | PostHog default | Tempo v1 recommendation | Why | Source |
|---|---|---|---|---|---|
| Flag fetch at launch | SDK `preloadFeatureFlags`, `disableRemoteFeatureFlags` | preload true; remote flags on (`disableRemoteFeatureFlags` false; option needs 4.49.0+) | `preloadFeatureFlags: false`, `disableRemoteFeatureFlags: true` | No flags in v1. Avoids `/flags` calls that carry the distinct ID | libraries/react-native.md (config) |
| Flag exposure event | SDK `sendFeatureFlagEvent` | true | No effect once flags are disabled; leave | n/a | libraries/react-native.md (config) |
| Feature flags product | Project | 1M requests per month free | Create none | Not needed in v1 | posthog.com/pricing; feature-flags.md |
| Surveys | Project + SDK surveys install | No surveys until created. New surveys default to partial responses | None; no survey package | RN surveys need a separate install. In-app surveys link responses to identified users | surveys/creating-surveys.md; surveys/installation/react-native.md |
| Experiments | Project + flags | None | None | Need flags; billed with flag requests | experiments/start-here.md; experiments/installation/react-native.md |
| Logs | Project | 10 GB ingested per month free; 14-day retention default | None; no logs SDK | Nothing to ingest in v1 | logs/pricing.md |

### G. Retention and deletion

| Setting | Where | PostHog default | Tempo v1 recommendation | Why | Source |
|---|---|---|---|---|---|
| Event retention | Plan | Free 1 year; paid 7 years. Cannot be shortened on request | Accept 1 year (Free) | Retention is not deletion; batch export is the only way to keep longer | data/events-retention.md; posthog.com/pricing |
| Person and event deletion | API `POST /api/projects/:id/persons/bulk_delete` (`distinct_ids`, `delete_events`, `delete_recordings`, `keep_person`); or UI "Delete person" | Not automatic | Server-side erasure path with `delete_events: true`. Never store the ID mapping. Check `persons/deletion_status` | Right to be forgotten. Async, run in non-peak hours (weekends on Cloud). Do not reuse deleted IDs. Needs a personal API key with `person:write` | privacy/data-storage.md; api/persons.md |
| Erasure on anonymous events | Same endpoint | Unverified | Test in a sandbox project before promising deletion | Docs describe person deletion; behaviour for an anonymous ID with no person record is **unverified** | api/persons.md (reading only) |

### H. Limits, billing, alerts

| Setting | Where | PostHog default | Tempo v1 recommendation | Why | Source |
|---|---|---|---|---|---|
| Billing limit | Organization billing, set per product | Not set by default (**unverified**). Free stops at the free tier | No limit on Free. If a card is added, set low per-product limits | A limit that is hit drops data permanently | billing/limits-alerts.md; posthog.com/pricing; billing/common-questions.md |
| Alerts | Organization owner email | Owner gets 80% and 100% alerts on limits and free allotments | Confirm the owner email; treat spike mails as incident signals | Spike-detection emails go only to customers without an assigned account owner | billing/limits-alerts.md; billing/spike-detection.md |
| Project timezone | Project settings | Alerts use the project timezone; default unstated | Set UTC before the first event | Cohort days (section 5.1) depend on it | alerts.md (insight alerts; timezone note) |

### I. Team roles and access

| Setting | Where | PostHog default | Tempo v1 recommendation | Why | Source |
|---|---|---|---|---|---|
| Organization roles | Organization members | Member, Admin, Owner. Owner needed for billing and ownership transfer | One Owner (Zey). No other members in v1 | Least privilege | settings/access-control.md |
| Project access | Project | Default access per project (no access, member, admin). Free and pay-as-you-go plans have no access controls: all members get editor access | Add no members | Free plans cannot restrict what a member sees | settings/access-control.md (feature availability) |
| Personal API key | Account | Scopes per key | Server-side only (Supabase function secret). Never in the app. Rotate | Needed for `bulk_delete` (`person:write`). A leaked key can delete data | api/persons.md; privacy/data-storage.md |

### J. Other

| Setting | Where | PostHog default | Tempo v1 recommendation | Why | Source |
|---|---|---|---|---|---|
| Push options | SDK `capturePushNotificationSubscriptions`, `capturePushNotificationOpened` | true | No effect without `@posthog/react-native-plugin` (not installed). Revisit if push ships | Leave default with no plugin | libraries/react-native.md (config) |
| Web-only features | Project | Varies | Off | Heatmaps, dead clicks and web analytics do not apply to the app | product-analytics/autocapture.md |

---

## 3. Turn-off list (defaults to disable)

1. **Opt-in by default** (`defaultOptIn: true`) to `false`. Source: RN config table; RN opt-out example in `product-analytics/privacy.md`.
2. **Screen capture** (`captureScreens` true in `PostHogProvider`) to `false`. Source: RN autocapture section.
3. **Remote flags at launch** (`preloadFeatureFlags` true; remote evaluation on) to off. Source: RN config table.
4. **GeoIP** (`disableGeoip` false; project enrichment on) to off. Source: RN config table; `privacy/data-storage.md`.
5. **Client IP** (default for non-EU orgs not stated; EU orgs default to disabled) to discard. Source: `privacy/data-storage.md`; `settings/projects.md`.
6. **Wizard defaults:** the Expo `connect` wizard enables Analytics, Session replay and Error tracking all by default. Uncheck session replay. Source: docs.expo.dev/guides/using-posthog/.
7. **Session replay** (SDK and project) to off. Source: RN replay doc (default false; needs project enabling).
8. **Console capture** to `[]`. Source: RN error tracking doc (example config).
9. **Exception steps** never called. Source: `error-tracking/capture.md`.
10. **Project autocapture and heatmaps** to off (web features). Source: `product-analytics/autocapture.md`.
11. **Partial-response surveys** are a default for new surveys. Create none. Source: `surveys/creating-surveys.md`.
12. **Billing limits:** none on Free. Set per product when a card is added. Source: `billing/limits-alerts.md`.
13. **Member access:** Free plans give every member editor access. Keep the Owner as the only member. Source: `settings/access-control.md`.

Keep on or as-is: lifecycle events (true, with reason in section 2 row C1); touch capture (already off); `persistence: file`; default session expiry (1800 s).

---

## 4. Minimal v1 event list

| Event | Question it answers | v1 decision | Allowed properties | Notes |
|---|---|---|---|---|
| `onboarding_started` | How many start onboarding (activation step 1) | Keep | none | |
| `onboarding_step_completed` | Where onboarding loses people | Keep | `step_id` from a static allowlist | No typed text, no answers |
| `onboarding_completed` | Activation step 2; Week 1 cohort entry | Keep | none | |
| `rep_started` | Did the user come back to start a rep (return event) | Keep, drop duration | `source`, `mode` (static enums) | No duration exists at start |
| `rep_saved` | Activation step 3 (countable, 60 s or more); return loop; outcome mix | Keep | `outcome` (clean, returned, escaped, recovery); `countable` (boolean); duration bucket with a 60 s edge (e.g. `<60s`, `60-299s`, `300-899s`, `900s+`, owner to confirm) | Drop the urge bucket |
| `$exception` (sanitized) | Stability (JS) | Keep | exception type only; message redacted | No breadcrumbs. Stack frames only |
| SDK lifecycle (Installed, Updated, Opened, Became Active, Backgrounded) | Installs, version adoption, return sensitivity | Keep (toggle is all-or-nothing) | SDK defaults only | Became Active and Backgrounded come with the toggle |

**Cut from TEM-276 and why**

- `urge_logged`, `urge_surf_started`: none of the four first questions needs them, and urge behaviour is sensitive. Cut until the owner names a question they answer (Q13).
- `rep_returned`: duplicates the fact `rep_saved` already carries (`outcome=returned`). Keep only if it fires at a different moment that the return-loop metric needs (Q14).
- `reset_completed`: no v1 question. Reset is an identity action, not a focus outcome. Cut.
- `analytics_viewed`: self-referential, no question. Cut.
- Paywall view, selection, continue, dismiss: no v1 revenue question and no purchase events yet. "Selection" can reveal purchase tendencies, which Apple counts as Purchase History. Re-add with a question and a disclosure.
- Cost is not the reason. Anonymous events cost $0.00005 each after the free 1M (pricing page). Cut for data minimisation.

**Forbidden properties (every event, including `$exception` and lifecycle)**

- Any typed or free text: rep or task names, notes, labels, search text, urge descriptions.
- Identifiers: email, name, Supabase or any account ID, device name (`$device_name` is unverified; strip it if it carries the owner's name), push token, advertising ID.
- Escape-route values: what the user ran to. `README.md` defines an escape route as "what you'd run to (phone, tab, snack)". No app names, site names, URLs or categories of escape destination.
- Route paths and params: Expo Router pathnames with IDs, `posthog.screen(pathname, params)`, `$screen` names carrying params.
- Raw durations in seconds or minutes, and fine timestamps. Buckets only.
- Error text: `$exception` message or value, `$exception_steps`, console lines.
- IP address and location (IP discarded; GeoIP off).
- Anything sent to tracing-header hosts.

---

## 5. Metrics, Raroque's guidance, other guides

### 5.1 Week 1 retention (proposed definition; owner signs off)

- **Cohort entry:** first `onboarding_completed` per distinct ID. Day 0 is that calendar day in UTC (project timezone set to UTC). No sign-up needed (Tempo is local-first).
- **Retained:** at least one `rep_started` timestamped on day 1 to day 7 after Day 0 inclusive. Day 0 activity does not count.
- **Rate:** retained divided by cohort size, per weekly cohort.
- **Completeness:** a cohort counts only after day 7 has ended. Show later cohorts as "in progress" and exclude them from the headline.
- **Sensitivity checks (separate, never mixed in):** `Application Opened` on day 1 to 7 (looser); exact day-7 return.
- **Build in PostHog:** the Retention insight is quick, but its columns are period-based. Its "Week 1" is the second calendar period after the start week (Week 0 is the start week; labels start at Period 0 by default). It is not "days 1 to 7". Build the exact rule as a HogQL/SQL insight. A funnel with a 7-day conversion window also fits, but the window option was **not** confirmed in the funnel docs read (Raroque's UI used 14 days).
- **Caveats:** reset gives a new anonymous ID, so a user who signs out and back in looks like churn (their later reps are filed under the new ID). Only consenting users are measured. Installs that never finish onboarding are outside the cohort; that loss shows up in activation instead.

### 5.2 Activation funnel

- Steps, first occurrence per distinct ID, sequential order: `onboarding_started` → `onboarding_completed` → `rep_saved` with `countable = true` and duration bucket at or above 60 s.
- Conversion window: owner sets it (no source-backed default). Suggested starting point: 14 days from `onboarding_completed`. Raroque's funnel also used 14 days; that is an anecdote, not a benchmark.
- Build: PostHog Funnels. The funnel docs offer sequential, strict and any-order steps. Anonymous events support funnels (anonymous FAQ), but person-property breakdowns are not available.

### 5.3 Return loop

- Population: distinct IDs with a first countable `rep_saved`.
- Metric: share that start another rep (`rep_started`) within 7 days of that rep. Build as a funnel or SQL.
- Outcome mix: counts of `rep_saved` by outcome. `returned` is a success, per the repo rule. No raw-minute score and no Clean-only score.

### 5.4 Stability

- Weekly: distinct IDs with at least one `$exception` divided by distinct IDs with `Application Opened`. Build as a Trends insight.
- Pair with Apple and Google crash rates (outside PostHog). Native crashes are not measured in v1.

### 5.5 Chris Raroque's guidance

- **Source checked:** `https://www.youtube.com/watch?v=EQMPvqpRPuQ`, transcript fetched 2026-10-23 with the `youtube_transcript_api` helper in the Hermes venv. 12,983 characters, 2,513 words, complete to the outro.
- **What he says (verified in transcript):** for early-stage apps, track Week 1 retention ("how many people after sign up are still using your app one week later") and "religiously" monitor it; track as little as possible; keep talking to users. In the same video he says Ellie's Week 1 retention was under 1%, rose to about 19% after integrations, and that a 34% figure is hypothetical.
- **Verified:** he makes this recommendation. The claim is accurately attributed in TEM-276.
- **Not verified:** that Week 1 retention is the most important metric for Tempo. Support is one creator's anecdote from a few early users. His numbers are self-reported and unaudited. He cites no benchmark or study. His definition ("still using your app") does not say what counts as use or what the window is.
- **Reported, not fetched in full:** a third-party transcript excerpt of another video says he miscalculated a Week 1 figure (about 20% that should have been about 14%). Treat as reported.
- **Bias:** the video is sponsored. The transcript says PostHog is "sponsoring the video" and points viewers to a link that tags their sign-up with his name. Later videos carry the same sponsorship and affiliate link (search snippets).
- **Transcript caution:** the transcript says "177% of people who signed up actually linked a calendar", which is impossible. Treat transcript numbers as unreliable without checking.

### 5.6 Other app developers' PostHog guides (bias noted)

1. **Expo, "Using PostHog"** (`docs.expo.dev/guides/using-posthog/`, fetched 2026-10-23). Framework-vendor docs for an integration Expo promotes. Accurate SDK snippets: `errorTracking.autocapture` (uncaught and unhandled), `enableSessionReplay: false`, commented `disabled: __DEV__`. Region cannot change after connect. The wizard turns all three products on. Bias: promotes its EAS integration and PostHog. Little on minimisation.
2. **Goodspeed, "Setting Up PostHog Analytics in Mobile Apps"** (`goodspeed.app/blog/posthog-analytics-mobile`, fetched 2026-10-23). App-studio blog: "PostHog is our default choice". It recommends `identify(userId)` on sign-in (incompatible with TEM-280), `optOut()` before consent (useful), and says retention can be set in project settings (PostHog's docs say the opposite: retention cannot be shortened on request). Bias: sells generated apps with PostHog wired in.
3. **ReadyNative, PostHog docs** (`readynative.app/docs/features/analytics/posthog/`, fetched 2026-10-23). Starter-kit vendor (paid Pro kit). The most practical consent pattern found: no client until consent, `defaultOptIn: false`, reset re-applies consent, a Settings toggle. Its privacy block declares every type as linked. It uses `identify()` (not allowed here), and its Play draft says "shared with PostHog (processor)". Play exempts service providers from sharing, so the honest answer is "collected". Bias: sells the kit and demos features.

Not used for facts: PostHog's own React Native tutorial (search snippet only). It is vendor marketing.

---

## 6. Owner questions (with recommendations)

- **Q1 Region:** EU Cloud or US. *Recommend EU.* Reasons in section 2 row A1. Decide before the first event.
- **Q2 DPA:** PostHog's DPA page says it is pre-signed and self-serve in the org at `app.posthog.com/legal`; you countersign. *Recommend countersigning before any event.* The privacy policy already links `posthog.com/dpa`.
- **Q3 Legal basis and consent wording:** *Recommend opt-in consent.* It matches `defaultOptIn: false`. PostHog's GDPR guidance says consent must be "freely given, specific, informed and unambiguous", withdrawable, with documentary evidence. Counsel confirms the basis. Store the consent choice, time and wording version somewhere you control.
- **Q4 When the client is created:** at launch with opt-out (PostHog's pattern) or only after consent (ReadyNative). *Recommend after consent,* with a device test that nothing is written before.
- **Q5 Retention:** accept 1 year (Free). *Recommend yes.* Paid 7 years works against minimisation.
- **Q6 Deletion mapping:** *Recommend:* on account deletion, the signed-in app sends its current distinct ID once to a server function, which calls `bulk_delete` with `delete_events: true`, then `reset()`. No stored mapping. For local-only users, add a "delete analytics data" control in Settings. Uninstalling leaves up to 1 year of pseudonymous events; disclose that. PostHog's own docs say a persistent distinct ID is personal data under GDPR (data-collection, cookieless section), so do not call the data "anonymous" in privacy copy.
- **Q7 Native crash capture:** *Recommend off in v1.* `goal-questions.md` puts native crash work beyond v1. Use Apple and Google crash consoles.
- **Q8 GeoIP:** *Recommend off.* If it goes on, declare Coarse Location.
- **Q9 Session replay:** *Recommend off* (TEM-280). Confirm.
- **Q10 Projects:** one project on Free with `disabled: __DEV__`. Separate dev and staging projects need a paid plan, which moves retention to 7 years. *Recommend one project in v1.*
- **Q11 Billing:** stay on Free with no card. If a card is added, set per-product limits and confirm the owner email for alerts.
- **Q12 Team:** Owner only. *Recommend yes.*
- **Q13 Event cuts:** approve the cut list in section 4 (urge events, `reset_completed`, `analytics_viewed`, paywall events). *Recommend approve.* Urge events are a product call, so it is yours.
- **Q14 `rep_returned`:** does it fire at a different moment from `rep_saved` (outcome `returned`)? If yes, keep it for the return loop. If no, cut it.
- **Q15 Consent placement and selection bias:** asking at onboarding start gives onboarding data only for consenters; asking later gives no onboarding data. Decliners cannot be counted in PostHog without sending an event before opt-in. *Recommend asking at onboarding start and documenting the bias.* Do not send decline events to PostHog.
- **Q16 Privacy policy and store answers:** `docs/legal/privacy-policy.md` line 31 says analytics data "may be linked to your account" when signed in and that it collects "which screens you use". Line 65 lists PostHog's data as including an "account identifier if signed in". These conflict with TEM-280 (no account IDs) and with screen capture off. Not edited here. *Owner: rewrite before release.* The pre-launch checklist (line 25) already flags the Used to Track You and Linked to You answers.
- **Q17 Week 1 definition:** approve section 5.1, including UTC and days 1 to 7, and whether `Application Opened` stays as a secondary metric.

### Disclosure working map (for counsel; our reading of the definitions)

Apple App Privacy (App Store Connect), from `developer.apple.com/app-store/app-privacy-details/` (fetched 2026-10-23):

| Apple data type | Source in Tempo | Linked to user | Used for tracking | Purpose |
|---|---|---|---|---|
| Product Interaction | Rep and onboarding events, lifecycle events | Yes (conservative) | No | Analytics |
| Other Usage Data | Event names, outcomes, buckets | Yes | No | Analytics |
| Device ID | PostHog anonymous distinct ID (persists per install) | Yes | No | Analytics |
| Crash Data (or Other Diagnostic Data) | JS `$exception` with stack traces | Yes | No | Analytics (counsel to confirm) |
| Coarse Location | Only if GeoIP stays on | Yes | No | Analytics |
| Purchase History | Only if paywall events return | Yes | No | Counsel to confirm |

- Linked: Apple says personal data under privacy laws counts as linked. PostHog's DPA lists unique user IDs and IP addresses as personal data. So "not linked" is hard to defend.
- Optional disclosure does not apply: analytics is not infrequent or user-triggered, and the Product Improvement route fails because the data is linked to a device ID.
- Tracking: first-party analytics is not tracking if no third-party data is linked. No ATT prompt. Confirm no other SDK links data.
- IP: Apple says an IP sent and not retained needs no disclosure. That holds only if the discard really happens server-side (verify on a sandbox project).

Google Play Data safety, from `support.google.com/googleplay/android-developer/answer/10787469` (fetched 2026-10-23):

- App activity (App interactions): collected; purpose Analytics; optional, because the opt-in toggle applies to all users (Play allows "optional" only when every user can opt in or out).
- App info and performance (Crash logs): collected (JS exceptions).
- Device or other IDs (anonymous ID): collected. Play requires pseudonymous data to be disclosed.
- Shared: not needed for PostHog as a service provider (Play's exemption). ReadyNative declares it as shared; counsel decides.

---

## 7. Verification log

**Fetched 2026-10-23 (all `posthog.com` pages as `.md` unless noted)**

- `/docs/libraries/react-native.md` (config table, autocapture, opt-in, reset, before_send). The tool capped the page at 50,000 characters, so the later error-tracking and feature-flag sections were cut. Those were read from the dedicated docs below.
- `/docs/privacy.md`, `/docs/privacy/data-collection.md`, `/docs/privacy/data-storage.md`, `/docs/privacy/gdpr-compliance.md`, `/docs/product-analytics/privacy.md`
- `/docs/data/anonymous-vs-identified-events.md`, `/docs/product-analytics/identify.md`, `/docs/product-analytics/autocapture.md`, `/docs/product-analytics/retention.md`, `/docs/product-analytics/funnels.md`
- `/docs/error-tracking/capture.md`, `/docs/error-tracking/start-here.md`, `/docs/error-tracking/installation/react-native.md`
- `/docs/session-replay/privacy.md`, `/docs/session-replay/mobile.md`, `/docs/session-replay/installation/react-native.md`
- `/docs/settings/projects.md`, `/docs/settings/access-control.md`, `/docs/data/events-retention.md`, `/docs/api/persons.md`
- `/docs/billing/limits-alerts.md`, `/docs/billing/spike-detection.md`, `/docs/billing/common-questions.md`, `/docs/alerts.md`
- `/docs/feature-flags.md`, `/docs/surveys/creating-surveys.md`, `/docs/surveys/installation/react-native.md`, `/docs/experiments/start-here.md`, `/docs/experiments/installation/react-native.md`, `/docs/logs/pricing.md`
- `https://posthog.com/pricing`, `https://posthog.com/dpa`, `https://posthog.com/llms.txt` (index only; its middle was truncated by the tool)
- `https://developer.apple.com/app-store/app-privacy-details/` (2026-10-23)
- `https://support.google.com/googleplay/android-developer/answer/10787469` (2026-10-23; 50,072 characters, truncated; sections read cover the definitions used)
- `https://docs.expo.dev/guides/using-posthog/` (2026-10-23)
- `https://www.goodspeed.app/blog/posthog-analytics-mobile` (2026-10-23)
- `https://readynative.app/docs/features/analytics/posthog/` (2026-10-23)
- YouTube `EQMPvqpRPuQ` transcript via the youtube-content helper (2026-10-23)

**Search snippets only (not fetched in full):** Raroque videos `yj33J3f2Zgk` and `4Ayyp8ewEzI`; third-party transcript `prepublish.ai/youtube-transcript/oNRrjbKiF04`; Longcut transcript summary; `posthog.com/tutorials/react-native-analytics`.

**Repo files read (read-only):** `docs/legal/privacy-policy.md` (lines 31, 65, 69, 114), `docs/legal/pre-launch-checklist.md` (lines 17-25), `docs/tempo-app-store-code-readiness-checklist.md` (lines 10, 36-38), `tasks/goal-questions.md` (Q7, lines 56-63), `tasks/goal-plan.md` (lines 34-36), `tasks/lessons.md`, `README.md` (line 13).

**Not verified (needs a dev build or a sandbox PostHog project; deferred)**

- PostHog UI defaults for a new project: autocapture and heatmaps, exception autocapture, session replay switch, IP default for US orgs, GeoIP transformation toggles, whether Logs or Surveys ingest anything, project timezone field.
- RN SDK behaviours: person profile default; `$device_name` inclusion; whether `reset()` clears the opt-out; whether anything is written before `optIn()`; whether `before_send` runs for every event type; exception-step default.
- Funnel conversion-window option; whether retention counts anonymous events as unique users (docs imply yes; lifecycle is excluded).
- `bulk_delete` on anonymous IDs with no person record.
- EU Cloud availability on the Free plan at sign-up.
- Whether the PostHog iOS SDK ships a privacy manifest and signature that Apple's current rules expect.
- Apple and Google classifications are our reading. Counsel decides.

**Tool limitations:** the RN page and Google Play page hit the 50,000-character cap; the llms.txt index was truncated, so direct `.md` URLs were used. Some pages timed out or 404'd (`/docs/data/deleting-data.md`, `/docs/data/data-retention.md`); the storage page and events-retention page were used instead. Context7 was not used (quota).

**Not done (by brief):** no PostHog project, key or event; no package install; no app code, Linear, git, commit or push; no policy edits.
