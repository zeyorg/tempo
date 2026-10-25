import { expect, type Page, test } from '@playwright/test';

const STORAGE_KEY = 'tempo_user_state';
const SUPPORT_MAILTO = 'mailto:support@focustempo.app';

async function seedReturningUser(page: Page) {
  await page.addInitScript(({ key, value }) => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, { key: STORAGE_KEY, value: {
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
  } });
}

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });
test.setTimeout(90_000);

test('signed-out Settings shows the sign-in message and the support mailto link without page errors', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', error => problems.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`);
  });

  await seedReturningUser(page);
  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.getByRole('tab', { name: 'You' }).click();
  await page.getByRole('button', { name: 'Open settings' }).click();
  await expect(page.getByText('How you train', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Share product feedback' })).toHaveCount(0);

  const signedOut = page.getByText('Sign in to send feedback', { exact: true });
  await expect(signedOut).toBeVisible({ timeout: 20_000 });
  await signedOut.scrollIntoViewIfNeeded();
  await expect(page.getByRole('link', { name: 'support@focustempo.app' })).toHaveAttribute('href', SUPPORT_MAILTO);
  await page.screenshot({ path: 'test-results/tem275-feedback-signed-out-375x812.png' });

  expect(problems).toEqual([]);
});
