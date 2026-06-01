# Agent Instructions

These instructions apply to this repository. Keep `AGENTS.md` and `CLAUDE.md` identical; any edit to one must be reflected exactly in the other.

## Product Direction

- Tempo is a focus-training app. Work blocks are `rep`s, interruptions are `urge`s, and the product counts the `return`, not just clock time.
- Preserve the core vocabulary across UI and code: `rep`, `urge`, `escape route`, `return`, `reset`, `Focus Tank`, `streak`.
- The active product direction is captured in Notion: `Tempo - Product & Repair Audit (Score Loop, Repair Changes, Direction)`.
- Current priority: visible return loop, Clean / Returned / Escaped, return-first celebration, urge surf, analytics clarity, dashboard hierarchy, onboarding, and Quick Rep.
- Friction / "Protect this rep" is on hold. Do not port that work unless a Linear issue explicitly reopens it.

## App Scope

- Treat `mobile/` as the active Expo Go app surface.
- Keep app work inside `mobile/src`; do not recreate or modify a root web app unless explicitly asked.
- Keep `mobile/src/app/AppRoot.tsx` as the coordinator for state loading, saving, screen selection, and handler wiring.
- Keep screens under `mobile/src/screens`, shared constants in `mobile/src/shared/constants`, and reusable helper logic in `mobile/src/shared/lib`.

## Required Workflow

- For any Linear issue, PR, merge, or big product idea, read `docs/agent-workflow.md` before acting.
- Start issue work from clean, updated `main`. If the workspace is dirty, stop and report what is dirty.
- Implement only the stated acceptance criteria. Do not refactor opportunistically or change unrelated files.
- Preserve existing behavior unless the issue explicitly changes it.
- Add or update tests when logic, data flow, persistence, or user-visible behavior changes.
- PRs must follow `.github/pull_request_template.md` and include concrete issue-specific `How To Test` steps.

## Project Agent Skills

- For collecting Reddit post comments/replies and syncing them to Notion, use `docs/agent-skills/reddit-feedback-to-notion/SKILL.md`.
- Claude can use the same workflow through `.claude/skills/reddit-feedback-to-notion/SKILL.md`, which points back to the shared project skill.

## Linear And GitHub

- Linear team: `Tempo`.
- Use branch names like `codex/TEM-12-short-title` or `claude/TEM-12-short-title`.
- Keep one Linear issue to one focused PR whenever possible.
- Open PRs as draft by default until the user verifies behavior.
- If an issue touches shared state, storage shape, `AppRoot.tsx`, or shared types, call that out in the PR risk section.

## Running It

- Web preview: `npx expo start --web --port 8099` from `mobile/`.
- Native: `npx expo start` from `mobile/`.
- Lint: `npm run lint` from `mobile/`.
- Tests: `npm test` from `mobile/`.

## Conventions

- Sub-60s reps do not count. Use `getTodaySummary` for "Today: N reps" surfaces instead of recounting raw sessions.
- Design tokens live in `mobile/tailwind.config.js`: `paper`, `paper-lift`, `ink`, `ink-mute`, `ink-faint`, `rule`, `ember`, `sage`, `clay`, `rust`.
- Any clock, countdown, or ticking stat should use `fontVariant: ['tabular-nums']`.
- `Alert.prompt` is iOS-only. For text input on web, use a `window.prompt` fallback.
- Dynamic optional modules such as `expo-notifications` and `expo-av` are loaded via dynamic `import()` so the web bundle stays healthy.
