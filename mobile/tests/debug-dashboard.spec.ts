import { test } from '@playwright/test';

test('debug dashboard state', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });

  await page.goto('http://localhost:8100');
  await page.evaluate(() => {
    const state = {
      sessions: [],
      shutdownNotes: [],
      onboardingComplete: true,
      preferences: { trainingFrequency: 3 }
    };
    // Expo web uses this key + wraps in { version: 1, state }
    localStorage.setItem('tempo_user_state', JSON.stringify({ version: 1, state }));
  });

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);

  await page.screenshot({ path: 'tests/screenshots/debug-dashboard.png', fullPage: false });

  const bodyText = await page.evaluate(() => document.body.innerText);
  console.log('Text:', bodyText.slice(0, 300));
});
