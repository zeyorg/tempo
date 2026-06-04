# issue-execute — Reference

## Token efficiency rules

- **Never read a full file** — Grep for the symbol, then Read with offset/limit (±50 lines around the section).
- **Batch all context in Phase 1** — no mid-implementation "let me check that file" detours.
- **Batch truncated issue fetches** — if list_issues truncates descriptions, fetch all truncated items in one parallel get_issue batch, not one-by-one.
- **One Edit per file** — plan all changes to a file before opening it for editing.
- **Use `git add -u`** — never specify file paths in git add unless the working directory is unambiguous.
- **Skip preview** for non-visual changes (config, types, logic-only, tests).

## Design issue signals

Treat as a design issue when any of these are true:
- Issue title contains `[Design]`
- Labels include `design`
- Acceptance criteria describe colors, layout, typography, spacing, or hierarchy

When visual judgement is non-trivial (e.g. hierarchy restructure, color semantics), invoke `/impeccable` or `/mobile-app-ui-design` first and use the output as your implementation spec rather than inferring from the issue text alone.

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

## Issue priority order

When executing multiple issues, work Urgent → High → Medium → Low. If a higher-priority issue blocks a lower one, note the dependency in the PR rather than reordering silently.

## Linear status transitions

| Moment | Linear status |
|--------|--------------|
| Implementation starts | In Progress |
| PR opened | In Review |
| PR merged | Done |
