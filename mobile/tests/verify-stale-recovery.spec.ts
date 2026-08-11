import { expect, test } from '@playwright/test';

const PORT = 8173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

test.use({ viewport: { width: 375, height: 812 } });

test('stale rep survives reload and opens the full recovery editor', async ({ page }) => {
  const now = Date.now();
  const startTime = now - 11 * 60 * 60 * 1000;
  const savedAt = startTime + 5 * 60 * 1000;
  await page.addInitScript(({ startTime, savedAt }) => {
    localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 1,
      ownerId: null,
      state: {
        sessions: [],
        shutdownNotes: [],
        onboardingComplete: true,
        repCategories: [
          { id: 'work', name: 'Work', color: '#a37a4f', sortOrder: 0, updatedAt: 0 },
          { id: 'study', name: 'Study', color: '#5c8567', sortOrder: 1, updatedAt: 0 },
        ],
      },
    }));
    localStorage.setItem('tempo_active_rep', JSON.stringify({
      version: 1,
      screen: 'timer',
      sessionConfig: {
        id: 'stale-browser-rep',
        type: 'Focus',
        mode: 'Moderate',
        depth: 'Deep',
        startTime,
        goal: 'Draft the launch plan',
        category: 'Work',
      },
      repState: 'running',
      accumulatedMs: 4 * 60 * 1000,
      runStartMs: savedAt - 60 * 1000,
      pauses: [],
      pauseStart: null,
      parkedThoughts: [],
      targetMinutes: 25,
      liveActivityId: null,
      savedAt,
    }));
  }, { startTime, savedAt });

  await page.goto(BASE_URL);
  await expect(page.getByText('Unfinished rep found')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel('Recorded time 5m')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Unfinished rep found')).toBeVisible({ timeout: 20_000 });
  const reviewButton = page.getByRole('button', { name: 'Review and save' });
  await expect(reviewButton).toBeInViewport();
  await expect(reviewButton).toHaveCSS('background-color', 'rgb(163, 48, 40)');
  await page.screenshot({ path: 'test-results/stale-recovery-prompt.png', fullPage: true });

  await reviewButton.click();
  const saveButton = page.getByRole('button', { name: 'Save to history' });
  await expect(saveButton).toBeVisible();
  await expect(saveButton).toHaveCSS('background-color', 'rgb(163, 48, 40)');
  await expect(page.getByText('Name this rep')).toBeVisible();
  await expect(page.getByLabel('Target hours')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Work', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add an urge' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit duration' }).click();
  await expect(page.getByLabel('Actual duration minutes')).toHaveValue('5');
  await page.getByLabel('Actual duration minutes').fill('6');
  await page.getByLabel('Rep name').fill('Recovered launch planning');
  await page.getByLabel('Target minutes').fill('5');
  await page.getByRole('button', { name: 'Study', exact: true }).click();
  await page.getByRole('button', { name: 'Add an urge' }).click();
  await page.getByRole('button', { name: 'Returned', exact: true }).click();
  await page.getByRole('button', { name: 'Add reflection' }).click();
  await page.getByLabel('Reflection note').fill('Came back after checking the outline.');
  await page.screenshot({ path: 'test-results/stale-recovery-editor.png', fullPage: true });

  await saveButton.click();
  await expect.poll(async () => page.evaluate(() => {
    const raw = localStorage.getItem('tempo_user_state');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed.state.sessions.find((session: { id: string }) => session.id === 'stale-browser-rep') ?? null;
  })).toMatchObject({
    goal: 'Recovered launch planning',
    durationSeconds: 360,
    targetDurationMinutes: 5,
    category: 'Study',
    outcome: 'returned',
    isManual: true,
    recoveredFromStaleRep: true,
    reflectionNote: 'Came back after checking the outline.',
  });
  await expect.poll(async () => page.evaluate(() => localStorage.getItem('tempo_active_rep'))).toBeNull();
});
