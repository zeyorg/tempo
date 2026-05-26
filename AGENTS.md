# Agent Instructions

- Keep `AGENTS.md` and `CLAUDE.md` identical; any edit to one must be reflected exactly in the other.
- Treat `mobile/` as the active Expo Go app surface.
- Do not recreate or modify a root web app unless the user explicitly asks for a new web app.
- Keep app work inside `mobile/src`.
- Keep `mobile/src/app/AppRoot.tsx` as the coordinator for state loading, saving, screen selection, and handler wiring.
- Keep screens split under `mobile/src/screens` instead of rebuilding a large monolithic screen file.
- Keep shared constants in `mobile/src/shared/constants` and reusable helper logic in `mobile/src/shared/lib`.
- After structural or behavior changes, run `npm run lint` and `npm test` from `mobile/` when feasible.
