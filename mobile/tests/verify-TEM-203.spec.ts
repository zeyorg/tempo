import { expect, type Page, test } from '@playwright/test';

const BASE_URL = process.env.TEMPO_BASE_URL ?? 'http://localhost:8102';
const STORAGE_KEY = 'tempo_user_state';
const DAY_MS = 24 * 60 * 60 * 1000;
const EXPECT_TIMEOUT = 15000;
const BASE_DAY = new Date('2026-07-05T00:00:00.000Z').getTime();

function rep(id: string, daysAgo: number, outcome: 'completed' | 'returned' | 'failed') {
  const startTime = BASE_DAY - daysAgo * DAY_MS + 9 * 60 * 60 * 1000;
  const hadUrge = outcome !== 'completed';
  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    category: daysAgo % 2 ? 'Study' : 'Work',
    goal: `${outcome} typography proof`,
    startTime,
    endTime: startTime + 25 * 60 * 1000,
    durationSeconds: 25 * 60,
    targetDurationMinutes: 25,
    outcome,
    actualEscapeRoutes: hadUrge ? ['Phone'] : [],
    pauses: hadUrge
      ? [{
          type: 'urge',
          startTime: startTime + 6 * 60 * 1000,
          durationSeconds: 45,
          pausedAtElapsedSeconds: 6 * 60,
          ...(outcome === 'returned' ? { returnedToFocusAtElapsedSeconds: 8 * 60 } : {}),
        }]
      : [],
  };
}

async function seedApp(page: Page) {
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
        onboardingPaywallChoice: 'annual',
        hasFirstRealReturn: true,
        pushPermissionAsked: true,
        notificationsAsked: true,
        defaultEscapeRoutes: ['Phone', 'Email'],
        scheduledReps: [{
          id: 'scheduled-proof',
          label: 'Read stats chapter',
          hour: 10,
          minute: 0,
          daysOfWeek: [1, 3, 5],
          durationMinutes: 25,
          enabled: true,
        }],
      },
      sessions: [
        rep('today-returned', 0, 'returned'),
        rep('clean-one', 1, 'completed'),
        rep('escaped-one', 2, 'failed'),
        rep('returned-week', 4, 'returned'),
      ],
    },
  }]);
}

async function expectProofScreenshot(page: Page, name: string) {
  await expect(page).toHaveScreenshot(name, {
    animations: 'disabled',
    fullPage: false,
    maxDiffPixelRatio: 0.03,
  });
}

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('TEM-203 typography surfaces render at phone width', async ({ page }) => {
  await seedApp(page);
  await page.goto(BASE_URL);
  await expect(page.getByRole('tab', { name: 'You' })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByText('Scheduled reps')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expectProofScreenshot(page, 'TEM-203-dashboard.png');

  await page.getByRole('button', { name: 'Plan session' }).first().click();
  await expect(page.getByText('Set the rep before the clock.')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expectProofScreenshot(page, 'TEM-203-plan.png');

  await page.goto(BASE_URL);
  await expect(page.getByRole('tab', { name: 'You' })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await page.getByRole('tab', { name: 'You' }).click();
  await expect(page.getByText('Training Profile')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expectProofScreenshot(page, 'TEM-203-analytics.png');

  await page.getByRole('button', { name: 'Open settings' }).click();
  await expect(page.getByText('How you train')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expectProofScreenshot(page, 'TEM-203-settings.png');

  await page.goto(BASE_URL);
  await expect(page.getByRole('tab', { name: 'Reps' })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await page.getByRole('tab', { name: 'Reps' }).click();
  await expect(page.getByText('Your reps')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await page.getByRole('button', { name: 'Filters' }).click();
  await expect(page.getByText('Rep length')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByRole('tab', { name: 'Clean' })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expectProofScreenshot(page, 'TEM-203-log-filters.png');
});

test('TEM-203 onboarding typography path renders at phone width', async ({ page }) => {
  await page.goto(BASE_URL);
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.getByRole('button', { name: "Let's go" })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expectProofScreenshot(page, 'TEM-203-onboarding-welcome.png');

  await page.getByRole('button', { name: "Let's go" }).click();
  await expect(page.getByText('Why are you')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await page.getByRole('button', { name: /Deep work/ }).click();
  await expectProofScreenshot(page, 'TEM-203-onboarding-goal.png');

  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('How often will you train?')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expectProofScreenshot(page, 'TEM-203-onboarding-rhythm.png');
});
