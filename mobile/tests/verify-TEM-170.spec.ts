import { test, expect, chromium } from '@playwright/test';
import { buildSeededReps } from '../src/shared/lib/devTools';

const APP_URL = 'http://localhost:8170';

const STORAGE = {
  version: 1,
  state: {
    sessions: [
      ...buildSeededReps({ count: 1, durationMinutes: 20, outcome: 'clean', urges: 0 }),
      ...buildSeededReps({ count: 1, durationMinutes: 20, outcome: 'returned', urges: 1 }),
      ...buildSeededReps({ count: 2, durationMinutes: 15, outcome: 'clean', urges: 0, daysAgo: 1 }),
    ],
    shutdownNotes: [],
    onboardingComplete: true,
    preferences: {
      onboardingPaywallChoice: 'free',
      hasFirstRealReturn: true,
      pushPermissionAsked: true,
      notificationsAsked: true,
      notificationsEnabled: false,
    },
  },
};

test('TEM-170: today summary stays above the fold on iPhone viewport', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    await context.addInitScript(storage => {
      localStorage.setItem('tempo_user_state', JSON.stringify(storage));
    }, STORAGE);

    const page = await context.newPage();
    await page.goto(APP_URL);

    await expect(page.getByRole('tab', { name: /home/i })).toBeVisible({ timeout: 15000 });

    const ring = page.getByLabel(/stamina ring/i);
    const summary = page.getByText(/2 reps .* 1 return .* 1 urge/i);
    const startRep = page.getByRole('button', { name: /start rep/i });

    await expect(ring).toBeVisible();
    await expect(summary).toBeVisible();
    await expect(startRep).toBeVisible();

    const ringBox = await ring.boundingBox();
    const summaryBox = await summary.boundingBox();

    expect(ringBox).not.toBeNull();
    expect(summaryBox).not.toBeNull();
    expect((ringBox?.y ?? 9999) + (ringBox?.height ?? 0)).toBeLessThanOrEqual(812);
    expect((summaryBox?.y ?? 9999) + (summaryBox?.height ?? 0)).toBeLessThanOrEqual(812);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await page.screenshot({ path: 'tests/screenshots/TEM-170-dashboard-iphone.png', fullPage: false });
  } finally {
    await browser.close();
  }
});

test('TEM-170: dashboard still renders cleanly on a wider Expo web viewport', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.addInitScript(storage => {
      localStorage.setItem('tempo_user_state', JSON.stringify(storage));
    }, STORAGE);

    const page = await context.newPage();
    await page.goto(APP_URL);

    await expect(page.getByRole('tab', { name: /home/i })).toBeVisible({ timeout: 15000 });
    await expect(page.getByLabel(/stamina ring/i)).toBeVisible();
    await expect(page.getByText(/2 reps .* 1 return .* 1 urge/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /start rep/i })).toBeVisible();

    await page.screenshot({ path: 'tests/screenshots/TEM-170-dashboard-wide.png', fullPage: false });
  } finally {
    await browser.close();
  }
});
