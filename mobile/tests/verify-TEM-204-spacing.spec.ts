import { expect, test } from '@playwright/test';

const baseURL = process.env.TEMPO_PREVIEW_URL ?? 'http://localhost:8194';
const seed = {
  version: 1,
  state: {
    sessions: [],
    repCategories: [{ id: 'cat-work', name: 'Work', color: '#a33028' }],
    shutdownNotes: [],
    onboardingComplete: true,
    preferences: {
      onboardingPaywallChoice: 'free',
      hasFirstRealReturn: true,
      pushPermissionAsked: true,
      notificationsAsked: true,
      notificationsEnabled: false,
    },
  },
};

test.use({ viewport: { width: 375, height: 812 } });

test('TEM-204 spacing audit surfaces render on mobile viewport', async ({ page }) => {
  await page.addInitScript(storage => {
    localStorage.setItem('tempo_user_state', JSON.stringify(storage));
  }, seed);

  await page.goto(baseURL);
  await expect(page.getByRole('tab', { name: /home/i })).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('button', { name: /start your first rep|start rep/i }).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/TEM-204-dashboard.png', fullPage: false });

  await page.getByRole('button', { name: /plan session/i }).click();
  await expect(page.getByText('Plan rep')).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(800);
  for (const label of ['Shallow', 'Light', 'Moderate', 'Deep']) {
    await page.getByRole('button', { name: new RegExp(`^${label}\\b`, 'i') }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: `test-results/TEM-204-plan-${label.toLowerCase()}.png`, fullPage: false });
  }

  await page.getByRole('textbox').first().fill('Spacing verification rep');
  await page.getByRole('button', { name: /^Start Rep$/ }).last().click();
  await expect(page.getByText('Set the stage.')).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/TEM-204-timer-ritual.png', fullPage: false });
  for (const label of ['Do Not Disturb on', 'Close distracting apps', 'Desk cleared', 'Take 3 deep breaths']) {
    await page.getByRole('button', { name: new RegExp(label, 'i') }).click();
  }
  await page.getByRole('button', { name: /^Start Rep$/ }).last().click();
  await expect(page.getByText('Spacing verification rep')).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/TEM-204-timer-running.png', fullPage: false });

  const body = page.locator('body');
  await expect(body).toContainText(/Tempo|rep|Duration|Return|Focus|Spacing/i);
});
