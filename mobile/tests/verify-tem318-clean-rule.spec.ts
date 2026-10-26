import { expect, test, type Page } from '@playwright/test';

// TEM-318: Clean needs no urge and no named escape route, on Rate Session and in
// Reps -> Edit. A blocked Clean stays visible but disabled, with the hint.
// Escaped and Returned are not governed by the rule.
const HINT = 'Clean needs no urges or escape routes.';

test.use({ viewport: { width: 375, height: 812 } });

type OutcomeLabel = 'Clean' | 'Returned' | 'Escaped';

function outcomeButton(page: Page, label: OutcomeLabel) {
  return page.getByRole('button', { name: label, exact: true });
}

async function expectEnabled(page: Page, label: OutcomeLabel) {
  await expect(outcomeButton(page, label)).not.toHaveAttribute('aria-disabled', 'true');
}

async function expectDisabled(page: Page, label: OutcomeLabel) {
  await expect(outcomeButton(page, label)).toHaveAttribute('aria-disabled', 'true');
  await expect(outcomeButton(page, label)).toHaveCSS('opacity', '0.45');
}

// The picker marks the chosen outcome with its label colour; unchosen labels carry text-ink-faint.
async function expectChosen(page: Page, label: OutcomeLabel) {
  await expect(outcomeButton(page, label).locator('div')).not.toHaveClass(/text-ink-faint/);
}

async function expectNotChosen(page: Page, label: OutcomeLabel) {
  await expect(outcomeButton(page, label).locator('div')).toHaveClass(/text-ink-faint/);
}

async function expectHint(page: Page, shown: boolean) {
  const hint = page.getByText(HINT, { exact: true });
  if (shown) await expect(hint).toBeVisible();
  else await expect(hint).toHaveCount(0);
}

// Seeds an unsaved timer rep that reached Rate Session (same shape as verify-rate-discard.spec.ts).
async function seedRateRep(page: Page, withUrge: boolean) {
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
        id: 'tem318-rate-rep',
        type: 'Focus',
        mode: 'Moderate',
        depth: 'Deep',
        startTime,
        durationSeconds: 1200,
        targetDurationMinutes: 25,
        goal: 'TEM318 rate rep',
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

async function openRate(page: Page, withUrge: boolean) {
  await seedRateRep(page, withUrge);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Save Rep', exact: true })).toBeVisible({ timeout: 20_000 });
}

async function storedSession(page: Page, id: string) {
  return page.evaluate((sessionId: string) => {
    const raw = localStorage.getItem('tempo_user_state');
    const sessions = raw ? JSON.parse(raw).state?.sessions ?? [] : [];
    return sessions.find((session: { id: string }) => session.id === sessionId) ?? null;
  }, id);
}

// Seeds one saved rep for the Log -> Edit path. The start is 9:00 today so it stays in the Log day view.
async function seedSavedRep(page: Page, rep: Record<string, unknown>) {
  const start = new Date();
  start.setHours(9, 0, 0, 0);
  const startTime = start.getTime();
  const session = {
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + 25 * 60_000,
    durationSeconds: 25 * 60,
    targetDurationMinutes: 25,
    pauses: [],
    ...rep,
  };
  await page.addInitScript((sessions) => {
    localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 2,
      ownerId: null,
      state: {
        sessions,
        shutdownNotes: [],
        onboardingComplete: true,
        repCategories: [{ id: 'work', name: 'Work', color: '#a37a4f', sortOrder: 0, updatedAt: 0 }],
      },
    }));
  }, [session]);
}

async function openEditFor(page: Page, goal: string) {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'Reps' })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('tab', { name: 'Reps' }).click();
  await page.getByRole('button', { name: new RegExp(goal) }).first().click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByText('Status', { exact: true })).toBeVisible();
}

test('Rate: a rep with no urge and no escape route can still be saved as Clean', async ({ page }) => {
  await openRate(page, false);
  await expectEnabled(page, 'Clean');
  await expectChosen(page, 'Clean');
  await expectHint(page, false);
  await page.getByRole('button', { name: 'Save Rep', exact: true }).click();
  await expect.poll(async () => (await storedSession(page, 'tem318-rate-rep'))?.outcome).toBe('completed');
});

