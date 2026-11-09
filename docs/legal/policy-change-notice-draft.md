# Policy change notice draft

**Status:** Draft for owner review. Do not publish until the updated Privacy Policy and Terms are live. This is not legal advice.

## Website banner

> We updated our Privacy Policy and Terms, effective [DATE]. The update explains opt-in analytics, subscription processing, and Live Activity data. It also explains what may remain after account deletion. Read the updated [Privacy Policy](https://focustempo.app/privacy.html) and [Terms](https://focustempo.app/terms.html).

## In-app notice

> **We updated our Privacy Policy and Terms.**
>
> The update explains how Tempo handles opt-in analytics, Apple and RevenueCat subscription data, and Live Activity updates. It also explains what may remain after you delete your account, including provider backups and Apple subscription records.
>
> Analytics is off unless you turn it on, and you can change it in Settings.
>
> Read the updated [Privacy Policy](https://focustempo.app/privacy.html) and [Terms](https://focustempo.app/terms.html).

## Email notice

**Subject:** Tempo privacy policy and terms update

> We updated Tempo's Privacy Policy and Terms, effective [DATE].
>
> The update explains:
>
> - Opt-in app analytics and how to turn it off in Settings.
> - Subscription processing through Apple and RevenueCat.
> - Live Activity push-token data during a signed-in rep.
> - What may remain after account deletion, including provider backups and Apple subscription records.
> - The updated provider list and the 16+ age requirement.
>
> Read the updated [Privacy Policy](https://focustempo.app/privacy.html) and [Terms](https://focustempo.app/terms.html).
>
> Questions: support@focustempo.app

## Key changes to explain

1. Analytics is opt-in and can be turned off in Settings. PostHog receives a random analytics ID, not the account ID or free text. A server-side record links the analytics ID to the account for deletion.
2. Premium is a paid subscription in the public release. Some preview or beta builds may provide it without charge. Apple processes payments, and RevenueCat manages subscription status.
3. Live Activity data is registered during a signed-in rep when Live Activities are available. It includes the activity ID, account ID, device ID, push token, APNs environment, timing fields, send status, and a one-way hash for offline sign-out.
4. Account deletion removes active-system data. Provider backups, local recovery copies, the trial reminder, the stable install ID, and Apple or RevenueCat records may remain.
5. The provider list now includes PostHog and reflects the current RevenueCat role.
6. The minimum age is 16. The App Store rating is not age verification.
7. The website now discloses Cloudflare RUM, Vercel Web Analytics, and Google Fonts.

## Conditions before sending

- The updated policy and Terms are live at the linked URLs.
- The effective date is set.
- Analytics is enabled if the notice says it is available.
- The App Store privacy label matches the policy.
- The owner approves the notice text.
- The notice is sent to the right audience. Do not send a material-change email to users who never created an account unless the law or the policy requires it.

## Limitation

This is AI-assisted copy, not legal advice. Review the notice against the final policy and the applicable consent and change-notice rules before sending.
