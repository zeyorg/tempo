import { expect, test, type Page } from '@playwright/test';

// TEM-320: the Rate screen names the comeback length, and the timer's comeback line stays on one line inside 375px.
const HAD_TO_GO_LABEL = "Had to go, life stuff. Escaped if you had an urge and didn't come back.";

test.use({ viewport: { width: 375, height: 812 } });
test.setTimeout(180_000);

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

// Leaves early through "Had to go" and lands on the Rate screen.
async function leaveToRate(page: Page) {
  await page.getByRole('button', { name: 'Leave early' }).click();
  await page.getByRole('button', { name: 'Leave rep' }).click();
  await expect(page.getByText('What happened?')).toBeVisible();
  await page.getByRole('button', { name: HAD_TO_GO_LABEL, exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save Rep', exact: true })).toBeVisible();
}

// Outcome of the latest stored rep: completed (Clean), returned, or failed (Escaped).
function latestSavedOutcome(page: Page) {
  return page.evaluate(() => {
    const { sessions = [] } = JSON.parse(localStorage.getItem('tempo_user_state') ?? '{}').state ?? {};
    return sessions.length ? sessions[sessions.length - 1].outcome : null;
  });
}

// The planned target the rep was started with, from the persisted rep snapshot.
function plannedTargetMinutes(page: Page) {
  return page.evaluate(() => {
    const snapshot = JSON.parse(localStorage.getItem('tempo_active_rep') ?? 'null');
    return snapshot?.sessionConfig?.targetDurationMinutes ?? snapshot?.targetMinutes ?? null;
  });
}

// Same rule as getMinimumReturnSeconds, written out here so the expectation is independent of the app code:
// 20% of the plan, never under 90 seconds and never over 5 minutes.
function neededMinutesText(targetMinutes: number): string {
  const minutes = Math.min(5, Math.max(1.5, targetMinutes * 0.2));
  return Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
}

test('a short return shows its length on Rate, and the timer comeback line stays on one line', async ({ page }) => {
  await startRepFromDashboard(page);
  await page.getByRole('button', { name: 'I want to escape. Start an urge surf' }).click();
  // The surf counts down 30 seconds before Return to task appears.
  const returnButton = page.getByRole('button', { name: 'Return to task', exact: true });
  await expect(returnButton).toBeVisible({ timeout: 60_000 });
  await returnButton.click();

  // The comeback is still short of the minimum, so the timer shows the time left before it banks.
  const timerLine = page.getByText(/^Stay focused (\d+ min|under a min) more · return in progress$/);
  await expect(timerLine).toBeVisible();
  const box = await timerLine.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(375);
  expect(box!.height).toBeLessThan(30);
  // RN-web renders this Text as a block (nowrap, ellipsis), so a truncated line has scrollWidth above clientWidth.
  // The clientWidth guard keeps the check from passing on an inline box, where both are 0.
  expect(await timerLine.evaluate(el => el.clientWidth)).toBeGreaterThan(0);
  expect(await timerLine.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);

  await leaveToRate(page);
  const target = await plannedTargetMinutes(page);
  expect(target, 'the planned target is in the persisted rep').toBeGreaterThan(0);
  await expect(page.getByText(new RegExp(`^Back on task \\d+\\.\\d min · needs ${neededMinutesText(target)} min$`))).toBeVisible();

  // A short return still saves as Escaped: the line is display only.
  await page.getByRole('button', { name: 'Save Rep', exact: true }).click();
  await expect.poll(() => latestSavedOutcome(page), { timeout: 10_000 }).toBe('failed');
});

test('a rep with no return says No return recorded on Rate', async ({ page }) => {
  await startRepFromDashboard(page);
  await leaveToRate(page);
  await expect(page.getByText('No return recorded', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save Rep', exact: true }).click();
  await expect.poll(() => latestSavedOutcome(page), { timeout: 10_000 }).toBe('completed');
});

test('a recovered rep marks the inferred comeback length as estimated on Rate', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('pageerror', error => browserErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });

  await page.addInitScript(() => {
    const startTime = Date.now() - 11 * 60 * 60 * 1000;
    localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 2,
      ownerId: null,
      state: { sessions: [], shutdownNotes: [], onboardingComplete: true },
    }));
    localStorage.setItem('tempo_active_rep', JSON.stringify({
      version: 1,
      ownerId: null,
      screen: 'timer',
      sessionConfig: {
        id: 'recovered-comeback-rep',
        type: 'Focus',
        mode: 'Moderate',
        depth: 'Deep',
        startTime,
        goal: 'Recovered rep',
      },
      repState: 'paused',
      accumulatedMs: 6 * 60 * 1000,
      runStartMs: null,
      pauses: [{
        type: 'urge',
        startTime: startTime + 2 * 60 * 1000,
        durationSeconds: 30,
        pausedAtElapsedSeconds: 120,
        returnedToFocusAtElapsedSeconds: 150,
      }],
      pauseStart: null,
      parkedThoughts: [],
      targetMinutes: 25,
      liveActivityId: null,
      idleNudgeId: null,
      leaveMirrorShown: false,
      leaveStart: null,
      selectedCategory: null,
      savedAt: Date.now(),
    }));
  });

  await page.goto('/');
  await expect(page.getByText('Unfinished rep found', { exact: true })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Review and save', exact: true }).click();

  const rateLine = page.getByText('Back on task 3.5 min (estimated) · needs 5 min', { exact: true });
  await expect(rateLine).toBeVisible();
  // Waits for the Rate screen's slide-in from the right to finish before the screenshot and bounds checks.
  await expect.poll(async () => (await rateLine.boundingBox())?.x ?? Infinity).toBeLessThan(50);
  await page.screenshot({ path: 'test-results/tem320-recovered-rate.png' });
  const box = await rateLine.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(375);
  expect(box!.y + box!.height).toBeLessThanOrEqual(812);
  expect(browserErrors).toEqual([]);
});

