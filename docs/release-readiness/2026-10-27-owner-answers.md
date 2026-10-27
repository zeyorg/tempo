# Owner answers and publication scope — 2026-10-27

This note supersedes the corresponding unresolved entries in the follow-up decision packet.

- **Publication:** owner authorized pushing the changes made in this batch. Push `claude/followup-ready-20261027`; no main merge, deployment, cloud build, tracker edit or purge is included.
- **1 — Transfer environment:** owner requested an explanation, not a behavior change. Keep rejecting transfers without an environment value. That skips the write; existing source access can last until its recorded expiry. A production-only provider integration and provider-state reconciliation should be verified before server entitlement cutover.
- **2 — Lifetime products:** owner says they do not think Tempo sells these. Keep subscription-only handling. This is a working product assumption, not live RevenueCat catalog verification.
- **3 — Refunds:** owner requested an explanation, not approval of a new policy. Existing dormant handler revokes CUSTOMER_SUPPORT refunds immediately. Provider-state reconciliation is required before this table controls app access; do not treat confusion as acceptance or waive that gate.
- **4 — Production-only integration:** approved as the intended configuration. No provider setting was changed. Separate deployment and credential gates remain.
- **5 — Older token-bearing email links:** owner requested an explanation. Existing email-confirmation and password-reset routes remain unchanged. Verify the real templates and flows before tightening their supported payloads.
- **6 — Android:** owner explicitly says this release is not being built for Android. Android checks are out of the current release scope, not owner decisions or release blockers. No Android build is requested.
- **7 — App Store check:** owner acknowledged the ID/listing/device verification follow-up. This does not prove the listing is live or the handoff passed. Keep the device check pending; no request to hide the row was made.

## Verified scope to publish

Code state `7401596` passed 1,507 unit tests, lint, test typecheck, Deno handler checking, 43 browser tests and Expo Doctor 21/21 in parent runs. SQL roles/RLS passed 33 pgTAP assertions in an isolated fixture database. Subsequent changes are documentation only. No physical-iPhone, hosted Auth, live RevenueCat transaction or native-build pass is claimed.
