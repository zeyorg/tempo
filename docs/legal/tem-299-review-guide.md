# TEM-299 review guide

**Purpose:** A short reading order for the owner or reviewer. The detailed evidence is in the linked documents.

## Read in this order

1. `docs/legal/tem-299-legal-review.md`: the decisions, risk register, and release gate.
2. `docs/legal/privacy-policy.md`: the release draft. Focus on lines 12, 29, 35, 39, 59, 79, 122, 133, and 187.
3. `docs/legal/terms-of-service.md`: the release draft. Focus on the "In short" section and the provider list.
4. `docs/legal/app-store-privacy-answers-draft.md`: the App Store summary and the two build tables.
5. `docs/legal/tem-299-publication-checklist.md`: the open markers, retention matrix, legal-basis matrix, traceability, and publication steps.
6. `docs/legal/posthog-dpa-review.md`: the DPA gaps before signing.

## Decisions to approve

- Analytics is opt-in and consent-based.
- PostHog stays anonymous, with a server-side deletion mapping.
- Answer "linked" for analytics data in App Privacy.
- Analytics is not tracking. No ATT prompt.
- Purchase History is added to the App Privacy label.
- Health is declared for Anxiety and Fatigue entries.
- The Live Activity trigger stays as it is and is described in the policy.
- One-year retention for analytics.
- The whole published page is replaced.
- The Terms include PostHog and the beta Premium caveat.

## Blockers before publication

- PostHog DPA is unsigned.
- Production Live Activity pruning is unverified.
- App Store label is not updated.
- Published page is the July 2026 text.
- Open PM/TM markers for provider facts, retention, transfers, and legal judgments.
- No attorney review. The owner must accept that risk or get a review.

## How to verify the draft

Run from the worktree root:

```powershell
git diff origin/main -- docs/legal
Select-String -Path docs/legal/privacy-policy.md -Pattern 'PRE-PUBLICATION REVIEW'
Select-String -Path docs/legal/terms-of-service.md -Pattern 'PRE-PUBLICATION REVIEW'
Select-String -Path docs/legal/privacy-policy.md -Pattern 'not turned on|planned configuration|if analytics is later enabled'
```

Expected:

- The policy has no "not turned on" or "planned configuration" wording.
- The policy and Terms still have open markers. That is intentional until the facts are resolved.
- The Terms provider list includes PostHog.
- The policy says Premium status comes from the App Store purchase and the RevenueCat entitlement, or a preview or beta build setting.

## What not to do

- Do not publish the policy while analytics is off and the policy describes analytics as available.
- Do not remove a marker without the evidence that closes it.
- Do not submit the App Store label from this draft without checking the release build.
- Do not sign the DPA without reading the gaps in `posthog-dpa-review.md`.
- Do not merge PR #195 until the owner approves the text.

## Limitation

This is an AI-assisted review guide, not legal advice.
