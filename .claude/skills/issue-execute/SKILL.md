---
name: issue-execute
description: Execute one or more Linear issues end-to-end — read, branch, implement, test, preview, PR. Use when the user says "work through", "do", "implement", or "close" a Linear issue or parent+sub-issues. Handles design issues, logic issues, and mixed batches. Token-efficient: batches all reads, uses targeted file access.
---

# issue-execute

Execute Linear issues end-to-end with minimal round-trips.

## Invocation

```
/issue-execute TEM-35          # single issue
/issue-execute TEM-35 parent   # parent + all sub-issues
/issue-execute TEM-47 TEM-48   # explicit list
```

---

## Phase 1 — Context (one parallel wave)

Fire ALL of the following in a single parallel batch. Do not start Phase 2 until all resolve.

```
1. get_issue(id) for every issue ID provided
2. list_issues(parentId) if "parent" flag given
3. git status + git log --oneline -5
4. Read relevant screen/component files — use offset/limit, never full reads
   - Grep for the symbol/component first to find the exact line range
   - Read only ±50 lines around each relevant section
```

**For design issues** (title contains `[Design]`, labels include `design`, or acceptance criteria describe visual changes):
- Also note which components are affected — you will need the preview after implementing.

**Sub-issue batching**: if a parent was given, fetch all sub-issues in the same wave as the parent. Do not fetch them one at a time after seeing truncation — read all truncated issues in a second parallel batch before moving on.

---

## Phase 2 — Branch

```bash
git switch main && git pull
git checkout -b claude/<LOWEST-ISSUE-ID>-<short-slug>
```

Move each Linear issue to **In Progress**.

---

## Phase 3 — Implement

Work through issues in priority order (Urgent → High → Medium → Low).

Rules:
- Implement stated acceptance criteria only. No opportunistic refactors.
- Preserve unrelated behavior.
- Prefer existing helpers, tokens, and patterns. Check `mobile/tailwind.config.js` for design tokens before hardcoding colors.
- One edit pass per file — batch all changes to the same file into a single Edit, not multiple sequential edits.
- Use `git add -u` to stage tracked files; avoid specifying paths if the working directory is ambiguous.

**Design issues** — before touching code, ask yourself:
- Does a native RN/Expo prop already handle this behavior? If yes, use it.
- Check `mobile/tailwind.config.js` for tokens: `paper`, `paper-lift`, `ink`, `ink-mute`, `ink-faint`, `rule`, `ember`, `sage`, `clay`, `rust`.
- If the issue requires significant visual judgement (layout hierarchy, color semantics, motion), invoke `/impeccable` or `/mobile-app-ui-design` before coding and use the output as your spec.

---

## Phase 4 — Verify

### Always
```bash
cd mobile && npm run lint   # tsc --noEmit
```

### When logic / data flow / persistence changed
```bash
cd mobile && npm test
```

### When UI changed (preview)
1. Start preview if not running (`preview_start "Tempo Mobile"`)
2. Resize to mobile: `preview_resize preset=mobile`
3. Take screenshot: `preview_screenshot`
4. Check console for errors: `preview_console_logs level=error`
5. Scroll to verify off-screen elements if needed
6. If anything looks wrong, fix and re-screenshot before continuing

If the preview shows a regression unrelated to this issue, note it in the PR — do not fix it unless it is a direct result of your changes.

---

## Phase 5 — PR

```bash
git add -u
git commit -m "<type>(<scope>): <what and why>\n\nCo-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
git push -u origin <branch>
gh pr create --title "..." --body "..." --draft
```

PR body must follow `.github/pull_request_template.md`. Always include:
- Which Linear issues are addressed
- **How To Test** steps that are concrete and issue-specific (not generic)
- Risk section (shared state, storage shape, AppRoot, shared types)

Move each Linear issue to **In Review**.

---

## Phase 6 — Report to user

End with a compact table:

| Issue | Title | Status |
|-------|-------|--------|
| TEM-XX | ... | ✅ done / ⚠️ partial / ❌ skipped |

Then one paragraph: what was done, what the user should verify on device, and the PR link.

If any issue was skipped or partially implemented, say exactly why (ambiguous spec, missing context, conflicting behavior, etc.).

---

## Token efficiency rules (baked in)

- **Never read a full file** when a `Grep` + targeted `Read` with offset/limit will do.
- **Batch all context reads in Phase 1** — no mid-implementation "let me check that file" detours.
- **Batch all Linear fetches** — if a list call truncates descriptions, fire all `get_issue` calls for truncated items in one parallel batch, not one-by-one.
- **One Edit per file** — plan all changes to a file before opening it for editing.
- **Use `git add -u`** — never specify file paths in git add unless you are certain of the working directory.
- **Skip preview** for non-visual changes (config, types, logic-only, tests).
