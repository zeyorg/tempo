# Tempo — Product Brief

## What It Is

Tempo is a mobile focus-training app built with React Native (Expo). The core metaphor is the gym: instead of tracking hours studied, users do **reps** — structured focus blocks that build attention the same way lifting builds muscle. Interruptions are **urges**, not failures. The product counts the **return**, not just clock time. The goal is to train the ability to come back to focus, not to achieve perfect silence.

## Core Vocabulary

| Term | Meaning |
|---|---|
| **Rep** | A single timed focus block (≥ 60 seconds to count) |
| **Urge** | A moment of distraction logged during a rep |
| **Escape route** | The specific distraction category (phone, socials, fatigue, etc.) |
| **Return** | Successfully coming back to focus after logging an urge — the core win |
| **Urge surf** | The in-timer pause flow when an urge is logged: wait it out, then return |
| **Outcome** | How a rep ended: **Clean** (no urges), **Returned** (urge → came back), **Escaped** (quit) |
| **Focus Tank** | Daily stamina — depletes with reps, recovers with rest |
| **Streak** | Consecutive days with at least one valid rep |
| **Reset** | A guided recovery session for low-energy or burnt-out days |

---

## Navigation

Four-tab bottom nav:

| Tab | Screen | Purpose |
|---|---|---|
| **Home** | Dashboard | Start a rep, see today's stats and stamina, active challenge |
| **Reps** | Log | Full session history with outcome filter and day-drill from chart |
| **Reset** | Recovery | Guided recovery flow and ritual checklist |
| **You** | Analytics | Stamina chart, Clean/Returned/Escaped breakdown, personal records, lifetime totals, gear → Settings |

---

## Features

### Session Flow

1. **Plan Rep** — user picks session mode (Focus / Recovery) and target duration.
2. **Ritual** — optional pre-rep checklist (DND on, apps closed, desk clear, three breaths). Earns a bonus on completion.
3. **Timer** — progress ring countdown with urge logging built in. Each urge is tagged with an escape route. The urge surf flow holds the timer while the user waits it out, then celebrates the return. Sub-60s reps show a warning and don't count toward the daily total.
4. **Background grace** — 30-minute grace window if the app is backgrounded mid-rep; the timer resumes on return. Beyond 30 min the rep auto-ends as Escaped.
5. **Rate Rep** — post-rep reflection: effort, focus, distraction level, energy-after, and a free-text note.

### Dashboard (Home)

- Live **Focus Tank** stamina ring showing daily capacity remaining.
- Today's rep count, total focus minutes, and urge count.
- Active **challenge** card with progress (current challenge: Deep Cut).
- One-tap **Start Rep** to enter the plan flow.
- Emergency urge button for logging an urge that happens outside a rep.
- Streak display.

### Reps Log

- Full session history: duration, mode, outcome (Clean / Returned / Escaped), urge count.
- **Training load bar** — 7-day intensity chart; tapping a bar drills the log to that day.
- Outcome filter.
- Only reps ≥ 60 seconds appear in the focus count.

### You (Analytics)

- **Stamina chart** — daily Focus Tank usage over recent weeks.
- **Return loop breakdown** — Clean / Returned / Escaped split with percentages.
- **Personal records** — longest streak, longest rep, most reps in a day, etc.
- **Lifetime totals** — career rep count, total focus minutes, total returns, best streak.
- Gear icon (top-right) opens **Settings**.

### Settings

- Accessed via gear icon on the You screen.
- Sound on/off, notification scheduling, default escape route preference.

### Onboarding

- Concept loop with animated story motion introducing the rep/urge/return model.
- **Paywall** — three-tier plan structure; trial confirmation funnel with countdown.
- Push permission primer.

### Reset (Recovery)

- Guided recovery ritual for low-energy days.
- Logs a Recovery-mode session.
- Ritual checklist (stretch, hydrate, slow breath, etc.).

---

## Architecture

- All state lives in a single `UserState` object managed in `mobile/src/app/AppRoot.tsx`, persisted to AsyncStorage (native) or localStorage (web).
- No backend. Fully local, no accounts.
- Session types: `Focus` | `Recovery`.
- Rep outcomes: `completed` (Clean) | `returned` (Returned) | `failed` (Escaped).
- Native modules: **HapticEngine** (five tuned patterns), **LiveActivity** (lock-screen timer widget, iOS 16.2+).
- Web preview via Expo web; haptics, Live Activity, and notifications are native-only.
- Tech stack: React Native, Expo SDK 56, TypeScript, NativeWind (Tailwind tokens), Reanimated 3.
