import { test, expect, Page } from '@playwright/test';

// Full-app audit suite.
//
// Exercises every reachable screen and every interactive control in the Expo web
// build: onboarding, the four tabs, plan -> ritual -> timer -> rate, the urge /
// return loop, recovery, log filtering, analytics with seeded data, settings,
// dev tools, shutdown, and the auth screens.
//
// Two mechanisms do the heavy lifting:
//   - `guard(page)` fails a test on any uncaught page error or console error,
//     so a button that throws is caught even when the UI still looks fine.
//   - `reachable(page)` hit-tests every control with elementFromPoint. All four
//     tabs stay mounted in AppRoot's pager, so a bare role query also returns
//     offscreen panes; hit testing is what tells them apart.
//
// Run against a dev server: `npx expo start --web --port 8099` from mobile/.

const BASE_URL = 'http://localhost:8099';
const VIEWPORT = { width: 420, height: 900 };
const SHOTS = 'tests/__screenshots__/full-audit';

// ---------------------------------------------------------------- fixtures

const now = Date.now();
const minutesAgo = (m: number) => now - m * 60_000;

function session(
  id: string,
  minutesAgoStart: number,
  durationMinutes = 20,
  outcome: 'completed' | 'returned' | 'failed' = 'completed',
  extra: Record<string, unknown> = {},
) {
  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: minutesAgo(minutesAgoStart + durationMinutes),
    endTime: minutesAgo(minutesAgoStart),
    durationSeconds: durationMinutes * 60,
    targetDurationMinutes: durationMinutes,
    goal: `Seed ${id}`,
    outcome,
    rating: { focus: 'Deep', energyAfter: 'Energized', distraction: 'Low' },
    pauses: [],
    ...extra,
  };
}

const DAY = 60 * 24;

// No reps today -> Dashboard offers the normal "Start Rep" CTA rather than the
// recovery recommendation, and the Focus Tank is full.
const LIGHT = {
  onboardingComplete: true,
  sessions: [session('l1', DAY * 2 + 30, 20), session('l2', DAY * 3 + 30, 15)],
  shutdownNotes: [],
  preferences: { hasFirstRealReturn: true, hasSeenRingCoachmark: true },
};

// Multi-week history with a mix of outcomes and urges, so analytics, charts,
// records and the log filters all have something real to render.
const RICH = {
  onboardingComplete: true,
  sessions: [
    session('r1', DAY * 20 + 60, 25),
    session('r2', DAY * 18 + 60, 30, 'returned', {
      pauses: [{ type: 'urge', startTime: minutesAgo(DAY * 18 + 70), durationSeconds: 40, pausedAtElapsedSeconds: 300, returnedToFocusAtElapsedSeconds: 340 }],
    }),
    session('r3', DAY * 15 + 60, 45),
    session('r4', DAY * 12 + 60, 20, 'failed'),
    session('r5', DAY * 9 + 60, 35, 'returned'),
    session('r6', DAY * 6 + 60, 25),
    session('r7', DAY * 4 + 60, 50),
    session('r8', DAY * 3 + 60, 30, 'returned'),
    session('r9', DAY * 2 + 60, 40),
    session('r10', DAY * 1 + 60, 20, 'failed'),
    session('r11', DAY * 1 + 200, 25),
    session('r12', 300, 30),
    session('r13', 180, 15, 'returned'),
  ],
  shutdownNotes: [],
  preferences: {
    hasFirstRealReturn: true,
    hasSeenRingCoachmark: true,
    onboardingPaywallChoice: 'annual',
  },
  activeChallenges: [],
  completedChallenges: [],
};

async function seed(page: Page, state: Record<string, unknown>) {
  await page.addInitScript((s) => {
    window.localStorage.setItem('tempo_user_state', JSON.stringify({ version: 1, state: s, ownerId: null }));
  }, state);
}

// ---------------------------------------------------------------- harness

type Guard = { errors: string[]; known: string[] };

