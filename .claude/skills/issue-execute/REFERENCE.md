# issue-execute — Reference

## Before branching

1. Read `docs/agent-workflow.md` — required before any Linear issue, PR, or merge.
2. Run `git status` from the **repo root** (the parent of `mobile/`, where `.git` lives). All git commands must run from there, not from inside `mobile/` — path resolution breaks otherwise.
3. Check for an existing branch: `git branch -a | grep TEM-<ID>`. If one exists, switch to it rather than creating a duplicate.
4. For parent issues, always run `list_issues(parentId)` and fetch full text for every truncated child. Do this even when the parent description has a bullet list that looks complete.
5. Build an issue-by-issue checklist before editing. The checklist must map each child ID to its exact `Fix` / acceptance text and the file or behavior likely to satisfy it.

## Handling user revision mid-branch

After opening a PR, Zey often asks for changes ("revert X", "just remove the text"). Stay on the branch and make additional commits — do not re-open a new branch or PR. Push the new commit; the PR updates automatically. Only merge when Zey explicitly says to close it.

## Token efficiency rules

- **Never read a full file** — Grep for the symbol, then Read with offset/limit (±50 lines around the section).
- **Batch all context in Phase 1** — no mid-implementation "let me check that file" detours.
- **Batch truncated issue fetches** — if list_issues truncates descriptions, fetch all truncated items in one parallel get_issue batch, not one-by-one.
- **One Edit per file** — plan all changes to a file before opening it for editing.
- **Use `git add -u` from repo root** — never specify file paths; never run git add from inside `mobile/`.
- **Skip preview** for non-visual changes (config, types, logic-only, tests).

## Design issue signals

Treat as a design issue when any of these are true:
- Issue title contains `[Design]`
- Labels include `design`
- Acceptance criteria describe colors, layout, typography, spacing, or hierarchy

Invoke `/impeccable` or `/mobile-app-ui-design` only when the issue says something like "redesign", "hierarchy", or "make this feel right" **without** a concrete fix already described. If the issue has a specific fix (e.g. "change bg-sage/10 to bg-clay/10"), skip the design skill and implement directly.

Design token reference — `mobile/tailwind.config.js`:
`paper`, `paper-lift`, `ink`, `ink-mute`, `ink-faint`, `rule`, `ember`, `sage`, `clay`, `rust`

## PR body structure

```
Closes TEM-XX, TEM-YY

## Summary
- bullet per issue: what changed and why

## How To Test
1. Concrete steps tied to this issue's acceptance criteria
2. Not generic steps

## Risk
- Shared state / AppRoot / storage shape / shared types touched? Call it out.
```

For parent issues, the PR body must include all child IDs in the acceptance section. Do not write a parent-only checklist such as "TEM-39 done" when the work actually covers TEM-74, TEM-75, and TEM-76.

## Acceptance audit before PR

Before committing, answer these checks in your own notes:
- Did I fetch every child issue and any truncated child details?
- Did I implement the child issue's exact fix, not a weaker interpretation of the parent bullet?
- Did I verify each child criterion with lint/tests and a preview/manual test where appropriate?
- Did I explicitly call out any acceptance criterion that is skipped, partial, or intentionally satisfied differently?

## Issue priority order

When executing multiple issues, work Urgent → High → Medium → Low. If a higher-priority issue blocks a lower one, note the dependency in the PR rather than reordering silently.

## Linear status transitions

| Moment | Linear status |
|--------|--------------|
| Implementation starts | In Progress |
| PR opened | In Review |
| PR merged | Done |
