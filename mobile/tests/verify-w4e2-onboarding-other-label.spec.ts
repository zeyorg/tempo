import { expect, test } from '@playwright/test';

// F-102: onboarding's guided-rep tutorial must show the custom label typed
// for "Other" instead of the literal word "Other". Runs through onboarding
// from a clean slate (no seeded tempo_user_state) since this is exactly the
// text-collection UI under test.

test.use({ viewport: { width: 375, height: 812 } });
test.setTimeout(60000);

test('guided rep substitutes the custom "Other" escape-route label', async ({ page }) => {
  await page.goto('/');

  // Step 1 — Hook
  await page.getByRole('button', { name: "Let's go" }).click();

  // Step 2 — Goal
  await page.getByRole('button', { name: 'Deep work' }).click();
  await page.getByRole('button', { name: 'Next' }).click();

  // Step 3 — Rhythm (default training frequency already selected)
  await page.getByRole('button', { name: 'Next' }).click();

  // Step 4 — Escape routes: select "Other" and type a custom label
  await page.getByRole('button', { name: 'Other' }).click();
  await page.getByLabel('Name your other escape route').fill('Discord');
  await page.getByRole('button', { name: 'Continue' }).click();

  // Step 5 — Guided rep: start it, then wait for the scripted urge (fires ~4s
  // after the rep starts) and assert the banner names the real label.
  await page.getByRole('button', { name: 'Start my first rep' }).click();
  // Urge copy reads "<route> is pulling you away from your rep."
  const urgeBanner = page.getByText(/is pulling you away from your rep/);
  await expect(urgeBanner).toBeVisible({ timeout: 10000 });
  await expect(urgeBanner).toContainText('Discord');
  await expect(page.getByText(/Other is pulling you away/)).toHaveCount(0);
  await page.screenshot({ path: 'test-results/f102-guided-rep-other-label.png' });
});
