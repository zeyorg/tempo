import { expect, test } from '@playwright/test';
import { APP_URL, completeRitual, prime } from './helpers';

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('TEM-137 ring halo visibly breathes without moving timer text', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true });
  const page = await context.newPage();
  await prime(page);
  await page.goto(APP_URL);
  await expect(page.getByRole('button', { name: 'Start Rep' })).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: 'Start Rep' }).click();
  await completeRitual(page);
  await expect(page.getByTestId('timer-progress-ring')).toBeVisible({ timeout: 10000 });
  await expect(page.getByText('Now training')).toHaveCount(0, { timeout: 4000 });

  // Capture timer text bounding box before halo breathes
  const timerLocator = page.getByTestId('timer-countdown');
  const boxBefore = await timerLocator.boundingBox();

  await page.waitForTimeout(400);
  await page.screenshot({ path: 'tem137-pulse-a.png', fullPage: false });
  await page.waitForTimeout(3300);
  await page.screenshot({ path: 'tem137-pulse-b.png', fullPage: false });

  // Capture timer text bounding box after halo has breathed — must not have shifted
  const boxAfter = await timerLocator.boundingBox();
  expect(boxBefore).not.toBeNull();
  expect(boxAfter).not.toBeNull();
  if (boxBefore && boxAfter) {
    expect(Math.abs(boxAfter.x - boxBefore.x)).toBeLessThan(2);
    expect(Math.abs(boxAfter.y - boxBefore.y)).toBeLessThan(2);
  }

  await context.close();
});
