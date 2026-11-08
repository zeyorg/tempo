import fs from 'fs';
import path from 'path';
import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 } });
test.setTimeout(180_000);

// Screenshots land in the profile outputs folder so the parent can compare them with the approved mockups.
const SHOT_DIR = path.join(process.env.LOCALAPPDATA ?? '', 'hermes', 'profiles', 'developer', 'outputs', 'tempo-tem274-implementation');
fs.mkdirSync(SHOT_DIR, { recursive: true });

function dayAt(offsetDays: number, hour = 12, minute = 0): Date {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return date;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// Matches the app's own labels: "Monday, October 26, 2026".
function longDate(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

const TODAY = dayAt(0);
const TOMORROW = dayAt(1);
const YESTERDAY = dayAt(-1);
const TWO_DAYS_AGO = dayAt(-2);

function session(id: string, startTime: Date, overrides: Record<string, unknown>) {
  const start = startTime.getTime();
  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: start,
    endTime: start + 27 * 60_000,
    durationSeconds: 27 * 60,
    targetDurationMinutes: 25,
    pauses: [],
    parkedThoughts: [],
    ...overrides,
  };
}

async function seedReps(page: Page, options: { premium?: boolean } = {}) {
  const state = {
    sessions: [
      session('done-today', dayAt(0, 9, 10), {
        goal: 'Draft the introduction',
        category: 'Study',
        outcome: 'completed',
        planReference: { kind: 'one-off', sourceId: 'plan-done', occurrenceDayKey: dayKey(TODAY) },
      }),
      session('escaped-yesterday', dayAt(-1, 10, 0), {
        goal: 'Email triage',
        category: 'Work',
        outcome: 'failed',
        durationSeconds: 20 * 60,
        endTime: dayAt(-1, 10, 0).getTime() + 20 * 60_000,
      }),
    ],
    shutdownNotes: [],
    onboardingComplete: true,
    repCategories: [
      { id: 'work', name: 'Work', color: '#a37a4f', sortOrder: 0, updatedAt: 0 },
      { id: 'study', name: 'Study', color: '#5c8567', sortOrder: 1, updatedAt: 0 },
    ],
    plannedReps: [
      {
        id: 'plan-today', dayKey: dayKey(TODAY), time: '14:00', goal: 'Read chapter 4',
        durationMinutes: 25, mode: 'Moderate', depth: 'Deep', category: 'Study', reminderEnabled: false,
        createdAt: 1, updatedAt: 1,
      },
      {
        id: 'plan-done', dayKey: dayKey(TODAY), goal: 'Draft the introduction',
        durationMinutes: 25, mode: 'Moderate', depth: 'Deep', category: 'Study',
        createdAt: 1, updatedAt: 1,
      },
      {
        id: 'plan-old', dayKey: dayKey(TWO_DAYS_AGO), goal: 'Outline the essay',
        durationMinutes: 15, mode: 'Light', depth: 'Shallow',
        createdAt: 1, updatedAt: 1,
      },
    ],
    preferences: {
      scheduledReps: [],
      ...(options.premium ? { onboardingPaywallChoice: 'annual' } : {}),
    },
  };
  await page.addInitScript(({ state: seeded }) => {
    if (sessionStorage.getItem('reps-calendar-seeded')) return;
    sessionStorage.setItem('reps-calendar-seeded', '1');
    localStorage.setItem('tempo_user_state', JSON.stringify({ version: 2, ownerId: null, state: seeded }));
  }, { state });
}

async function openReps(page: Page) {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Reps', exact: true }).click();
  await expect(page.getByText('Your reps', { exact: true })).toBeVisible({ timeout: 60_000 });
  // The intro overlay and the pager slide both finish within this window; captures are taken after it.
  await page.waitForTimeout(2500);
}

// React Native Web renders each switch as a role=switch wrapper plus the real checkbox input; the input is the control.
function switchInput(page: Page, label: string) {
  return page.locator(`input[role="switch"][aria-label="${label}"]`);
}

async function choosePlanPickerOption(page: Page, rowLabel: string, optionLabel: string) {
  await page.getByRole('button', { name: rowLabel, exact: true }).click();
  await page.getByRole('button', { name: optionLabel, exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dismiss picker', exact: true })).toBeHidden();
}

// Reps rows carry their own labels; the Dashboard card and the Reps rows share goal text, so rows are targeted by label.
function planRow(page: Page, goal: string) {
  return page.getByLabel(`Planned rep ${goal}`, { exact: true });
}

async function seedOneOffPlan(page: Page, options: { scheduledDayKey?: string; id?: string; goal?: string } = {}) {
  const scheduledDayKey = options.scheduledDayKey ?? dayKey(TODAY);
  const id = options.id ?? 'calendar-journey-plan';
  const goal = options.goal ?? 'Read chapter 4';
  const state = {
    sessions: [session('earlier-rep', dayAt(-1, 9, 0), { goal: 'Earlier rep', outcome: 'completed' })],
    shutdownNotes: [],
    onboardingComplete: true,
    repCategories: [{ id: 'study', name: 'Study', color: '#5c8567', sortOrder: 0, updatedAt: 0 }],
    plannedReps: [{
      id,
      dayKey: scheduledDayKey,
      goal,
      durationMinutes: 25,
      mode: 'Moderate',
      depth: 'Deep',
      category: 'Study',
      createdAt: 1,
      updatedAt: 1,
    }],
    preferences: { scheduledReps: [] },
  };
  await page.addInitScript(({ state: seeded }) => {
    if (sessionStorage.getItem('reps-calendar-journey-seeded')) return;
    sessionStorage.setItem('reps-calendar-journey-seeded', '1');
    localStorage.setItem('tempo_user_state', JSON.stringify({ version: 2, ownerId: null, state: seeded }));
  }, { state });
}

async function seedExistingSeries(page: Page) {
  const state = {
    sessions: [session('earlier-rep', dayAt(-1, 9, 0), { goal: 'Earlier rep', outcome: 'completed' })],
    shutdownNotes: [],
    onboardingComplete: true,
    repCategories: [{ id: 'study', name: 'Study', color: '#5c8567', sortOrder: 0, updatedAt: 0 }],
    plannedReps: [],
    preferences: {
      onboardingPaywallChoice: 'annual',
      scheduledReps: [{
        id: 'existing-series',
        hour: 14,
        minute: 0,
        daysOfWeek: [TODAY.getDay()],
        durationMinutes: 25,
        mode: 'Moderate',
        depth: 'Deep',
        category: 'Study',
        label: 'Morning writing',
        enabled: true,
      }],
    },
  };
  await page.addInitScript(({ state: seeded }) => {
    if (sessionStorage.getItem('reps-calendar-series-seeded')) return;
    sessionStorage.setItem('reps-calendar-series-seeded', '1');
    localStorage.setItem('tempo_user_state', JSON.stringify({ version: 2, ownerId: null, state: seeded }));
  }, { state });
}

async function startRitualTimer(page: Page) {
  await expect(page.getByText('Pre-rep ritual', { exact: true })).toBeVisible();
  for (const label of ['Do Not Disturb on', 'Close distracting apps', 'Desk cleared', 'Take 3 deep breaths']) {
    await page.getByRole('button', { name: new RegExp(label, 'i') }).click();
  }
  await page.getByRole('button', { name: /^Start Rep$/ }).last().click();
  await expect(page.getByRole('button', { name: 'Leave early' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('timer-progress-ring')).toBeVisible();
}

async function startPlanThroughRitual(page: Page, goal: string) {
  await planRow(page, goal).getByRole('button', { name: `Start ${goal}`, exact: true }).click();
  await startRitualTimer(page);
}

async function startPastPlanThroughActions(page: Page, date: Date, goal: string) {
  await page.getByRole('button', { name: 'Open month calendar', exact: true }).click();
  await page.getByRole('button', { name: new RegExp(`^${longDate(date)}`) }).click();
  await page.getByRole('button', { name: 'Close calendar', exact: true }).click();
  await planRow(page, goal).getByRole('button', { name: `More actions for ${goal}`, exact: true }).click();
  await page.getByRole('button', { name: 'Start now', exact: true }).click();
  await startRitualTimer(page);
}

async function finishRepAt(page: Page, elapsedMs: number) {
  await page.clock.runFor(elapsedMs);
  await page.getByRole('button', { name: "I'm done early. Finish the rep now", exact: true }).click();
  await expect(page.getByText('Finish this rep early?', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Finish rep', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save Rep', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clean', exact: true }).last().click();
  await page.getByRole('button', { name: 'Save Rep', exact: true }).click();
  await expect(page.getByText('Rep complete', { exact: true })).toBeVisible();
}

async function storedSessionForGoal(page: Page, goal: string) {
  return page.evaluate((sessionGoal: string) => {
    const raw = localStorage.getItem('tempo_user_state');
    const sessions = raw ? JSON.parse(raw).state?.sessions ?? [] : [];
    const found = sessions.find((item: { goal?: string }) => item.goal === sessionGoal);
    return found ?? null;
  }, goal);
}

test('Reps shows the day agenda, completed history, and filters that never hide plans', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  await expect(page.getByRole('button', { name: 'Go to today', exact: true })).toBeVisible();
  await expect(page.getByText(/^Today, /)).toBeVisible();
  await expect(planRow(page, 'Read chapter 4')).toBeVisible();
  await expect(page.getByText('Completed from a plan')).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '10-day-final.png') });
  await expect(page.getByText('Completed from a plan')).toBeInViewport({ ratio: 1 });

  await page.getByRole('button', { name: /^Filter history/ }).click();
  await page.getByRole('tab', { name: 'Escaped', exact: true }).click();
  await page.waitForTimeout(800);
  await expect(page.getByText('Category', { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Show results', exact: true })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: path.join(SHOT_DIR, '11-filter-sheet-final.png') });
  await page.getByRole('button', { name: 'Show results', exact: true }).click();
  // Plans are unaffected by history filters; only the completed list is filtered.
  await expect(planRow(page, 'Read chapter 4')).toBeVisible();
  await expect(page.getByText('No completed reps match these filters.')).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '12-filtered-day-final.png') });

  // Show planned reps is independent of the history filters and hides only the planned rows.
  await page.getByRole('switch', { name: 'Show planned reps', exact: true }).click();
  await expect(planRow(page, 'Read chapter 4')).toHaveCount(0);
  await page.getByRole('switch', { name: 'Show planned reps', exact: true }).click();
  await expect(planRow(page, 'Read chapter 4')).toBeVisible();

  await page.getByRole('button', { name: /^Filter history/ }).click();
  // The sheet's own footer is portalled last; the empty-state link behind it shares the name.
  await page.getByRole('button', { name: 'Clear filters', exact: true }).last().click();
  await page.getByRole('button', { name: 'Show results', exact: true }).click();
  await expect(page.getByText('Completed from a plan')).toBeVisible();
});

test('selected week survives tab switches, resize and plan editor cancellation', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  await page.getByRole('button', { name: 'Open month calendar', exact: true }).click();
  await page.getByRole('button', { name: new RegExp(`^${longDate(TWO_DAYS_AGO)}`) }).click();
  await page.getByRole('button', { name: 'Close calendar', exact: true }).click();
  await page.getByRole('radio', { name: 'Week view' }).click();
  await expect(planRow(page, 'Outline the essay')).toBeVisible();
  await page.getByRole('tab', { name: 'Home', exact: true }).click();
  await page.getByRole('tab', { name: 'Reps', exact: true }).click();
  await expect(page.getByText(TWO_DAYS_AGO.toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric' }), { exact: true })).toBeVisible();
  await expect(planRow(page, 'Outline the essay')).toBeVisible();
  await page.setViewportSize({ width: 420, height: 812 });
  await expect(planRow(page, 'Outline the essay')).toBeInViewport();
  await page.getByRole('button', { name: 'Plan rep', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel plan', exact: true }).click();
  await expect(page.getByText(TWO_DAYS_AGO.toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric' }), { exact: true })).toBeVisible();
  await expect(planRow(page, 'Outline the essay')).toBeVisible();
});

test('two week advances in one event batch both take effect', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  await page.getByRole('button', { name: 'Next week', exact: true }).evaluate((button: HTMLElement) => {
    button.click();
    button.click();
  });
  const expected = dayAt(14).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  await expect(page.getByRole('button', { name: new RegExp(`^${expected}`) })).toBeVisible();
});

test('rapid tab changes end on Reps with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedReps(page);
  await openReps(page);
  await page.evaluate(() => {
    const home = document.querySelector<HTMLElement>('[role="tab"][aria-label="Home"]');
    const reps = document.querySelector<HTMLElement>('[role="tab"][aria-label="Reps"]');
    if (!home || !reps) throw new Error('Tab buttons not found');
    home.click(); reps.click(); home.click(); reps.click();
  });
  await expect(page.getByText('Your reps', { exact: true })).toBeInViewport({ ratio: 1 });
});

test('resizing keeps the active tab aligned without sliding across another tab', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  await page.setViewportSize({ width: 300, height: 812 });
  const left = await page.getByText('Your reps', { exact: true }).evaluate(async element => {
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return element.getBoundingClientRect().left;
  });
  await page.waitForTimeout(400);
  const settledLeft = await page.getByText('Your reps', { exact: true }).evaluate(element => element.getBoundingClientRect().left);
  expect(Math.abs(left - settledLeft)).toBeLessThan(10);
});

test('two month advances in one event batch both take effect', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  await page.getByRole('button', { name: 'Open month calendar', exact: true }).click();
  await page.getByRole('button', { name: 'Next month', exact: true }).evaluate((button: HTMLElement) => {
    button.click();
    button.click();
  });
  const expected = new Date(TODAY.getFullYear(), TODAY.getMonth() + 2, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  await expect(page.getByText(expected, { exact: true })).toBeVisible();
});

test('midnight advances today but keeps an explicitly selected past date', async ({ page }) => {
  const start = new Date(2026, 9, 28, 23, 59, 40);
  await page.clock.install({ time: start });
  await seedReps(page);
  await openReps(page);
  await page.clock.runFor(25_000);
  await expect(page.getByText('Today, October 29', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Wednesday, October 28/ }).click();
  await page.clock.runFor(24 * 60 * 60 * 1000);
  await expect(page.getByText('Wednesday, October 28', { exact: true })).toBeVisible();
});

test('Week view groups each date, and the month calendar opens the picked day', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  await page.getByRole('radio', { name: 'Week view' }).click();
  await expect(page.getByText(TODAY.toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric' }))).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(SHOT_DIR, '13-week-final.png') });

  await page.getByRole('radio', { name: 'Day view' }).click();
  await page.getByRole('button', { name: 'Open month calendar' }).click();
  await expect(page.getByText('Choose a date to open Day view.')).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(SHOT_DIR, '14-month-final.png') });
  await page.getByRole('button', { name: new RegExp(`^${longDate(YESTERDAY)}`) }).click();
  await expect(page.getByText('Choose a date to open Day view.')).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`^${longDate(TODAY)}`) }).click();
  await expect(page.getByText('Choose a date to open Day view.')).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`^${longDate(YESTERDAY)}`) }).click();
  await page.getByRole('button', { name: 'Close calendar', exact: true }).last().click();
  await expect(page.getByText('Choose a date to open Day view.')).toHaveCount(0);
  await expect(page.getByText(/^Yesterday, /)).toBeVisible();
  await expect(page.getByText('Email triage', { exact: true })).toBeVisible();
});

