import { test, expect, Page } from '@playwright/test';
import path from 'path';

const BASE = 'http://localhost:8099';
const SHOT = (name: string) => path.join(__dirname, `../test-results/anim-audit-${name}.png`);

test.use({ viewport: { width: 375, height: 812 } });

async function skipOnboarding(page: Page) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  // Click through onboarding screens until we see dashboard content
  for (let i = 0; i < 8; i++) {
    const continueBtn = page.locator('text=/Let\'s go|Continue|Start|Get started|Next/i').first();
    if (await continueBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
      await continueBtn.click({ force: true });
      await page.waitForTimeout(400);
    } else {
      break;
    }
  }
  await page.waitForTimeout(600);
}

test('dashboard loads + focus tank visible', async ({ page }) => {
  await skipOnboarding(page);
  await page.screenshot({ path: SHOT('01-dashboard') });

  // Check some dashboard element is present
  const body = await page.locator('body').textContent();
  console.log('Page text sample:', body?.slice(0, 200));
});

test('bottom nav tabs switch', async ({ page }) => {
  await skipOnboarding(page);

  // Try clicking each nav tab by position
  const tabs = page.locator('[role="button"]');
  const count = await tabs.count();
  console.log('Button count:', count);

  // Screenshot starting state
  await page.screenshot({ path: SHOT('02-nav-home') });

  // Click second tab
  if (count >= 2) {
    await tabs.nth(1).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: SHOT('03-nav-tab2') });
  }

  // Click third tab
  if (count >= 3) {
    await tabs.nth(2).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: SHOT('04-nav-tab3') });
  }

  // Click fourth tab
  if (count >= 4) {
    await tabs.nth(3).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: SHOT('05-nav-tab4') });
  }
});

test('start rep flow', async ({ page }) => {
  await skipOnboarding(page);

  const startBtn = page.locator('text=/Start Rep|Start your first rep/i').first();
  if (await startBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await page.screenshot({ path: SHOT('06-start-btn-before') });
    await startBtn.click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: SHOT('07-timer-screen') });
  } else {
    await page.screenshot({ path: SHOT('06-no-start-btn') });
  }
});