test('a deliberate finish after a short return says it finished on Rate, and saves Returned', async ({ page }) => {
  const externalRequests: string[] = [];
  await page.route('**/*', async route => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.hostname === '127.0.0.1' || requestUrl.hostname === 'localhost') {
      await route.continue();
      return;
    }
    externalRequests.push(requestUrl.origin);
    await route.abort();
  });

  await startRepFromDashboard(page);
  await page.getByRole('button', { name: 'I want to escape. Start an urge surf' }).click();
  const returnButton = page.getByRole('button', { name: 'Return to task', exact: true });
  await expect(returnButton).toBeVisible({ timeout: 60_000 });
  await returnButton.click();

  // The return is still short of the minimum, but a deliberate finish after an urge saves Returned.
  const finishEarly = page.getByRole('button', { name: "I'm done early. Finish the rep now", exact: true });
  const sheetTitle = page.getByText('Finish this rep early?', { exact: true });
  const subSixtyWarning = page.getByText(/^Under 60 s\./);
  await finishEarly.click();
  // Under 60 s the first tap only shows the warning; the second tap opens the sheet.
  await expect(sheetTitle.or(subSixtyWarning)).toBeVisible();
  if (await subSixtyWarning.isVisible()) await finishEarly.click();
  await expect(sheetTitle).toBeVisible();

  const dialog = page.getByRole('dialog', { name: 'Finish this rep early?' });
  const finishButton = dialog.getByRole('button', { name: 'Finish rep', exact: true });
  const keepGoingButton = dialog.getByRole('button', { name: 'Keep going', exact: true });
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(finishButton).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(keepGoingButton).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(finishButton).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(keepGoingButton).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(finishButton).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(finishEarly).toBeFocused();

  await finishEarly.click();
  await expect(subSixtyWarning).toBeVisible();
  await finishEarly.click();
  await expect(dialog).toBeVisible();
  await expect(finishButton).toBeFocused();
  const finishButtonBox = await finishButton.boundingBox();
  expect(finishButtonBox).not.toBeNull();
  await page.mouse.move(20, 200);
  await page.mouse.down();
  await page.mouse.move(finishButtonBox!.x + finishButtonBox!.width / 2, finishButtonBox!.y + finishButtonBox!.height / 2);
  await page.mouse.up();
  await expect(dialog).toBeVisible();
  await page.mouse.click(20, 200);
  await expect(dialog).toHaveCount(0);
  await expect(finishEarly).toBeFocused();

  await finishEarly.click();
  await expect(subSixtyWarning).toBeVisible();
  await finishEarly.click();
  await expect(dialog).toBeVisible();
  await expect(finishButton).toBeFocused();
  await finishButton.click();

  await expect(page.getByRole('button', { name: 'Save Rep', exact: true })).toBeVisible();
  await expect(page.getByText(/^Finished · back on task \d+\.\d min$/)).toBeVisible();
  await page.getByRole('button', { name: 'Save Rep', exact: true }).click();
  await expect.poll(() => latestSavedOutcome(page), { timeout: 10_000 }).toBe('returned');
  expect(externalRequests).toEqual([]);
});
