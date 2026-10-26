import { expect, test, type Page } from '@playwright/test';

// Level gate: a history that trained to Level 7 must read as Level 4 for a free
// user (Levels 5-9 locked, existing paywall), and as Level 7 for Premium.
// Ladder mirrors STAMINA_LEVELS: [planned minutes, reps to advance] for Levels 1-6.
const DAY_MS = 24 * 60 * 60 * 1000;
const LEVELS_1_TO_6: Array<[number, number]> = [[15, 2], [20, 3], [30, 3], [45, 4], [60, 5], [75, 5]];

function sessionsAtLevel7() {
  const sessions: Record<string, unknown>[] = [];
  let index = 0;
  for (const [minutes, reps] of LEVELS_1_TO_6) {
    for (let rep = 0; rep < reps; rep++) {
      const startTime = Date.now() - (60 - index) * DAY_MS;
      sessions.push({
        id: `seed-${index}`, type: 'Focus', mode: 'Moderate', depth: 'Deep',
        startTime, endTime: startTime + minutes * 60_000, durationSeconds: minutes * 60,
        targetDurationMinutes: minutes, goal: 'Seed', outcome: 'completed',
        actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [],
      });
      index++;
    }
  }
  return sessions;
}

function softenedSessionsFromLevel5() {
  const sessions = sessionsAtLevel7().slice(0, 12);
  const lastStartTime = Number(sessions[sessions.length - 1].startTime);
  for (let index = 0; index < 6; index++) {
    const startTime = lastStartTime + (index + 1) * DAY_MS;
    sessions.push({
      ...sessions[sessions.length - 1],
      id: `failed-${index}`,
      startTime,
      endTime: startTime + 60 * 60_000,
      durationSeconds: 60 * 60,
      targetDurationMinutes: 60,
      outcome: 'failed',
      actualEscapeRoute: 'None',
      unloggedEscape: 'No',
      pauses: [],
      rating: { focus: 'Poor', energyAfter: 'Drained', distraction: 'Low' },
    });
  }
  return sessions;
}

async function seed(page: Page, plan: 'free' | 'premium', sessions = sessionsAtLevel7()) {
  await page.addInitScript(({ sessions, plan }) => {
    localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 1,
      ownerId: null,
      state: {
        sessions,
        shutdownNotes: [],
        onboardingComplete: true,
        preferences: {
          onboardingPaywallChoice: plan === 'free' ? 'free' : 'annual',
          hasSeenRingCoachmark: true,
        },
      },
    }));
  }, { sessions, plan });
}

test.use({ viewport: { width: 375, height: 812 } });
test.setTimeout(240_000);

test('free user trained to Level 7 is shown at Level 4 with Levels 5-9 locked', async ({ page }) => {
  await seed(page, 'free');
  await page.goto('/');
  await page.getByRole('tab', { name: 'You' }).click();
  await expect(page.getByRole('button', { name: /Level 4, free tier max/ })).toBeVisible();
  await expect(page.getByText(/\/192 pts left today/)).toBeVisible();
  await expect(page.getByText('Levels 5–9 are part of Premium. Tap for the full level path.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Level 4, free tier max/ }).click();
  await expect(page.getByText('Levels 5–9 are part of Premium.', { exact: true })).toBeVisible();
  for (const [level, name, target] of [[5, 'Focused', '1h'], [6, 'Deep Work', '1h 15m'], [7, 'Expert', '1h 30m'], [8, 'Elite', '2h'], [9, 'Peak', '2h 30m']] as const) {
    await expect(page.getByRole('button', { name: `Level ${level}, ${name}, ${target} target. Unlock with Premium.` })).toBeVisible();
  }
  await page.screenshot({ path: 'test-results/level-gate-free-ladder.png' });
  await page.getByRole('button', { name: 'Level 5, Focused, 1h target. Unlock with Premium.' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/level-gate-free-locked-rows.png' });
});

test('the Level 4 Premium message remains the accessible name of its upgrade button', async ({ page }) => {
  await seed(page, 'free');
  await page.goto('/');
  await page.getByRole('tab', { name: 'You' }).click();
  await page.getByRole('button', { name: /Level 4, free tier max/ }).click();
  await expect(page.getByText('Level Progression', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Levels 5–9 are part of Premium.', exact: true })).toBeVisible();
});

test('locked level accessible names include the visible duration target and Premium action', async ({ page }) => {
  await seed(page, 'free');
  await page.goto('/');
  await page.getByRole('tab', { name: 'You' }).click();
  await page.getByRole('button', { name: /Level 4, free tier max/ }).click();
  await expect(page.getByText('Level Progression', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Level 5, Focused, 1h target. Unlock with Premium.', exact: true })).toBeVisible();
});

test('free user taps the Home ring, then a locked level opens the existing paywall', async ({ page }) => {
  await seed(page, 'free');
  await page.goto('/');
  await expect(page.getByText('Premium unlocks Levels 5–9')).toBeVisible();
  await page.getByRole('button', { name: 'Level 4 stamina ring. Tap to view level progression.' }).click();
  await page.getByRole('button', { name: 'Level 5, Focused, 1h target. Unlock with Premium.' }).click();
  await expect(page.getByText('Train your focus with better insights.')).toBeVisible();
  await page.screenshot({ path: 'test-results/level-gate-paywall.png' });
});

test('Premium user trained to Level 7 keeps Level 7 with no locked rows', async ({ page }) => {
  await seed(page, 'premium');
  await page.goto('/');
  await page.getByRole('tab', { name: 'You' }).click();
  const levelCard = page.getByRole('button', { name: /Level 7, .* range\. Open level progression\./ });
  await expect(levelCard).toBeVisible();
  await expect(page.getByText(/\/240 pts left today/)).toBeVisible();
  await levelCard.click();
  await expect(page.getByText('Level Progression', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Unlock with Premium/ })).toHaveCount(0);
  await expect(page.getByText('Levels 5–9 are part of Premium.', { exact: true })).toHaveCount(0);
});

test('free Focus Tank explanation uses the approved Level 4 cap copy', async ({ page }) => {
  await seed(page, 'free');
  await page.goto('/');
  await page.getByRole('button', { name: "View today's focus load breakdown." }).click();
  await expect(page.getByText("Today's Focus Load", { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Learn how the Focus Tank is calculated' }).click();
  await expect(page.getByText('What is the Focus Tank?')).toBeVisible();
  await expect(page.getByText('Free tier tops out at Level 4.', { exact: true })).toBeVisible();
  await expect(page.getByText('240 pts', { exact: true })).toHaveCount(0);
});

test('free user softened from Level 5 does not see a Re-earn target at the cap', async ({ page }) => {
  await seed(page, 'free', softenedSessionsFromLevel5());
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Level 4 stamina ring. Tap to view level progression.' })).toBeVisible();
  await expect(page.getByText(/Re-earn/)).toHaveCount(0);
});

test('free user at the cap reads the tier limit on Plan', async ({ page }) => {
  await seed(page, 'free');
  await page.goto('/');
  await page.getByRole('button', { name: 'Plan session' }).first().click();
  await expect(page.getByText('Free tier tops out at Level 4.', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/level-gate-free-plan-cap.png' });
});
