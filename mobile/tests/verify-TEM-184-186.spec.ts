import { test, expect } from '@playwright/test';

const STORAGE_KEY = 'tempo_user_state';
const DAY_MS = 24 * 60 * 60 * 1000;

function session(id: string, daysAgo: number, outcome: 'completed' | 'returned' | 'failed', route?: string) {
  const startTime = Date.now() - daysAgo * DAY_MS + 9 * 60 * 60 * 1000;
  const returned = outcome === 'returned';
  const failed = outcome === 'failed';

  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + (failed ? 8 : 35) * 60 * 1000,
    durationSeconds: (failed ? 8 : 35) * 60,
    targetDurationMinutes: 35,
    goal: 'Seeded premium visual rep',
    outcome,
    escapeRoute: route,
    actualEscapeRoutes: route ? [route] : [],
    pauses: returned || failed ? [{
      type: 'urge',
      startTime: startTime + 6 * 60 * 1000,
      durationSeconds: 45,
      pausedAtElapsedSeconds: 6 * 60,
      ...(returned ? { returnedToFocusAtElapsedSeconds: 8 * 60 } : {}),
    }] : [],
  };
}

function emptyState(premium = false) {
  return {
    version: 1,
    state: {
      onboardingComplete: true,
      preferences: {
        onboardingPaywallChoice: premium ? 'annual' : 'free',
        trainingFrequency: 3,
        defaultEscapeRoutes: ['Phone', 'Short-form content'],
      },
      sessions: [],
    },
  };
}

function freeStateWithData() {
  return {
    version: 1,
    state: {
      onboardingComplete: true,
      preferences: {
        onboardingPaywallChoice: 'free',
        trainingFrequency: 3,
        defaultEscapeRoutes: ['Phone', 'Short-form content'],
      },
      sessions: [
        session('today-returned', 0, 'returned', 'Phone'),
        session('today-clean', 1, 'completed'),
        session('escaped', 2, 'failed', 'Short-form content'),
        session('week-returned', 7, 'returned', 'Email'),
      ],
    },
  };
}

function premiumStateWithData() {
  const seeded = freeStateWithData();
  seeded.state.preferences.onboardingPaywallChoice = 'annual';
  return seeded;
}

async function seed(page, state: ReturnType<typeof emptyState>) {
  await page.addInitScript(([key, value]) => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, [STORAGE_KEY, state]);
}

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('TEM-184: free zero-data analytics leads with empty state then labeled example premium preview', async ({ page }) => {
  await seed(page, emptyState(false));
  await page.goto('http://localhost:8186');
  await page.getByRole('tab', { name: 'You' }).click({ force: true });

  await expect(page.getByText('No analytics yet')).toBeVisible();
  await expect(page.getByText('Finish a few reps and Tempo will start showing your return loop, escape routes, and urge timing.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start a rep' })).toBeVisible();

  await expect(page.getByText('What Tempo can show you').first()).toBeVisible();
  await expect(page.getByText('Preview based on example reps').first()).toBeVisible();
  await expect(page.getByText('Example analytics preview').first()).toBeVisible();
  await expect(page.getByText('This preview uses example reps, not hidden personal data.')).toBeVisible();
  await expect(page.getByText('Unlock deeper analytics').first()).toBeVisible();
  await expect(page.getByText('Sample insight')).toHaveCount(0);

  const emptyTop = await page.getByText('No analytics yet').evaluate(el => el.getBoundingClientRect().top);
  const previewTop = await page.getByText('What Tempo can show you').first().evaluate(el => el.getBoundingClientRect().top);
  expect(emptyTop).toBeLessThan(previewTop);

  await page.screenshot({ path: 'test-results/TEM-184-free-zero-data.png', fullPage: false });
});

test('TEM-186: free premium analytics and settings gates use ember spark treatment', async ({ page }) => {
  await seed(page, freeStateWithData());
  await page.goto('http://localhost:8186');
  await page.getByRole('tab', { name: 'You' }).click({ force: true });

  await expect(page.getByRole('button', { name: 'Example analytics preview. Unlock deeper analytics.' })).toBeVisible();
  await expect(page.getByText('Preview based on example reps').first()).toBeVisible();
  await expect(page.getByText('Unlock deeper analytics').first()).toBeVisible();

  await page.getByRole('button', { name: /Settings/i }).click({ force: true });
  await expect(page.getByText('Unlock return patterns by category.')).toBeVisible();
  await expect(page.getByText('Unlock pattern')).toBeVisible();
  await expect(page.getByText('Train with scheduled reps')).toBeVisible();
  await expect(page.getByText('Unlock portable CSV and JSON history for deeper review.')).toBeVisible();
  await expect(page.getByText('Unlock export')).toBeVisible();

  await page.screenshot({ path: 'test-results/TEM-186-premium-gates.png', fullPage: false });
});

test('TEM-184: premium zero-data analytics does not imply locked personal data', async ({ page }) => {
  await seed(page, emptyState(true));
  await page.goto('http://localhost:8186');
  await page.getByRole('tab', { name: 'You' }).click({ force: true });

  await expect(page.getByText('No analytics yet')).toBeVisible();
  await expect(page.getByText('Preview based on example reps')).toHaveCount(0);
  await expect(page.getByText('Unlock deeper analytics')).toHaveCount(0);

  await page.screenshot({ path: 'test-results/TEM-184-premium-zero-data.png', fullPage: false });
});

test('TEM-186: premium user keeps real analytics without locked preview', async ({ page }) => {
  await seed(page, premiumStateWithData());
  await page.goto('http://localhost:8186');
  await page.getByRole('tab', { name: 'You' }).click({ force: true });

  await expect(page.getByRole('button', { name: 'Show deeper stats' })).toBeVisible();
  await expect(page.getByText('Unlock deeper analytics')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/TEM-186-premium-analytics.png', fullPage: false });
});
