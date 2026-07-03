import { test, expect, chromium } from '@playwright/test';

const FREE_SEED = JSON.stringify({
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
});

test('verify suggested badge styling', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await context.newPage();

    await context.addInitScript((state) => {
      localStorage.setItem('tempo_user_state', state);
    }, FREE_SEED);

    await page.goto('http://localhost:8099');
    await expect(page.getByRole('tab', { name: /home/i })).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: /plan session/i }).click();
    await expect(page.getByText('Plan rep')).toBeVisible({ timeout: 8000 });
    await page.waitForTimeout(600);

    await page.screenshot({ path: 'tests/tmp-suggested-badge.png' });
  } finally {
    await browser.close();
  }
});