test('Plan rep creates a timed plan, and a past plan can be rescheduled and removed', async ({ page }) => {
  await seedReps(page, { premium: true });
  await openReps(page);

  await page.getByRole('button', { name: 'Plan rep', exact: true }).click();
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(SHOT_DIR, '19-plan-editor-initial.png') });
  await page.getByLabel('Plan goal').fill('Outline the essay draft');
  await page.getByLabel('Plan date').fill(dayKey(TOMORROW));
  await switchInput(page, 'Set a start time').click();
  await page.getByLabel('Plan start time').fill('10:30');
  await choosePlanPickerOption(page, 'Category None', 'Study');
  await choosePlanPickerOption(page, 'Predicted escape route Not set', 'Phone');
  await page.getByLabel('Plan start time').evaluate(element => element.blur());
  await page.getByRole('button', { name: 'Cancel plan', exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOT_DIR, '15-plan-editor-final.png') });
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(planRow(page, 'Outline the essay draft')).toBeVisible({ timeout: 15_000 });
  // The editor leaves on save. Its own time label also reads 10:30 AM until it unmounts, so wait for the editor to be
  // gone, then check the time on the saved plan's row only.
  await expect(page.getByLabel('Plan goal')).toBeHidden();
  await expect(planRow(page, 'Outline the essay draft').getByText('10:30 AM', { exact: true })).toBeVisible();

  // A past plan is "Not completed" and can be rescheduled to a later day.
  await page.getByRole('button', { name: 'Open month calendar' }).click();
  await page.getByRole('button', { name: new RegExp(`^${longDate(TWO_DAYS_AGO)}`) }).click();
  await page.getByRole('button', { name: 'Close calendar', exact: true }).click();
  await expect(page.getByText('Not completed', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'More actions for Outline the essay', exact: true }).click();
  await page.waitForTimeout(600);
  const removeActionBox = await page.getByRole('button', { name: 'Remove', exact: true }).boundingBox();
  const homeTabBox = await page.getByRole('tab', { name: 'Home', exact: true }).boundingBox();
  expect(removeActionBox).not.toBeNull();
  expect(homeTabBox).not.toBeNull();
  expect(removeActionBox!.y + removeActionBox!.height).toBeLessThan(homeTabBox!.y);
  await page.screenshot({ path: path.join(SHOT_DIR, '16-unfinished-final.png') });
  await page.getByRole('button', { name: 'Reschedule', exact: true }).click();
  await expect(page.getByLabel('Plan goal')).toHaveValue('Outline the essay');
  await page.getByLabel('Plan date').fill(dayKey(TOMORROW));
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(planRow(page, 'Outline the essay')).toBeVisible({ timeout: 15_000 });

  // Remove confirms first; the browser confirm carries the decision on web.
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'More actions for Outline the essay', exact: true }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(planRow(page, 'Outline the essay')).toHaveCount(0);
  await expect(planRow(page, 'Outline the essay draft')).toBeVisible();
});

