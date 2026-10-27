# Pre-Launch Legal & Vendor Checklist

This is a local review checklist, not legal approval or a publication. Historical vendor-planning sections below are retained; the current verified follow-up takes precedence where they conflict. An accurate public Privacy Policy URL is still an external-TestFlight preparation item (see Hosting & App Store Connect).

## Current verified follow-up (2026-10-27) — unpublished

- Website source is the separate `C:/Users/ZEY/Desktop/tempo (1)` checkout, repository `zeydev/tempo-web`. The app opens `https://focustempo.app/privacy.html` and `https://focustempo.app/terms.html`; editing these Markdown copies does not publish those pages.
- A read-only fetch of both served pages on October 27 still shows under-13/13+ wording and no 30-day retention notice. Both app-repo policy copies below also retain the old wording; do not treat them as the 16+ draft.
- The recorded product decision is a **16+ draft direction**, not a settled current publication choice. The minimum-age decision and targeted counsel review remain unresolved. The latest owner request authorizes legal preparation/publication only after those prerequisites; it is not a legal conclusion or permission to publish before then.
- The newest unpublished age/vendor drafts remain in the kept `TEM-276-privacy-draft` worktree. Featurebase disclosure edits are backed up in `C:/Users/ZEY/Desktop/tempo-worktree-archive/2026-10-26/TEM-321/uncommitted-tracked.patch`. Reconcile these into one reviewed version rather than replacing either blindly.
- [ ] Confirm the final minimum age with the owner and legal reviewer; revise Terms summary/Eligibility and Privacy children's section together in the website source, with an approved effective date and any required notice. Do not claim DOB checks or age verification: the signup flow does not perform them.
- [ ] Review App Store age-rating answers separately; a contractual 16+ minimum does not automatically set the store's rating.
- [ ] **DRAFT — NOT PUBLISHED:** “For non-anonymous accounts that use a single email sign-in, if the email identity remains unverified for more than 30 days after it was created, Tempo may delete the account when it runs its account-cleanup process. Each run may delete up to 100 eligible accounts.” This matches the sole-email-identity, non-anonymous, unverified, strictly-more-than-30-day eligibility rule and run-driven cap; it does not promise deletion at an exact time. The 30-day rule is already owner-approved; do not ask for that threshold again.
- [ ] Keep purge deployment and one count-only dry run held until this disclosure is public. The latest owner request already authorizes those exact steps after publication; do not request duplicate approval. A dry run still reads Auth data. Live deletion and a recurring schedule are not authorized and each require separate approval.
- [ ] Re-read the actual hosted policy and terms after publication under the existing owner authorization once the age and counsel prerequisites are complete. Until then, the served 13+ text remains unchanged; this checklist is not a policy update.

As of the October 27 read-only fetch, the public pages remain 13+ without the retention notice. This documentation update changed no website source, legal policy copy, publication, store-console setting, or live account data.

## RevenueCat — integration merged; live verification pending

The hosted Privacy Policy §1/§3 and Terms §3/§7 still describe subscriptions as planned/not purchasable. That is not evidence that the SDK is missing: the app integration is on main. Reconcile the legal wording with the actual release configuration before paid launch; do not publish a policy change from this checklist alone.

Before it goes live:
- [x] Create a RevenueCat account and project (project `Tempo` exists)
- [x] Integrate the RevenueCat SDK in `mobile/src`: merged to main in PR #159; later trial-reminder work is also merged. On-device sandbox verification remains a separate owner step; code presence does not prove live purchases work.
- [ ] Revalidate the recorded App Store subscriptions and their RevenueCat `tempo_premium` attachment during sandbox testing. TEM-278 records the three products and prices as configured; do not treat this unchecked runtime gate as a claim that no products were created.
- [ ] Accept/execute RevenueCat's DPA in their dashboard
- [x] Production EAS profile sets `EXPO_PUBLIC_BETA_PREMIUM_UNLOCK` to `false` (checked 2026-10-22). `PAYWALL_LIVE` is derived from that flag (`mobile/src/shared/constants/paywall.ts:8`), so it is true only in builds with the beta flag on. Do not hardcode it to `true`; that would turn beta free access on in production.
- [ ] Once live, update Privacy Policy §1 ("Subscription data"), §3 (vendor table), Terms of Service §3 and §7 from "not yet available" back to present tense
- [ ] Complete server-side entitlement/webhook follow-through (TEM-305) before paid rollout. Hosted readback confirms the two RevenueCat migrations are applied and verified; do not reapply them. The separate `20261027090655` grant migration remains local-only in another Premium lane and is not part of this release. The `revenuecat-webhook` remains undeployed and the three required server secrets are absent; the existing owner authorization covers its deployment after protected-secret gates, so do not request the same approval again. The current app checks the RevenueCat entitlement, but a client-written plan preference alone does not grant Premium when beta unlock is off (`mobile/src/shared/lib/premium.ts`); client cutover and beta-grant changes remain separate gates.

## PostHog — not set up yet

Referenced in Privacy Policy §1/§3 as "planned, not yet active."

Before it goes live:
- [ ] Create a PostHog account/project
- [ ] Add the PostHog SDK to `mobile/src` (dynamic import, per this project's convention for optional modules — see `expo-notifications`/`expo-audio` pattern in CLAUDE.md)
- [ ] Accept/execute PostHog's DPA in their dashboard
- [ ] Once live, update Privacy Policy §1 ("Analytics data") and §3 (vendor table) from "planned, not yet active" to present tense, and confirm the App Store Connect App Privacy nutrition label reflects it (this is the point where "Used to Track You" vs. "Linked to You" answers may need to change)

## DPAs that CAN be accepted now (don't wait on the above)

- [ ] [Supabase DPA](https://supabase.com/legal/dpa) — accept in dashboard
- [ ] [Resend DPA](https://resend.com/legal/dpa) — accept in dashboard
- [x] Loops DPA — auto-accepted by using their service, no action needed (verified July 17, 2026)

## Hosting & App Store Connect

- [ ] Publish the reconciled `privacy.html` / `terms.html` to focustempo.app only after the minimum-age decision and targeted counsel review of age/children's and Anxiety/Fatigue wording are complete. The latest owner request already authorizes publication after those prerequisites; do not request the same go again. Verify the live pages afterward. No website edit or publication was made by this checklist update.
- [ ] Add the Privacy Policy URL to App Store Connect → TestFlight → Test Information (needed before adding external testers)
- [ ] Fill in App Store Connect's App Privacy ("nutrition label") form to match the published policy
- [ ] If the owner chooses a custom EULA for paid launch, enter the approved agreement **text** in the applicable App Store Connect License Agreement fields (TEM-273), after checking the live console. A `terms.html` URL is not the custom agreement text. No console change is authorized here.
- [ ] Beta App Description + feedback email in Test Information

## Attorney review

Broad review of the entire Terms document is not currently scheduled. Separate targeted counsel review of the minimum-age/children's wording and Anxiety/Fatigue wording is required before publication and remains outstanding. Both documents' existing "not reviewed by an attorney" disclaimer stays in place; this checklist records no legal conclusion. Broader review remains a separate launch follow-up, particularly:
- [ ] Terms of Service §8, §9, §12 (warranty disclaimer, liability cap, governing law) — Philippine consumer protection law (RA 7394) wasn't independently researched
- [ ] General pass over both documents once RevenueCat/PostHog go live and the documents shift out of beta-tense language
