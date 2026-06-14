---
name: merge-sprint
description: Autonomously work through all open sprint PRs — reads CodeRabbit comments, auto-fixes nitpicks, flags real concerns to Zey for approval, squash merges, and cleans up. Use when Zey says "merge sprint", "merge all PRs", or "run merge-sprint".
---

# merge-sprint

Runs the full sprint merge queue from start to finish. Pauses at each PR to show you what changed and what was flagged. You say yes or no. Claude handles everything else.

## Usage

```bash
/merge-sprint              # merge all open sprint PRs
/merge-sprint --project "Core Mechanics Sprint — June 2026"   # specific project
```

---

## Phase 1 — Discover and Plan

### 1a. Fetch all open PRs

```bash
gh pr list --state open --json number,title,headRefName,body,files,reviews --limit 50
```

Filter to PRs whose branch name starts with `claude/` or `codex/`. Exclude draft PRs that have a `[hold]` or `[wip]` label.

### 1b. For each PR, gather in one parallel batch:
- Files changed: `gh pr diff <number> --name-only`
- CodeRabbit comments: `gh pr view <number> --comments --json comments`
- Linear issue ID from branch name (e.g. `claude/TEM-141-...` → `TEM-141`)
- Linear issue status and `blockedBy` relations via `get_issue` with `includeRelations: true`

### 1c. Build merge order

Apply these rules in order:

1. **Dependency first** — any PR whose Linear issue is `blockedBy` another open issue goes after that issue's PR
2. **File overlap risk** — PRs touching the same file go later; the one with more changes in that file goes last
3. **Size** — smaller diffs first within the same risk tier

### 1d. Present the plan to Zey

Show a table before touching anything:

```text
Sprint Merge Plan
─────────────────────────────────────────────────
 #  Issue    Title                      Risk
 1  TEM-138  StaminaRing static ring    Low  (isolated file)
 2  TEM-140  Deep Cut challenge         Low  (isolated file)
 3  TEM-141  Sub-60s inline warning     Med  (TimerScreen)
 4  TEM-139  Timer fixes bundle         Med  (TimerScreen — goes last)
─────────────────────────────────────────────────
Proceed with this order? [y/n]
```

**Wait for explicit y before doing anything.**

If n: ask Zey what to change and rebuild the plan.

---

## Phase 2 — Per-PR Loop

Run this for each PR in the planned order. Never move to the next PR until the current one is fully resolved (merged or explicitly skipped).

### Step 1 — Sync main

```bash
git switch main && git pull
```

### Step 2 — Check for conflicts

```bash
gh pr view <number> --json mergeable --jq '.mergeable'
```

If `CONFLICTING`: rebase the branch automatically:

```bash
cd .worktrees/claude/<branch-name>
git fetch origin && git rebase origin/main
git push
```

Tell Zey: "Rebased TEM-X against updated main — conflict resolved."

If rebase fails (genuine conflict Claude can't resolve): flag to Zey, skip this PR, continue with next.

### Step 3 — Read and classify CodeRabbit comments

Fetch all CodeRabbit review comments:

```bash
gh pr view <number> --json reviews,comments --jq '[.reviews[], .comments[]] | map(select(.author.login == "coderabbitai"))'
```

Classify each comment:

**Auto-fix (handle silently):**
- Unused import / variable
- Missing TypeScript type that's obvious from context
- `console.log` left in
- Style inconsistency (spacing, quote style)
- Comment says "nit:", "minor:", "suggestion:" with no behavioral concern
- Trivial rename

**Flag to Zey (show before merging):**
- Logic concern or edge case described
- Any mention of: "this will fail", "incorrect", "missing", "breaks", "race condition", "undefined", "null"
- Anything touching `AppRoot.tsx`, shared state, or storage shape
- Behavioral change not covered by the acceptance criteria
- Comment says "blocking" or has severity `critical` / `high`
- Claude is uncertain how to fix it

### Step 4 — Apply auto-fixes

For each auto-fix: make the edit in the worktree, then:

```bash
cd mobile && npm run lint
cd mobile && npm test   # only if logic files changed
```

If lint or tests fail after auto-fix: stop, flag to Zey with the error, skip auto-fix and add it to the flag list instead.

Push fixes:

```bash
git add -u && git commit -m "fix: address CodeRabbit nitpicks" && git push
```

### Step 5 — Show the flag card

Always show this card, even if there are no flags:

```text
─── PR #50 · TEM-141 · sub-60s inline warning ──────────────
Files:  TimerScreen.tsx, subSixtyWarning.test.ts
Tests:  ✓ passing (30/30)
Lint:   ✓ clean

Auto-fixed (3):
  · removed unused import `useState`
  · added return type to `shouldShowWarning`
  · removed console.log

⚠ Flagged for your review (1):
  CodeRabbit: "Warning state never resets if user navigates away
  mid-rep — could show stale warning on next rep"
  → This is a behavioral edge case. Merge anyway or fix first?

Merge? [y]  Skip to fix manually? [n]
─────────────────────────────────────────────────────────────
```

**Wait for explicit y or n.**

- **y** → proceed to Step 6
- **n** → note the PR as skipped, explain what needs fixing, move to next PR

If there are zero flags and zero auto-fixes needed: still show the card (confirms everything was clean) and wait for y/n.

### Step 6 — Squash merge

```bash
gh pr merge <number> --squash --subject "<PR title>" --delete-branch
```

Confirm merge succeeded:

```bash
git switch main && git pull
git log --oneline -3
```

Update Linear issue to **Done**:

```bash
# via Linear MCP: save_issue with status Done
```

Report: "✓ TEM-141 merged. Main is at <short hash>."

Then immediately loop back to Step 1 for the next PR.

---

## Phase 3 — Cleanup

After all PRs are processed:

### Final health check

```bash
cd mobile && npm run lint && npm test
```

If anything fails: report it clearly. Do not say everything is fine if it isn't.

### Prune worktrees

```bash
git worktree prune
git branch --merged main | grep -E "claude/|codex/" | xargs git branch -d
```

### Final report

```text
Sprint Merge Complete
─────────────────────────────────────────────────
✓ Merged (4):
  TEM-138  StaminaRing static ring
  TEM-140  Deep Cut challenge
  TEM-141  Sub-60s inline warning
  TEM-139  Timer fixes bundle

⏭ Skipped (1):
  TEM-145  Timer progress ring
  → Reason: blocked by TEM-144 (still In Progress)

Main: ✓ lint clean, 30/30 tests passing
─────────────────────────────────────────────────
```

---

## Rules

- **Never merge without Zey's explicit y** on the flag card
- **Never skip lint/tests** after applying fixes
- **Never auto-fix a behavioral concern** — only structural/style nitpicks
- **Never merge a PR with failing tests or lint errors**
- **Never merge out of dependency order** — if a blocking issue isn't Done, skip the dependent PR and note why
- **Always pull main before each PR** — never work against a stale base
- **Always squash** — never merge commit, never rebase merge
- **Always delete the branch** after merge
- **Always update Linear** to Done on successful merge
