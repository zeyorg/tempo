# Tempo

Tempo is a calm focus-training app for people who can plan hard work but struggle to stay with it once discomfort appears.

The original root web app has been removed. The active app is the Expo Go React Native app in `mobile/`.

## Local Setup

Prerequisites: Node.js.

```bash
cd mobile
npm install
npm run start
```

## Phone Testing

```bash
cd mobile
npm run start:lan
```

If the phone cannot connect over Wi-Fi, use:

```bash
npm run start:tunnel
```

## Scripts

```bash
cd mobile
npm run start
npm run lint
npm run test
```

`npm run lint` runs TypeScript with `--noEmit`.
`npm run test` runs shared logic regression tests.
