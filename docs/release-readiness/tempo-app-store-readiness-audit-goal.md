# Hermes Goal — Tempo iOS App Store Readiness Audit

You are operating in Hermes Agent `/goal` mode in the Tempo repository. Complete this audit across turns; do not stop after making a plan or delegating. Your deliverable is one evidence-backed Markdown checklist of what Tempo still needs before an iOS App Store release, emphasizing app code and integrations—not a full App Store Connect submission guide.

## Context

- Verify the repository root and current Git branch/status first. Preserve all existing user changes; do not switch branches, pull, or overwrite existing work.
- Read `AGENTS.md`, `CLAUDE.md`, and `docs/agent-workflow.md` before auditing. Follow their product, architecture, and verification instructions.
- Tempo’s active app surface is `mobile/` (especially `mobile/src`); inspect relevant app configuration, tests, native modules, plugins, and build configuration too. Do not audit or modify a root web app.
- Tempo is a focus-training app. Preserve its product concepts: rep, urge, escape route, return, reset, Focus Tank, and streak. Current priorities include the visible return loop, Clean / Returned / Escaped, return-first celebration, urge surf, analytics clarity, dashboard hierarchy, onboarding, and Quick Rep.
- A recent Tempo session note raised a possible notification bug when someone is away from an active rep, and asked for related bugs. Treat that as a lead to verify against current code—not as a confirmed open bug.
- Read `docs/release-readiness/complete-guide-expo-app-to-app-store-play-store.md`. Treat it as a source of checklist ideas only, not as an authority. Validate relevant claims against the current code and authoritative, current sources.
- Zey confirmed that “Revenue Cut” means RevenueCat and wants both RevenueCat and PostHog wired before release. Treat both as required integrations, not optional or conditional audit items. A preliminary read of `mobile/package.json` found no direct SDK dependencies for either; re-check the current repository/configuration and do not treat that initial finding as conclusive.

## Execution

1. Inspect the current implementation, tests, dependencies, app configuration, and release-related files. Record the branch and commit being audited. Do not read `.env`, credential files, saved passwords, tokens, or private user data; never expose secrets in findings.
2. Check relevant Linear issues and the Tempo product-direction context in Notion if those sources are already accessible. Keep external access read-only. Do not connect accounts, create or update issues, post comments, or change third-party state. If a source is unavailable, say so and continue.
3. Use real Hermes `delegate_task` calls for parallel work; do not simulate multiple agents in one response. Unless tool/runtime capability prevents it, dispatch at least six distinct lanes: at least four repo-audit lanes and two independent official-source research lanes. Use successive batches if runtime limits concurrency. Give each agent a narrow, non-overlapping scope and request evidence-backed findings, not code changes. Suggested lanes:
   - App flows, timer/rep lifecycle, notifications, interruptions, background/foreground, and persistence.
   - Expo/EAS configuration, production build readiness, assets, permissions, native modules, and platform compatibility.
   - Data flows, privacy, security, account lifecycle, data deletion, and privacy-policy implementation.
   - Required PostHog setup and analytics event/privacy review.
   - Required RevenueCat purchase, entitlement, restore, and subscription-flow review; identify unresolved product decisions as blockers rather than marking the integration N/A.
   - Tests, reliability, accessibility, performance, and release hardening.
   - Current Apple App Review/privacy/compliance research from official Apple sources.
   - Current Expo/EAS, RevenueCat, and PostHog research from their official docs. Use Context7 for current library/framework documentation when available.
   - Linear/Notion context review, if accessible.

   Each agent must return its scope, findings, exact code evidence (`path:line` where possible), authoritative sources for external requirements, status/priority, and anything it could not verify. Treat agent reports as leads: reconcile conflicts and verify important claims yourself before including them.
4. Research current requirements and best practices from primary sources wherever possible. Validate relevant App Review Guidelines and official Apple documentation; current Expo/EAS documentation; and current official RevenueCat and PostHog documentation for the required integrations. Distinguish mandatory policy requirements from recommendations and product choices. Cite source title and URL, with the date checked. Do not invent citations or infer that an SDK is fully wired merely because a package is installed.
5. Run safe, relevant local checks supported by the repo, such as existing tests and lint. Do not install dependencies, run production builds that require credentials, submit builds, make purchases, or send live analytics/events. For UI verification follow the repo’s Playwright CLI instructions; do not use Playwright MCP or Chrome DevTools MCP for routine verification. Clearly report checks not run and why. Continue other safe work when one lane is blocked; record blockers per item rather than stopping the whole audit.
6. Do not change app code, configuration, dependencies, Linear/Notion state, or any external system. The only permitted write during the audit is the final checklist file. Do not create a plan file or extra report files.

