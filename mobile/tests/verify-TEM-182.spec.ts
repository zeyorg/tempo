import { test, expect } from '@playwright/test';

const STORAGE_KEY = 'tempo_user_state';
const DAY_MS = 24 * 60 * 60 * 1000;

function session(id: string, daysAgo: number, returned = false, durationMinutes = 25) {
  const startTime = Date.now() - daysAgo * DAY_MS + 9 * 60 * 60 * 1000;
  const pause = {
    type: 'urge',
    startTime: startTime + 5 * 60 * 1000,
    durationSeconds: 30,
    pausedAtElapsedSeconds: 5 * 60,
    ...(returned ? { returnedToFocusAtElapsedSeconds: 6 * 60 } : {}),
  };
  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + (returned ? durationMinutes : 6) * 60 * 1000,
    durationSeconds: (returned ? durationMinutes : 6) * 60,
    targetDurationMinutes: durationMinutes,
    goal: 'Seeded analytics rep',
    outcome: returned ? 'returned' : 'completed',
    pauses: returned ? [pause] : [],
  };
}

function state(premium: boolean) {
  return {
    version: 1,
    state: {
      onboardingComplete: true,
      preferences: {
        onboardingPaywallChoice: premium ? 'annual' : 'free',
        trainingFrequency: 2,
      },
      sessions: [
        session('today-a', 0, true, 45),
        session('today-b', 1, false, 35),
        session('w1-a', 7, true, 35),
        session('w1-b', 8, false, 30),
        session('w2-a', 14, true, 30),
        session('w2-b', 15, false, 25),
        session('w3-a', 21, true, 24),
        session('w4-a', 28, false, 20),
        session('w4-b', 29, true, 22),
      ],
    },
  };
}

async function seed(page, premium: boolean) {
  await page.addInitScript(([key, value]) => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, [STORAGE_KEY, state(premium)]);
}

async function openDeeperStats(page) {
  await page.getByRole('tab', { name: 'You' }).click({ force: true });
  const closeDay = page.getByRole('button', { name: 'Close Day' });
  if (await closeDay.count()) await closeDay.first().click({ force: true });
  await page.getByRole('button', { name: 'Show deeper stats' }).click({ force: true });
}

test('TEM-182 premium analytics render trends, commitment, and weekly navigation', async ({ page }) => {
  await seed(page, true);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('http://localhost:8181');
  await openDeeperStats(page);

  await expect(page.getByText('Trends')).toBeVisible();
  await expect(page.getByText('Weekly comeback chances that became returns.')).toBeVisible();
  await expect(page.getByText('Average rep duration')).toBeVisible();
  await expect(page.getByText('4 weeks ago')).toBeVisible();
  await expect(page.getByText('This week', { exact: true })).toBeVisible();
  await expect(page.getByText('Commitment', { exact: true })).toBeVisible();
  await expect(page.getByText("You've hit it")).toBeVisible();

  await page.getByLabel('Jun 1: 100% return rate').click();
  await expect(page.getByText('Jun 1')).toBeVisible();
  await page.screenshot({ path: 'test-results/tem-182-tooltip.png', fullPage: true });

  await page.getByLabel('Show previous week').click();
  await expect(page.getByText(/ - /).first()).toBeVisible();
  await page.getByText('Trends').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/tem-182-premium.png', fullPage: true });
});

test('TEM-182 free analytics show locked premium trend state', async ({ page }) => {
  await seed(page, false);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('http://localhost:8181');
  await openDeeperStats(page);

  await expect(page.getByText('Weekly return-rate trend')).toBeVisible();
  await expect(page.getByText('Upgrade to see it').first()).toBeVisible();
  await expect(page.getByLabel('Show previous week')).toHaveCount(0);
  await page.getByText('Trends').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/tem-182-free.png', fullPage: true });
});
