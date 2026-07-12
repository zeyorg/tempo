import { expect, test } from '@playwright/test';

const BASE_URL = process.env.TEMPO_BASE_URL ?? 'http://localhost:8162';

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('rep editor uses hours and minutes and can change the outcome', async ({ page }) => {
  const startTime = Date.now() - 60 * 60 * 1000;
  await page.addInitScript(({ startTime }) => {
    window.localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 1,
      state: {
        onboardingComplete: true,
        preferences: { onboardingPaywallChoice: 'annual' },
        sessions: [{
          id: 'long-rep', type: 'Focus', mode: 'Light', depth: 'Deep', goal: 'Long reading session',
          startTime, endTime: startTime + 629 * 60 * 1000, durationSeconds: 629 * 60,
          targetDurationMinutes: 15, outcome: 'failed', pauses: [],
        }],
      },
    }));
  }, { startTime });

  await page.goto(BASE_URL);
  await page.getByRole('tab', { name: 'Reps' }).click();
  await page.getByText('Long reading session').click();
  await expect(page.getByText('10h 29m')).toBeVisible();

  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByLabel('Actual time hours')).toHaveValue('10');
  await expect(page.getByLabel('Actual time minutes')).toHaveValue('29');
  await expect(page.getByLabel('Target time minutes')).toHaveValue('15');
  await page.screenshot({ path: 'test-results/rep-editor-editing-phone.png', fullPage: true });

  await page.getByLabel('Actual time hours').fill('1');
  await page.getByLabel('Actual time minutes').fill('30');
  await page.getByLabel('Target time hours').fill('0');
  await page.getByLabel('Target time minutes').fill('0');
  await page.getByRole('button', { name: 'Clean' }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();

  await expect(page.getByText('1h 30m')).toBeVisible();
  await expect(page.getByText('No target')).toBeVisible();
  await expect(page.getByText('Completed rep')).toBeVisible();
  await page.screenshot({ path: 'test-results/rep-editor-phone.png', fullPage: true });
});
