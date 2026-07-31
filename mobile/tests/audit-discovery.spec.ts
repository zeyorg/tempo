import { test, Page } from '@playwright/test';

// Discovery pass: walks every reachable screen and dumps the accessible name of
// every interactive element that is actually reachable on the ACTIVE pane.
// All four tabs stay mounted in AppRoot's pager, so inactive panes are excluded
// by walking up each element's ancestors and dropping anything under a
// `pointer-events: none` subtree. Not a regression test — run manually when the
// UI surface changes.

const BASE_URL = 'http://localhost:8099';
const VIEWPORT = { width: 420, height: 900 };

async function seedState(page: Page, state: Record<string, unknown>) {
  await page.addInitScript((s) => {
    window.localStorage.setItem('tempo_user_state', JSON.stringify({ version: 1, state: s, ownerId: null }));
  }, state);
}

const now = Date.now();
const minutesAgo = (m: number) => now - m * 60_000;

function session(id: string, minutesAgoStart: number, durationMinutes = 20, outcome = 'completed') {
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
  };
}

const SEEDED = {
  onboardingComplete: true,
  sessions: [
    session('a1', 60 * 24 * 3 + 30, 25),
    session('a2', 60 * 24 * 2 + 30, 20, 'returned'),
    session('a3', 60 * 24 * 1 + 30, 30),
    session('a4', 120, 15),
    session('a5', 60, 20, 'returned'),
  ],
  shutdownNotes: [],
  preferences: { hasFirstRealReturn: true, hasSeenRingCoachmark: true },
};

// Dumps only elements on the interactive (active) pane.
async function dump(page: Page, label: string) {
  const items: string[] = await page.evaluate(() => {
    const out: string[] = [];
    const sel = '[role="button"],[role="tab"],[role="switch"],[role="checkbox"],[role="link"],input,textarea';
    document.querySelectorAll(sel).forEach((el) => {
      const rect = (el as HTMLElement).getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      let node: HTMLElement | null = el as HTMLElement;
      while (node && node !== document.body) {
        const cs = getComputedStyle(node);
        if (cs.pointerEvents === 'none' || cs.display === 'none' || cs.visibility === 'hidden') return;
        node = node.parentElement;
      }
      const role = el.getAttribute('role') || el.tagName.toLowerCase();
      const name =
        el.getAttribute('aria-label') ||
        el.getAttribute('placeholder') ||
        (el as HTMLElement).innerText ||
        '(unnamed)';
      const disabled = el.getAttribute('aria-disabled') === 'true' || (el as HTMLInputElement).disabled;
      out.push(`  [${role}] ${name.replace(/\s+/g, ' ').slice(0, 90)}${disabled ? '  (disabled)' : ''}`);
    });
    return out;
  });
  console.log(`\n===== ${label} =====\n${[...new Set(items)].join('\n')}`);
}

test.describe('discovery', () => {
  test.use({ viewport: VIEWPORT });
  test.setTimeout(240_000);

  test('enumerate onboarding all steps', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();
    await page.waitForTimeout(4000);

    await dump(page, 'ONBOARDING 1 welcome');
    await page.getByRole('button', { name: "Let's go" }).click();
    await page.waitForTimeout(1200);

    await dump(page, 'ONBOARDING 2 goal');
    await page.getByRole('button', { name: /Deep work/ }).click();
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: 'Next' }).click();
    await page.waitForTimeout(1200);

    await dump(page, 'ONBOARDING 3 rhythm');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.waitForTimeout(1200);

    await dump(page, 'ONBOARDING 4 escape routes');
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await page.waitForTimeout(1500);

    await dump(page, 'ONBOARDING 5 guided rep');
  });

  test('enumerate plan / ritual / timer / rate', async ({ page }) => {
    await seedState(page, SEEDED);
    await page.goto(BASE_URL);
    await page.waitForTimeout(5000);
    await dump(page, 'DASHBOARD (active pane only)');

    await page.getByRole('button', { name: /Plan session/ }).first().click();
    await page.waitForTimeout(1800);
    await dump(page, 'PLAN SESSION');

    await page.getByRole('button', { name: 'Start Rep', exact: true }).last().click();
    await page.waitForTimeout(1800);

    if (await page.getByText('Check each one to begin.').isVisible().catch(() => false)) {
      await dump(page, 'RITUAL');
      for (const label of ['Do Not Disturb on', 'Close distracting apps', 'Desk cleared', 'Take 3 deep breaths']) {
        await page.getByRole('button', { name: label }).click().catch(() => null);
      }
      await page.getByRole('button', { name: 'Start Rep', exact: true }).last().click();
      await page.waitForTimeout(1800);
    }
    await dump(page, 'TIMER');

    const finish = page.getByRole('button', { name: 'Dev finish rep now' });
    if (await finish.isVisible().catch(() => false)) {
      await finish.click();
      await page.waitForTimeout(2500);
      await dump(page, 'RATE SESSION');
    }
  });

  test('enumerate you / settings / devtools / log filters', async ({ page }) => {
    await seedState(page, SEEDED);
    await page.goto(BASE_URL);
    await page.waitForTimeout(5000);

    await page.getByRole('tab', { name: 'You' }).click();
    await page.waitForTimeout(1800);
    await dump(page, 'YOU');

    const deeper = page.getByRole('button', { name: /deeper stats/ });
    if (await deeper.isVisible().catch(() => false)) {
      await deeper.click();
      await page.waitForTimeout(1500);
      await dump(page, 'YOU deeper stats');
    }

    await page.getByRole('button', { name: 'Open settings' }).click();
    await page.waitForTimeout(1800);
    await dump(page, 'SETTINGS');

    await page.goto(BASE_URL);
    await page.waitForTimeout(4000);
    await page.getByRole('tab', { name: 'Reps' }).click();
    await page.waitForTimeout(1500);
    await dump(page, 'LOG');
    const filters = page.getByRole('button', { name: 'Filters' });
    if (await filters.isVisible().catch(() => false)) {
      await filters.click();
      await page.waitForTimeout(1200);
      await dump(page, 'LOG filters open');
    }
  });
});
