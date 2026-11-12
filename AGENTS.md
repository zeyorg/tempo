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

## Design Skills — Auto-Load Rule

Before starting any implementation task, assess whether the request has a design element — any change to UI layout, visual components, new screens, spacing, typography, color, animations, or anything touching `mobile/src/screens/` or `mobile/src/shared/components/`. If a design element is present, **always** load these skills **before writing any code**:

- `impeccable` — visual quality bar and design critique
- `design-taste-frontend` — frontend taste and polish
- `ui-ux-pro-max` — broad UI/UX patterns, styles, palettes, and component guidance
- `mobile-app-ui-design` — mobile UI patterns and component design
- `mobile-ios-design` — iOS-specific HIG conventions

Then, **conditionally** load these based on what the task involves:

- If the task involves motion, transitions, gestures, or animation polish: `animating-react-native-expo`, `micro-interactions`, `entrance-animations`, and `fixing-motion-performance` (for jank/perf).
- If the task involves app structure, navigation, native modules, or cross-platform architecture: `react-native-architecture` (plus `expo:building-native-ui` / `expo:expo-ui` for native UI surfaces).

This applies to Linear issue execution, direct code requests, and any other task with a visual output. The user must not need to manually request design skill loading — Claude detects and loads them automatically.

## Required Workflow

- For any Linear issue, PR, merge, or big product idea, read `docs/agent-workflow.md` before acting.
- Start issue work from clean, updated `main`. If the workspace is dirty, stop and report what is dirty.
- Implement only the stated acceptance criteria. Do not refactor opportunistically or change unrelated files.
- Preserve existing behavior unless the issue explicitly changes it.
- Add or update tests when logic, data flow, persistence, or user-visible behavior changes.
- PRs must follow `.github/pull_request_template.md` and include concrete issue-specific `How To Test` steps.

## Project Agent Skills

- **issue-execute** — End-to-end Linear issue execution (context → branch → implement → lint/test → PR). Use when asked to "work through", "do", "implement", or "execute" a Linear issue. Supports single issues, parent+children, and explicit lists. For parent issues, fetch every child issue and satisfy child acceptance details, not only the parent summary. Codex workflow at `.agents/skills/issue-execute/SKILL.md`; Claude workflow at `.claude/skills/issue-execute/SKILL.md`.
- **tunnel** — Start an Expo tunnel server so the app can be tested on a real device via Expo Go. Produces an `exp://` URL. Full workflow at `.claude/skills/tunnel/SKILL.md`.
- **reddit-feedback-to-notion** — Collect Reddit post comments/replies and sync them to Notion. Canonical skill at `docs/agent-skills/reddit-feedback-to-notion/SKILL.md`; Claude alias at `.claude/skills/reddit-feedback-to-notion/SKILL.md`.
- **merge-sprint** — Work through all open sprint PRs autonomously: reads CodeRabbit comments, auto-fixes nitpicks, flags real concerns to Zey for approval, squash merges in safe dependency order, cleans up worktrees. Use when asked to "merge sprint", "merge all PRs", or "run merge-sprint". Skill at `.claude/skills/merge-sprint/SKILL.md`.

## Linear And GitHub

- Linear team: `Tempo`.
- Use branch names like `codex/TEM-12-short-title` or `claude/TEM-12-short-title`.
- PR titles must include the ticket number: `feat(timer): sub-60s inline warning (TEM-141)`.
- Open PRs as draft by default until the user verifies behavior.
- If an issue touches shared state, storage shape, `AppRoot.tsx`, or shared types, call that out in the PR risk section.

## App Store Connect

- For Tempo App Store Connect work, use the API first: `py -3 docs/agent-tools/asc.py GET /v1/apps/6789775308`. It reads credentials from `~/.vibe-aso/config.json` and its private key path; keep credentials and tokens out of the repository and tool output. On systems with Ruby, the `vibe-aso` skill's `scripts/asc.rb` uses the same config.
- Read the current state before editing, use the API within the user's authorized scope, and GET changed resources to verify writes. Use the App Store Connect interface for operations the API cannot perform. If setup or authentication fails, report the actual missing step rather than assuming access.

## Running It

- Web preview: `npx expo start --web --port 8099` from `mobile/`.
- Native (Expo Go): `npx expo start` from `mobile/`.
- Native (dev client, after EAS build): `npm run start:dev` from `mobile/`.
- Lint: `npm run lint` from `mobile/`.
- Tests: `npm test` from `mobile/`.
- iOS dev build (EAS): `npm run build:dev:ios` from `mobile/`. Requires Apple Developer account.

## Visual / UI Verification

Use Playwright for Expo web UI verification and Maestro for a small set of native end-to-end flows on local Android/iOS emulators or devices. Choose Maestro when native rendering, app lifecycle, accessibility, or OS interactions matter; it complements web and unit tests, and should not replace tests for pure logic. **Never use `mcp__playwright__*` MCP tools** — they are blocked by a PreToolUse hook. Do **not** use Chrome DevTools MCP for routine verification either.

**Tool priority:**
1. **Codex in-app Browser/preview** — use first when in Codex Desktop.
2. **Playwright CLI** — default for Claude (VS Code extension has no built-in preview). `@playwright/test` is installed **globally** (`playwright --version` works from any directory, including worktrees). Write a script under `mobile/tests/` (or inline as a temp file) and run it via `playwright` or `npx playwright`. One Bash call, one result. Do NOT fall back to Chrome DevTools MCP just because Playwright isn't in the local `node_modules` — use the global install.
3. **Chrome DevTools MCP** — only for one-off DOM/console/network *debugging* when something is broken and you need ground truth. Not for screenshots or flow verification.

