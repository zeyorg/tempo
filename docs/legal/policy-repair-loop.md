# Tempo policy repair and adversarial review loop

## Objective and authority

Act as a careful legal-document researcher and editor, not a lawyer issuing a legal opinion. Repair every supported, locally fixable finding in `docs/legal/critical-policy-audit.md` in the Privacy Policy and Terms, then deeply research and adversarially review the full revised documents for additional flaws. Fix substantiated findings and repeat until the convergence criteria below are met. Do the work, not just a proposed rewrite or a plan.

This file is a prepared execution brief. Creating or reading it is not evidence that the repair loop has run. The user activates it separately with a Hermes goal.

## Starting context and file boundaries

Project: `C:/Users/ZEY/Desktop/tempo`.

Read `AGENTS.md`, relevant legal instructions, `docs/agent-workflow.md`, the applicable installed skills (including `privacy-policy`, research/review/verification and worktree skills as appropriate), then:

- `docs/legal/critical-policy-audit.md`: original audit plus a continuously maintained repair-status section. Preserve the original findings and evidence; append/update clearly labeled current dispositions and newly found issues without rewriting the historical assessment. It is not a legal authority or automatically correct verdict.
- `docs/legal/privacy-policy.md` and `docs/legal/terms-of-service.md`: authoritative local editing targets, already ported into the main checkout as uncommitted October drafts.
- `docs/legal/pre-launch-checklist.md`: current and historical decisions; revalidate claims rather than copying them blindly.

Authorized writes are limited to the two policy files and these supporting documents:

- `docs/legal/policy-repair-progress.md`: plan, source matrix, finding ledger, per-round evidence and checkpoint.
- `docs/legal/policy-review-open-items.md`: unresolved facts, owner/counsel decisions and operational dependencies; keep internal material out of user-facing copy.
- `docs/legal/pre-launch-checklist.md`: minimal factual reconciliation only, preserving prior decisions/history.
- `docs/legal/critical-policy-audit.md`: append/update only the clearly labeled live repair-status section, preserving the original audit body.

Keep this execution brief and the original audit body unchanged during execution. Read relevant application/backend source, repository history and `C:/Users/ZEY/Desktop/tempo (1)` website source as evidence only. Do not edit app code, tests, schema, build configuration, the website checkout, any other worktree, or unrelated documents. Product-code fixes mentioned by the audit are dependencies to document, not permission to implement them. No broad legal boilerplate project.

## Continuous documentation is part of the work

Update the documents throughout execution, not only in the final response or at round boundaries. After each new finding, attempted fix, verification result, reviewer response or changed blocker, persist the evidence before moving to the next work item or ending the turn:

- Edit `privacy-policy.md` and `terms-of-service.md` when a supported correction is ready; update every affected clause together.
- Use `policy-repair-progress.md` as the canonical detailed ledger: stable ID, finding, severity, source/clause evidence, status, actual edit, verification result, reviewer disposition, dependencies and round. Retain original P/T IDs; give new findings N001, N002, etc. Split subfindings where their outcomes differ. Never mark a fix verified before running its check; reopen a finding when later evidence invalidates its resolution.
- Keep the audit's live repair-status section synchronized with every finding's current status and link to the detailed ledger. Preserve original findings; add new IDs and a dated/round-tagged change history rather than quietly erasing earlier conclusions.
- Keep `policy-review-open-items.md` current for unresolved facts, decisions, approvals and code/operational dependencies. When one clears, retain its resolution and evidence in history instead of deleting the trail. Recording a blocker is not fixing it.
- Reconcile `pre-launch-checklist.md` whenever a verified change makes an entry stale. Preserve historical context and keep drafting completion separate from publication approval.

At each turn boundary, save the exact next action, current round/clean-round count and reviewed snapshot hashes so a continuation can resume from files alone. Every update must reflect actual work already performed, not planned future success. Parent is the sole writer to all ledgers; reviewers return findings for the parent to record.

## Preservation and execution preflight

1. Recheck the branch, HEAD, worktree registrations and full working-tree status. Do not assume the original audit's HEAD or line numbers remain current.
2. The owner explicitly authorizes these narrow documentation repairs despite the existing dirty checkout. Preserve all pre-existing edits/untracked files; do not stash, reset, switch branches, overwrite newer work or merge the old draft branch. Save a scoped baseline of the two policies and applicable checklist to a uniquely named Hermes scratch directory before editing. If those target paths change concurrently, stop the conflicting edit and preserve both versions.
3. Confirm this checkout is still the intended `main` working tree. If a different branch or owner holds the target files, resolve that conflict before writes. Never bypass an active workspace/owner lock.
4. Write a checkable plan and enumerate audit IDs P1–P8 and T1–T6 in the progress document, retaining their subfindings. Record newly discovered findings separately; every item needs a disposition and evidence.

