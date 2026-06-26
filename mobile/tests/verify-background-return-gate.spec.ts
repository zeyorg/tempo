import { test, expect } from '@playwright/test';

const port = Number(process.env.TEMPO_PLAYWRIGHT_PORT || 8199);
const appUrl = `http://localhost:${port}`;

const seed = {
  version: 1,
  state: {
    sessions: [],
    shutdownNotes: [],
    onboardingComplete: true,
    preferences: {
      pushPermissionAsked: true,
      notificationsAsked: true,
      notificationsEnabled: false,
      hasFirstRealReturn: true,
      onboardingPaywallChoice: 'free',
    },
  },
};

test('background return gate exposes return choices', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(value => {
    localStorage.setItem('tempo_user_state', JSON.stringify(value));
  }, seed);
  await page.goto(appUrl, { waitUntil: 'domcontentloaded' });

  const start = page.getByRole('button', { name: /^Start Rep$/ }).first();
  await expect(start).toBeVisible({ timeout: 30_000 });
  await start.click();

  const ritualStart = page.getByRole('button', { name: /^Start Rep$/ }).last();
  if (await page.getByText('Pre-rep ritual').isVisible().catch(() => false)) {
    await ritualStart.click();
  }

  await expect(page.getByText(/I want to escape/i)).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('tempo:simulate-background-check', { detail: { durationSeconds: 252 } }));
  });
  await expect(page.getByText('Caught the drift.')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: /Continue rep/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Surf the urge/i })).toBeVisible();
});