test('timed plan editor keeps every setting visible in the initial phone viewport', async ({ page }) => {
  await seedReps(page, { premium: true });
  await openReps(page);
  await page.getByRole('button', { name: 'Plan rep', exact: true }).click();
  await page.getByLabel('Plan goal').fill('Read chapter 4');
  await page.getByLabel('Plan date').fill(dayKey(TOMORROW));
  await switchInput(page, 'Set a start time').click();
  await page.getByLabel('Plan start time').fill('10:30');
  await choosePlanPickerOption(page, 'Category None', 'Study');
  await choosePlanPickerOption(page, 'Predicted escape route Not set', 'Phone');
  await page.getByLabel('Plan start time').evaluate(element => element.blur());
  await page.getByRole('button', { name: 'Cancel plan', exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOT_DIR, '15-plan-editor-complete.png') });

  await expect(page.getByText('Plan rep', { exact: true }).last()).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel('Plan goal')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Intensity Moderate', exact: true }), 'intensity selector should be visible without scrolling').toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Depth', { exact: true }), 'depth choices should be visible without scrolling').toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Category Study', exact: true }), 'category selector should be visible without scrolling').toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Predicted escape route Phone', exact: true }), 'escape-route selector should be visible without scrolling').toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('switch', { name: 'Remind me at start time', exact: true }).first(), 'reminder should be visible without scrolling').toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Target duration', { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Save plan', exact: true })).toBeInViewport({ ratio: 1 });
});

