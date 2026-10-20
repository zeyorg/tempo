# Agent Workflow

Use this workflow for Linear issues, PRs, merges, and large product ideas.

## Known Issue Execution

Before editing:
- Run `git switch main`, `git pull`, and `git status`.
- If `git status` shows modified, staged, or untracked files, stop and report them. Ask whether to commit, stash, ignore, or preserve them.
- Read the Linear issue, linked Notion/spec context, acceptance criteria, non-goals, and relevant existing files.
- Check open PRs or active branches for related Linear issues before editing overlapping screens, shared state, storage, or shared types.
- Create or switch to a fresh issue branch before editing.
- Move the Linear issue to `In Progress` when implementation starts.

While editing:
- Keep the diff scoped to the Linear issue.
- Follow existing code style, architecture, naming, and UI conventions.
- Prefer existing helpers and local patterns over new abstractions.
- Preserve unrelated behavior.
- Add or update tests when logic, data flow, persistence, or user-visible behavior changes.

Before PR:
- Run the narrowest useful verification command for the task.
- For structural or behavior changes, run `npm run lint` and `npm test` from `mobile/` when feasible.
- On a fresh machine, after `npm ci`, run `npx playwright install chromium` once from `mobile/` to install the version-matched browser; npm package installation does not download Playwright browser binaries.
- Release validation from `mobile/` runs `npm run lint`, `npm run typecheck:tests`, `npm test`, and `npm run test:e2e`. The E2E command starts Expo web on port 8109 by default and runs all seven `tests/verify-*.spec.ts` Playwright specs at 375×812; set `PLAYWRIGHT_PORT` to a unique port when running sessions/worktrees concurrently.
- If a broad check has unrelated failures, say that plainly in the PR and include the targeted checks that passed.
- Review the diff for unrelated changes.
- Open a draft PR by default.
- Always include the ticket number in the PR title: `feat(scope): description (TEM-123)`.
- Follow `.github/pull_request_template.md`.
- Include concrete `How To Test` steps the user can run before merge.

After PR:
- Move Linear to `In Review` when the PR opens.
- Merge only after checks pass, the user verifies behavior, and GitHub reports no conflicts.
- Move Linear to `Done` only after the PR is merged.
- After merge, run `git switch main` and `git pull` before starting the next issue.
- Delete merged issue branches when safe.

## Big Idea Planning

For large or ambiguous product ideas, do not code immediately.

First turn the idea into scoped Linear issues. Each issue should include:
- problem / why
- acceptance criteria
- non-goals
- risk notes
- suggested order
- concrete `How To Test` steps

Wait for user approval before implementation.

## Review Standard

Review PRs against the linked Linear issue only. Look for acceptance criteria gaps, bugs, broken data flow, unnecessary scope expansion, security issues, bad abstractions, missing loading/error states, and code that will be hard for future agents to modify.

Do not suggest unrelated improvements unless they are severe.

Return review feedback in three groups:
1. Must fix before merge
2. Should fix soon
3. Safe to merge
