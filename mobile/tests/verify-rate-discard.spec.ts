import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 } });

// Seeds an unsaved timer rep that reached Rate Session, the same shape the
// app writes when a rep ends. The optional urge block decides whether the
// rep counts as having had an urge.
async function seedRateRep(page: import('@playwright/test').Page, withUrge: boolean) {
  const startTime = Date.now() - 20 * 60 * 1000;
  await page.addInitScript(({ startTime, withUrge }) => {
    localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 2,
      ownerId: null,
      state: {
        sessions: [],
        shutdownNotes: [],
        onboardingComplete: true,
        repCategories: [{ id: 'work', name: 'Work', color: '#a37a4f', sortOrder: 0, updatedAt: 0 }],
      },
    }));
    const pauses = withUrge
      ? [{ type: 'urge', startTime: startTime + 60_000, durationSeconds: 30, pausedAtElapsedSeconds: 60 }]
      : [];
    localStorage.setItem('tempo_active_rep', JSON.stringify({
      version: 1,
      ownerId: null,
      screen: 'rate',
      sessionConfig: {
        id: 'discard-rate-rep',
        type: 'Focus',
        mode: 'Moderate',
        depth: 'Deep',
        startTime,
        durationSeconds: 1200,
        targetDurationMinutes: 25,
        goal: 'Draft the launch plan',
        category: 'Work',
        pauses,
        parkedThoughts: [],
      },
      repState: 'paused',
      accumulatedMs: 20 * 60 * 1000,
      runStartMs: null,
      pauses,
      pauseStart: null,
      parkedThoughts: [],
      targetMinutes: 25,
      liveActivityId: null,
      savedAt: Date.now(),
    }));
  }, { startTime, withUrge });
}

test('Rate offers Discard rep only for a rep with no urge, and it leaves no saved rep behind', async ({ page }) => {
  await seedRateRep(page, false);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Save Rep' })).toBeVisible({ timeout: 20_000 });
  const discard = page.getByRole('button', { name: 'Discard rep' });
  await expect(discard).toBeVisible();
  await expect(page.getByText('Discard rep', { exact: true })).toHaveCSS('color', 'rgb(194, 56, 10)'); // rust token #c2380a

  // Keep rep is the default: cancelling must not touch the rep.
  await discard.click();
  await expect(page.getByText('Discard this rep?')).toBeVisible();
  await page.getByRole('button', { name: 'Keep rep' }).click();
  await expect(page.getByText('Discard this rep?')).toHaveCount(0);
  await expect(discard).toBeVisible();

  // Confirm discards: the saved rep is cleared and nothing is recorded.
  await discard.click();
  await expect(page.getByText('Discard this rep?')).toBeVisible();
  await page.getByRole('button', { name: 'Discard rep', exact: true }).last().click();
  await expect.poll(async () => page.evaluate(() => localStorage.getItem('tempo_active_rep'))).toBeNull();
  const sessions = await page.evaluate(() => JSON.parse(localStorage.getItem('tempo_user_state') ?? '{}').state?.sessions ?? []);
  expect(sessions).toHaveLength(0);
});

test('Rate hides Discard rep for a rep that had an urge', async ({ page }) => {
  await seedRateRep(page, true);
  await page.goto('/');
  // Positive control: the Rate screen is up, so the absence check below is meaningful.
  await expect(page.getByRole('button', { name: 'Save Rep' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Discard rep' })).toHaveCount(0);
});