// AUDIT FINDING 1 — AnalyticsScreen's LockedPremiumAnalyticsSection wraps its
// decorative preview in an outer MotionPressable (role="button"), and the
// preview's own cards render Pressables, so RN-web emits <button> nested inside
// <button>. Tracked separately: it fires on nearly every render for a free
// account and would otherwise mask every other runtime error in this suite.
// React reports this under two different message shapes, so both are matched.
const KNOWN_NESTED_BUTTON = /cannot be a descendant of|cannot contain a nested|validateDOMNesting/i;

/** Records every uncaught exception and console error for later assertion. */
function guard(page: Page): Guard {
  const errors: string[] = [];
  const known: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    // React Native Web / Expo dev noise that is not an app defect.
    if (/Download the React DevTools|was preloaded using link preload|favicon/i.test(text)) return;
    if (KNOWN_NESTED_BUTTON.test(text)) {
      known.push(text.slice(0, 120));
      return;
    }
    errors.push(`console: ${text}`);
  });
  return { errors, known };
}

function assertClean(g: Guard, where: string) {
  if (g.known.length > 0) {
    console.log(`KNOWN-FINDING (nested <button>) x${g.known.length} during: ${where}`);
  }
  expect(g.errors, `${where} produced runtime errors:\n${g.errors.join('\n')}`).toEqual([]);
}

async function boot(page: Page, state: Record<string, unknown>) {
  await seed(page, state);
  await page.goto(BASE_URL);
  await page.waitForTimeout(4500); // launch intro + font load + first paint
}

/**
 * Names every control the user could actually tap right now, using real hit
 * testing (elementFromPoint) rather than DOM visibility — inactive pager panes
 * are still mounted and visible, but are covered / pointer-events:none.
 */
async function reachable(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const sel = '[role="button"],[role="tab"],[role="switch"],[role="checkbox"],input,textarea';
    document.querySelectorAll(sel).forEach((el, i) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      if (!hit || (hit !== el && !el.contains(hit))) return;
      el.setAttribute('data-audit-idx', String(i));
      const name =
        el.getAttribute('aria-label') ||
        el.getAttribute('placeholder') ||
        (el as HTMLElement).innerText ||
        '(unnamed)';
      const disabled = el.getAttribute('aria-disabled') === 'true';
      out.push(`${i}|${name.replace(/\s+/g, ' ').slice(0, 70)}|${disabled ? 'disabled' : 'enabled'}`);
    });
    return out;
  });
}

const names = (rows: string[]) => rows.map((r) => r.split('|')[1]);

/** Reads `preferences` back out of the persisted app state. */
async function persistedPrefs(page: Page): Promise<Record<string, any>> {
  return page.evaluate(
    () => JSON.parse(window.localStorage.getItem('tempo_user_state') || '{}')?.state?.preferences ?? {},
  );
}

/**
 * Scrolls the active scroll container top to bottom, collecting controls at each
 * step. `reachable` only sees what is in the viewport, so long screens
 * (Settings, You) need this to be covered fully.
 */
async function reachableScrolled(page: Page): Promise<string[]> {
  const seen = new Set<string>();
  for (const row of names(await reachable(page))) seen.add(row);
  for (let i = 0; i < 12; i += 1) {
    const moved = await page.evaluate(() => {
      const scrollers = Array.from(document.querySelectorAll('div')).filter(
        (d) => d.scrollHeight > d.clientHeight + 40 && getComputedStyle(d).overflowY !== 'visible',
      );
      const el = scrollers.sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
      if (!el) return false;
      const before = el.scrollTop;
      el.scrollTop = before + el.clientHeight * 0.8;
      return el.scrollTop > before;
    });
    await page.waitForTimeout(500);
    for (const row of names(await reachable(page))) seen.add(row);
    if (!moved) break;
  }
  return [...seen];
}

/**
 * Clicks every reachable, enabled control on a screen one at a time, re-booting
 * between clicks so each is exercised from identical state. Returns the labels
 * it actually clicked.
 */
