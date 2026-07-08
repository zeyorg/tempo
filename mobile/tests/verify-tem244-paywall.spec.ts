import { test, expect } from '@playwright/test';

const BASE_URL = 'http://localhost:8143';

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('TEM-244 paywall copy renders', async ({ page }) => {
  await page.goto(BASE_URL);
  await page.evaluate(() => {
    window.localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 1,
      state: {
        onboardingComplete: true,
        preferences: { onboardingPaywallChoice: 'free', trainingFrequency: 3, defaultEscapeRoutes: ['Phone'] },
        sessions: [],
      },
    }));
  });
  await page.reload();
  await page.getByRole('tab', { name: 'You' }).click({ force: true });

  const gate = page.getByRole('button', { name: 'Locked Premium analytics preview. Start training with data.' }).first();
  await expect(gate).toBeVisible();
  await expect(page.getByText('Return trend').first()).toBeVisible();
  await expect(page.getByText('Urge timing').first()).toBeVisible();
  await expect(page.getByText('Records').first()).toBeVisible();
  await expect(page.getByText('History').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/TEM-244-analytics-gate.png', fullPage: false });

  await gate.click({ force: true });
  await expect(page.getByText('See what breaks focus — and what brings you back.')).toBeVisible();
  await expect(page.getByText('What Premium unlocks')).toBeVisible();
  await expect(page.getByText('Trends', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('Urge Patterns', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start training with data', exact: true })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
  await page.screenshot({ path: 'test-results/TEM-244-paywall-gate.png', fullPage: false });
});