## Audit Scope

Prioritize actionable code-level gaps and wiring, including where applicable:

- Core user flows and their loading, empty, error, interruption, reset, and recovery states.
- Authentication/account lifecycle, persisted state, data synchronization, offline/network failure behavior, and data deletion.
- Required PostHog setup, event inventory, identity/alias/reset behavior, consent/opt-out, and whether events contain personal or sensitive data.
- Required RevenueCat setup, paywall and purchase flow, entitlements, restore purchases, access control, error handling, and server/webhook dependencies. If a product or billing decision is unresolved, record the exact decision needed; do not treat RevenueCat as out of scope.
- Privacy/data inventory: what is collected, stored, logged, or sent to each service; whether it is identity-linked; retention/deletion controls; permissions; and whether in-app privacy-policy/support links work. Check whether a policy already exists; do not invent legal terms, contact details, or a policy URL. Flag legal review needs without presenting legal advice.
- Apple tracking/ATT, privacy disclosures, account deletion, required-reason APIs/privacy manifests, and other current Apple requirements that apply to the code. Verify current rules; do not equate analytics automatically with cross-app tracking.
- Notifications and permissions, including the prior “away from rep” concern; foreground/background transitions, stale timers/callbacks, denied permissions, and fallbacks.
- Expo/EAS production configuration, bundle identifier, version/build handling, icons/splash assets, permission descriptions, encryption declaration, native modules/plugins, minimum OS support, and production-vs-development configuration.
- Crash/error handling, logging hygiene, accessibility, performance, lifecycle edge cases, test coverage, and maintainability that could prevent a reliable release.
- Existing product promises or incomplete features that could create review or user-expectation risk.

Audit iOS first. Mention Android only where shared code/config makes it relevant; do not produce a full Google Play checklist. Keep App Store Connect, Apple Developer enrollment/signing, listing creation, screenshots, tax/banking, submission, and release scheduling out of the main audit. Include only a brief deferred section for relevant store-side follow-ups (for example, privacy disclosures/URL, review access, and metadata). Optional keyword ideas are not a priority and must be clearly marked as unvalidated if included.

## Deliverable

Create exactly one Markdown file at `docs/tempo-app-store-code-readiness-checklist.md`. Check whether it already exists before writing; if it does, do not overwrite it—use a unique sibling filename instead. Create only the necessary directory if absent.

Make the file a practical, prioritized checklist—not a generic guide. Include:

1. Audit date, audited commit/branch, and a concise readiness verdict.
2. A short prioritized list of verified release blockers and high-priority gaps.
3. Actionable checklists grouped by domain, with each item marked as:
   - `[x] VERIFIED` — confirmed implemented and checked.
   - `[ ] TODO` — a confirmed gap requiring work.
   - `[ ] VERIFY` — important but not confirmed; state exactly how to verify.
   - `[ ] CONDITIONAL` — applies only if a stated condition is true.
   - `N/A` — verified not applicable.
4. For each unresolved item: priority, whether it is a policy requirement or recommendation, specific next action and acceptance/verification criteria, code evidence (`path:line`), relevant Linear issue if found, and dependencies/blockers. Do not create Linear issues.
5. A concise data-flow/privacy table covering each confirmed data type, source, storage/destination/service, identity linkage, purpose, and deletion/retention notes. Mark unknowns explicitly.
6. A brief “already verified / not currently a gap” section so completed work is not misreported as missing.
7. A short deferred App Store Connect section, plus an “unverified / blocked / manual real-device checks” section.
8. Sources: official URLs for current external requirements and docs; distinguish sources from repository evidence.

Keep recommendations tied to concrete Tempo evidence. Do not turn every generic best practice into a TODO. Do not mark an item complete merely because a package or config key exists; require code-path or test evidence. Clearly separate confirmed gaps, conditional requirements, unknowns, and already-satisfied items. Before finishing, check the file for unsupported claims, broken links, contradictory statuses, duplicate tasks, and accurate checkbox/status counts.

## Completion Criteria

The goal is complete only when the checklist file exists, the repository and relevant sources have been inspected, all available delegated findings have been reconciled, safe local checks have actual recorded results, and the final response gives the file path plus a brief summary of verified top-priority findings and remaining blockers. Never claim a check, source review, or agent result that did not actually occur. `/goal` has a configured turn budget and may pause before the audit is complete; do not change Hermes configuration or claim completion in that case. Leave a precise continuation handoff so the user can resume with `/goal resume`.
