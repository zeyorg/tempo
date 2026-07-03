---
name: verify-linear-acceptance
description: Scaffold a Playwright verification script for a Linear ticket under mobile/tests/, following this repo's verify-TEM-*.spec.ts conventions (375x812 viewport, screenshot proof). Use when asked to "verify TEM-XXX", "write a verify script for this ticket", or as the verification step inside issue-execute.
---

# verify-linear-acceptance

Generates `mobile/tests/verify-TEM-<n>.spec.ts` matching the conventions already
used by the ~30 existing `verify-TEM-*.spec.ts` files in this repo, so verification
scripts don't get reinvented per ticket.

## When to use

- After implementing a Linear issue (`issue-execute` calls this at its test/verify step).
- When asked directly: "write a verify script for TEM-123."
- Never for routine exploratory checks — those are throwaway scripts per `CLAUDE.md`
  (temp files, deleted after use). This skill is for the *durable*, checked-in
  per-ticket proof script.

## Steps

### 1 — Read the acceptance criteria

Pull the Linear issue's acceptance criteria (or ask the user for the ticket
number + a one-line description of what changed if Linear isn't available).

### 2 — Find a reference script

Look at 1-2 existing `mobile/tests/verify-TEM-*.spec.ts` files for the closest
match (a screen-state check, a flow check, an animation check) and mirror their
structure — don't invent a new pattern.

### 3 — Scaffold the new script

Write `mobile/tests/verify-TEM-<n>.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

test('TEM-<n>: <short description>', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('http://localhost:8099'); // match the port the dev server is running on
  // ... drive the flow: click tabs, fill inputs, wait for state ...
  await expect(page.locator('...')).toHaveText('...');
  await page.screenshot({ path: 'mobile/tests/tem-<n>-result.png' });
});
```

Use `page.locator` + `expect` assertions — never a screenshot-only script with no
assertions.

### 4 — Run it

```bash
cd mobile && npx expo start --web --port 8099   # if not already running, wait for "Web Bundled"
npx playwright test tests/verify-TEM-<n>.spec.ts
```

### 5 — Report

Attach the screenshot as proof. If an assertion fails, read the source screen
file, fix it, and re-run — don't report success without a passing run.

## Notes

- Never use `mcp__playwright__*` MCP tools — a `PreToolUse` hook in this repo
  blocks them. Always the Playwright CLI (`npx playwright`).
- Screenshots/pngs are gitignored (`*.png` in `.gitignore`) except under
  `mobile/assets/**` — don't expect the proof screenshot to be committed.
- Pick a port that doesn't collide with a server already running (check
  `mobile/tests/run-tests.cjs` isn't also bound, and default web preview is 8099).
