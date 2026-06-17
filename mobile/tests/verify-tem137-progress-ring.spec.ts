import { expect, test } from '@playwright/test';

const APP_URL = 'http://localhost:8136';
const STORAGE = {
  version: 1,
  state: {
    sessions: [],
    shutdownNotes: [],
    onboardingComplete: true,
    preferences: {
      pushPermissionAsked: true,
      notificationsAsked: true,
      notificationsEnabled: false,
    },
  },
};

async function prime(page: import('@playwright/test').Page) {
  await page.addInitScript(storage => {
    window.localStorage.setItem('tempo_user_state', JSON.stringify(storage));
  }, STORAGE);
}

async function completeRitual(page: import('@playwright/test').Page) {
  await expect(page.getByText('Pre-rep ritual')).toBeVisible({ timeout: 10000 });
  for (const label of ['Do Not Disturb on', 'Close distracting apps', 'Desk cleared', 'Take 3 deep breaths']) {
    await page.getByRole('button', { name: new RegExp(label, 'i') }).click();
  }
  await page.getByRole('button', { name: /^Start Rep$/ }).last().click();
}

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('TEM-137 progress ring replaces main timer orb and preserves urge surf', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true });

  const focusPage = await context.newPage();
  await prime(focusPage);
  await focusPage.goto(APP_URL);
  await expect(focusPage.getByRole('button', { name: 'Start Rep' })).toBeVisible({ timeout: 20000 });
  await focusPage.getByRole('button', { name: 'Start Rep' }).click();
  await completeRitual(focusPage);
  await expect(focusPage.getByTestId('timer-progress-ring').locator('circle[stroke="#a33028"]').first()).toBeVisible({ timeout: 10000 });

  const focusRing = focusPage.getByTestId('timer-progress-ring').locator('circle[stroke="#a33028"]').first();
  await expect(focusRing).toBeVisible();
  expect(await focusPage.getByTestId('timer-progress-ring').locator('circle').count()).toBeGreaterThan(1);
  await focusPage.waitForTimeout(1500);
  await focusPage.screenshot({ path: 'tem137-focus-ring.png', fullPage: false });

  await focusPage.getByRole('button', { name: /I want to escape/i }).click();
  await expect(focusPage.getByText('Urge surf')).toBeVisible({ timeout: 10000 });
  await expect(focusPage.getByTestId('timer-progress-ring')).toHaveCount(0);
  await focusPage.waitForTimeout(800);
  await focusPage.screenshot({ path: 'tem137-urge-unchanged.png', fullPage: false });

  const recoveryPage = await context.newPage();
  await prime(recoveryPage);
  await recoveryPage.goto(APP_URL);
  await expect(recoveryPage.getByRole('button', { name: /Start Reset|Start reset/i })).toBeVisible({ timeout: 10000 });
  await recoveryPage.getByRole('button', { name: /Start Reset|Start reset/i }).click();
  await expect(recoveryPage.getByText('Recovery reset')).toBeVisible({ timeout: 10000 });
  await recoveryPage.getByRole('button', { name: /Start Reset|Start reset/i }).last().click();
  await expect(recoveryPage.getByText('Reset ritual')).toBeVisible({ timeout: 10000 });
  await recoveryPage.getByRole('button', { name: /Take one settling breath/i }).click();
  await recoveryPage.getByRole('button', { name: /Start Reset|Start reset/i }).last().click();
  await expect(recoveryPage.getByText(/Reset time|Reset in|Reset complete/)).toBeVisible({ timeout: 10000 });
  await expect(recoveryPage.getByTestId('timer-progress-ring').locator('circle[stroke="#5c8567"]').first()).toBeVisible();
  await recoveryPage.waitForTimeout(800);
  await recoveryPage.screenshot({ path: 'tem137-recovery-ring.png', fullPage: false });

  await context.close();
});