**Default verification loop (Claude):**
1. `npx expo start --web --port <PORT>` from `mobile/` — pick a unique port per session (8099 is default; use `8099 + ticket % 100` in worktrees). Wait for `Web Bundled`.
2. Write a Playwright script that: sets viewport to **375×812**, navigates to `http://localhost:<PORT>`, drives the flow (click tabs, assert text/state), and saves a screenshot.
3. Run it: `npx playwright script.ts --headed=false` (or `npx playwright test mobile/tests/verify-<feature>.spec.ts`).
4. Attach the screenshot output as proof.

**Script conventions:**
- Save reusable verification scripts to `mobile/tests/verify-<feature>.spec.ts`.
- Temp one-off scripts: write inline to a `.ts` file, run, then delete.
- Always set `{ viewport: { width: 375, height: 812 } }` on launch.
- Use `page.locator` + `expect` assertions — don't just screenshot blindly.

**Native UI flows (Maestro):**
- Use Maestro for high-value user journeys that need the native app, such as launch/onboarding, timer lifecycle and recovery, permission prompts, notifications, or background/foreground transitions. Prefer stable accessibility labels and assert meaningful state changes.
- Prefer local emulators/devices. Do not use paid/cloud runs or upload source without explicit user approval. On Windows, generate native projects and build artifacts in an isolated copy, not the main checkout; keep `.env` and secrets out of test copies.
- Maestro verifies user-visible behavior; it does not prove haptic feel or native-module internals. Use the relevant platform's simulator/device for platform-specific validation.

Use the Expo tunnel (`/tunnel`) for true **hardware/device** checks (haptic feel, Live Activity, physical gestures), not routine web visuals. Maestro can automate native UI flows but cannot assess tactile output.

## Native Modules

The app is TypeScript / React Native. Thin Swift and Kotlin modules live in `mobile/modules/inline/` and are compiled via Expo SDK 57 inline modules — that directory is listed in `app.json`'s `experiments.inlineModules.watchedDirectories`, which is what makes autolinking discover them; a loose file placed directly in `mobile/modules/` (outside `inline/`) is never compiled in.

- **HapticEngine** (`HapticEngine.swift` / `HapticEngine.kt`) — five tuned haptic patterns (start, urge, surfComplete, complete, return) via CoreHaptics on iOS and VibrationEffect on Android. Called through `mobile/src/modules/hapticEngine.ts`. Falls back to `expo-haptics` in Expo Go.
- **LiveActivity** (`LiveActivity.swift`) — ActivityKit bridge that starts, updates, and ends a lock-screen / Dynamic Island timer while a rep is active. Also defines `TempoLiveActivityAttributes` in the same file (kept out of its own file deliberately — the inline-modules autolinker registers every top-level file in the watched directory as a module class, and a standalone plain struct there fails to compile as one). Widget UI in `mobile/modules/TempoWidget/`. Wired into `TimerScreen` on mount/unmount. iOS 16.2+ only; no-op on Android and Expo Go.
- **Expo plugin** — `mobile/plugins/withLiveActivity.js` adds the TempoWidget Xcode extension target during `eas build`. Runs automatically; do not modify the `ios/` directory manually.
- `mobile/src/modules/hapticEngine.ts` and `mobile/src/modules/liveActivity.ts` are the TypeScript bridges — import from these, not directly from the Swift/Kotlin files.
- If `TempoLiveActivityAttributes` ever changes, update both `mobile/modules/inline/LiveActivity.swift` AND `mobile/modules/TempoWidget/TempoLiveActivityAttributes.swift` — they must stay identical.

## iOS / Native UI

- **Native first**: always check React Native and Expo docs for an existing native prop before building a custom implementation. If a native component already supports the behavior, use the prop — do not re-implement it in JS/Reanimated.
- Custom Reanimated re-implementations of native UI behaviors (scrollbars, haptics, keyboard handling, safe areas, scroll indicators) almost always break on one platform or one threading model. The scrollbar situation is the canonical example: `showsVerticalScrollIndicator={true}` + `indicatorStyle` already exists and works perfectly; building a custom one wasted significant time.
- Use `useSafeAreaInsets()` from `react-native-safe-area-context` for any absolute-positioned element near the top or bottom of the screen (stop buttons, modals, overlays). `SafeAreaView` only protects its flex children, not absolutely positioned ones.
- For modal/overlay content that scrolls, add `paddingTop: insets.top` to the ScrollView's `contentContainerStyle` so it clears the Dynamic Island.
- Reanimated `useAnimatedStyle` only reliably re-runs on the UI thread when it reads `SharedValue`s. Plain JS closure values captured inside the worklet are serialized once and go stale on native. If a worklet needs layout dimensions or other changing values, store them in `useSharedValue` and update via `useEffect`.
- Reference docs:
  - React Native: https://reactnative.dev/docs
  - Expo: https://docs.expo.dev
  - Apple HIG: https://developer.apple.com/design/human-interface-guidelines

## Conventions

- Sub-60s reps do not count. Use `getTodaySummary` for "Today: N reps" surfaces instead of recounting raw sessions.
- Design tokens live in `mobile/tailwind.config.js`: `paper`, `paper-lift`, `ink`, `ink-mute`, `ink-faint`, `rule`, `ember`, `sage`, `clay`, `rust`.
- Any clock, countdown, or ticking stat should use `fontVariant: ['tabular-nums']`.
- `Alert.prompt` is iOS-only. For text input on web, use a `window.prompt` fallback.
- Dynamic optional modules such as `expo-notifications` and `expo-audio` are loaded via dynamic `import()` so the web bundle stays healthy.
