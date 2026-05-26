# Agent Instructions

- Keep `AGENTS.md` and `CLAUDE.md` identical; any edit to one must be reflected exactly in the other.
- Treat `mobile/` as the active Expo Go app surface.
- Do not recreate or modify a root web app unless the user explicitly asks for a new web app.
- Keep app work inside `mobile/src`.
- Keep `mobile/src/app/AppRoot.tsx` as the coordinator for state loading, saving, screen selection, and handler wiring.
- Keep screens split under `mobile/src/screens` instead of rebuilding a large monolithic screen file.
- Keep shared constants in `mobile/src/shared/constants` and reusable helper logic in `mobile/src/shared/lib`.
- After structural or behavior changes, run `npm run lint` and `npm test` from `mobile/` when feasible.

## App context

**What it is.** Tempo is a focus-training app. The metaphor is gym reps: each work block is a "rep", interruptions are "urges", and the user has a "Focus Tank" that depletes through the day. Preserve this vocabulary across UI and code — `rep`, `urge`, `escape route`, `tank`, `streak`, `reset`. Renaming any of these breaks the product voice.

**Screens.** Onboarding → Dashboard → PlanSession → Timer → RateSession (Save Rep) → back to Dashboard. Side flows: Recovery (Reset), Shutdown (Close Day), Settings, Analytics (Stats tab), Log (Reps tab). The emergency urge sheet is a global overlay launched from the dashboard LifeBuoy icon.

**State + storage.** All user state lives in a single `UserState` object held in `AppRoot` and persisted via `mobile/src/storage/index.ts` — AsyncStorage on native, `localStorage` on web. No backend.

## Running it

- Web preview: `npx expo start --web --port 8099` from `mobile/`. Useful for visual review via the Chrome MCP.
- Native: `npx expo start` from `mobile/`. Notifications and sounds only fire on iOS/Android; the web preview is layout-only.

## Conventions that aren't obvious from a glance

- **Sub-60s reps don't count.** `getTodaySummary` and the Log screen both filter `durationSeconds < 60` out of the focus count. If you add a "Today: N reps" surface, use `getTodaySummary` — don't recount from raw sessions.
- **Design tokens.** Tailwind palette is in `mobile/tailwind.config.js`: `paper` / `paper-lift` backgrounds, `ink` / `ink-mute` / `ink-faint` text (`ink-faint` is the lowest contrast that still passes AA), `rule` borders, and accent colors `ember` (primary CTA), `sage` (success / reset), `clay` (urge / warning), `rust` (danger). Stick to these — don't introduce raw hexes.
- **Tabular numerals.** Any clock, countdown, or stat that ticks should set `fontVariant: ['tabular-nums']` so digits don't wobble.
- **Web input prompts.** `Alert.prompt` is iOS-only. For text input on web, fall back to `window.prompt`. See the Custom duration entry in `PlanSessionScreen.tsx` for the pattern.
- **Dynamic optional modules.** `expo-notifications` and `expo-av` are loaded via dynamic `import()` so the web bundle stays happy. Follow the same pattern if you add another native-only module.
- **Dev tools.** Long-pressing the "Tempo" title on the dashboard reveals seed/clear test-data controls (only in `__DEV__`).
