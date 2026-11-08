import { expect, type Page, test } from '@playwright/test';

const STORAGE_KEY = 'tempo_user_state';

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

async function seedFirstRepUser(page: Page) {
  await page.addInitScript(({ key, value }) => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, { key: STORAGE_KEY, value: {
    version: 1,
    state: {
      onboardingComplete: true,
      repCategories: [],
      preferences: {
        onboardingPaywallChoice: 'annual',
        hasFirstRealReturn: false,
        pushPermissionAsked: true,
        notificationsAsked: true,
      },
      sessions: [],
    },
  } });
}

async function seedScheduledRepUser(page: Page) {
  await page.addInitScript(({ key, value }) => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, { key: STORAGE_KEY, value: {
    version: 1,
    state: {
      onboardingComplete: true,
      repCategories: [],
      preferences: {
        hasFirstRealReturn: true,
        pushPermissionAsked: true,
        notificationsAsked: true,
        scheduledReps: [{
          id: 'sched-1', hour: 9, minute: 0, daysOfWeek: [1, 3, 5],
          durationMinutes: 25, mode: 'Moderate', depth: 'Deep', label: 'Deep work block', enabled: true,
        }],
      },
      sessions: [],
    },
  } });
}

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('custom duration supports cancel and hours-plus-minutes confirmation', async ({ page }) => {
  await seedReturningUser(page);
  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });

  await page.getByRole('button', { name: 'Plan session' }).first().click();
  await page.getByRole('button', { name: 'Custom duration' }).click();

  const title = page.getByText('Custom duration', { exact: true });
  await expect(title).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('duration-hours-picker')).toHaveAttribute('aria-label', 'Hours');
  await expect(page.getByTestId('duration-minutes-picker')).toHaveAttribute('aria-label', 'Minutes');
  await page.getByTestId('duration-hours-picker').selectOption({ label: '1 hour' });
  await page.getByTestId('duration-minutes-picker').selectOption({ label: '15 minutes' });
  await expect(page.getByText('1h 15m', { exact: true })).toBeVisible();

  await page.getByLabel('Cancel', { exact: true }).click();
  await expect(title).toBeHidden();
  await expect(page.getByRole('button', { name: '1h 15m' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Custom duration' }).click();
  await page.getByTestId('duration-hours-picker').selectOption({ label: '1 hour' });
  await page.getByTestId('duration-minutes-picker').selectOption({ label: '15 minutes' });
  await page.getByRole('button', { name: 'Done', exact: true }).click();

  const selected = page.getByRole('button', { name: /75 minutes/ });
  await expect(selected).toContainText('1h 15m');
  await selected.scrollIntoViewIfNeeded();
  await expect(selected).toBeInViewport();
  await page.screenshot({ path: 'tests/artifacts/duration-picker-confirmed-375x812.png', fullPage: true });
});

test('first-rep custom duration opens as a full-screen-root overlay', async ({ page }) => {
  await seedFirstRepUser(page);
  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });

  await expect(page.getByText('Your first rep', { exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Custom duration' }).click();

  const title = page.getByText('Custom duration', { exact: true });
  await expect(title).toBeVisible();
  const backdrop = page.getByLabel('Cancel custom duration');
  const bounds = await backdrop.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeLessThanOrEqual(1);
  expect(bounds!.y).toBeLessThanOrEqual(30);
  expect(bounds!.width).toBeGreaterThanOrEqual(374);
  expect(bounds!.height).toBeGreaterThanOrEqual(700);
  await page.screenshot({ path: 'tests/artifacts/duration-picker-first-rep-375x812.png', fullPage: true });
});

// Adding a scheduled rep is Premium-only and web has no Premium, so this reaches the same editor through Edit.
test('scheduled-rep custom duration cancels cleanly and confirms a long duration', async ({ page }) => {
  await seedScheduledRepUser(page);
  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });

  await page.getByRole('tab', { name: 'You' }).click();
  await page.getByRole('button', { name: 'Open settings' }).click();
  // Dashboard also mounts Edit scheduled rep buttons; only the Settings row pairs Edit with Delete.
  const settingsRow = page.locator('div').filter({ has: page.getByRole('button', { name: 'Delete scheduled rep' }) }).last();
  await settingsRow.getByRole('button', { name: 'Edit scheduled rep' }).click();
  await expect(page.getByText('Edit scheduled rep', { exact: true }).last()).toBeVisible();

  const custom = page.getByRole('button', { name: 'Custom…', exact: true });
  await custom.scrollIntoViewIfNeeded();
  await custom.click();
  await page.getByTestId('duration-hours-picker').selectOption({ label: '1 hour' });
  await page.getByTestId('duration-minutes-picker').selectOption({ label: '15 minutes' });
  await page.getByLabel('Cancel', { exact: true }).click();
  await expect(page.getByText('1h 15m', { exact: true })).toHaveCount(0);

  await custom.click();
  await page.getByTestId('duration-hours-picker').selectOption({ label: '1 hour' });
  await page.getByTestId('duration-minutes-picker').selectOption({ label: '15 minutes' });
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByTestId('duration-hours-picker')).toBeHidden();
  await expect(page.getByText('1h 15m', { exact: true }).first()).toBeVisible();
});
