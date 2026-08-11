import { expect, test } from '@playwright/test';

const PORT = 8112;
const BASE_URL = `http://127.0.0.1:${PORT}`;

test.use({ viewport: { width: 375, height: 812 } });

test('internal beta paywall promises free access without a fake trial', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 1,
      ownerId: null,
      state: {
        sessions: [],
        shutdownNotes: [],
        onboardingComplete: true,
        preferences: { onboardingPaywallChoice: 'free' },
      },
    }));
  });

  await page.goto(BASE_URL);
  await page.getByRole('button', { name: 'You' }).click();
  await page.getByRole('button', { name: 'Upgrade to Premium' }).focus();
  await page.keyboard.press('Enter');

  await expect(page.getByText('Free for beta testers')).toBeVisible();
  const unlock = page.getByRole('button', { name: 'Unlock free for beta' });
  await expect(unlock).toBeVisible();
  await unlock.scrollIntoViewIfNeeded();
  await expect(unlock).toBeInViewport();
  await expect(page.getByText('Free during beta · no charge')).toBeVisible();
  await expect(page.getByText(/7-day free trial/i)).toHaveCount(0);
  await page.screenshot({ path: 'test-results/unified-beta-paywall.png', fullPage: true });
});
