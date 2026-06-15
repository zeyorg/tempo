---
name: issue-execute
description: Execute one or more Linear issues end-to-end — context, branch, implement, test, preview, PR. Use when the user says "work through", "do", "implement", "close", or "execute" a Linear issue or parent with sub-issues. Handles design issues, logic issues, and mixed batches.
---

# issue-execute

## Quick start

```
/issue-execute TEM-35          # single issue
/issue-execute TEM-35 parent   # parent + all sub-issues
/issue-execute TEM-47 TEM-48   # explicit list
```

## Workflow

### 1 — Context (one parallel wave)
Fire in a single batch — do not proceed until all resolve:
- `get_issue` for every ID + `list_issues(parentId)` for any parent issue or parent-like issue, even if the user did not explicitly say "parent"
- `git status` + `git log --oneline -5`
- Targeted file reads: `Grep` for the symbol first, then `Read` with `offset`/`limit` — never full file reads
- If any issue description was truncated, fetch all truncated ones in one more parallel batch before moving on
- Before editing, write a short acceptance checklist that includes every parent bullet and every child issue `Fix` / acceptance detail. Treat child issue text as authoritative when it is more specific than the parent summary.
- If any child issue will not be implemented, stop and report exactly why before coding.

For **design issues** (title has `[Design]`, labels include design, or spec describes visual changes): if significant visual judgement is needed, invoke `/impeccable` or `/mobile-app-ui-design` before coding and use the output as the spec.

### 2 — Branch
Base the branch on `origin/main`, not local `main`: `git pull` aborts when local `main` has diverged from the remote (a stray local commit while another PR merged on GitHub — both sides ahead by one), so fetch and branch off the remote directly.
```bash
git fetch origin
git checkout -b claude/<LOWEST-ID>-<short-slug> origin/main
```
Move each issue to **In Progress**.

### 3 — Implement
- Implement every stated acceptance criterion for the selected issue set, including child issue details. Do not mark a parent issue complete from the parent summary alone.
- Implement stated acceptance criteria only — no opportunistic changes
- Batch all edits to the same file into one `Edit` call
- Check `mobile/tailwind.config.js` for design tokens before hardcoding colors
- Use `git add -u` to stage — avoid specifying paths

### 4 — Verify
```bash
cd mobile && npm run lint          # always
cd mobile && npm test              # when logic/data/persistence changed
```
`npm test` (`run-tests.cjs`) **aborts on the first failing test**, so one pre-existing/flaky failure masks everything after it. If a test fails, confirm it's pre-existing before assuming blame: `git stash` your change, re-run, then `git stash pop`. Note any pre-existing failure in the PR's Follow-Up section rather than fixing it here.

For UI changes, verify visually by driving the web build with a browser MCP — see **AGENTS.md → Visual / UI Verification**. Start `npx expo start --web --port <unique>` (8099 is often taken by another worktree; use `8099 + ticket%100`), open it at a 375×812 viewport, then use **Playwright MCP** to interact/assert or **Chrome DevTools MCP** to inspect. The `preview_*` / `Claude_Preview` tools are Claude Desktop-app only and absent in the VS Code extension — don't rely on them here. If the browser MCP can't open (e.g. a locked Chrome profile), accept "Metro bundled with no errors" as the compile check and flag visual/device verification in How To Test instead of blocking. Web preview is a sanity check only; flag native-only behavior for Zey to confirm on device.

### 5 — PR
```bash
git add -u && git commit && git push -u origin <branch>
gh pr create --draft --title "..." --body "..."
```
Follow `.github/pull_request_template.md`. Include concrete **How To Test** steps. Move issues to **In Review**.
- In the PR body, list acceptance criteria by issue ID, not just by parent issue. Include testing steps that exercise each child issue's visible or behavioral requirement.

### 6 — Report
End with a compact status table and one paragraph: what changed, what to verify on device, PR link. If any issue was skipped, say exactly why.

---
See [REFERENCE.md](REFERENCE.md) for token efficiency rules and detailed phase notes.
