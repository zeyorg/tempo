# Owner review replaces counsel

**Decision date:** 2026-11-09
**Decided by:** Zey (owner)

## Decision

Tempo has no lawyer, legal counsel, or separate legal entity reviewing policy, privacy, or App Store work. The owner is the final reviewer and approver. The AI prepares drafts, inventories, and evidence. The owner reviews, decides, and accepts the risk.

This replaces every "counsel sign-off", "legal review", and "separate legal owner" gate in `docs/legal`, `docs/release`, and the related Linear issues.

## What changes

- `[OWNER REVIEW: ...]` marks a point that needs an owner decision or an owner-supplied fact before publication. It does not mean "wait for a lawyer".
- Publication gates that required "all counsel reviews" now require owner review of the same list.
- The owner also approves provider DPAs, retention choices, and the DSA trader declaration.

## What does not change

- Statements in the published policy that it has not been reviewed by an attorney remain accurate and stay.
- The DSA trader declaration and the App Store privacy answers are still representations to Apple. The owner is accountable for them.
- No historical record in this folder is rewritten. Documents written before 2026-11-09 refer to counsel; read those as owner review.

## Risk accepted

Zey accepted the risk of publishing a privacy policy, terms of service, and store declarations without legal counsel on 2026-11-09. This file is a decision record, not legal advice.