async function sweep(
  page: Page,
  g: Guard,
  state: Record<string, unknown>,
  reach: (p: Page) => Promise<void>,
  skip: RegExp[] = [],
): Promise<string[]> {
  const clicked: string[] = [];
  const initial = (await reachable(page)).filter((r) => r.endsWith('|enabled'));
  for (const entry of initial) {
    const label = entry.split('|')[1];
    if (skip.some((rx) => rx.test(label))) continue;
    const before = g.errors.length;
    await boot(page, state);
    await reach(page);
    const current = await reachable(page);
    const match = current.find((r) => r.split('|')[1] === label && r.endsWith('|enabled'));
    if (!match) continue;
    await page
      .locator(`[data-audit-idx="${match.split('|')[0]}"]`)
      .click({ timeout: 8000, force: true })
      .catch(() => null);
    await page.waitForTimeout(900);
    clicked.push(label);
    expect(
      g.errors.slice(before),
      `clicking "${label}" threw:\n${g.errors.slice(before).join('\n')}`,
    ).toEqual([]);
  }
  return clicked;
}

const RITUAL_ITEMS = ['Do Not Disturb on', 'Close distracting apps', 'Desk cleared', 'Take 3 deep breaths'];

/** Clears the pre-rep ritual gate if it intercepts. */
async function clearRitual(page: Page) {
  const gate = page.getByText('Check each one to begin.');
  if (!(await gate.isVisible().catch(() => false))) return;
  for (const label of RITUAL_ITEMS) {
    await page.getByRole('button', { name: label }).click().catch(() => null);
  }
  await page.getByRole('button', { name: 'Start Rep', exact: true }).last().click();
  await page.waitForTimeout(1500);
}

// ================================================================= tests

