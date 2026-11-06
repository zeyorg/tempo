import { defineConfig } from '@playwright/test';

const port = Number(process.env.PLAYWRIGHT_PORT ?? 8109);
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error('PLAYWRIGHT_PORT must be an integer between 1024 and 65535.');
}
const webUrl = `http://127.0.0.1:${port}`;
const webServerEnv = { ...process.env };
const betaUnlock = webServerEnv.PLAYWRIGHT_BETA_PREMIUM_UNLOCK ?? 'true';
if (betaUnlock !== 'true' && betaUnlock !== 'false') {
  throw new Error('PLAYWRIGHT_BETA_PREMIUM_UNLOCK must be true or false.');
}
for (const name of Object.keys(webServerEnv)) {
  if (name.startsWith('EXPO_PUBLIC_')) webServerEnv[name] = '';
}
webServerEnv.EXPO_NO_DOTENV = '1';
webServerEnv.EXPO_PUBLIC_BETA_PREMIUM_UNLOCK = betaUnlock;

export default defineConfig({
  testDir: '.',
  testMatch: '**/verify-*.spec.ts',
  reporter: 'list',
  use: {
    baseURL: webUrl,
    viewport: { width: 375, height: 812 },
  },
  webServer: {
    cwd: '..',
    command: `npx expo start --web --port ${port} --localhost`,
    env: webServerEnv,
    url: webUrl,
    timeout: 120_000,
    reuseExistingServer: false,
  },
});
