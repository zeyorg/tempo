import { expect, type Page, test } from '@playwright/test';

// TEM-276: collection ships enabled behind per-user consent. The Playwright web
// server strips EXPO_PUBLIC_* values and runs a dev build, so this spec proves
// the consent UI and its persistence only. No PostHog request may leave the
// signed-out dev session, even after the toggle is turned on.

async function seedReturningUser(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 1,
      state: {
        onboardingComplete: true,
        repCategories: [],
        preferences: {
          onboardingPaywallChoice: 'annual',
          hasFirstRealReturn: true,
          pushPermissionAsked: true,
          notificationsAsked: true,
        },
        sessions: [],
      },
    }));
  });
}

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });
test.setTimeout(90_000);

test('Settings shows the analytics consent toggle, signed-out copy, and persists the choice without sending events', async ({ page }) => {
  const problems: string[] = [];
  const posthogRequests: string[] = [];
  page.on('pageerror', error => problems.push(`pageerror: ${error.message}`));
  page.on('request', request => {
    if (request.url().includes('posthog.com')) posthogRequests.push(request.url());
  });

  await seedReturningUser(page);
  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.getByRole('tab', { name: 'You' }).click();
  await page.getByRole('button', { name: 'Open settings' }).click();
  await expect(page.getByText('How you train', { exact: true })).toBeVisible({ timeout: 20_000 });

  // @expo/ui puts the label on the Host wrapper; the switch input inside it is
  // visually hidden, so click the wrapper and assert checked state on the input.
  const toggleWrapper = page.locator('[aria-label="Share app analytics"]');
  const toggle = toggleWrapper.getByRole('switch');
  await toggleWrapper.scrollIntoViewIfNeeded();
  await expect(toggle).toBeAttached({ timeout: 20_000 });
  await expect(toggle).not.toBeChecked();
  await expect(page.getByText('Sign in to share analytics. Until you do, PostHog receives nothing, even when this is on. You can turn this off any time in Settings.', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/posthog-consent-settings-375x812.png' });

  await toggleWrapper.click();
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem('tempo_analytics_consent'))).toBe('granted');
  await expect(toggle).toBeChecked();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'You' }).click();
  await page.getByRole('button', { name: 'Open settings' }).click();
  const restored = page.locator('[aria-label="Share app analytics"]').getByRole('switch');
  await restored.scrollIntoViewIfNeeded();
  await expect(restored).toBeChecked({ timeout: 20_000 });

  expect(posthogRequests).toEqual([]);
  expect(problems).toEqual([]);
});
