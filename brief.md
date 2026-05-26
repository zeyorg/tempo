# Tempo — Product Brief

## What It Is

Tempo is a mobile focus-training app built with React Native (Expo Go). The core metaphor is the gym: instead of tracking hours studied, users do **reps** — structured focus blocks that build attention the same way lifting builds muscle. Interruptions are **urges**, not failures. The goal is to train the ability to return to focus, not to achieve perfect silence.

## Core Vocabulary

| Term | Meaning |
|---|---|
| **Rep** | A single timed focus block (≥ 60 seconds to count) |
| **Urge** | A moment of distraction logged during a rep |
| **Escape route** | The specific distraction category (phone, Reddit, fatigue, etc.) |
| **Focus Tank** | Daily capacity — depletes with deep work, recovers with rest |
| **Streak** | Consecutive days with at least one valid rep |
| **Reset** | A guided recovery session when the user is burnt out |

---

## Features

### Session Flow
- **Plan Rep** — user sets session type (Active Recall, Problem Solving, Reading, Writing, Mock Exam, etc.), mode (Intense / Moderate / Light / Recovery), depth (Deep / Shallow), target duration, and a single goal sentence.
- **Pre-session ritual** — optional checklist: DND on, distracting apps closed, desk cleared, three breaths. Completing it gives an XP bonus.
- **Timer** — countdown with urge logging built in. Each urge is tagged with an escape route and a note. Users can pause (valid break vs. urge), end early, or complete the rep.
- **Rate Rep (Save Rep)** — post-session reflection: effort, focus, difficulty, energy-after, distraction level, reflection tags, and a free-text note.

### Dashboard
- Live **Focus Tank** stamina ring showing daily capacity remaining.
- Smart **session recommendation** — Tempo suggests the next rep type and duration based on recent load, time of day, and stamina level.
- Today's rep count, total focus minutes, and urge count.
- **Tomorrow's Task** card — surfaces the first task queued during the previous day's shutdown.
- **Emergency urge button** (LifeBuoy icon) — global overlay for logging an urge that happens outside a rep.
- **Streak** and **level** display.

### Progression System
- XP per rep, scaled by duration × mode multiplier × efficiency multiplier × depth.
- Harder sessions and ritual completion yield bonus XP.
- Levels unlock as XP accumulates (level shown on dashboard and analytics).
- **Skill stages** — a separate progression path unlocked after 20 reps, tracking specialization across session types.
- **Achievements** — milestone badges (streaks, deep-work blocks, urge recovery events, etc.).
- **Challenges** — optional multi-day training challenges with progress tracking.

### Analytics (Stats Tab)
- Weekly snapshot: total reps, focus minutes, urges, avg. session length.
- **Rep heatmap** — calendar grid showing intensity by day.
- **Urge insights** — which escape routes appear most, what time of day urges peak, and patterns across sessions.
- Weekly load trend (volume over the past few weeks).
- Coach signal — a single actionable line derived from recent patterns.
- Stamina tracking — projected recovery curve.

### Log (Reps Tab)
- Full session history with duration, type, mode, rating, and urge count per rep.
- Only reps ≥ 60 seconds appear in the focus count.

### Recovery & Shutdown
- **Recovery screen** — guided reset flow for low-energy days; logs a Recovery-mode session.
- **Shutdown (Close Day)** — end-of-day ritual: captures open loops, queues tomorrow's first task, and closes the training day.

### Settings & Preferences
- Sound on/off, notification scheduling (scheduled reps with day-of-week and time).
- Custom session durations.
- Default escape route preference.

---

## Architecture Notes

- All state lives in a single `UserState` object in `AppRoot.tsx`, persisted to AsyncStorage (native) or localStorage (web).
- No backend — fully local, no accounts.
- Web preview available via Expo web; notifications and sound are native-only.
