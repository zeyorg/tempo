import { expect, test, type Page } from '@playwright/test';

// TEM-317: "Had to go" on the leave screen shows the new caption, and the saved rep gets the outcome the rule derives.
const CAPTION = "Escaped if you had an urge and didn't come back.";
const HAD_TO_GO_LABEL = `Had to go, life stuff. ${CAPTION}`;

test.use({ viewport: { width: 375, height: 812 } });

async function startRepFromDashboard(page: Page) {
  await page.addInitScript(() => {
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
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Start your first rep' }).click();
  for (const item of ['Do Not Disturb on', 'Close distracting apps', 'Desk cleared', 'Take 3 deep breaths']) {
    await page.getByRole('button', { name: item, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Start Rep', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Leave early' })).toBeVisible({ timeout: 60_000 });
}

// Leaves early through "Had to go" and saves the rep from the Rate screen.
async function leaveWithHadToGoAndSave(page: Page) {
  await page.getByRole('button', { name: 'Leave early' }).click();
  await page.getByRole('button', { name: 'Leave rep' }).click();
  await expect(page.getByText('What happened?')).toBeVisible();
  const option = page.getByRole('button', { name: HAD_TO_GO_LABEL, exact: true });
  await expect(option).toHaveCount(1);
  await expect(option.getByText(CAPTION, { exact: true })).toBeVisible();
  await option.click();
  await page.getByRole('button', { name: 'Save Rep', exact: true }).click();
}

// Outcome of the latest stored rep. Stored values are RepOutcome: completed (Clean), returned, failed (Escaped).
function latestSavedOutcome(page: Page) {
  return page.evaluate(() => {
    const { sessions = [] } = JSON.parse(localStorage.getItem('tempo_user_state') ?? '{}').state ?? {};
    return sessions.length ? sessions[sessions.length - 1].outcome : null;
  });
}

test('no urge: Had to go saves a completed (Clean) rep', async ({ page }) => {
  await startRepFromDashboard(page);
  await leaveWithHadToGoAndSave(page);
  await expect.poll(() => latestSavedOutcome(page), { timeout: 10_000 }).toBe('completed');
});

// The bundled pause fix: an open Pause is a valid pause, not an urge, so leaving during it stays Clean.
test('valid pause: Had to go saves a completed (Clean) rep, not an urge', async ({ page }) => {
  await startRepFromDashboard(page);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await leaveWithHadToGoAndSave(page);
  await expect.poll(() => latestSavedOutcome(page), { timeout: 10_000 }).toBe('completed');
});

test('urge with no return: Had to go saves a failed (Escaped) rep', async ({ page }) => {
  await startRepFromDashboard(page);
  const manualUrge = page.getByRole('button', { name: 'I want to escape. Start an urge surf' });
  await expect(manualUrge).toBeVisible();
  await expect(manualUrge.getByText('Timer pauses; no focus time comes off.', { exact: true })).toBeVisible();
  await manualUrge.click();
  await leaveWithHadToGoAndSave(page);
  await expect.poll(() => latestSavedOutcome(page), { timeout: 10_000 }).toBe('failed');
});
