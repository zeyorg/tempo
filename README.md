# Tempo

Tempo is a calm focus-training app for people who can plan hard work but struggle to stay with it once discomfort shows up. It borrows the gym metaphor: each work block is a **rep**, and the app rewards small honest reps over heroic blocks.

The active app is the Expo / React Native app in `mobile/`. It's local-first — no account, no cloud.

## The idea

You don't fail a focus session by getting distracted. You fail by leaving and not coming back. Tempo counts the **return**, not just the clock.

- **Rep** — one focused work block.
- **Urge** — the pull to break focus. First-class, not a failure. Each urge has its own button and analytics.
- **Escape route** — what you'd run to (phone, tab, snack). Naming it makes it easier to skip.
- **Return** — coming back after an urge. This is the thing Tempo actually scores.
- A finished rep lands as **Clean**, **Returned**, or **Escaped** — return-first, so coming back still counts as a win.
- **Focus Tank** — your focus budget for the day; it depletes as you work.
- **Streak** — honest reps over time.

Reps under 60 seconds are still logged transparently but don't count toward the tally.

## Core loop

1. **Plan the rep** — set the intent before the clock starts.
2. **Run the rep** — timer with urge surfing when the pull hits.
3. **Log it** — one tap saves a rep; detail is opt-in. Then rate and return.

There's also a **Quick Rep** path to start in one tap, an analytics surface for urges and returns, and onboarding for first run.

## Local setup

Prerequisites: Node.js.

```bash
cd mobile
npm install
npm run start
```

## Phone testing

```bash
cd mobile
npm run start:lan      # same Wi-Fi
npm run start:tunnel   # if Wi-Fi won't connect
```

Open the project in Expo Go on your phone.

## Scripts

```bash
cd mobile
npm run start
npm run lint    # TypeScript with --noEmit
npm run test    # shared scoring/progression regression tests
```

## Project shape

```text
mobile/
  src/
    app/          Expo app root and screen orchestration
    screens/      Plan, Timer, Rate, Log, Analytics, Onboarding, …
    components/   Shared React Native UI primitives
    shared/       Tempo scoring, progression, recommendation, types
    storage/      Versioned local persistence
  tests/          Shared logic regression tests
  assets/         Expo icon and splash
```

Built with Expo SDK 54 and React Native 0.81.
