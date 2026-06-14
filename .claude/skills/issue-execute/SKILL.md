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

**Dependency check:** For each issue, inspect its `relations` for `blockedBy` entries. If any blocking issue is not `Done`, warn the user:
> "TEM-X is blocked by TEM-Y (status: In Progress). Proceeding will require a rebase when TEM-Y merges. Continue?"
Wait for explicit confirmation before proceeding past this point.

For **design issues** (title has `[Design]`, labels include design, or spec describes visual changes): if significant visual judgement is needed, invoke `/impeccable` or `/mobile-app-ui-design` before coding and use the output as the spec.

### 2 — Worktree + Branch

**Check for existing isolation first:**
```bash
GIT_DIR=$(git rev-parse --git-dir 2>/dev/null)
GIT_COMMON=$(git rev-parse --git-common-dir 2>/dev/null)
```

**If already in a linked worktree** (`GIT_DIR != GIT_COMMON`): skip worktree creation, just create the branch:
```bash
git switch main && git pull
git checkout -b claude/<LOWEST-ID>-<short-slug>
```

**If in the main checkout** (`GIT_DIR == GIT_COMMON`): create an isolated worktree so this session can run in parallel with others:
```bash
git switch main && git pull
BRANCH="claude/<LOWEST-ID>-<short-slug>"
WORKTREE_PATH=".worktrees/$BRANCH"
git worktree add "$WORKTREE_PATH" -b "$BRANCH"
```
Then announce: **"Working in worktree at `.worktrees/$BRANCH`. All edits and commands run there."**
All subsequent file reads, edits, and shell commands run from inside `$WORKTREE_PATH`.

**After branching (both paths):** install dependencies:
```bash
cd mobile && npm install
```

Move each issue to **In Progress**.

### 3 — Implement
- Implement every stated acceptance criterion for the selected issue set, including child issue details. Do not mark a parent issue complete from the parent summary alone.
- Implement stated acceptance criteria only — no opportunistic changes
- Batch all edits to the same file into one `Edit` call
- Check `mobile/tailwind.config.js` for design tokens before hardcoding colors
- Use `git add -u` from the worktree root to stage — avoid specifying paths

### 4 — Verify
```bash
cd mobile && npm run lint          # always
cd mobile && npm test              # when logic/data/persistence changed
```
For UI changes: `preview_start` → `preview_resize preset=mobile` → `preview_screenshot` → fix if wrong. Web preview is a sanity check only — flag anything needing native verification in How To Test for Zey to confirm on device.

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
