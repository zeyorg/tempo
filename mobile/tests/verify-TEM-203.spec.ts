import { expect, test } from '@playwright/test';

const BASE_URL = process.env.TEMPO_BASE_URL ?? 'http://localhost:8102';
const STORAGE_KEY = 'tempo_user_state';
const DAY_MS = 24 * 60 * 60 * 1000;

function rep(id: string, daysAgo: number, outcome: 'completed' | 'returned' | 'failed') {
  const startTime = Date.now() - daysAgo * DAY_MS + 9 * 60 * 60 * 1000;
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

async function seedApp(page: import('@playwright/test').Page) {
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

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('TEM-203 typography surfaces render at phone width', async ({ page }) => {
  await seedApp(page);
  await page.goto(BASE_URL);
  await expect(page.getByRole('tab', { name: 'You' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Scheduled reps')).toBeVisible();
  await page.screenshot({ path: 'test-results/TEM-203-dashboard.png', fullPage: false });

  await page.getByRole('button', { name: 'Plan session' }).first().click();
  await expect(page.getByText('Set the rep before the clock.')).toBeVisible();
  await page.screenshot({ path: 'test-results/TEM-203-plan.png', fullPage: false });

  await page.goto(BASE_URL);
  await expect(page.getByRole('tab', { name: 'You' })).toBeVisible();
  await page.getByRole('tab', { name: 'You' }).click();
  await expect(page.getByText('Training Profile')).toBeVisible();
  await page.screenshot({ path: 'test-results/TEM-203-analytics.png', fullPage: false });

  await page.getByRole('button', { name: 'Open settings' }).click();
  await expect(page.getByText('How you train')).toBeVisible();
  await page.screenshot({ path: 'test-results/TEM-203-settings.png', fullPage: false });

  await page.goto(BASE_URL);
  await expect(page.getByRole('tab', { name: 'Reps' })).toBeVisible();
  await page.getByRole('tab', { name: 'Reps' }).click();
  await expect(page.getByText('Your reps')).toBeVisible();
  await page.getByRole('button', { name: 'Filters' }).click();
  await expect(page.getByText('Rep length')).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/TEM-203-log-filters.png', fullPage: false });
});

test('TEM-203 onboarding typography path renders at phone width', async ({ page }) => {
  await page.goto(BASE_URL);
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.getByRole('button', { name: "Let's go" })).toBeVisible({ timeout: 15000 });
  await page.screenshot({ path: 'test-results/TEM-203-onboarding-welcome.png', fullPage: false });

  await page.getByRole('button', { name: "Let's go" }).click();
  await expect(page.getByText('Why are you')).toBeVisible();
  await page.getByRole('button', { name: /Deep work/ }).click();
  await page.screenshot({ path: 'test-results/TEM-203-onboarding-goal.png', fullPage: false });

  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('How often will you train?')).toBeVisible();
  await page.screenshot({ path: 'test-results/TEM-203-onboarding-rhythm.png', fullPage: false });
});