## Hard constraints

- Local drafting only. No commit, push, PR, merge, publication, deployment, legal filing, account deletion, test purchase, tracking enablement, provider setting change or App Store Connect modification. Do not contact vendors, counsel or users. Do not execute parked live deletion tests.
- Research public authoritative sources and inspect non-sensitive configuration read-only. Authenticated provider metadata inspection is allowed only where existing permissions and project instructions clearly permit it; do not read user records, cookies, tokens, passwords, credential files, or expose secrets. Account-connection/installation/paid-service needs become item-specific blockers, not permission to change anything.
- Keep the current 16+ draft direction and accurate no-DOB/no-age-verification disclosure pending the owner/counsel decision. Do not invent guardian consent, add an age gate, or equate contractual minimum age with the App Store's content rating.
- Preserve user ownership, the narrow service-purpose content license, no model training on private logs, no sale/third-party advertising, and disabled analytics. Do not weaken privacy protections merely to make a paragraph easier to defend.
- Never invent a phone number, filing, officer appointment, accepted DPA, transfer safeguard, data residency, retention period, consent flow, free rights-request procedure already in operation, or purchase status. Propose unresolved operational choices internally; do not claim they are implemented.
- Correct a claim to match verified behavior; do not conceal an actual problematic practice by deleting its disclosure or using generic “may collect anything” language. Legal obligations cannot be satisfied by prose alone.
- Leave the effective date unset while the documents remain unpublished drafts. Internal review notes must clearly separate draft quality from legal approval and publication readiness.

## Research standard

Use https://github.com/General-Legal/legal-templates as a comparative checklist, not a substitute for law. Resolve and record the reviewed revision. Read complete relevant templates; recover any truncated sections. Do not blindly import US website arbitration, indemnities, waivers, 18+ defaults, dollar caps, advertising clauses, outdated tracking language, or unsupported legal claims.

For each material factual or legal claim, record the precise claim, applicable jurisdiction/feature/build, primary source URL and section, date accessed, and supporting repo path/lines or observed configuration. Distinguish verified code, observed live behavior, vendor documentation, owner decisions, proposed practices and unknowns. Public vendor documentation does not prove this account's settings or accepted contracts. Search snippets and AI summaries alone are not sufficient evidence.

Research Philippine RA 10173, relevant NPC circulars/IRR and consumer/contract/capacity law; Apple minimum EULA, subscription and deletion requirements; EU GDPR and UK rules separately where applicable; and relevant US state-law applicability rather than assuming every state law applies. Check amendments, effective dates, thresholds, exceptions and territorial scope. Resolve conflicting sources with primary authority; otherwise retain the conflict explicitly for counsel. Do not treat ordinary profiling, legally significant automated decisions, sensitive data, contractual capacity and App Store age ratings as interchangeable concepts.

Follow actual source call paths for collection, purpose, transfers, identifiers, storage, deletion, exports, consent and billing. Check both callers and implementations. Inspect shipping profile differences without reading secrets. Verify website analytics, external fonts, hosting/logging, forms and email interactions as far as tools and permissions allow. Do not convert code presence into proof of a deployed transfer.

## Repair scope checklist

Resolve every audit suggestion or give a precise supported disposition, including:

- Anxiety/Fatigue/free text and potential sensitive-data treatment; NPC profiling/registration and DPO versus COP claims.
- Current versus dormant providers; Live Activity token trigger and stored fields; RevenueCat identities, plan choices, entitlements and transaction distinctions.
- Retention by data category, backups, local/offline caches, provider/waitlist deletion, analytics residuals and the approved but not yet deployed unverified-email cleanup rule.
- Complete applicable rights and free request route, lawful-purpose mapping, verification, timelines/exceptions, withdrawal and complaint handling; EEA/UK representatives and US-state applicability.
- Concrete website tracking, email tracking and transfer disclosures, appropriate recipient roles and business-transfer treatment.
- Jurisdiction-specific breach requirements.
- All ten Apple custom-EULA requirements and custom-versus-standard EULA status; working public-format links and unresolved phone contact.
- Consistent eligibility, minors/guardian wording, assent/version evidence, liability and mandatory consumer-rights safeguards, forum, regional refunds, continuing subscription billing after deletion.
- App/website scope, realistic beta/service-change/termination/survival terms, narrow feedback permissions, material-change/version/notice process, and removal of internal checklists from public-facing document bodies.

