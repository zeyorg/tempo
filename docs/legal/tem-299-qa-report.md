# TEM-299 QA report: Privacy Policy and Terms

**Status:** AI-assisted QA pass. Not legal advice.

**Scope:** `docs/legal/privacy-policy.md` and `docs/legal/terms-of-service.md`, checked against the data inventory, the App Store draft, the publication checklist, and current source.

**Method:** privacy-policy completeness checklist, legal-risk severity lens, manual line-by-line read, cross-reference check, and source checks for the export gate, analytics allowlist, Live Activity fields, and retention statements.

## Result

The drafts are internally consistent for the release configuration. They are not publication-ready. The remaining blockers are external facts, production checks, or legal judgments, not drafting defects.

- Findings: 17.
- Fixed in this branch: 11.
- Partially fixed: 2.
- Open: 4.
- Cross-references: pass.
- Data inventory coverage: pass with open retention items.
- Effective date: unset, as intended.

## Fixed in this pass

| ID | Document | Finding | Fix |
|---|---|---|---|
| QA-01 | Privacy Policy, line 12 | "In short" was one dense paragraph with repeated clauses. | Rewritten into shorter sentences with the same meaning. |
| QA-02 | Privacy Policy, line 31 | Curly quotes around "Focus rep." | Replaced with straight quotes. |
| QA-03 | Privacy Policy, line 35 | List grammar had "and ... and" before the hash field. | Rewritten as a single list. |
| QA-04 | Privacy Policy, line 70 | "Some services are not currently active" conflicted with the active RevenueCat and PostHog descriptions. | Changed to "active only in configured builds." |
| QA-05 | Privacy Policy, line 89 | "honour" mixed British and American spelling. | Changed to "honor." |
| QA-06 | Privacy Policy, lines 99 and 109 | Line 99 said unconfirmed accounts are deleted after 30 days, while line 109 said the cleanup is deployed but not scheduled. | Line 99 now says "may delete" and points to the cleanup schedule under Unverified accounts. |
| QA-07 | Privacy Policy, line 156 | Transfer safeguards mentioned Supabase and RevenueCat but not PostHog. | Added PostHog. |
| QA-08 | Privacy Policy, lines 39 and 79 | Analytics text said "free text" but did not name goals, reflections, or parked thoughts. | Named the forbidden fields explicitly. |
| QA-09 | Privacy Policy, line 39 | Event list omitted `feature_used`. | Added "feature use." |
| QA-10 | Terms, line 102 | "honour" mixed British and American spelling. | Changed to "honor." |

## Follow-up fixes after the first pass

- QA-11: the internal "not verified" and "still being confirmed" caveats were rewritten to publication-safe language. The production checks remain in PM-13, PM-29, and PM-30.
- QA-13: the waitlist and other-processing legal bases were filled in. The health-related condition remains open.
- QA-15: the Vercel "website-hosting role is unconfirmed" caveat was removed from the policy and Terms. The age, liability, and governing-law markers remain.
- Style: the UI path arrows in "Settings" lines were mojibake (three characters instead of one). Replaced with a proper arrow character in both documents.
- Legal operator: corrected from Vicki Yao to Zachary Yao across the policy and Terms. Vicki Yao manages the App Store account and is not the legal operator.

## Verified in this pass

| Check | Result |
|---|---|
| Cross-references | Policy references Sections 1, 2, 3, 4, and 8. Terms references Sections 3, 4, 11, and 14. All headings exist. The RA 10173 and DPA 2018 references are statutory, not document sections. |
| Defined terms | Tempo, App, Website, Premium, PostHog, RevenueCat, and Live Activity are used consistently. "Tempo Pro" and "Google Sign-In" do not appear. |
| Data inventory coverage | Every data type has a policy line and an App Store row in the traceability matrix. |
| Export gate | `SettingsScreen.tsx:1267-1301` still labels export as Premium only. Policy line 120 matches. |
| Analytics allowlist | The policy names the event categories and the forbidden fields. `feedback_sent` has no properties and `$exception` keeps only the type. |
| Live Activity fields | The policy now names the activity ID, account ID, device ID, token, APNs environment, timing fields, status, and the offline-sign-out hash. |
| Dates | Effective date is unset. Last updated is November 9, 2026 on both documents. |
| Style | No em dashes or curly quotes remain in the edited text. Arrows remain only for UI paths. |

## Remaining blockers

| ID | Finding | Status | Severity | Why it blocks | Owner |
|---|---|---|---|---|---|
| QA-12 | The live page is the July 2026 text. The waitlist, notification trigger, RevenueCat status, PostHog identity, Google Sign-In, age, deletion, health, and website analytics all differ. | Open | High | Publishing the draft without replacing the live page leaves contradictions. | Owner or website |
| QA-13 | The health-related legal condition is not documented. The non-health bases are now filled. | Partial | High | The policy says health entries are subject to review. That is not a final legal position. | Owner or attorney |
| QA-14 | NPC registration, privacy officer, breach contact, and UK complaint operations are placeholders or unverified. | Open | High | The policy names obligations without the operational details. | Owner |
| QA-15 | Terms age, liability, and governing-law markers remain open. The Vercel caveat is fixed. | Partial | High | The Terms are not ready to publish as a binding contract. | Owner or attorney |
| QA-16 | App Store label still omits Purchase History and Health. | Open | High | The label must match the release build. | Owner or store |
| QA-17 | PostHog DPA is unsigned. | Open | High | Analytics must not start before the processor contract exists. | Owner |

## Open but not blocking publication of the policy text

- Terms line 26 says Premium "is available" in the public release. Confirm the store status or make the sentence conditional on the release.
- Policy line 120 says export is a Premium feature. The source confirms this. No change needed.

## Recommendation

1. Resolve or accept QA-12 through QA-17.
2. Use the marker disposition in `docs/legal/tem-299-publication-checklist.md` to close each PM and TM item.
3. Do not publish while analytics is off and the policy describes analytics as available.
4. Do not remove a marker without the evidence that closes it.
5. Keep the effective date unset until the final text is approved.

## Limitation

This QA pass checks consistency, completeness, and foreseeable risk. It is not a legal opinion and does not create attorney-client privilege.
