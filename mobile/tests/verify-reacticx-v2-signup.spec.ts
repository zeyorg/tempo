import { test, expect, Page } from '@playwright/test';

const seededState = {
  version: 1,
  state: {
    sessions: [],
    shutdownNotes: [],
    onboardingComplete: true,
    preferences: { durationMinutes: 25, repDurationMinutes: 25, trainingFrequency: 4 },
  },
};

const PORT = process.env.PORT ?? '8099';

async function bootToProfile(page: Page) {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(state => {
    window.localStorage.setItem('tempo_user_state', JSON.stringify(state));
  }, seededState);
  await page.goto(`http://localhost:${PORT}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  const youTab = page.getByRole('tab', { name: /you/i });
  await youTab.waitFor({ state: 'visible', timeout: 60000 });
  await youTab.click();
}

test('Profile shows account actions for signed-out users', async ({ page }, testInfo) => {
  await bootToProfile(page);
  await expect(page.getByRole('button', { name: /^create account$/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /^sign in$/i })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('profile-anon.png'), fullPage: true });
});

test('Create Account is OAuth-only', async ({ page }, testInfo) => {
  await bootToProfile(page);
  await page.getByRole('button', { name: /^create account$/i }).click();

  await expect(page.getByText('Use Google to save your reps')).toBeVisible();
  await expect(page.getByLabel('Continue using Google')).toBeVisible();
  await expect(page.getByPlaceholder('sample@gmail.com')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('signup.png'), fullPage: true });
});

test('Sign In is OAuth-only', async ({ page }, testInfo) => {
  await bootToProfile(page);
  await page.getByRole('button', { name: /^sign in$/i }).click();

  await expect(page.getByText('Sign in with Google')).toBeVisible();
  await expect(page.getByLabel('Continue using Google')).toBeVisible();
  await expect(page.getByPlaceholder('sample@gmail.com')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('signin.png'), fullPage: true });
});
