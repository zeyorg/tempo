import { test, expect, chromium } from '@playwright/test';
import * as path from 'path';

const PORT = 8099;
const URL = `http://localhost:${PORT}`;
const SCREENSHOTS = path.join(__dirname, 'screenshots');

test.use({ viewport: { width: 375, height: 812 } });

const RETURNING_USER = JSON.stringify({
  version: 1,
  state: { sessions: [], shutdownNotes: [], onboardingComplete: true },
});

async function seedReturnUser(page: import('@playwright/test').Page) {
  await page.goto(URL);
  await page.evaluate((data) => localStorage.setItem('tempo_user_state', data), RETURNING_USER);
  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(600);
}

test('dashboard entrance stagger — elements visible after mount', async ({ page }) => {
  await seedReturnUser(page);

  await page.screenshot({ path: `${SCREENSHOTS}/01-dashboard-entrance.png`, fullPage: false });

  // Focus Tank label rendered (ring area)
  const tank = page.locator('text=Focus Tank').first();
  await expect(tank).toBeVisible();

  // Today strip rendered
  const strip = page.locator('text=Today').first();
  await expect(strip).toBeVisible();

  // Primary CTA visible (first-run or normal)
  const cta = page.locator('text=Start your first rep').or(page.locator('text=Start Rep')).or(page.locator('text=Start Reset')).first();
  await expect(cta).toBeVisible();
});

test('MotionPressable — rendered on interactive elements', async ({ page }) => {
  await seedReturnUser(page);

  // Multiple role=button elements should be present (CTA + nav tabs)
  const buttons = page.locator('[role="button"]');
  await expect(buttons.first()).toBeVisible();
  const count = await buttons.count();
  expect(count).toBeGreaterThan(2);
  await page.screenshot({ path: `${SCREENSHOTS}/02-pressable-elements.png`, fullPage: false });
});

test('screen transition — navigate to plan session and back', async ({ page }) => {
  await seedReturnUser(page);

  // Look for Plan session button
  const planBtn = page.locator('text=Plan session').first();
  if (await planBtn.isVisible()) {
    await planBtn.click();
    await page.waitForTimeout(400); // allow slide-in transition
    await page.screenshot({ path: `${SCREENSHOTS}/03-plan-session-screen.png`, fullPage: false });

    // Should be on plan session screen — look for back/cancel
    const backBtn = page.locator('text=Cancel').or(page.locator('[aria-label*="back"]')).or(page.locator('[aria-label*="Back"]')).first();
    if (await backBtn.isVisible()) {
      await backBtn.click();
      await page.waitForTimeout(400); // allow slide-back transition
      await page.screenshot({ path: `${SCREENSHOTS}/04-back-to-dashboard.png`, fullPage: false });
    }
  } else {
    // First run mode — just screenshot
    await page.screenshot({ path: `${SCREENSHOTS}/03-dashboard-firstrun.png`, fullPage: false });
  }
});

test('onboarding — pill selection pop visible', async ({ page }) => {
  // Clear storage to force onboarding
  await page.goto(URL);
  await page.evaluate(() => {
    try { localStorage.clear(); } catch {}
  });
  await page.goto(URL);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);

  await page.screenshot({ path: `${SCREENSHOTS}/05-app-state.png`, fullPage: false });

  // Look for onboarding content
  const onboardingText = page.locator('text=Welcome').or(page.locator('text=How often')).or(page.locator('text=escape route')).first();
  if (await onboardingText.isVisible({ timeout: 2000 }).catch(() => false)) {
    // Find and click a pill
    const pill = page.locator('[role="button"][aria-selected]').first();
    if (await pill.isVisible({ timeout: 1000 }).catch(() => false)) {
      await pill.click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${SCREENSHOTS}/06-pill-selected.png`, fullPage: false });
    }
  }
});

test('timer ring — state transitions visible', async ({ page }) => {
  await seedReturnUser(page);

  // Try to start a rep
  const startBtn = page.locator('text=Start Rep').or(page.locator('text=Start Reset')).first();
  if (await startBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await startBtn.click();
    await page.waitForTimeout(600); // allow forward transition + timer mount
    await page.screenshot({ path: `${SCREENSHOTS}/07-timer-running.png`, fullPage: false });

    // Look for urge button
    const urgeBtn = page.locator('text=I want to escape').or(page.locator('[aria-label*="urge"]')).first();
    if (await urgeBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await urgeBtn.click();
      await page.waitForTimeout(400); // ring pulse plays
      await page.screenshot({ path: `${SCREENSHOTS}/08-timer-urge-pulse.png`, fullPage: false });
    }
  }
});
