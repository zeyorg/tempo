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
    goal: 'Seeded paywall rep',
    outcome,
    escapeRoute: route,
    actualEscapeRoutes: route ? [route] : [],
    categoryId: daysAgo % 2 === 0 ? 'work' : 'study',
    pauses: returned || failed ? [{
      type: 'urge',
      startTime: startTime + 6 * 60 * 1000,
      durationSeconds: 45,
      pausedAtElapsedSeconds: 6 * 60,
      ...(returned ? { returnedToFocusAtElapsedSeconds: 8 * 60 } : {}),
    }] : [],
  };
}

function baseState() {
  return {
    version: 1,
    state: {
      onboardingComplete: true,
      preferences: {
        onboardingPaywallChoice: 'free',
        trainingFrequency: 3,
        defaultEscapeRoutes: ['Phone', 'Short-form content'],
      },
      repCategories: [
        { id: 'work', label: 'Work', color: '#a33028', archived: false },
        { id: 'study', label: 'Study', color: '#5c8567', archived: false },
      ],
      sessions: [
        session('today-returned', 0, 'returned', 'Phone'),
        session('today-clean', 1, 'completed'),
        session('yesterday-escaped', 2, 'failed', 'Short-form content'),
        session('week-returned', 7, 'returned', 'Email'),
        session('week-clean', 8, 'completed'),
        session('week-escaped', 9, 'failed', 'Phone'),
      ],
    },
  };
}

function premiumState() {
  const seeded = baseState();
  seeded.state.preferences.onboardingPaywallChoice = 'annual';
  return seeded;
}

async function seedUser(page, state = baseState()) {
  await page.addInitScript(([key, value]) => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, [STORAGE_KEY, state]);
}

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('TEM-180 free analytics keeps top layer short, blurs locked preview, and opens matching paywall at 375x812', async ({ page }) => {
  await seedUser(page);
  await page.goto('http://localhost:8179');

  await page.getByRole('tab', { name: 'You' }).click({ force: true });

  await expect(page.getByText(/\d+ reps? today/).first()).toBeVisible();
  await expect(page.getByText('Today', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Level \d, \d+ minute target\. Open level progression\./ })).toBeVisible();
  await expect(page.getByText('Focus Tank', { exact: true })).toBeVisible();
  await expect(page.getByText('The return loop')).toBeVisible();
  await expect(page.getByText(/returned reps?/)).toBeVisible();
  await expect(page.getByText('Return rate', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show deeper stats' })).toHaveCount(0);

  const lockedPreview = page.getByRole('button', { name: 'Preview locked Premium analytics. Unlock your data.' });
  await expect(lockedPreview).toBeVisible();
  await expect(page.getByText('Preview data').first()).toBeVisible();
  await expect(page.getByText('The Premium layer')).toBeVisible();
  await expect(page.getByText('Return rate', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('Average rep duration')).toBeVisible();
  await expect(page.getByText('Top escape route').first()).toBeVisible();
  await expect(page.getByText('When urges hit').first()).toBeVisible();
  await expect(page.getByText('Personal records')).toBeVisible();
  await expect(page.getByText('This week\'s commitment')).toBeVisible();
  await expect(page.getByText('See exactly when and why you escape')).toBeVisible();

  await page.screenshot({ path: 'test-results/TEM-180-analytics-inline-locked-stack.png', fullPage: false });
  await lockedPreview.click({ force: true });

  await expect(page.getByText('See what breaks your focus — and what brings you back.')).toBeVisible();
  await expect(page.getByLabel('Locked Premium analytics preview. See exactly when and why you escape.')).toBeVisible();
  await expect(page.getByText('Premium analytics', { exact: true }).nth(1)).toBeVisible();
  await expect(page.getByText('Trends', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('Urge Patterns', { exact: true })).toBeVisible();
  await expect(page.getByText('Records', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('History', { exact: true }).last()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Unlock your data', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue training' })).toBeVisible();
  await expect(page.getByText('Subscribe now')).toHaveCount(0);
  await expect(page.getByText('Unlock advanced analytics')).toHaveCount(0);
  await expect(page.getByText('Premium insights')).toHaveCount(0);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);

  await page.screenshot({ path: 'test-results/TEM-180-analytics-locked-stack.png', fullPage: false });
});

test('TEM-180 premium analytics puts core stats inside Show deeper stats at 375x812', async ({ page }) => {
  await seedUser(page, premiumState());
  await page.goto('http://localhost:8179');

  await page.getByRole('tab', { name: 'You' }).click({ force: true });

  await expect(page.getByText(/\d+ reps? today/).first()).toBeVisible();
  await expect(page.getByText('Today', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Show deeper stats' })).toBeVisible();
  await expect(page.getByText('The return loop')).toHaveCount(0);

  await page.getByRole('button', { name: 'Show deeper stats' }).click({ force: true });

  await expect(page.getByText('Core stats')).toBeVisible();
  await expect(page.getByText('The return loop')).toBeVisible();
  await expect(page.getByText('How reps end')).toBeVisible();
  await expect(page.getByText('Focus Tank', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('Trends', { exact: true })).toBeVisible();
  await expect(page.getByText('Consistency', { exact: true })).toBeVisible();
  await expect(page.getByText(/Your urges|Urge patterns/i).first()).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);

  await page.screenshot({ path: 'test-results/TEM-180-premium-deeper-stats.png', fullPage: false });
});
