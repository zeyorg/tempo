import { test, expect, chromium } from '@playwright/test';

const SEED_STATE = JSON.stringify({
  sessions: [],
  shutdownNotes: [],
  onboardingComplete: true,
  preferences: {
    pushPermissionAsked: true,
    notificationsAsked: true,
    notificationsEnabled: false,
  },
});

test('TEM-146: gear icon navigates to Settings with back button returning to YOU', async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await context.newPage();

  // Inject state before page load so onboarding and push-permission are skipped
  await context.addInitScript((state) => {
    localStorage.setItem('tempo_user_state', state);
  }, SEED_STATE);

  await page.goto('http://localhost:8145');
  await page.waitForTimeout(4000);

  // Screenshot: initial state (should be dashboard / shell)
  await page.screenshot({ path: 'tests/screenshots/TEM-146-01-dashboard.png' });

  // Navigate to YOU tab
  const youTab = page.getByRole('tab', { name: /you/i });
  await expect(youTab).toBeVisible({ timeout: 8000 });
  await youTab.click();
  await page.waitForTimeout(1000);

  // Screenshot: YOU tab
  await page.screenshot({ path: 'tests/screenshots/TEM-146-02-you-tab.png' });

  // Gear icon should be visible in the YOU header
  const gearBtn = page.getByRole('button', { name: /open settings/i });
  await expect(gearBtn).toBeVisible({ timeout: 5000 });

  // Tap the gear icon
  await gearBtn.click();
  await page.waitForTimeout(800);

  // Screenshot: Settings screen
  await page.screenshot({ path: 'tests/screenshots/TEM-146-03-settings-screen.png' });

  // Settings screen should show the "How you train" heading
  await expect(page.getByText('How you train')).toBeVisible();

  // Back button should be present
  const backBtn = page.getByRole('button', { name: /back to you/i });
  await expect(backBtn).toBeVisible();

  // Bottom nav tabs should NOT be visible (settings is a push, not a tab)
  const youTabAfterPush = page.getByRole('tab', { name: /you/i });
  await expect(youTabAfterPush).toBeHidden();

  // Tap back — should return to YOU
  await backBtn.click();
  await page.waitForTimeout(800);

  // Screenshot: back on YOU screen
  await page.screenshot({ path: 'tests/screenshots/TEM-146-04-back-to-you.png' });

  // YOU tab should be back (shell nav visible again)
  await expect(page.getByRole('tab', { name: /you/i })).toBeVisible();

  await browser.close();
});
