import { expect, type Page, test } from '@playwright/test';

const BASE_URL = process.env.TEMPO_BASE_URL ?? 'http://localhost:8143';
const STORAGE_KEY = 'tempo_user_state';
const EXPECT_TIMEOUT = 15000;

async function seedApp(page: Page, premium: boolean) {
  await page.addInitScript(([key, value]) => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, [STORAGE_KEY, {
    version: 1,
    state: {
      onboardingComplete: true,
      repCategories: [
        { id: 'cat-work', name: 'Work', color: '#a33028' },
        { id: 'cat-study', name: 'Study', color: '#5c8567' },
      ],
      preferences: {
        onboardingPaywallChoice: premium ? 'annual' : 'free',
        hasFirstRealReturn: true,
        pushPermissionAsked: true,
        notificationsAsked: true,
        scheduledReps: [
          {
            id: 'scheduled-study',
            label: 'Review calculus proofs',
            hour: 7,
            minute: 30,
            daysOfWeek: [1, 3, 5],
            durationMinutes: 45,
            mode: 'Intense',
            depth: 'Deep',
            category: 'Study',
            enabled: true,
          },
          {
            id: 'scheduled-admin',
            label: 'Inbox cleanup',
            hour: 16,
            minute: 0,
            daysOfWeek: [2],
            durationMinutes: 10,
            mode: 'Light',
            depth: 'Shallow',
            category: 'Work',
            enabled: false,
          },
          {
            id: 'scheduled-writing',
            label: 'Essay outline',
            hour: 19,
            minute: 15,
            daysOfWeek: [4],
            durationMinutes: 25,
            mode: 'Moderate',
            depth: 'Deep',
            category: 'Study',
            enabled: true,
          },
          {
            id: 'scheduled-reading',
            label: 'Read history chapter',
            hour: 21,
            minute: 0,
            daysOfWeek: [5],
            durationMinutes: 30,
            mode: 'Light',
            depth: 'Shallow',
            category: 'Study',
            enabled: true,
          },
        ],
      },
      sessions: [],
    },
  }]);
}

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });
test.setTimeout(120000);

test('TEM-244 premium users can seed Plan Rep from scheduled reps without mutating schedule', async ({ page }) => {
  await seedApp(page, true);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  const planSessionButton = page.getByRole('button', { name: 'Plan session' }).first();
  await expect(planSessionButton).toBeVisible({ timeout: EXPECT_TIMEOUT });

  await planSessionButton.click();
  await expect(page.getByText('Use scheduled rep')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByRole('button', { name: /Use scheduled rep template, Review calculus proofs/ })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByRole('button', { name: /Use scheduled rep template, Inbox cleanup/ })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByRole('button', { name: /Use scheduled rep template, Essay outline/ })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByRole('button', { name: /Use scheduled rep template, Read history chapter/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Show all 4 scheduled rep templates/ })).toBeVisible({ timeout: EXPECT_TIMEOUT });

  await page.getByRole('button', { name: /Show all 4 scheduled rep templates/ }).click();
  await expect(page.getByRole('button', { name: /Use scheduled rep template, Read history chapter/ })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByRole('button', { name: /Collapse scheduled rep templates/ })).toBeVisible({ timeout: EXPECT_TIMEOUT });

  await page.getByRole('button', { name: /Use scheduled rep template, Read history chapter/ }).click();
  await page.getByRole('button', { name: /Collapse scheduled rep templates/ }).click();
  await expect(page.getByRole('button', { name: /Use scheduled rep template, Read history chapter/ })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await page.getByRole('button', { name: /Use scheduled rep template, Read history chapter/ }).click();
  await expect(page.getByRole('button', { name: /Use scheduled rep template, Read history chapter/ })).toHaveCount(0);

  await page.getByRole('button', { name: /Use scheduled rep template, Review calculus proofs/ }).click();
  await expect(page.locator('textarea, input').filter({ hasText: '' }).first()).toHaveValue('Review calculus proofs', { timeout: EXPECT_TIMEOUT });
  await expect(page.getByRole('button', { name: /45 minutes/ })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByText('−68 pts')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByText('Study')).toBeVisible({ timeout: EXPECT_TIMEOUT });

  await page.getByRole('button', { name: /Use scheduled rep template, Review calculus proofs/ }).click();
  await expect(page.locator('textarea, input').first()).toHaveValue('', { timeout: EXPECT_TIMEOUT });
  await expect(page.getByRole('button', { name: 'Start Rep' }).last()).toBeDisabled();

  await page.getByRole('button', { name: /Use scheduled rep template, Review calculus proofs/ }).click();
  await expect(page.locator('textarea, input').filter({ hasText: '' }).first()).toHaveValue('Review calculus proofs', { timeout: EXPECT_TIMEOUT });

  await page.locator('textarea, input').first().fill('Review calculus examples');
  await expect(page.getByRole('button', { name: /Use scheduled rep template, Review calculus proofs.*selected, tap again/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start Rep' }).last()).toBeEnabled();

  const storedBeforeStart = await page.evaluate(key => JSON.parse(window.localStorage.getItem(key) || '{}'), STORAGE_KEY);
  expect(storedBeforeStart.state.preferences.scheduledReps).toHaveLength(4);
  expect(storedBeforeStart.state.preferences.scheduledReps[0].label).toBe('Review calculus proofs');

  await page.getByRole('button', { name: 'Start Rep' }).last().click();
  await expect(page.getByText(/Review calculus examples/)).toBeVisible({ timeout: EXPECT_TIMEOUT });

  const storedAfterStart = await page.evaluate(key => JSON.parse(window.localStorage.getItem(key) || '{}'), STORAGE_KEY);
  expect(storedAfterStart.state.preferences.scheduledReps).toHaveLength(4);
  expect(storedAfterStart.state.preferences.scheduledReps[0].label).toBe('Review calculus proofs');
});

test('TEM-244 free users do not see scheduled rep template affordance', async ({ page }) => {
  await seedApp(page, false);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByRole('button', { name: 'Plan session' }).first().click();
  await expect(page.getByText('Plan rep')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByText('Use scheduled rep')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Use scheduled rep template/ })).toHaveCount(0);
});