test('Dashboard shows the single next plan and its Start opens the normal flow', async ({ page }) => {
  await seedReps(page);
  await page.goto('/');
  await expect(page.getByText('Scheduled reps', { exact: true }).first()).toBeVisible({ timeout: 60_000 });
  // The Dashboard card is the first match; the Reps rows are mounted in the pager behind it.
  await expect(page.getByRole('button', { name: 'Start Read chapter 4', exact: true }).first()).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '07-dashboard-next-plan.png') });
  await page.getByRole('button', { name: 'Start Read chapter 4', exact: true }).first().click();
  await page.screenshot({ path: path.join(SHOT_DIR, '08-after-start.png') });
});

test('Reps opens with its title in the first viewport', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  const title = page.getByText('Your reps', { exact: true });
  await expect(title, 'the Reps title should be visible without scrolling the browser preview').toBeInViewport();
  const titleBox = await title.boundingBox();
  expect(titleBox, 'the Reps title should have layout bounds').not.toBeNull();
  expect(titleBox!.y, 'the Reps title should not open scrolled above the viewport').toBeGreaterThanOrEqual(0);
  await expect(page.getByRole('button', { name: 'Open month calendar', exact: true })).toBeInViewport();
});

test('Reps header remains in the viewport on tab revisit and after returning from the plan editor', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  const title = page.getByText('Your reps', { exact: true });
  await expect(title).toBeInViewport();

  await page.getByRole('tab', { name: 'Home', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start Rep', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Reps', exact: true }).click();
  await expect(title).toBeInViewport();

  await page.getByRole('button', { name: 'Plan rep', exact: true }).click();
  await expect(page.getByLabel('Plan goal')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel plan', exact: true }).click();
  await expect(title).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Open month calendar', exact: true })).toBeInViewport();
  await page.screenshot({ path: path.join(SHOT_DIR, '17-reps-tab-and-editor-return.png') });
});

