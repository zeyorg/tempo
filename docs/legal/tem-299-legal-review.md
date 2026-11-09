# TEM-299 AI compliance review and risk register

**Status:** AI-assisted compliance review. This is not legal advice and not a substitute for a qualified attorney. No attorney has reviewed this document. The owner has accepted that risk for this workstream.

**Base:** `main` at `7b46004`, plus the policy and inventory edits in this branch.

**Scope:** The TEM-299 data inventory, the privacy-policy draft, the App Store privacy answers, the PostHog analytics contract, the Live Activity token, and the RevenueCat purchase flow.

## Bottom line

The technical and consistency work is clear enough to finish. The release is not legally clear. Five items carry the most risk:

1. No attorney has reviewed the policy or the App Privacy answers.
2. The published page is the July 2026 text and contradicts current behavior.
3. Anxiety and Fatigue entries may be health data without a documented special-category condition.
4. The App Privacy label omits Purchase History while RevenueCat receives the account ID.
5. The PostHog DPA was signed on 2026-11-09.

Items 2, 4, and 5 can be closed with owner actions. Item 3 is a legal judgment that this review cannot resolve. Item 1 is a residual risk the owner must accept or mitigate with a one-time attorney review.

## Decisions

These are the review decisions. They are product and compliance positions, not legal conclusions.

| # | Decision | Rationale |
|---|---|---|
| 1 | Use PostHog EU project `318308`, host `https://eu.i.posthog.com`. | Existing project, EU region, no new project or key. |
| 2 | Analytics is opt-in and consent-based. | Matches the code, the consent UI, and the policy. |
| 3 | PostHog identity stays anonymous with a server-side deletion mapping. | No account ID, name, email, or free text in PostHog. The mapping is needed for deletion. |
| 4 | Answer "linked" for analytics data where Apple asks. | The server-side mapping lets Tempo connect the analytics ID to the account. The conservative answer avoids under-disclosure. |
| 5 | Analytics is not tracking. No ATT prompt. | It is not used for targeted advertising, not linked with other companies' data for ads, and not shared with a data broker. |
| 6 | Discard client IP and disable GeoIP. | Project setting is on and the SDK flag is set. Confirm server-side GeoIP is off. If it cannot be, disclose coarse location. |
| 7 | Keep analytics events for one year. | Shortest available on the current plan. Recheck if the plan changes. |
| 8 | Keep the current event allowlist. | It excludes user-written text, escape-route values, and free text. Tests cover the allowlist. |
| 9 | Keep the Live Activity trigger and describe it. | It is an ActivityKit token for the lock-screen countdown, not an ordinary reminder token. The policy at line 35 matches the code. |
| 10 | Accept the zero-person PostHog deletion residual and disclose it. | Blocking account deletion is worse for users and conflicts with Apple's in-app deletion requirement. |
| 11 | Add Purchase History to the App Privacy label, linked, for Analytics and App Functionality. | RevenueCat receives the account ID and purchase data. The observed label omits it. |
| 12 | Accept the RevenueCat DPA and add a manual deletion procedure now. Automate later. | The current flow does not delete the RevenueCat customer. A manual process is the minimum. Automation needs alias and unknown-outcome testing. |
| 13 | State only verified deletion facts. Do not promise immediate deletion of Apple or RevenueCat records. | Supabase rows cascade. Apple and RevenueCat records remain. |
| 14 | Replace the whole published page after review. | The live page is the July 2026 text and contradicts current behavior in several places. An analytics-only edit would leave the other errors live. |
| 15 | Declare Health for the Anxiety and Fatigue labels and notes. | Conservative. The entries may reveal health information. A narrower reading is possible but carries more risk. |

## Risk register

Scores use severity 1-5 times likelihood 1-5. Levels: 1-4 low, 5-9 medium, 10-15 high, 16-25 critical.

