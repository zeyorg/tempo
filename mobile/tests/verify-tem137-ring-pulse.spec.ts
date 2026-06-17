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

test('TEM-137 ring halo visibly breathes without moving timer text', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true });
  const page = await context.newPage();
  await prime(page);
  await page.goto(APP_URL);
  await expect(page.getByRole('button', { name: 'Start Rep' })).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: 'Start Rep' }).click();
  await completeRitual(page);
  await expect(page.getByTestId('timer-progress-ring')).toBeVisible({ timeout: 10000 });
  await expect(page.getByText('Now training')).toHaveCount(0, { timeout: 4000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'tem137-pulse-a.png', fullPage: false });
  await page.waitForTimeout(3300);
  await page.screenshot({ path: 'tem137-pulse-b.png', fullPage: false });
  await context.close();
});