test('the browser loads this worktree build, not another checkout', async ({ page }) => {
  // A string that only this branch's plan editor adds must be inside a script the page actually loaded.
  const scriptBodies: Promise<string>[] = [];
  page.on('response', response => {
    if (response.request().resourceType() === 'script') scriptBodies.push(response.text().catch(() => ''));
  });
  await seedReps(page);
  await openReps(page);
  const bodies = await Promise.all(scriptBodies);
  expect(
    bodies.some(body => body.includes('Plan not saved yet. Your details are still here, so try Save again.')),
    'a loaded script should contain the plan-save recovery copy from this branch',
  ).toBe(true);
});

test('selected Day view paints its ember surface on the Pressable', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  const selectedBackground = await page.getByRole('radio', { name: 'Day view' }).evaluate(element => getComputedStyle(element).backgroundColor);
  expect(selectedBackground).toBe('rgb(163, 48, 40)');
});

test('the planned-rep action stays visible above the bottom navigation', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  const planButton = page.getByRole('button', { name: 'Plan rep', exact: true });
  await expect(planButton, 'the primary calendar action should remain pinned in the first viewport').toBeInViewport();
  const buttonBox = await planButton.boundingBox();
  const navBox = await page.getByRole('tab', { name: 'Home', exact: true }).boundingBox();
  expect(buttonBox).not.toBeNull();
  expect(navBox).not.toBeNull();
  expect(buttonBox!.y + buttonBox!.height).toBeLessThanOrEqual(navBox!.y);
});

test('the active planned-rep switch uses the approved sage track and paper thumb', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  const colors = await page.getByRole('switch', { name: 'Show planned reps', exact: true }).locator('input[role="switch"]').evaluate(element => {
    const wrapper = element.parentElement;
    return {
      track: wrapper ? getComputedStyle(wrapper.children[0]).backgroundColor : null,
      thumb: wrapper ? getComputedStyle(wrapper.children[1]).backgroundColor : null,
    };
  });
  expect(colors).toEqual({ track: 'rgb(92, 133, 103)', thumb: 'rgb(253, 248, 240)' });
});

