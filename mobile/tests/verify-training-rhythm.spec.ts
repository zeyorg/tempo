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
        trainingFrequency: 3,
        trainingDays: [1, 3, 5],
      },
      sessions: [],
    },
  } });
}

async function readPreferences(page: Page) {
  return page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return (parsed.state ?? parsed).preferences ?? null;
  }, STORAGE_KEY);
}

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });
test.setTimeout(120_000);

test('How you train edits the weekly target and reminder time, and stores them without touching reminder days or notifications', async ({ page }) => {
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

  // Onboarding values are shown on the Training days card.
  await expect(page.getByText('Mo · We · Fr', { exact: true })).toBeVisible();
  await expect(page.getByText('3× / week', { exact: true })).toBeVisible();

  // Weekly target: stored as trainingFrequency, recorded to take effect from
  // the NEXT local Monday (never retroactively), and the reminder days stay as
  // they were.
  await page.getByRole('button', { name: '5× / week' }).click();
  await expect.poll(async () => (await readPreferences(page))?.trainingFrequency).toBe(5);
  const afterTarget = await readPreferences(page);
  expect(afterTarget.trainingDays).toEqual([1, 3, 5]);
  const latest = afterTarget.trainingFrequencyHistory.at(-1);
  expect(latest.targetDays).toBe(5);
  const effectiveAt = new Date(latest.effectiveFromWeekStart);
  expect(effectiveAt.getDay()).toBe(1);
  expect(effectiveAt.getTime()).toBeGreaterThan(Date.now());
  expect(effectiveAt.getTime() - Date.now()).toBeLessThanOrEqual(8 * 24 * 60 * 60 * 1000);
  await expect(page.getByText('5× / week', { exact: true })).toBeVisible();

  // Reminder time: unset shows the 9:00 default; an off-step typed time is rejected.
  await expect(page.getByText('Default. Morning nudge on each training day.', { exact: true })).toBeVisible();
  await page.getByTestId('reminder-time-row').click();
  const timeField = page.getByLabel('Reminder time, 24-hour');
  await expect(timeField).toHaveValue('09:00');
  await timeField.fill('18:20');
  await expect(page.getByRole('button', { name: 'Save reminder time' })).toBeDisabled();
  await expect(timeField).toBeVisible();
  expect((await readPreferences(page)).trainingTime).toBeUndefined();

  // A valid 15-minute step saves as trainingTime and the row reflects it.
  await timeField.fill('18:30');
  await page.getByRole('button', { name: 'Save reminder time' }).click();
  await expect(timeField).toBeHidden();
  await expect.poll(async () => (await readPreferences(page))?.trainingTime).toBe('18:30');
  await expect(page.getByText('6:30 PM', { exact: true })).toBeVisible();
  await expect(page.getByText('Morning nudge on each training day.', { exact: true })).toBeVisible();

  // Neither control turns notifications on or asks for permission.
  expect((await readPreferences(page)).notificationsEnabled).toBeUndefined();

  await page.getByTestId('reminder-time-row').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/training-rhythm-375x812.png' });

  expect(problems).toEqual([]);
});
