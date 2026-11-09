import { expect, type Page, test } from '@playwright/test';

const STORAGE_KEY = 'tempo_user_state';
const PORTAL_URL = 'https://tempo1.featurebase.app/';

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

test('Settings opens the public Featurebase notice and hands web off to the portal', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', error => problems.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`);
  });

  await seedReturningUser(page);
  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.getByRole('tab', { name: 'You' }).click();
  await page.getByRole('button', { name: 'Open settings' }).click();

  const feedbackEntry = page.getByRole('button', { name: 'Share product feedback' });
  await expect(feedbackEntry).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Public board. Anyone can read, vote, post, and comment.')).toBeVisible();
  await feedbackEntry.scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/tem321-settings-entry-375x812.png' });

  await feedbackEntry.click();

  await expect(page.getByText('Share an idea for Tempo')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(800);
  await expect(page.getByText(/Tempo is for people aged 16 and older/)).toBeVisible();
  await expect(page.getByText(/Anyone with the link can read it, vote, post an idea, and comment/)).toBeVisible();
  await expect(page.getByText(/Posts and comments appear immediately/)).toBeVisible();
  await expect(page.getByText(/Tempo does not review them before publication/)).toBeVisible();
  await expect(page.getByText(/Guest users do not receive replies or status-change notifications/)).toBeVisible();
  await expect(page.getByText('moderation timing is not yet confirmed')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/tem321-notice-375x812.png' });

  const popupPromise = page.waitForEvent('popup', { timeout: 20_000 }).catch(() => null);
  await page.getByRole('button', { name: /I’m 16 or older/ }).click();
  const popup = await popupPromise;

  expect(popup).not.toBeNull();
  if (popup) {
    await popup.waitForLoadState('domcontentloaded', { timeout: 30_000 }).catch(() => undefined);
    expect(popup.url().startsWith(PORTAL_URL)).toBe(true);
    await popup.close();
  }

  await expect(page.getByText('The feedback board opened in your browser. Return here when you’re done.')).toBeVisible();
  await page.getByRole('button', { name: 'Back to Settings' }).click();
  await expect(page.getByText('How you train', { exact: true })).toBeVisible({ timeout: 20_000 });

  expect(problems.filter(problem => !problem.includes('featurebase.app'))).toEqual([]);
});