test('Rate: clearing an escape route makes Clean available but does not select it', async ({ page }) => {
  await openRate(page, false);
  await page.getByRole('button', { name: 'Add an escape route', exact: true }).click();
  await page.getByRole('button', { name: 'Phone', exact: true }).click();
  await expectDisabled(page, 'Clean');
  await expectHint(page, true);
  await expectChosen(page, 'Escaped');
  await expectEnabled(page, 'Returned');
  await expectEnabled(page, 'Escaped');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expectEnabled(page, 'Clean');
  await expectNotChosen(page, 'Clean');
  await expectChosen(page, 'Escaped');
  await expectHint(page, false);
  await outcomeButton(page, 'Clean').click();
  await expectChosen(page, 'Clean');
});

test('Rate: a manual Clean pick stays retired after a route is cleared until the user taps Clean again', async ({ page }) => {
  await openRate(page, false);
  await outcomeButton(page, 'Escaped').click();
  await outcomeButton(page, 'Clean').click();
  await expectChosen(page, 'Clean');
  await page.getByRole('button', { name: 'Add an escape route', exact: true }).click();
  await page.getByRole('button', { name: 'Phone', exact: true }).click();
  await expectDisabled(page, 'Clean');
  await expectChosen(page, 'Escaped');
  await expectHint(page, true);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expectNotChosen(page, 'Clean');
  await expectChosen(page, 'Escaped');
  await expectHint(page, false);
  await outcomeButton(page, 'Clean').click();
  await expectChosen(page, 'Clean');
});

test('Rate: a rep with an urge cannot be saved as Clean, and Returned can be picked without a recorded return', async ({ page }) => {
  await openRate(page, true);
  await expectDisabled(page, 'Clean');
  await expectHint(page, true);
  await expectChosen(page, 'Escaped');
  await expectEnabled(page, 'Returned');
  await expectEnabled(page, 'Escaped');
  await outcomeButton(page, 'Returned').click();
  await expectChosen(page, 'Returned');
  await expectNotChosen(page, 'Escaped');
  await expectNotChosen(page, 'Clean');
  await expect(page.getByText('Finished without a recorded return', { exact: true })).toBeVisible();
});

test('Rate: removing the last urge from a recovered rep allows Clean without selecting it', async ({ page }) => {
  const startTime = Date.now() - 11 * 60 * 60 * 1000;
  const savedAt = startTime + 11 * 60 * 1000;
  await page.addInitScript(({ startTime, savedAt }) => {
    localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 1,
      ownerId: null,
      state: {
        sessions: [],
        shutdownNotes: [],
        onboardingComplete: true,
        repCategories: [{ id: 'work', name: 'Work', color: '#a37a4f', sortOrder: 0, updatedAt: 0 }],
      },
    }));
    localStorage.setItem('tempo_active_rep', JSON.stringify({
      version: 1,
      ownerId: null,
      screen: 'timer',
      sessionConfig: { id: 'tem318-stale-rep', type: 'Focus', mode: 'Moderate', depth: 'Deep', startTime, goal: 'TEM318 stale rep', category: 'Work' },
      repState: 'running',
      accumulatedMs: 10 * 60 * 1000,
      runStartMs: savedAt - 60 * 1000,
      pauses: [],
      pauseStart: null,
      parkedThoughts: [],
      targetMinutes: 25,
      liveActivityId: null,
      savedAt,
    }));
  }, { startTime, savedAt });
  await page.goto('/');
  await page.getByRole('button', { name: 'Review and save' }).click();
  await expect(page.getByRole('button', { name: 'Save to history' })).toBeVisible();
  await expectEnabled(page, 'Clean');
  await expectChosen(page, 'Clean');
  await page.getByRole('button', { name: 'Add an urge' }).click();
  await expectDisabled(page, 'Clean');
  await expectHint(page, true);
  await expectChosen(page, 'Returned');
  await page.getByRole('button', { name: 'Remove an urge' }).click();
  await expectEnabled(page, 'Clean');
  await expectNotChosen(page, 'Clean');
  await expectChosen(page, 'Escaped');
  await expectHint(page, false);
  await outcomeButton(page, 'Clean').click();
  await expectChosen(page, 'Clean');
});

