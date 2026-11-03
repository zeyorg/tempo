# Tempo active release work: goal brief

## Outcome and scope

Finish safely actionable, currently open iOS release work in `C:/Users/ZEY/Desktop/Vault/Areas/Tempo/Projects/Active.md`. Re-read the tracker and repo state at the start of each round; distinguish verified facts from old notes. This is a release-readiness goal, not permission to add unrelated features. Keep `tasks/active-release-goal-ledger.md` as the execution ledger and update the Obsidian tracker when a status changes. Preserve the existing `tasks/todo.md` and other agents' work.

## Round loop

1. Round 1: inspect the tracker, relevant current source, git status, worktrees and ongoing work. Write a prioritized, finite initial list to the ledger before implementation. For each item record scope, status, dependencies and evidence. Include independently actionable local parts of blocked items, when safe.
2. Execute all safe, unblocked items in that list. Log each blocker or required decision with its exact next action, then continue other independent work. Do not repeatedly retry an unchanged blocker.
3. At the end of each round, reconcile evidence and the tracker, then reassess for relevant unfinished work omitted from earlier lists or newly unblocked by completed work. Add only concrete, in-scope items with a clear reason. Start the next numbered round with that list. A round is a complete discovery-and-execution pass, not an agent turn or review iteration.
4. Stop after a reassessment finds no safe unblocked work, or after round 7 finishes and its final reassessment is recorded, whichever comes first. If time, rate limits, access or a turn budget interrupt the work, record the exact state; do not declare completion. If no actionable work remains but blockers do, report the goal as exhausted with unresolved blockers, not an unqualified release-ready result.

## Priorities and context

- Investigate the previously reproduced local storage recovery conflict, interrupted account deletion and unbound subscription-management action first. Prior reports are leads, not proof: reproduce against current code. Preserve original data, verified backups and fail-closed handling; do not remove recovery copies as a shortcut. Never perform a real account deletion or reset to test.
- Review the current uncommitted changes and coordinate around other agents' overlapping work. Avoid edits to actively owned files unless ownership is established. If it cannot be established, use an isolated copy for investigation or log the conflict and continue. Never overwrite or stage others' changes.
- Other candidates include safe local release verification, focused fixes identified by the tracker, dependency advisory assessment and non-billing App Store read-only checks. Do not treat device tests or external outcomes as passed based on simulations.
- Apple purchase and RevenueCat setup, including tax and banking, are paused. Do not work on those unless the user resumes them. The legal agent owns the legal drafts; do not edit or publish them. Android is outside release scope.

## Execution and safety

Follow project `AGENTS.md`, applicable skills and existing approval boundaries. Prefer real `delegate_task` calls for independent work with bounded, non-overlapping ownership when useful; integrate and independently verify results. Do not assume a clean checkout. For changes, trace callers; use regression-first tests when practical, then run relevant tests, lint/type checks and independent review appropriate to risk. Recheck valid in-scope findings after fixes. Do not stage, commit, push, merge, publish, deploy, submit, trigger paid builds or modify third-party resources without explicit approval for the specific action. No new infrastructure installation or process termination without approval.

Do not read or expose credentials, passwords, codes, tokens or `.env` files. Use the configured Camofox browser route; do not take over other tasks' tabs. Do not reset, clear, reinstall, uninstall, sign out, switch accounts or delete data on the owner's main device. Leave the SDK as Premium authority; no server cutover, live purge or scheduling. Preserve all dirty and untracked files and parked worktrees.

## Ledger and final handoff

Update the ledger continuously after discovery, each change, test, review and blocker, not only at the end. Record round number, item, status, actual evidence or file/command, verification, remaining blocker and next safe action. Keep item statuses distinct: done, partial, blocked, deferred, or not applicable. Record each round's closing reassessment and why it stopped or continued. Update the Obsidian tracker with verified outcomes, without deleting historical evidence.

The final response must be self-contained for the goal judge: list rounds completed, concrete completed work and verification, unresolved/blocked items and owner-only actions separately, and why the loop stopped. Do not claim shipped, device-tested, externally verified or release-ready without proof. If there are no safe unblocked items, say so and cite the final reassessment. If interrupted or capped, identify remaining work and do not claim the goal complete.
