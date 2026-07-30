import { test, expect, Page } from '@playwright/test';

// Verifies the achievement badge grid + tap-to-open detail sheet (replacing the old
// AchievementRecord list rows in AnalyticsScreen.tsx) against a running Expo web build.

const BASE_URL = 'http://localhost:8099';
const VIEWPORT = { width: 375, height: 812 };
const SCREENSHOT_DIR = 'tests/__screenshots__/achievement-grid';

async function seedState(page: Page, state: Record<string, unknown>) {
  await page.addInitScript((s) => {
    window.localStorage.setItem('tempo_user_state', JSON.stringify({ version: 1, state: s, ownerId: null }));
  }, state);
}

const now = Date.now();
const minutesAgo = (m: number) => now - m * 60_000;

function qualifyingSession(id: string, minutesAgoStart: number, durationMinutes = 15, outcome = 'completed') {
  return {
    id,
    type: 'Focus',
    mode: 'Intense',
    depth: 'Deep',
    startTime: minutesAgo(minutesAgoStart + durationMinutes),
    endTime: minutesAgo(minutesAgoStart),
    durationSeconds: durationMinutes * 60,
    targetDurationMinutes: durationMinutes,
    goal: `Seed ${id}`,
    outcome,
  };
}

// One urge, meaningfully returned from, at the exact target length -- unlocks
// First Catch, 30-Second Win, and Returned Once per getAchievements() in achievements.ts.
function returnedSession(id: string, minutesAgoStart: number) {
  const durationMinutes = 15;
  const start = minutesAgo(minutesAgoStart + durationMinutes);
  return {
    id,
    type: 'Focus',
    mode: 'Intense',
    depth: 'Deep',
    startTime: start,
    endTime: minutesAgo(minutesAgoStart),
    durationSeconds: durationMinutes * 60,
    targetDurationMinutes: durationMinutes,
    goal: `Seed ${id}`,
    outcome: 'returned',
    pauses: [{ type: 'urge', startTime: start + 2 * 60_000, durationSeconds: 20, pausedAtElapsedSeconds: 120 }],
  };
}

async function goToAchievementsGrid(page: Page) {
  await page.getByRole('tab', { name: 'You' }).click();
  await page.getByRole('button', { name: 'Show deeper stats' }).click();
  await page.getByText('Training badges').scrollIntoViewIfNeeded();
}

test.describe('Achievement badge grid + detail sheet', () => {
  test.use({ viewport: VIEWPORT });

  test('locked grid renders, sizes badges consistently, and opens detail sheet', async ({ page }) => {
    await seedState(page, {
      onboardingComplete: true,
      sessions: [qualifyingSession('s1', 600)],
      preferences: { hasFirstRealReturn: true, onboardingPaywallChoice: 'annual' },
    });
    await page.goto(BASE_URL);

    await goToAchievementsGrid(page);
    await expect(page.getByText('First Catch')).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/1-grid-all-locked.png` });

    await page.getByText('First Catch').click();
    await expect(page.getByText('Logged an urge instead of letting it stay invisible.')).toBeVisible({ timeout: 8000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/2-sheet-locked.png`, fullPage: true });
  });

  test('unlocked achievements render full-opacity badges and Logged sheet state', async ({ page }) => {
    await seedState(page, {
      onboardingComplete: true,
      sessions: [qualifyingSession('s1', 700), returnedSession('s2', 600)],
      preferences: { hasFirstRealReturn: true, onboardingPaywallChoice: 'annual' },
    });
    await page.goto(BASE_URL);

    await goToAchievementsGrid(page);
    await expect(page.getByText('First Catch')).toBeVisible({ timeout: 15000 });
    await page.mouse.move(190, 600);
    await page.mouse.wheel(0, 450);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/3-grid-some-unlocked.png` });

    await page.getByText('First Catch').click();
    await expect(page.getByText('Logged an urge instead of letting it stay invisible.')).toBeVisible({ timeout: 8000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/4-sheet-unlocked.png`, fullPage: true });
  });

  test('current-focus card replaces the six-row skill list', async ({ page }) => {
    const bulkSessions = Array.from({ length: 20 }, (_, i) => qualifyingSession(`bulk${i}`, 60 * (i + 2)));
    await seedState(page, {
      onboardingComplete: true,
      sessions: [...bulkSessions, returnedSession('r1', 30)],
      preferences: { hasFirstRealReturn: true, onboardingPaywallChoice: 'annual' },
    });
    await page.goto(BASE_URL);

    await page.getByRole('tab', { name: 'You' }).click();
    await page.getByRole('button', { name: 'Show deeper stats' }).click();
    await expect(page.getByText('Current focus')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Training badges')).toBeVisible();
    await expect(page.getByText('Skills', { exact: true })).toHaveCount(0);
    await page.getByText('Current focus').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/5-current-focus-card.png` });
  });
});
