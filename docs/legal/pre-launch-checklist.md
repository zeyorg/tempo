# Pre-Launch Legal & Vendor Checklist

Not blockers for TestFlight. These need to be resolved before Tempo goes to general App Store availability — track them here as a single list instead of scattered notes across the privacy policy and terms.

## RevenueCat — not set up yet

Referenced throughout Privacy Policy §1/§3 and Terms of Service §3/§7 as "planned, not yet active." Nothing to fix in the documents until this actually happens — they already describe it correctly as future-tense.

Before it goes live:
- [x] Create a RevenueCat account and project (project `Tempo` exists)
- [ ] Integrate the RevenueCat SDK in `mobile/src`: code is on branch `claude/TEM-297-revenuecat-sdk` (not merged to main), unit tests pass, on-device Test Store test still pending
- [ ] Create the App Store subscriptions, connect them to RevenueCat (`rc setup apple`), and attach them to `tempo_premium`
- [ ] Accept/execute RevenueCat's DPA in their dashboard
- [x] Production EAS profile sets `EXPO_PUBLIC_BETA_PREMIUM_UNLOCK` to `false` (checked 2026-10-22). `PAYWALL_LIVE` is derived from that flag (`mobile/src/shared/constants/paywall.ts:8`), so it is true only in builds with the beta flag on. Do not hardcode it to `true`; that would turn beta free access on in production.
- [ ] Once live, update Privacy Policy §1 ("Subscription data"), §3 (vendor table), Terms of Service §3 and §7 from "not yet available" back to present tense
- [ ] Revisit the account-system finding from this same audit: premium status (`preferences.onboardingPaywallChoice`) is currently a client-writable field with no server-side purchase verification — before real money is involved, this needs either server-side receipt verification or entitlement data moved out of the freely-writable `preferences` column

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
- [ ] Link `terms.html` in App Store Connect's "Terms of Use (EULA)" metadata field
- [ ] Beta App Description + feedback email in Test Information

## Attorney review

Not being pursued right now — no professional attorney lined up. Both documents already carry an honest "not reviewed by an attorney" disclaimer, which is accurate and should stay in place regardless of when (or whether) this happens. Revisit before or shortly after a real, non-beta App Store launch, particularly:
- [ ] Terms of Service §8, §9, §12 (warranty disclaimer, liability cap, governing law) — Philippine consumer protection law (RA 7394) wasn't independently researched
- [ ] General pass over both documents once RevenueCat/PostHog go live and the documents shift out of beta-tense language
