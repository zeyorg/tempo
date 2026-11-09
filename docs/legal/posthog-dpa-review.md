# PostHog DPA review

**Status:** AI-assisted review of PostHog's published DPA preview. This is not legal advice. The binding version is the one generated and countersigned inside the PostHog organization.

**Execution status:** Signed 2026-11-09 by Zachary Yao, trading as Tempo.

**Source:** `https://posthog.com/dpa`, fetched 2026-11-09.

**Direction:** Tempo is the controller. PostHog is the processor.

## Bottom line

The published DPA is a standard vendor DPA. It covers GDPR, UK GDPR, Swiss FADP, CCPA and several US state laws. It includes the EU-US Data Privacy Framework and Standard Contractual Clauses, a subprocessor list and change process, breach notification, audit rights, and deletion or return at the end of the services.

The DPA was generated and countersigned on 2026-11-09. The gaps below remain in the executed agreement. The preview page is not binding; the signed copy is.

## Term-by-term

| Term | What the DPA says | Assessment |
|---|---|---|
| Roles | Company is controller. PostHog is processor. | Clear and matches Tempo's role. |
| Processing scope | PostHog processes only on documented instructions, except where law requires otherwise. | Standard. Keep the analytics purpose in the policy and the project settings. |
| Subprocessors | General authorization. Current list at `posthog.com/subprocessors`. Fourteen days' notice of changes and a seven-day objection window. | Acceptable. Check that the EU data center subprocessors match the EU project. |
| Security | Appropriate technical and organizational measures, with Annex II referencing PostHog's security page. | Standard. The annex is a link, not a fixed control list. Keep PostHog's SOC 2 report if available. |
| Breach notification | Without undue delay after becoming aware, with enough information for the controller to notify. | Meets the GDPR Article 33 processor duty. The DPA does not set a fixed hour count. |
| Audit rights | Information and audits at the Company's cost. | Standard. A SOC 2 report is the practical route. |
| International transfers | EU-US DPF, UK extension, Swiss framework, and EU SCCs module 2 with UK addendum. | Strong coverage. Confirm the EU project's data center and subprocessors. |
| Deletion or return | At the end of the services, on request, return or delete all copies, unless law requires storage or retention is needed for disputes or harmful-use prevention. | Gap: no fixed timeline, no certification, and no backup carveout. The account-deletion API is separate. Note the asynchronous event deletion. |
| Liability | Governed by the Principal Agreement. No separate data-breach liability term. | Gap: the Principal Agreement is not in this review. Check the liability cap and whether data breach is carved out. |
| Sensitive data | Annex I says sensitive categories are N/A. | Must stay true. The PostHog allowlist excludes Anxiety, Fatigue, goals, reflections, parked thoughts, and free text. If that changes, the DPA annex must change. |
| AI features | The DPA says AI features may use OpenAI or similar models, and third parties may not train on Company Personal Data. | Acceptable. PostHog AI features should stay off unless separately reviewed. |

## Privacy policy consistency

| Policy statement | DPA position | Status |
|---|---|---|
| PostHog gets a random analytics ID, not the account ID, name, email, or free text. | Annex I covers unique user IDs and content but says sensitive data is N/A. | Consistent only while the allowlist excludes sensitive content. |
| Analytics is kept for one year. | The DPA does not set a retention period. | Gap. The project setting controls retention, not the DPA. Document the one-year setting. |
| Account deletion sends the analytics ID to PostHog for deletion. | The DPA's end-of-services deletion is separate from the API bulk delete. | Consistent, but the DPA does not set a deletion completion timeline. |
| PostHog may process data in the EU and the US. | The DPA covers DPF and SCCs. | Consistent. Confirm the EU project location and subprocessors. |

## Recommended actions

1. The DPA is signed. The executed copy is stored at `docs/legal/vendor-dpas/posthog-dpa-2026-11-09.pdf`.
2. Confirm the EU project's data center and subprocessor list at `https://posthog.com/subprocessors`.
3. Keep the event allowlist free of health labels, free text, and account identifiers. If that changes, update Annex I.
4. Record the one-year retention setting in the project and in the policy.
5. Check the Principal Agreement's liability cap and whether data breach is carved out.
6. Keep the countersigned DPA with the policy records.

## Gaps

- No fixed deletion timeline or certification.
- No backup carveout.
- Liability depends on the Principal Agreement, which was not reviewed here.
- The Annex I sensitive-data answer depends on the allowlist staying clean.
- The published preview is not the binding agreement.

## Limitation

This review is based on the public preview, not the generated agreement. It does not create attorney-client privilege and does not replace advice from a qualified privacy attorney.