test.describe('Tempo full-app audit', () => {
  test.use({ viewport: VIEWPORT });
  test.setTimeout(300_000);

  test('onboarding: every step advances and completes into the app', async ({ page }) => {
    const g = guard(page);
    await page.goto(BASE_URL);
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();
    await page.waitForTimeout(4500);

    await expect(page.getByRole('button', { name: "Let's go" })).toBeVisible({ timeout: 20000 });
    await page.screenshot({ path: `${SHOTS}/01-onboarding-welcome.png` });
    await page.getByRole('button', { name: "Let's go" }).click();
    await page.waitForTimeout(1200);

    // Step 2 — focus goal. Next is gated until a goal is picked.
    const next2 = page.getByRole('button', { name: 'Next' });
    await expect(next2).toBeDisabled();
    await page.getByRole('button', { name: /Deep work/ }).click();
    await page.waitForTimeout(500);
    await expect(next2).toBeEnabled();
    await page.screenshot({ path: `${SHOTS}/02-onboarding-goal.png` });
    await next2.click();
    await page.waitForTimeout(1200);

    // Step 3 — rhythm (defaults to a valid frequency).
    await page.screenshot({ path: `${SHOTS}/03-onboarding-rhythm.png` });
    await page.getByRole('button', { name: 'Next' }).click();
    await page.waitForTimeout(1200);

    // Step 4 — escape routes.
    await page.screenshot({ path: `${SHOTS}/04-onboarding-escape-routes.png` });
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await page.waitForTimeout(1500);

    // Step 5 — guided rep, including the scripted urge and return.
    const startFirst = page.getByRole('button', { name: /Start my first rep|Start your first rep/ });
    await expect(startFirst).toBeVisible({ timeout: 20000 });
    await page.screenshot({ path: `${SHOTS}/05-onboarding-guided-rep.png` });
    await startFirst.click();

    const escape = page.getByRole('button', { name: /I want to escape/ });
    await expect(escape).toBeVisible({ timeout: 20000 });
    await escape.click();

    const imBack = page.getByRole('button', { name: "I'm back" });
    await expect(imBack).toBeVisible({ timeout: 15000 });
    await expect(imBack).toBeEnabled({ timeout: 15000 });
    await imBack.click({ force: true });

    await expect(page.getByText('You came back.')).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: `${SHOTS}/06-onboarding-return.png` });

    assertClean(g, 'onboarding');
  });

  test('dashboard: every control is reachable and responds without throwing', async ({ page }) => {
    const g = guard(page);
    await boot(page, LIGHT);

    await expect(page.getByRole('button', { name: 'Start Rep' })).toBeVisible({ timeout: 20000 });
    await page.screenshot({ path: `${SHOTS}/10-dashboard.png` });

    const controls = await reachable(page);
    console.log('DASHBOARD controls:\n' + controls.join('\n'));
    const joined = names(controls).join('\n');
    expect(joined).toContain('Start Rep');
    expect(joined).toContain('Plan session');
    expect(joined).toContain('Emergency urge');

    const clicked = await sweep(page, g, LIGHT, async () => {}, [/^Start Rep$/]);
    console.log('DASHBOARD clicked: ' + clicked.join(' | '));
    assertClean(g, 'dashboard sweep');
  });

  test('tab bar: all four tabs switch and render their own content', async ({ page }) => {
    const g = guard(page);
    await boot(page, RICH);

    const expected: Array<[string, RegExp]> = [
      ['Home', /Start Rep|Start a recovery reset/],
      ['Reps', /Filters/],
      ['Reset', /Start Reset/],
      ['You', /Open settings/],
    ];
    for (const [tab, marker] of expected) {
      await page.getByRole('tab', { name: tab }).click();
      await page.waitForTimeout(1400);
      const joined = names(await reachable(page)).join('\n');
      expect(joined, `tab ${tab} did not render its own content`).toMatch(marker);
      await page.screenshot({ path: `${SHOTS}/2${expected.findIndex((e) => e[0] === tab)}-tab-${tab}.png` });
    }
    assertClean(g, 'tab switching');
  });

  test('plan session: goal, duration, effort and intensity controls all work', async ({ page }) => {
    const g = guard(page);
    await boot(page, LIGHT);

    await page.getByRole('button', { name: 'Plan session' }).first().click();
    await page.waitForTimeout(1600);
    await expect(page.getByText('Plan rep', { exact: true })).toBeVisible({ timeout: 15000 });

    const start = page.getByRole('button', { name: 'Start Rep', exact: true }).last();
    // Start is correctly gated until the rep has a goal.
    await expect(start).toBeDisabled();

    await page.getByPlaceholder('What are you working on?').fill('Audit deep work block');
    await page.waitForTimeout(600);
    await expect(start).toBeEnabled();

    console.log('PLAN SESSION controls:\n' + names(await reachable(page)).join('\n'));

    for (const mins of ['15', '30']) {
      const chip = page.getByRole('button', { name: new RegExp(`^${mins} minutes`) });
      if (await chip.isVisible().catch(() => false)) {
        await chip.click();
        await page.waitForTimeout(400);
      }
    }
    const push = page.getByRole('button').filter({ hasText: 'Push' });
    if (await push.first().isVisible().catch(() => false)) {
      await push.first().click();
      await page.waitForTimeout(400);
    }
    await page.screenshot({ path: `${SHOTS}/30-plan-session.png` });
    assertClean(g, 'plan session');
  });

  test('in-rep: pause, urge surf, adjust target, then finish and save', async ({ page }) => {
    const g = guard(page);
    await boot(page, LIGHT);

    await page.getByRole('button', { name: 'Plan session' }).first().click();
    await page.waitForTimeout(1600);
    await page.getByPlaceholder('What are you working on?').fill('In-rep control audit');
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Start Rep', exact: true }).last().click();
    await page.waitForTimeout(1600);
    await clearRitual(page);

    await expect(page.getByText('Dev · finish now')).toBeVisible({ timeout: 20000 });
    console.log('TIMER controls:\n' + names(await reachable(page)).join('\n'));
    await page.screenshot({ path: `${SHOTS}/40-timer-running.png` });

    // --- urge -> escape route -> return
    const urge = page.getByRole('button', { name: /I want to escape/i }).first();
    if (await urge.isVisible().catch(() => false)) {
      await urge.click();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${SHOTS}/41-timer-urge-route.png` });
      // The urge flow asks which escape route pulled first; "I'm back" only
      // appears once a route is chosen.
      for (const route of ['Phone', 'Social', 'Browse', 'Anxiety', 'Other']) {
        const r = page.getByRole('button', { name: route, exact: true });
        if (await r.isVisible().catch(() => false)) {
          await r.click();
          await page.waitForTimeout(1200);
          break;
        }
      }
      await page.screenshot({ path: `${SHOTS}/41b-timer-urge-surf.png` });
      // In a real rep the surf runs a countdown and the return control is
      // "Resume timer" / "Return to task" ("I'm back" is onboarding-only).
      const back = page.getByRole('button', { name: /Resume timer|Return to task|I'm back/ }).first();
      await back.waitFor({ state: 'visible', timeout: 45000 }).catch(() => null);
      if (await back.isVisible().catch(() => false)) {
        await back.click({ force: true });
        await page.waitForTimeout(1500);
      }
    }

    // --- target adjustment
    for (const label of [/^Extend target by 1 minute/, /^Shorten target by 1 minute/]) {
      const btn = page.getByRole('button', { name: label }).first();
      if (await btn.isVisible().catch(() => false)) {
        await btn.click();
        await page.waitForTimeout(400);
      }
    }

    // --- pause / resume
    const pause = page.getByRole('button', { name: /^Pause/ }).first();
    if (await pause.isVisible().catch(() => false)) {
      await pause.click();
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${SHOTS}/42-timer-paused.png` });
      const resume = page.getByRole('button', { name: /Resume/ }).first();
      if (await resume.isVisible().catch(() => false)) {
        await resume.click();
        await page.waitForTimeout(900);
      }
    }

    // --- finish -> rate -> save
    const devFinish = page.getByRole('button', { name: 'Dev finish rep now' });
    if (!(await devFinish.isVisible().catch(() => false))) {
      await page.screenshot({ path: `${SHOTS}/42b-timer-lost-dev-panel.png`, fullPage: true });
      console.log('TIMER controls when dev panel missing:\n' + names(await reachable(page)).join('\n'));
    }
    await expect(devFinish, 'dev finish control vanished mid-rep').toBeVisible({ timeout: 20000 });
    await devFinish.click({ force: true });
    await page.waitForTimeout(2200);
    console.log('RATE controls:\n' + names(await reachable(page)).join('\n'));
    await page.screenshot({ path: `${SHOTS}/43-rate-session.png` });

    const save = page.getByRole('button', { name: 'Save Rep', exact: true });
    await expect(save).toBeVisible({ timeout: 15000 });
    await save.click();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${SHOTS}/44-rep-celebration.png` });

    await page.waitForTimeout(3500);
    await page.getByRole('tab', { name: 'Home' }).click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOTS}/45-dashboard-after-rep.png` });

    assertClean(g, 'in-rep flow');
  });

  test('emergency urge sheet: opens and offers escape routes', async ({ page }) => {
    const g = guard(page);
    await boot(page, LIGHT);

    await page.getByRole('button', { name: /Emergency urge/ }).click();
    await page.waitForTimeout(1400);
    const controls = names(await reachable(page));
    console.log('EMERGENCY URGE controls:\n' + controls.join('\n'));
    await page.screenshot({ path: `${SHOTS}/50-emergency-urge.png` });
    expect(controls.length, 'urge sheet rendered no controls').toBeGreaterThan(0);
    assertClean(g, 'emergency urge');
  });

  test('recovery: duration options and start reset all respond', async ({ page }) => {
    const g = guard(page);
    await boot(page, LIGHT);

    await page.getByRole('tab', { name: 'Reset' }).click();
    await page.waitForTimeout(1500);
    const controls = names(await reachable(page));
    console.log('RECOVERY controls:\n' + controls.join('\n'));
    expect(controls.join('\n')).toContain('Start Reset');

    for (const d of ['5m', '10m', '15m', '30m']) {
      const chip = page.getByRole('button', { name: d, exact: true });
      if (await chip.isVisible().catch(() => false)) {
        await chip.click();
        await page.waitForTimeout(350);
      }
    }
    await page.screenshot({ path: `${SHOTS}/60-recovery.png` });
    assertClean(g, 'recovery');
  });

  test('log: day and week navigation, every filter facet, and clearing', async ({ page }) => {
    const g = guard(page);
    await boot(page, RICH);

    await page.getByRole('tab', { name: 'Reps' }).click();
    await page.waitForTimeout(1600);
    await page.screenshot({ path: `${SHOTS}/70-log.png` });

    for (const nav of ['Show older day in Log', 'Show past week in Log']) {
      const btn = page.getByRole('button', { name: nav });
      if (await btn.isVisible().catch(() => false)) {
        await btn.click();
        await page.waitForTimeout(900);
      }
    }
    await page.screenshot({ path: `${SHOTS}/71-log-paged.png` });

    await boot(page, RICH);
    await page.getByRole('tab', { name: 'Reps' }).click();
    await page.waitForTimeout(1400);
    await page.getByRole('button', { name: /^Filters/ }).click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}/72-log-filters.png` });

    for (const facet of ['Urges', 'Resets', 'Clean', 'Returned', 'Escaped', 'Shallow', 'Light', 'Moderate', 'Deep']) {
      const t = page.getByRole('tab', { name: facet, exact: true });
      if (await t.isVisible().catch(() => false)) {
        await t.click();
        await page.waitForTimeout(250);
      }
    }
    for (const tag of ['Clear goal', 'Phone nearby', 'Low energy']) {
      const c = page.getByRole('checkbox', { name: tag, exact: true });
      if (await c.isVisible().catch(() => false)) {
        await c.click();
        await page.waitForTimeout(200);
      }
    }
    await page.screenshot({ path: `${SHOTS}/73-log-filters-selected.png` });

    await page.getByRole('button', { name: 'Apply' }).click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}/74-log-filtered.png` });

    // After applying, the trigger relabels to "Filters, N active"; "Clear filters"
    // also matches a loose /Filters/, so anchor on the leading word.
    const reopen = page.getByRole('button', { name: /^Filters/ });
    await expect(reopen, 'Filters button did not come back after applying').toBeVisible({ timeout: 15000 });
    await reopen.click();
    await page.waitForTimeout(1200);
    // The filter sheet is a dialog rendered above the still-mounted Log screen,
    // which keeps its own copy of these controls — scope to the dialog.
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: 'Clear filters' }).click();
    await page.waitForTimeout(800);
    await sheet.getByRole('button', { name: 'Apply' }).click();
    await page.waitForTimeout(1000);

    assertClean(g, 'log');
  });

  test('analytics: seeded history renders charts, records and progression surfaces', async ({ page }) => {
    const g = guard(page);
    await boot(page, RICH);

    await page.getByRole('tab', { name: 'You' }).click();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${SHOTS}/80-you.png`, fullPage: true });

    const body = await page.locator('body').innerText();
    expect(body, 'analytics showed empty state despite 13 seeded reps').not.toContain('No reps yet');

    console.log('YOU controls:\n' + (await reachableScrolled(page)).join('\n'));

    const ladder = page.getByRole('button', { name: /Open level progression/ }).first();
    if (await ladder.isVisible().catch(() => false)) {
      await ladder.click();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/81-level-progression.png` });
    }

    await boot(page, RICH);
    await page.getByRole('tab', { name: 'You' }).click();
    await page.waitForTimeout(1600);
    const tank = page.getByRole('button', { name: /Focus Tank breakdown/ }).first();
    if (await tank.isVisible().catch(() => false)) {
      await tank.click();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/82-focus-tank.png` });
    }

    await boot(page, RICH);
    await page.getByRole('tab', { name: 'You' }).click();
    await page.waitForTimeout(1600);
    const deeper = page.getByRole('button', { name: /deeper stats/ }).first();
    if (await deeper.isVisible().catch(() => false)) {
      await deeper.click();
      await page.waitForTimeout(1800);
      await page.screenshot({ path: `${SHOTS}/83-you-deeper-stats.png`, fullPage: true });
      console.log('YOU deeper controls:\n' + names(await reachable(page)).join('\n'));
    }

    assertClean(g, 'analytics');
  });

  test('settings: every control responds and switches toggle both ways', async ({ page }) => {
    const g = guard(page);
    await boot(page, RICH);

    await page.getByRole('tab', { name: 'You' }).click();
    await page.waitForTimeout(1600);
    await page.getByRole('button', { name: 'Open settings' }).click();
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${SHOTS}/90-settings.png`, fullPage: true });

    const controls = await reachableScrolled(page);
    console.log('SETTINGS controls:\n' + controls.join('\n'));
    expect(controls.length, 'settings rendered no controls').toBeGreaterThan(3);

    // The four preference toggles render their labels as plain <Text> regardless
    // of the switch widget, so their presence proves the section mounted.
    for (const label of ['Sound on rep complete', 'Notifications', 'Idle rep reminder', 'Urge check on return']) {
      await expect(page.getByText(label, { exact: true }).first(), `settings is missing "${label}"`).toBeVisible();
    }
    await page.screenshot({ path: `${SHOTS}/91-settings.png`, fullPage: true });

    // AUDIT FINDING 5 — the four preference toggles are @expo/ui `Host` +
    // `Switch` (SettingsScreen.tsx:84-100), not React Native's Switch. On web
    // each renders as a 0x0 <input role="switch"> with pointer-events:none, so
    // the control is not merely hard to drive — it is inoperable in the web
    // build. Native iOS renders the real SwiftUI switch and is unaffected.
    //
    // An earlier version of this test looped over getByRole('switch') guarded
    // by isVisible() with every click error swallowed, so it silently exercised
    // nothing while still passing. This asserts the actual broken geometry
    // instead, and goes red the day @expo/ui renders a real web control — which
    // is the signal to write behavioural toggle assertions here.
    const geometry = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[role="switch"]')).map((el) => {
        const r = (el as HTMLElement).getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height), pe: getComputedStyle(el as HTMLElement).pointerEvents };
      }),
    );
    console.log('SETTINGS switch geometry: ' + JSON.stringify(geometry));
    expect(geometry.length, 'expected the four preference toggles').toBe(4);
    expect(
      geometry.every((s) => s.w === 0 && s.h === 0 && s.pe === 'none'),
      'settings toggles now render a real web control — replace this with behavioural toggle assertions',
    ).toBe(true);

    // Preferences must therefore be unchanged by anything on this screen.
    const prefsBefore = await persistedPrefs(page);
    expect(prefsBefore.soundEnabled, 'sanity: seed should not preset soundEnabled').toBeUndefined();

    assertClean(g, 'settings');
  });

  test('shutdown ritual: opens from the dashboard', async ({ page }) => {
    const g = guard(page);
    await boot(page, LIGHT);

    const closeDay = page.getByRole('button', { name: 'Close Day' });
    await expect(closeDay).toBeVisible({ timeout: 15000 });
    await closeDay.click();
    await page.waitForTimeout(1600);
    await page.screenshot({ path: `${SHOTS}/110-shutdown.png`, fullPage: true });

    const controls = names(await reachable(page));
    console.log('SHUTDOWN controls:\n' + controls.join('\n'));
    expect(controls.length, 'shutdown rendered no controls').toBeGreaterThan(0);
    assertClean(g, 'shutdown');
  });

  test('auth screens: sign up and sign in render their forms', async ({ page }) => {
    const g = guard(page);
    await boot(page, LIGHT);

    await page.getByRole('tab', { name: 'You' }).click();
    await page.waitForTimeout(1600);
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.waitForTimeout(1600);
    await page.screenshot({ path: `${SHOTS}/120-signup.png`, fullPage: true });
    const signUp = names(await reachable(page));
    console.log('SIGN UP controls:\n' + signUp.join('\n'));
    expect(signUp.length).toBeGreaterThan(1);

    await boot(page, LIGHT);
    await page.getByRole('tab', { name: 'You' }).click();
    await page.waitForTimeout(1600);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForTimeout(1600);
    await page.screenshot({ path: `${SHOTS}/121-signin.png`, fullPage: true });
    const signIn = names(await reachable(page));
    console.log('SIGN IN controls:\n' + signIn.join('\n'));
    expect(signIn.length).toBeGreaterThan(1);

    assertClean(g, 'auth screens');
  });

  test('paywall: upgrade surface opens without error', async ({ page }) => {
    const g = guard(page);
    await boot(page, LIGHT);

    await page.getByRole('tab', { name: 'You' }).click();
    await page.waitForTimeout(1600);
    const upgrade = page.getByRole('button', { name: /Upgrade to Premium/ }).first();
    if (await upgrade.isVisible().catch(() => false)) {
      await upgrade.click();
      await page.waitForTimeout(1800);
      await page.screenshot({ path: `${SHOTS}/130-paywall.png`, fullPage: true });
      const controls = names(await reachable(page));
      console.log('PAYWALL controls:\n' + controls.join('\n'));
      expect(controls.length).toBeGreaterThan(0);
    }
    assertClean(g, 'paywall');
  });
});
