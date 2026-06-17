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

// Smoke test: YOU → Settings (push) → Back → YOU
// Validates TEM-146 navigation wiring in AppRoot and SettingsView.
test('TEM-146: gear icon navigates to Settings with back button returning to YOU', async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await context.newPage();

  // Inject state before page load so onboarding and push-permission are skipped
  await context.addInitScript((state) => {
    localStorage.setItem('tempo_user_state', state);
  }, SEED_STATE);

  await page.goto('http://localhost:8145');

  // Wait for the shell to render (YOU tab in BottomNav signals the app is ready)
  const youTab = page.getByRole('tab', { name: /you/i });
  await expect(youTab).toBeVisible({ timeout: 12000 });

  await page.screenshot({ path: 'tests/screenshots/TEM-146-01-dashboard.png' });

  // Navigate to YOU tab
  await youTab.click();

  // Wait for the gear button to appear before proceeding
  const gearBtn = page.getByRole('button', { name: /open settings/i });
  await expect(gearBtn).toBeVisible({ timeout: 8000 });

  await page.screenshot({ path: 'tests/screenshots/TEM-146-02-you-tab.png' });

  // Tap the gear icon → Settings should push in
  await gearBtn.click();

  // Wait for Settings heading to confirm the screen has loaded
  await expect(page.getByText('How you train')).toBeVisible({ timeout: 8000 });

  await page.screenshot({ path: 'tests/screenshots/TEM-146-03-settings-screen.png' });

  // Back button must be present (push nav, not modal)
  const backBtn = page.getByRole('button', { name: /back to you/i });
  await expect(backBtn).toBeVisible();

  // BottomNav tabs must be hidden while on Settings (settings removed from shellScreens)
  await expect(page.getByRole('tab', { name: /you/i })).toBeHidden();

  // Tap back → YOU screen must restore
  await backBtn.click();

  // Wait for BottomNav to reappear, confirming we are back on the YOU shell
  await expect(page.getByRole('tab', { name: /you/i })).toBeVisible({ timeout: 8000 });

  await page.screenshot({ path: 'tests/screenshots/TEM-146-04-back-to-you.png' });

  await browser.close();
});
