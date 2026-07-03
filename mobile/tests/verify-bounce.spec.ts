import { test } from '@playwright/test';

test('tab nav bounce', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('http://localhost:8099');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: '/tmp/tab-initial.png' });
  const tabs = page.locator('[role="tab"], [role="button"]');
  const count = await tabs.count();
  if (count > 1) {
    await tabs.nth(1).click();
    await page.waitForTimeout(500);
  }
  await page.screenshot({ path: '/tmp/tab-after.png' });
});