| ID | Risk | Severity | Likelihood | Score | Level | Mitigation | Residual | Owner |
|---|---|---|---|---|---|---|---|---|
| R1 | Policy and App Privacy answers published without attorney review | 4 | 4 | 16 | Critical | One-time attorney review before publication. If unavailable, owner records written acceptance. | 16 if accepted | Owner |
| R2 | Anxiety and Fatigue entries treated as health data without a documented Article 9 condition | 4 | 3 | 12 | High | Proportional disclosure, data minimization, access controls, and a documented position. Consider a separate opt-in. | 9 | Owner |
| R3 | Purchase History omitted from the App Privacy label | 3 | 4 | 12 | High | Add Purchase History, linked, Analytics and App Functionality. | 3 | Owner |
| R4 | PostHog DPA signed; residual gaps remain | 3 | 2 | 6 | Medium | Signed 2026-11-09 by Zachary Yao, trading as Tempo. The review records the remaining gaps in `docs/legal/posthog-dpa-review.md`. | 4 | Owner |
| R5 | Analytics "linked" status under-disclosed | 3 | 3 | 9 | Medium | Answer linked and disclose the server-side mapping. | 4 | Owner |
| R6 | Live Activity pruning not active in production | 3 | 3 | 9 | Medium | Verify the cron jobs and run history. Deploy if absent. | 3 | Owner or ops |
| R7 | RevenueCat deletion and DPA gap | 3 | 3 | 9 | Medium | Accept the DPA. Add and test a manual deletion procedure. | 6 | Owner |
| R8 | Published page is stale and contradicts current behavior | 3 | 5 | 15 | High | Replace the whole page before release. | 3 | Owner |
| R9 | EU/UK transfer safeguards not confirmed for every provider | 3 | 3 | 9 | Medium | Confirm the applicable DPAs and SCCs for Supabase, RevenueCat, PostHog, Expo, Resend, Cloudflare, Vercel, and Google Fonts. | 6 | Owner |
| R10 | Account deletion leaves local recovery copies and the trial reminder | 3 | 3 | 9 | Medium | Disclose, improve cleanup where possible, and test on device. | 6 | Owner |
| R11 | Zero-person PostHog deletion leaves unidentified events | 2 | 3 | 6 | Medium | Disclose and accept. | 6 | Owner |
| R12 | No age verification for the 16+ minimum | 2 | 3 | 6 | Medium | Disclose that the rating is not verification. Do not claim age checks. | 4 | Owner |
| R13 | Live Activity token registration does not check notification preference | 2 | 2 | 4 | Low | Describe the actual trigger. Keep the code behavior. | 2 | Owner |
| R14 | Screen names or exception types reveal sensitive context | 2 | 2 | 4 | Low | Keep the static allowlist and strip params, messages, and stacks. | 2 | Owner |

## Release gate

Do not publish or submit until these are true:

1. The owner approves the final policy text.
2. The owner approves the App Privacy answers.
3. The published page is replaced with the approved text. Issue 33.
4. The App Privacy label is updated with Purchase History, and with the analytics rows only if analytics is on.
5. The PostHog DPA is signed (2026-11-09).
6. Production Live Activity pruning is verified before release.
7. The health-data position is documented. If no attorney review, the owner records acceptance of R2.
8. The effective date is set.
9. Analytics is enabled before the policy that describes analytics is published. The policy now describes the release build, not the current development build.

## What this branch now contains

- The technical inventory and decision brief in `docs/legal/tem-299-data-flow-inventory.md`.
- The App Store answers draft in `docs/legal/app-store-privacy-answers-draft.md`.
- The applied analytics go-live diff in `docs/legal/analytics-go-live-policy-diff.md`. The policy now describes the release configuration.
- A PostHog DPA review in `docs/legal/posthog-dpa-review.md`.
- A publication checklist, marker disposition, retention matrix, legal-basis matrix, and data-type traceability in `docs/legal/tem-299-publication-checklist.md`.
- A policy change notice draft in `docs/legal/policy-change-notice-draft.md` and a review guide in `docs/legal/tem-299-review-guide.md`.
- A QA report in `docs/legal/tem-299-qa-report.md` with 17 findings, 10 fixed, and 7 open blocker groups.
- Three privacy-policy accuracy fixes: the Premium tier wording, the Live Activity hash field, and the "What we do not collect" list.
- Two Terms accuracy fixes: the "In short" section now says Premium is paid in the public release and may be free in preview or beta builds, and the third-party services list now includes PostHog.

## What remains

- Owner approval of the policy and App Store answers.
- Publication through issue 33.
- Production pruning verification.
- The signed PostHog DPA is stored at `docs/legal/vendor-dpas/posthog-dpa-2026-11-09.pdf`.
- App Store Connect label update.
- A one-time attorney review, or written owner acceptance of R1 and R2.

## Limitation

I am not a lawyer. This review checks consistency, completeness, and foreseeable risk. It does not create attorney-client privilege, does not guarantee compliance, and does not replace advice from a qualified privacy attorney in the Philippines, the EU, the UK, or any other applicable jurisdiction.
