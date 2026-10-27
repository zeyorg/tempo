# Pre-Launch Legal & Vendor Checklist

This is a local review checklist, not legal approval or a publication. Historical vendor-planning sections below are retained; the current verified follow-up takes precedence where they conflict. An accurate public Privacy Policy URL is still an external-TestFlight preparation item (see Hosting & App Store Connect).

## Current verified follow-up (2026-10-26) — unpublished

- Website source is the separate `C:/Users/ZEY/Desktop/tempo (1)` checkout, repository `zeydev/tempo-web`. The app opens `https://focustempo.app/privacy.html` and `https://focustempo.app/terms.html`; editing these Markdown copies does not publish those pages.
- Read-only checks of both served pages on October 26 still show under-13/13+ wording. Both app-repo policy copies below also retain the old wording; do not treat them as the 16+ draft.
- The recorded product decision is a **16+ minimum**, with counsel confirmation and publishing still pending (`tasks/goal-questions.md`, authoritative October 23 decision section). The owner expressed uncertainty on October 26, so retain 16+ as the draft direction, not fresh publication approval.
- The newest unpublished age/vendor drafts remain in the kept `TEM-276-privacy-draft` worktree. Featurebase disclosure edits are backed up in `C:/Users/ZEY/Desktop/tempo-worktree-archive/2026-10-26/TEM-321/uncommitted-tracked.patch`. Reconcile these into one reviewed version rather than replacing either blindly.
- [ ] Confirm the final minimum age with the owner and legal reviewer; revise Terms summary/Eligibility and Privacy children's section together in the website source, with an approved effective date and any required notice. Do not claim DOB checks or age verification: the signup flow does not perform them.
- [ ] Review App Store age-rating answers separately; a contractual 16+ minimum does not automatically set the store's rating.
- [ ] Review this **proposed disclosure sentence**, not yet in force: “If you sign up using only email and never verify it, we may delete your account after it has remained unverified for more than 30 days.” The 30-day rule was already owner-approved; do not ask for that threshold again. The code measures age from the sole email identity's creation time, excludes verified/anonymous/non-email accounts, and checks eligibility again before deletion. It does not promise deletion at an exact time.
- [ ] Keep the unverified-account purge held until disclosure and approval, followed by a dry run and an explicitly approved live invocation/schedule. Default calls are dry runs; each live run deletes at most 100 eligible accounts. No deployment or scheduling was performed in this follow-up.
- [ ] Re-read the actual hosted policy and terms after any separately approved publication. Until then, the served 13+ text remains unchanged; this checklist is not a policy update.

No website source, policy publication, store-console setting, or live account data was changed by this follow-up.

## RevenueCat — integration merged; live verification pending

The hosted Privacy Policy §1/§3 and Terms §3/§7 still describe subscriptions as planned/not purchasable. That is not evidence that the SDK is missing: the app integration is on main. Reconcile the legal wording with the actual release configuration before paid launch; do not publish a policy change from this checklist alone.

Before it goes live:
- [x] Create a RevenueCat account and project (project `Tempo` exists)
- [x] Integrate the RevenueCat SDK in `mobile/src`: merged to main in PR #159; later trial-reminder work is also merged. On-device sandbox verification remains a separate owner step; code presence does not prove live purchases work.
- [ ] Revalidate the recorded App Store subscriptions and their RevenueCat `tempo_premium` attachment during sandbox testing. TEM-278 records the three products and prices as configured; do not treat this unchecked runtime gate as a claim that no products were created.
- [ ] Accept/execute RevenueCat's DPA in their dashboard
- [x] Production EAS profile sets `EXPO_PUBLIC_BETA_PREMIUM_UNLOCK` to `false` (checked 2026-10-22). `PAYWALL_LIVE` is derived from that flag (`mobile/src/shared/constants/paywall.ts:8`), so it is true only in builds with the beta flag on. Do not hardcode it to `true`; that would turn beta free access on in production.
- [ ] Once live, update Privacy Policy §1 ("Subscription data"), §3 (vendor table), Terms of Service §3 and §7 from "not yet available" back to present tense
- [ ] Complete server-side entitlement/webhook follow-through (TEM-305) before paid rollout. The current app already checks the RevenueCat entitlement: a client-written plan preference alone does not grant Premium when beta unlock is off (`mobile/src/shared/lib/premium.ts`). Any server migration/deployment, client cutover or beta-grant change needs its own approved gate; local preparation is not a production entitlement service.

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

- [ ] Deploy the merged `privacy.html` / `terms.html` to focustempo.app (pending your go-ahead on the actual deploy step)
- [ ] Add the Privacy Policy URL to App Store Connect → TestFlight → Test Information (needed before adding external testers)
- [ ] Fill in App Store Connect's App Privacy ("nutrition label") form to match the published policy
- [ ] If the owner chooses a custom EULA for paid launch, enter the approved agreement **text** in the applicable App Store Connect License Agreement fields (TEM-273), after checking the live console. A `terms.html` URL is not the custom agreement text. No console change is authorized here.
- [ ] Beta App Description + feedback email in Test Information

## Attorney review

Not being pursued right now — no professional attorney lined up. Both documents already carry an honest "not reviewed by an attorney" disclaimer, which is accurate and should stay in place regardless of when (or whether) this happens. Revisit before or shortly after a real, non-beta App Store launch, particularly:
- [ ] Terms of Service §8, §9, §12 (warranty disclaimer, liability cap, governing law) — Philippine consumer protection law (RA 7394) wasn't independently researched
- [ ] General pass over both documents once RevenueCat/PostHog go live and the documents shift out of beta-tense language
