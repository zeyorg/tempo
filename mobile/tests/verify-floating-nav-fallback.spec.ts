import { test, expect, chromium } from '@playwright/test';

const SEED_STATE = JSON.stringify({
  sessions: [],
  shutdownNotes: [],
  onboardingComplete: true,
  preferences: { pushPermissionAsked: true, notificationsAsked: true, notificationsEnabled: false },
});

test('web keeps the React Native bottom-nav fallback and all four tabs navigate', async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await context.newPage();
  await context.addInitScript(state => localStorage.setItem('tempo_user_state', state), SEED_STATE);

  await page.goto(process.env.EXPO_WEB_URL ?? 'http://localhost:8197');
  for (const label of ['Home', 'Reps', 'Reset', 'You']) {
    const tab = page.getByRole('tab', { name: label });
    await expect(tab).toBeVisible({ timeout: 12000 });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
  }

  await page.screenshot({ path: 'tests/screenshots/floating-nav-web-fallback.png' });
  await browser.close();
});
