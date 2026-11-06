import { expect, test, type Page } from '@playwright/test';

// Plan rep editor: the escape route picker is a draggable sheet, the One-off pill is gone,
// and the locked category label sits close to its card.
test.use({ viewport: { width: 375, height: 812 } });

async function openPlanRep(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('tempo_user_state', JSON.stringify({ version: 2, ownerId: null, state: {
      onboardingComplete: true, preferences: {}, shutdownNotes: [], sessions: [],
    } }));
  });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Reps', exact: true }).click();
  await page.getByRole('button', { name: 'Plan rep', exact: true }).click();
}

test('predicted escape route opens a sheet that drags down to dismiss', async ({ page }) => {
  await openPlanRep(page);
  await expect(page.getByText('One-off', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /Predicted escape route/ }).click();
  const close = page.getByRole('button', { name: 'Close picker', exact: true });
  const phone = page.getByRole('button', { name: 'Phone', exact: true });
  await expect(close).toBeVisible();
  await expect(phone).toBeVisible();
  // The entrance slide moves the grip, so wait until its position stops changing before pressing.
  let lastY = Number.NaN;
  await expect.poll(async () => {
    const box = await close.boundingBox();
    const y = box?.y ?? Number.NaN;
    const stopped = y === lastY;
    lastY = y;
    return stopped;
  }, { intervals: [100, 150, 200, 250] }).toBe(true);
  const closeBox = await close.boundingBox();
  expect(closeBox).not.toBeNull();
  // Start in the header row, left of the close button, which is part of the drag zone.
  const startX = closeBox!.x - 120;
  const startY = closeBox!.y + closeBox!.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX, startY + 320, { steps: 14 });
  await page.mouse.up();
  await expect(close).toHaveCount(0, { timeout: 10_000 });
  await expect(phone).toHaveCount(0, { timeout: 10_000 });
});

test('locked category label sits close to its card', async ({ page }) => {
  test.skip(process.env.PLAYWRIGHT_BETA_PREMIUM_UNLOCK !== 'false', 'Requires Premium unlock disabled');
  await openPlanRep(page);
  const label = page.getByText('Category', { exact: true });
  const card = page.getByRole('button', { name: 'Unlock rep categories with Premium', exact: true });
  await expect(card).toBeVisible();
  const [labelBox, cardBox] = await Promise.all([label.boundingBox(), card.boundingBox()]);
  expect(labelBox && cardBox).toBeTruthy();
  const gap = cardBox!.y - (labelBox!.y + labelBox!.height);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThanOrEqual(12);
});