Reassess the entire documents, not only those topics. Do not add provisions solely because a template contains them.

## Execute the iterative loop

For each numbered round:

1. **Investigate:** re-read current documents and the ledger; substantiate open findings with deeper primary-source research and exact implementation evidence. Treat audit findings as hypotheses. Reject unsupported recommendations with reasons instead of implementing them mechanically.
2. **Repair:** make the smallest complete supported changes in the authorized documents. Update all affected summaries, definitions, tables, legal-basis/retention sections, cross-links and cross-document references together. Keep prose clear and product-specific. Move engineering notes and unresolved operational/legal choices to the internal open-items document, retaining explicit draft status.
3. **Self-QA:** read both full revised documents afresh. Check contradictions, undefined terms, absolute promises, unsupported facts, incomplete scopes, age consistency, dates, live/planned status, deletion/billing interactions, and each template/Apple checklist item. Check relative links/anchors and `git diff --check`; inspect the whole scoped diff. These checks do not certify legal compliance.
4. **Independent adversarial review:** use actual Hermes `delegate_task` reviewers, not imagined personas. Run two read-only reviewers with non-overlapping lenses: privacy/data-flow/statutory transparency, and Terms/Apple/consumer rights/cross-document consistency. Give each the exact current snapshot and source evidence, require independent primary-source checks and precise clause/path references, and forbid edits. Parent is the sole writer. If native delegation is unavailable, do not fake independent approval; record the gate as unverified and finish safe direct work.
5. **Adjudicate:** verify each review finding yourself. Fix every valid actionable in-scope flaw, research disagreements, explain rejected/out-of-scope recommendations, update the ledger, and invalidate any earlier clean verdict affected by an edit. Track regressions and repeated wording oscillation; require new evidence before reversing an already justified resolution.
6. **Checkpoint:** record round number, document hashes, sources newly checked, findings added/resolved/rejected, blockers and next actions. Continue without asking routine permission; keep blocked items separate and work on every independent fix still available.

Do not stop merely because the initial audit list is checked or one reviewer finds nothing. Do not pad the loop with cosmetic edits or re-run identical searches without a new question.

## Convergence, safety cap and honest stopping

The convergence target is **two consecutive full review rounds on the same unchanged final document snapshot that find no new substantiated, actionable in-scope flaw**. Both reviewer lenses and parent verification must be covered. A substantive edit resets the clean-round count. The final round must include a fresh broader gap search beyond the original audit list, not just confirmation of prior fixes.

This establishes review saturation under the checked evidence and scope, not that no legal flaw exists anywhere. Never call the result legally compliant, attorney-approved, or publication-ready solely because agents converged.

Limit a run to 10 full repair/review rounds. A runtime/turn/context limit, unavailable review gate, repeating contradiction without new evidence, or unresolved decision after all independent work is exhausted requires a durable checkpoint and explicit **incomplete/blocked** status—not a success claim or endless looping. Do not change Hermes budgets/configuration. Continue safe independent repairs before escalating; ask only genuinely new consolidated questions the owner can resolve.

An item may close as fixed and verified, disproved with evidence, or genuinely outside this drafting scope with a separately recorded dependency. A missing fact/approval is **unresolved**, never “fixed by recording a blocker.” Unsupported provider/retention/legal claims cannot be promoted to publication-ready text. If code, operational setup or counsel action is still required, report drafting completion and those outstanding dependencies separately.

## Deliverables and final evidence report

- Updated local Privacy Policy and Terms, with no unnecessary scope expansion or fictional practices.
- Progress document covering every original and newly found item, source matrix, review findings/dispositions, numbered rounds and exact final hashes.
- Internal open-items document with exact missing evidence, proposed choices clearly labeled, responsible owner/counsel/code dependency and why it matters. Identify anything blocking publication.
- Minimal checklist reconciliation so it no longer calls these files July/13+ drafts or asserts obsolete prerequisites as current facts; preserve historical entries as history.

End with a self-contained report, because the goal judge sees the latest response: edited paths; concrete verification output; disposition of all P/T IDs and new findings; final snapshot hashes; clean-round and independent-review evidence; remaining blockers and all unrun checks. State whether convergence passed, remains incomplete, or exhausted the cap. Explicitly say the policies remain local unpublished drafts and no commit/push/publication occurred. Attach the updated documents. Never substitute a plan or a reviewer self-report for actual verified edits.