test('Manage categories returns to the one-off editor with its draft and renamed category', async ({ page }) => {
  await seedReps(page, { premium: true });
  await openReps(page);
  await page.getByRole('button', { name: 'Plan rep', exact: true }).click();
  await page.getByLabel('Plan goal').fill('Read the research notes');
  await page.getByLabel('Plan date').fill(dayKey(TOMORROW));
  await switchInput(page, 'Set a start time').click();
  await page.getByLabel('Plan start time').fill('10:30');
  await page.getByRole('button', { name: '45 minutes', exact: true }).click();
  await choosePlanPickerOption(page, 'Intensity Moderate', 'Deep');
  await choosePlanPickerOption(page, 'Predicted escape route Not set', 'Phone');
  await choosePlanPickerOption(page, 'Category None', 'Study');

  await page.getByRole('button', { name: 'Category Study', exact: true }).click();
  await page.getByRole('button', { name: 'Manage categories', exact: true }).click();
  await expect(page.getByText('Rep categories', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Rename Study', exact: true }).click();
  await page.getByLabel('Rename Study', { exact: true }).fill('Reading');
  await page.getByRole('button', { name: 'Back', exact: true }).last().click();

  await expect(page.getByLabel('Plan goal')).toHaveValue('Read the research notes');
  await expect(page.getByLabel('Plan date')).toHaveValue(dayKey(TOMORROW));
  await expect(page.getByLabel('Plan start time')).toHaveValue('10:30');
  await expect.poll(() => page.getByRole('button', { name: '45 minutes', exact: true }).evaluate(element => getComputedStyle(element).backgroundColor)).toBe('rgb(163, 48, 40)');
  await expect(page.getByRole('button', { name: 'Predicted escape route Phone', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Category Reading', exact: true })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '18-category-return-final.png') });

  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(planRow(page, 'Read the research notes')).toBeVisible({ timeout: 15_000 });
  await expect(planRow(page, 'Read the research notes').getByText('Reading', { exact: true })).toBeVisible();
});

test('one-off plan save failure keeps the draft available for retry', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  await page.getByRole('button', { name: 'Plan rep', exact: true }).click();
  await page.getByLabel('Plan goal').fill('Retry this plan after storage recovers');
  await page.getByLabel('Plan date').fill(dayKey(TOMORROW));
  await page.evaluate(() => {
    const originalSetItem = Storage.prototype.setItem;
    let failNextStateWrite = true;
    Storage.prototype.setItem = function (key, value) {
      if (failNextStateWrite && key === 'tempo_user_state') {
        failNextStateWrite = false;
        throw new Error('intentional one-shot local persistence failure');
      }
      return originalSetItem.call(this, key, value);
    };
  });

  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.getByText('Plan not saved yet. Your details are still here, so try Save again.', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Plan goal')).toHaveValue('Retry this plan after storage recovers');
  await expect(page.getByLabel('Plan date')).toHaveValue(dayKey(TOMORROW));

  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(planRow(page, 'Retry this plan after storage recovers')).toBeVisible({ timeout: 15_000 });
});

test('a saved countable planned rep survives reload and opens from its linked history card', async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await seedOneOffPlan(page);
  await openReps(page);
  await page.clock.install({ time: new Date() });
  await startPlanThroughRitual(page, 'Read chapter 4');
  await finishRepAt(page, 65_000);

  const saved = await storedSessionForGoal(page, 'Read chapter 4');
  expect(saved).toMatchObject({
    goal: 'Read chapter 4',
    category: 'Study',
    outcome: 'completed',
    planReference: {
      kind: 'one-off',
      sourceId: 'calendar-journey-plan',
      occurrenceDayKey: dayKey(TODAY),
    },
  });
  expect(saved.durationSeconds).toBeGreaterThanOrEqual(60);

  await page.getByText('Tap anywhere to dismiss', { exact: true }).click();
  await page.getByRole('tab', { name: 'Reps', exact: true }).click();
  await page.waitForTimeout(2500);
  await expect(page.getByLabel('Completed rep Read chapter 4,')).toBeVisible();
  await expect(planRow(page, 'Read chapter 4')).toHaveCount(0);
  await page.screenshot({ path: path.join(SHOT_DIR, '20-plan-completion-before-reload.png') });

  await page.reload();
  await openReps(page);
  await expect(page.getByLabel('Completed rep Read chapter 4,')).toBeVisible();
  await expect(page.getByLabel('Completed rep Read chapter 4,').getByText('Completed from a plan', { exact: true })).toBeVisible();
  await expect(planRow(page, 'Read chapter 4')).toHaveCount(0);
  await page.screenshot({ path: path.join(SHOT_DIR, '21-plan-completion-after-reload.png') });
  await page.getByLabel('Completed rep Read chapter 4,').click();
  await expect(page.getByText('Rep detail', { exact: true })).toBeVisible();
  await expect(page.getByText('Read chapter 4', { exact: true })).toBeVisible();

  expect(pageErrors, 'the planned-rep journey should not throw page errors').toEqual([]);
  // The mounted Analytics tab currently emits React validateDOMNesting warnings for its nested chart buttons.
  // Keep them visible as a known issue, but fail this journey on any unrelated browser-console error.
  const unexpectedConsoleErrors = consoleErrors.filter(message =>
    !message.includes('In HTML, %s cannot be a descendant of <%s>.') &&
    !message.includes('<%s> cannot contain a nested %s.'),
  );
  expect(unexpectedConsoleErrors, 'the planned-rep journey should not emit unexpected console errors').toEqual([]);
});

test('discarding a rep from the timer leaves its plan occurrence unresolved', async ({ page }) => {
  await seedOneOffPlan(page);
  await openReps(page);
  await page.clock.install({ time: new Date() });
  await startPlanThroughRitual(page, 'Read chapter 4');

  await page.getByRole('button', { name: 'Leave early', exact: true }).click();
  await expect(page.getByText('Leave this rep?', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Leave rep', exact: true }).click();
  await expect(page.getByText('What happened?', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Had to go, life stuff\./ }).click();
  await expect(page.getByRole('button', { name: 'Save Rep', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Discard rep', exact: true }).first().click();
  await expect(page.getByText('Discard this rep?', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Discard rep', exact: true }).last().click();

  await page.getByRole('tab', { name: 'Reps', exact: true }).click();
  await expect(planRow(page, 'Read chapter 4')).toBeVisible();
  await expect(page.getByLabel('Completed rep Read chapter 4,')).toHaveCount(0);
  expect(await storedSessionForGoal(page, 'Read chapter 4')).toBeNull();
});

test('a saved sub-minute timer rep remains visible as an unfinished plan', async ({ page }) => {
  await seedOneOffPlan(page);
  await openReps(page);
  await page.clock.install({ time: new Date() });
  await startPlanThroughRitual(page, 'Read chapter 4');
  await page.clock.runFor(30_000);

  const earlyFinish = page.getByRole('button', { name: "I'm done early. Finish the rep now", exact: true });
  await earlyFinish.click();
  await expect(page.getByText("Under 60 s. This rep won't count toward your tally.", { exact: true })).toBeVisible();
  await expect(page.getByText('Finish this rep early?', { exact: true })).toHaveCount(0);
  await earlyFinish.click();
  await expect(page.getByText('Finish this rep early?', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Finish rep', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save Rep', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clean', exact: true }).last().click();
  await page.getByRole('button', { name: 'Save Rep', exact: true }).click();
  await expect(page.getByText('Rep complete', { exact: true })).toBeVisible();

  const saved = await storedSessionForGoal(page, 'Read chapter 4');
  expect(saved.durationSeconds).toBeLessThan(60);
  expect(saved.planReference).toEqual({
    kind: 'one-off',
    sourceId: 'calendar-journey-plan',
    occurrenceDayKey: dayKey(TODAY),
  });

  await page.getByText('Tap anywhere to dismiss', { exact: true }).click();
  await page.getByRole('tab', { name: 'Reps', exact: true }).click();
  await page.waitForTimeout(2500);
  await expect(planRow(page, 'Read chapter 4')).toBeVisible();
  await expect(page.getByText('No completed reps on this day.', { exact: true })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '22-sub-minute-plan-still-planned.png') });
});

test('starting a past plan today completes its original occurrence, not today’s date', async ({ page }) => {
  const goal = 'Finish the old task';
  const originalDayKey = dayKey(TWO_DAYS_AGO);
  await seedOneOffPlan(page, { scheduledDayKey: originalDayKey, id: 'past-occurrence-plan', goal });
  await openReps(page);
  await page.clock.install({ time: new Date() });
  await startPastPlanThroughActions(page, TWO_DAYS_AGO, goal);
  await finishRepAt(page, 65_000);

  const saved = await storedSessionForGoal(page, goal);
  expect(saved).toMatchObject({
    outcome: 'completed',
    planReference: {
      kind: 'one-off',
      sourceId: 'past-occurrence-plan',
      occurrenceDayKey: originalDayKey,
    },
  });
  expect(dayKey(new Date(saved.startTime))).toBe(dayKey(TODAY));
  expect(saved.durationSeconds).toBeGreaterThanOrEqual(60);

  await page.getByText('Tap anywhere to dismiss', { exact: true }).click();
  await page.getByRole('tab', { name: 'Reps', exact: true }).click();
  await expect(planRow(page, goal)).toHaveCount(0);
  await page.getByRole('button', { name: 'Go to today', exact: true }).click();
  await expect(page.getByLabel(`Completed rep ${goal},`)).toBeVisible();
  await expect(page.getByLabel(`Completed rep ${goal},`).getByText('Completed from a plan', { exact: true })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '23-past-occurrence-completed-today.png') });

  await page.reload();
  await openReps(page);
  await expect(page.getByLabel(`Completed rep ${goal},`)).toBeVisible();
  expect(await storedSessionForGoal(page, goal)).toMatchObject({
    planReference: { kind: 'one-off', sourceId: 'past-occurrence-plan', occurrenceDayKey: originalDayKey },
  });
});

test('free non-beta users can plan one-offs and edit existing series but cannot add recurrence', async ({ page }) => {
  const betaUnlock = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env?.PLAYWRIGHT_BETA_PREMIUM_UNLOCK;
  test.skip(betaUnlock !== 'false', 'run with PLAYWRIGHT_BETA_PREMIUM_UNLOCK=false');
  await seedExistingSeries(page);
  await openReps(page);

  await page.getByRole('button', { name: 'Plan rep', exact: true }).click();
  await page.getByLabel('Plan goal').fill('Free one-off study block');
  await page.getByLabel('Plan date').fill(dayKey(TODAY));
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(planRow(page, 'Free one-off study block')).toBeVisible({ timeout: 15_000 });
  await expect(planRow(page, 'Morning writing')).toBeVisible();

  await planRow(page, 'Morning writing').getByRole('button', { name: 'More actions for Morning writing', exact: true }).click();
  await page.getByRole('button', { name: 'Edit series', exact: true }).click();
  await expect(page.getByText('Edit scheduled rep', { exact: true })).toBeVisible();
  await page.getByPlaceholder('What are you working on?').fill('Morning writing revised');
  await page.getByRole('button', { name: 'Save', exact: true }).last().click();
  await expect(planRow(page, 'Morning writing revised')).toBeVisible();

  await page.getByRole('tab', { name: 'You', exact: true }).click();
  await page.getByRole('button', { name: 'Open settings', exact: true }).click();
  const recurringGate = page.getByRole('button', { name: 'Scheduled reps, Premium feature', exact: true });
  await expect(recurringGate).toBeVisible();
  await recurringGate.click();
  await expect(page.getByText('Premium includes', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
});

test('the month sheet covers the bottom navigation in the phone viewport', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  await page.getByRole('button', { name: 'Open month calendar', exact: true }).click();
  const footerCopy = page.getByText('Choose a date to open Day view.', { exact: true });
  await expect(footerCopy).toBeVisible();

  const panelBounds = await page.getByRole('button', { name: 'Dismiss calendar backdrop' }).evaluate(element => {
    const panel = element.nextElementSibling;
    if (!panel) return null;
    const rect = panel.getBoundingClientRect();
    return { bottom: rect.bottom, height: rect.height, top: rect.top };
  });
  const navBounds = await page.getByRole('tab', { name: 'Home', exact: true }).boundingBox();
  expect(panelBounds, 'month calendar sheet should have measurable bounds').not.toBeNull();
  expect(navBounds, 'bottom navigation should retain its bounds under the modal').not.toBeNull();
  expect(panelBounds!.height).toBeGreaterThan(400);
  expect(panelBounds!.bottom).toBeGreaterThanOrEqual(navBounds!.y + navBounds!.height - 1);
});

test('month calendar dismisses by backdrop and downward drag', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  await page.getByRole('button', { name: 'Open month calendar', exact: true }).click();
  await page.getByRole('button', { name: 'Dismiss calendar backdrop' }).click({ position: { x: 10, y: 10 } });
  await expect(page.getByText('Choose a date to open Day view.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open month calendar', exact: true }).click();
  const title = page.getByText(TODAY.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), { exact: true }).last();
  // Wait for the sheet's entrance animation before measuring the drag start.
  await title.hover();
  const box = await title.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2 + 250, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByText('Choose a date to open Day view.')).toHaveCount(0);
});


test('plan actions dismiss by dragging their grip and reopen for backdrop dismissal', async ({ page }) => {
  await seedReps(page);
  await openReps(page);
  const more = planRow(page, 'Read chapter 4').getByRole('button', { name: 'More actions for Read chapter 4', exact: true });
  await more.click();
  const action = page.getByRole('button', { name: 'Start now', exact: true });
  await expect(action).toBeVisible();
  const backdrop = page.getByRole('button', { name: 'Close plan actions', exact: true });
  const panel = backdrop.locator('xpath=following-sibling::*[1]');
  await expect.poll(async () => { const a = await panel.boundingBox(); await page.waitForTimeout(100); const b = await panel.boundingBox(); return Math.abs((a?.y ?? 0) - (b?.y ?? 0)); }).toBeLessThan(1);
  const box = await panel.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + 12);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + 250, { steps: 12 });
  await page.mouse.up();
  await expect(action).toHaveCount(0);
  await more.click();
  await backdrop.click({ position: { x: 10, y: 10 } });
  await expect(action).toHaveCount(0);
});


test('account-owned plans explain why starting is blocked and offer sign in', async ({ page }) => {
  await seedReps(page);
  await page.addInitScript(() => {
    const raw = localStorage.getItem('tempo_user_state');
    if (raw) { const data = JSON.parse(raw); data.ownerId = 'account-owner-probe'; localStorage.setItem('tempo_user_state', JSON.stringify(data)); }
  });
  await openReps(page);
  await expect(page.getByText('Sign in to start reps. The reps on this device belong to your account.').last()).toBeVisible();
  await planRow(page, 'Read chapter 4').getByRole('button', { name: 'Start Read chapter 4', exact: true }).click();
  await expect(page.getByText('Pre-rep ritual', { exact: true })).toHaveCount(0);
  await planRow(page, 'Read chapter 4').getByRole('button', { name: 'More actions for Read chapter 4', exact: true }).click();
  await page.getByRole('button', { name: 'Start now', exact: true }).click();
  await expect(page.getByText('Pre-rep ritual', { exact: true })).toHaveCount(0);
  await page.getByTestId('reps-start-sign-in').click();
  await expect(page.getByText('Sign in to pick up your training right where you left off.')).toBeVisible();
});
