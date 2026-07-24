import { test, expect } from '@playwright/test';

const now = Date.now();
const minutesAgo = (m: number) => now - m * 60_000;

// Level 2 (20m target), 0/3 completions. Two qualifying 15m Deep Clean reps get
// the user from Level 1 -> Level 2 via getStaminaTracking's own replay logic.
const seededState = {
  onboardingComplete: true,
  sessions: [
    {
      id: 's1',
      type: 'Focus',
      mode: 'Intense',
      depth: 'Deep',
      startTime: minutesAgo(600),
      endTime: minutesAgo(585),
      durationSeconds: 15 * 60,
      targetDurationMinutes: 15,
      goal: 'Seed rep 1',
      outcome: 'completed',
    },
    {
      id: 's2',
      type: 'Focus',
      mode: 'Intense',
      depth: 'Deep',
      startTime: minutesAgo(500),
      endTime: minutesAgo(485),
      durationSeconds: 15 * 60,
      targetDurationMinutes: 15,
      goal: 'Seed rep 2',
      outcome: 'completed',
    },
  ],
  preferences: {
    // Last saw the ladder at level 1 -> level 2's 20m target renders "Newly established".
    seenLadderLevel: 1,
  },
};

test('Plan screen shows chip role labels and dynamic stamina copy', async ({ page }) => {
  await page.addInitScript((state) => {
    window.localStorage.setItem(
      'tempo_user_state',
      JSON.stringify({ version: 1, state, ownerId: null }),
    );
  }, seededState);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('http://localhost:8173');

  const planSession = page.getByRole('button', { name: 'Plan session' });
  await expect(planSession).toBeVisible({ timeout: 30000 });
  await planSession.click();

  await expect(page.getByText('Plan rep', { exact: true })).toBeVisible({ timeout: 15000 });

  // Role label captions.
  await expect(page.getByText('Warm-up').first()).toBeVisible();
  await expect(page.getByText('Newly established')).toBeVisible();
  await expect(page.getByText('Next range')).toBeVisible();

  // Dynamic supporting copy default (recommended duration should land at/above the
  // 20m target with Deep effort selected by default per getFocusRecommendation).
  const copyLocator = page.locator('text=/This .*Deep rep advances Level|This is a warm-up rep/');
  await expect(copyLocator).toBeVisible();
  const initialCopy = await copyLocator.textContent();
  console.log('Initial stamina copy:', initialCopy);

  // Select the 10m duration chip (below target, role "warm-up") -> flips to the warm-up copy.
  await page.getByRole('button', { name: '10 minutes, warm-up' }).click();
  await expect(page.getByText(/This is a warm-up rep\. Your trained range stays at 20m\./)).toBeVisible();

  // Select the 30m duration chip (role "next range") with Deep effort -> advances copy.
  await page.getByRole('button', { name: /^30 minutes.*next range/ }).click();
  await expect(page.getByText(/This 30m Deep rep advances Level 3 if completed Clean or Returned\./)).toBeVisible();

  await page.screenshot({ path: 'tests/__screenshots__/plan-role-labels.png', fullPage: true });
});
