# Tempo Mobile

Tempo Mobile is the active Expo React Native app.

## Local Setup

Prerequisites: Node.js and Expo Go.

```bash
npm install
npm run start
```

For phone testing over the local network:

```bash
npm run start:lan
```

If the phone cannot connect over Wi-Fi:

```bash
npm run start:tunnel
```

## Scripts

```bash
npm run start
npm run android
npm run ios
npm run lint
npm run test
```

`npm run lint` runs TypeScript with `--noEmit`.
`npm run test` runs focused regression tests for shared Tempo scoring logic.

## Project Shape

The app is self-contained under `mobile/`.

```text
src/
  app/          Expo app root and screen orchestration
  components/   Shared React Native UI primitives
  shared/       Tempo scoring, progression, recommendation, and types
  storage/      Versioned local persistence
tests/          Shared logic regression tests
assets/         Expo icon and splash assets
```
