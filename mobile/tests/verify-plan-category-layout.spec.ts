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
  const title = card.getByText('Tag this rep', { exact: true });
  const badge = card.getByText('Premium', { exact: true });
  const detail = card.getByText('Unlock per-category return patterns and see which projects pull you back fastest.', { exact: true });
  const action = card.getByText('Unlock pattern', { exact: true });
  const [titleBox, badgeBox, detailBox, actionBox] = await Promise.all([title.boundingBox(), badge.boundingBox(), detail.boundingBox(), action.boundingBox()]);
  const cardBox = await card.boundingBox();
  expect(titleBox && badgeBox && detailBox && actionBox && cardBox).toBeTruthy();
  expect(Math.abs((titleBox!.y + titleBox!.height / 2) - (badgeBox!.y + badgeBox!.height / 2))).toBeLessThanOrEqual(2);
  expect(actionBox!.x).toBeGreaterThan(detailBox!.x + detailBox!.width);
  expect(Math.abs((actionBox!.y + actionBox!.height / 2) - (cardBox!.y + cardBox!.height / 2))).toBeLessThanOrEqual(2);
  await card.click();
  await expect(page.getByText('Premium includes', { exact: true })).toBeVisible();
});
