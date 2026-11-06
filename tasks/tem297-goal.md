# TEM-297 batch: autonomous run

Read this whole file before acting. It is the source of truth for this run. If the run pauses and is resumed, re-read this file and tasks/goal-plan.md, then continue from the checklist. Do not redo finished work.

## Base and boundaries
- Base: branch claude/TEM-297-revenuecat-sdk, which is the PR #159 head. Verified at launch: c0d0ac1 (the user pushed the latest changes). At start, run `gh pr view 159 --json headRefOid` and `git rev-parse claude/TEM-297-revenuecat-sdk`. If they differ, use the PR head SHA as the base and record the difference as a question. Record the base SHA in tasks/goal-plan.md.
- Each issue branch starts from the base, or from a finished and reviewed predecessor branch in the same chain (see Lanes). Never branch from main. Never reset, pull, or rebase main.
- This replaces AGENTS.md's "start from clean updated main" rule for this run. The root checkout C:/Users/ZEY/Desktop/tempo is dirty with Impeccable changes: leave it exactly as found. Leave the TEM-297 worktree (.worktrees/claude/TEM-297-revenuecat-sdk) alone, including its untracked tasks/ notes.
- Create work only in new worktrees, run from the root: `git worktree add -b claude/TEM-<n>-<slug> .worktrees/claude/TEM-<n>-<slug> <base-or-predecessor-branch>`. If a branch or worktree with that name already exists, pick a new suffix. Never reuse or delete existing worktrees.
- Local commits only. Do not push, open PRs, merge, change Linear statuses, or touch external services (App Store Connect, RevenueCat, Apple, PostHog, Featurebase, production Supabase, EAS or store actions).
- Never read or print secrets, tokens, or .env values. Never guess product decisions. Never claim a device or owner check passed.
- The terminal is bash on Windows: use POSIX syntax and forward-slash paths.

## Run without stopping
- Never wait for an answer. Never use clarify.
- Record every question in tasks/goal-questions.md (untracked; never stage it): issue, why it matters, options, your recommendation, and what you skipped. Then keep going.
- Child agents cannot ask questions. Have them return questions in their summaries, and record those yourself.
- Verify child claims yourself before reporting: rerun the checks, read the diff, and confirm the commit exists.

## Pre-flight
1. Confirm the base SHA, and confirm the TEM-297 worktree has no uncommitted tracked changes.
2. Read AGENTS.md, docs/agent-workflow.md, and .claude/skills/issue-execute/SKILL.md from the base. Follow them, except where this file overrides them. If tasks/lessons.md exists in the base, read it too.
3. Read mobile/supabase/functions/delete-account/index.ts and mobile/supabase/functions/_shared/appleSignInRevocation.ts. If a missing Apple authorization code or a revocation failure still blocks account deletion, record a question with a recommendation. TEM-301 requires deletion to complete in both cases. Do not change deletion behavior in this run.

## Scope
- Pull every open issue in team Tempo (Todo, Backlog, Triage, In Progress) with its description, relations, and children.
- Eligible: repo-only code, test, or docs work; every blocker is Done or finished on this run's chain; acceptance criteria are concrete and testable locally; no product decision is missing; no credentials, external accounts, or store or production actions are needed. Issues whose criteria need a physical device are eligible once code and automated checks pass; mark them "device check pending".
- Excluded, with reasons: TEM-297 (the user's own RevenueCat work), TEM-301 (Apple credentials), TEM-278 (monetization decision and RevenueCat setup), TEM-321 (Featurebase), and anything touching App Store Connect or RevenueCat.
- Already implemented: TEM-181 is in the base (PR #159). TEM-289, TEM-314, and TEM-317 are merged to main. For each candidate, check the base code against its acceptance criteria. Report what is already done; do not redo it.
- Starting candidates, re-verify first: TEM-318, TEM-292, TEM-294, TEM-320.
- Order: urgent and high-priority bugs first, then other bugs, then code changes, then polish.
- Keep the plan as checkable items in tasks/goal-plan.md. Update it as work finishes.

## Lanes
- Run at most 3 lanes at once with delegate_task. One writer per worktree.
- Before starting, map file overlap. Serialize issues that touch the same files, especially mobile/src/app/AppRoot.tsx, shared types, storage shape, and the Rate and Timer screens.
- Chains: if an issue depends on another, or overlaps its files, start it from the predecessor's finished, reviewed branch. Note the chain in the report.
- When a lane finishes, start the next eligible issue. Re-check the Linear list between rounds.
- New worktree setup: `cd mobile && npm ci`, then run `npm run lint`, `npm run typecheck:tests`, and `npm test` as a baseline before editing. Record any baseline failure. Work around it only if it already exists on the base.
- Give each lane a unique PLAYWRIGHT_PORT (for example 8111, 8112, 8113). Never use 8099 or 8109.

## Per-issue loop
1. Read the full issue, its comments, and its relations. Turn the acceptance criteria into a checklist.
2. Before any UI or visual change, load: impeccable, design-taste-frontend, ui-ux-pro-max, mobile-app-ui-design, mobile-ios-design. For motion, also load animating-react-native-expo, micro-interactions, entrance-animations, and fixing-motion-performance. For navigation or native work, also load react-native-architecture.
3. Write failing tests first where logic, data, persistence, or visible behavior changes. Prefer existing native props and helpers. Keep the diff minimal and in the existing style.
4. Verify in the worktree, from mobile/: `npm run lint`, `npm run typecheck:tests`, and `npm test`. For UI changes, also run the affected Playwright spec with the Playwright CLI at 375x812, with the lane's port: `PLAYWRIGHT_PORT=<port> npx playwright test tests/<spec>`. Never use the Playwright MCP. Use Maestro only if an emulator is already running; otherwise list the flow as pending.
5. Commit locally with conventional format and the ticket number, for example `fix(timer): ... (TEM-318)`.
6. Independent review: a separate, read-only reviewer child reviews `git diff <base>...<branch>`. Group findings as must fix, should fix, or safe. Fix every valid in-scope must-fix and should-fix item, rerun the checks, and re-review. Send out-of-scope findings to the questions file.
7. Record in tasks/goal-plan.md: issue, branch, base, commit SHA, changed files, exact check results, findings fixed, and pending device checks.

## Turn budget
- If the run pauses on the turn budget, the user resumes it with /goal resume. On resume, re-read this file and tasks/goal-plan.md, and continue from the checklist.

## Stop
- Stop when no eligible issue remains and every issue is completed, deferred, or excluded with a reason. Do not claim completion while a planned check has not run.

## Final reply (the judge reads only this, so make it self-contained)
- Base SHA, branches, and worktrees created.
- A table of completed issues: issue, branch, commit, changed files, check results, review findings fixed, and device checks pending.
- Deferred, blocked, and excluded issues, each with a reason.
- Every question, copied in full from tasks/goal-questions.md.
- Linear status updates you would make, for the user to decide.
- What was not touched: pushes, PRs, merges, Linear changes, external services, secrets, the root checkout, and the TEM-297 worktree.