test('Edit: a rep with an urge cannot be changed to Clean, and Returned and Escaped stay available', async ({ page }) => {
  await seedSavedRep(page, {
    id: 'tem318-edit-urge',
    goal: 'TEM318 urge rep',
    outcome: 'returned',
    pauses: [{ type: 'urge', startTime: Date.now() - 4 * 60 * 60 * 1000, durationSeconds: 30, pausedAtElapsedSeconds: 300, returnedToFocusAtElapsedSeconds: 330 }],
  });
  await openEditFor(page, 'TEM318 urge rep');
  await expectDisabled(page, 'Clean');
  await expectHint(page, true);
  await expectChosen(page, 'Returned');
  await expectEnabled(page, 'Returned');
  await expectEnabled(page, 'Escaped');
});

test('Edit: a rep with an escape route cannot be changed to Clean', async ({ page }) => {
  await seedSavedRep(page, {
    id: 'tem318-edit-route',
    goal: 'TEM318 route rep',
    outcome: 'failed',
    actualEscapeRoute: 'Phone',
    actualEscapeRoutes: ['Phone'],
  });
  await openEditFor(page, 'TEM318 route rep');
  await expectDisabled(page, 'Clean');
  await expectHint(page, true);
  await expectChosen(page, 'Escaped');
});

test('Edit: a legacy Clean rep with an urge stays Clean', async ({ page }) => {
  await seedSavedRep(page, {
    id: 'tem318-edit-legacy-clean',
    goal: 'TEM318 legacy clean',
    outcome: 'completed',
    pauses: [{ type: 'urge', startTime: Date.now() - 4 * 60 * 60 * 1000, durationSeconds: 30, pausedAtElapsedSeconds: 300 }],
  });
  await openEditFor(page, 'TEM318 legacy clean');
  await expectEnabled(page, 'Clean');
  await expectChosen(page, 'Clean');
  await expectHint(page, false);
});

test('Edit: a rep with no urge and no escape route can be saved as Clean', async ({ page }) => {
  await seedSavedRep(page, {
    id: 'tem318-edit-plain',
    goal: 'TEM318 plain escaped',
    outcome: 'failed',
  });
  await openEditFor(page, 'TEM318 plain escaped');
  await expectEnabled(page, 'Clean');
  await expectHint(page, false);
  await outcomeButton(page, 'Clean').click();
  await expectChosen(page, 'Clean');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect.poll(async () => (await storedSession(page, 'tem318-edit-plain'))?.outcome).toBe('completed');
});

// R2-Q57 fixture: a stored Returned with an unrecorded urge the legacy wall-clock rule would score Escaped,
// so an unchanged outcome must not be re-judged on save.
test('Edit: a stored Returned rep with an unrecorded urge saves without a new return check', async ({ page }) => {
  await seedSavedRep(page, {
    id: 'tem318-edit-stored-returned',
    goal: 'TEM318 stored returned',
    outcome: 'returned',
    durationSeconds: 500,
    endTime: undefined,
    pauses: [{ type: 'urge', startTime: Date.now() - 2 * 60 * 60 * 1000, durationSeconds: 30, pausedAtElapsedSeconds: 400 }],
  });
  await openEditFor(page, 'TEM318 stored returned');
  await expectChosen(page, 'Returned');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  // A refused save keeps the edit form open, so the form closing shows the save went through.
  await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toHaveCount(0);
});

test('Edit: picking Returned on a stored Escaped rep with no recorded return saves Returned (override)', async ({ page }) => {
  await seedSavedRep(page, {
    id: 'tem318-edit-new-returned',
    goal: 'TEM318 new returned pick',
    outcome: 'failed',
    durationSeconds: 500,
    endTime: undefined,
    pauses: [{ type: 'urge', startTime: Date.now() - 2 * 60 * 60 * 1000, durationSeconds: 30, pausedAtElapsedSeconds: 400 }],
  });
  await openEditFor(page, 'TEM318 new returned pick');
  await outcomeButton(page, 'Returned').click();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  // A refused save keeps the edit form open, so the form closing shows the save went through.
  await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tempo_user_state') || '{}').state?.sessions?.[0]?.outcome)).toBe('returned');
});
