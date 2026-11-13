import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 } });

test('locked category in Plan rep keeps its content readable', async ({ page }) => {
  test.skip(process.env.PLAYWRIGHT_BETA_PREMIUM_UNLOCK !== 'false', 'Requires Premium unlock disabled');
  await page.addInitScript(() => {
    localStorage.setItem('tempo_user_state', JSON.stringify({ version: 2, ownerId: null, state: {
      onboardingComplete: true, preferences: {}, shutdownNotes: [], sessions: [],
    } }));
  });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Reps', exact: true }).click();
  await page.getByRole('button', { name: 'Plan rep', exact: true }).click();
  const card = page.getByRole('button', { name: 'Unlock rep categories with Premium', exact: true });
  await expect(card).toBeVisible();
  await expect.poll(async () => (await card.boundingBox())?.x ?? Infinity).toBeLessThan(375);
  await expect.poll(async () => {
    const box = await card.boundingBox();
    return box ? box.x + box.width : Infinity;
  }).toBeLessThanOrEqual(375);
  const title = card.getByText('Tag this rep', { exact: true });
  const action = card.getByText('Unlock pattern', { exact: true });
  const [titleBox, actionBox] = await Promise.all([title.boundingBox(), action.boundingBox()]);
  const cardBox = await card.boundingBox();
  expect(titleBox && actionBox && cardBox).toBeTruthy();
  expect(cardBox!.height).toBeGreaterThanOrEqual(44);
  expect(actionBox!.x).toBeGreaterThanOrEqual(titleBox!.x + titleBox!.width);
  expect(Math.abs((actionBox!.y + actionBox!.height / 2) - (cardBox!.y + cardBox!.height / 2))).toBeLessThanOrEqual(2);
  for (const box of [titleBox!, actionBox!]) {
    expect(box.x).toBeGreaterThanOrEqual(cardBox!.x);
    expect(box.x + box.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width);
  }
  await card.click();
  await expect(page.getByText('Premium includes', { exact: true })).toBeVisible();
});
