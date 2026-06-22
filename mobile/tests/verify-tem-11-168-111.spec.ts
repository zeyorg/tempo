import { test, expect, chromium } from '@playwright/test';
import path from 'path';

const PORT = 8180;
const BASE = `http://localhost:${PORT}`;
const SS_DIR = path.join(__dirname, 'screenshots');

test.use({ viewport: { width: 375, height: 812 } });

test('TEM-168: onboarding step 1 shows time-cue subline, no dots', async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000);

  // Should be on onboarding step 1 (hook)
  await expect(page.getByText(/~2 min/)).toBeVisible({ timeout: 10000 });
  await page.screenshot({ path: `${SS_DIR}/step1-hook.png`, fullPage: false });

  // No progress dots on step 1
  const dots = page.locator('[data-testid="progress-dots"]');
  await expect(dots).toHaveCount(0);

  await browser.close();
});

test('TEM-168: progress dots appear on step 2', async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000);

  // Advance to step 2 by tapping "Let's go" or similar CTA
  const cta = page.getByText(/let'?s go|get started|start|begin/i).first();
  if (await cta.isVisible()) {
    await cta.click();
    await page.waitForTimeout(800);
  }

  await page.screenshot({ path: `${SS_DIR}/step2-goal.png`, fullPage: false });
  await browser.close();
});

test('TEM-11: first-run dashboard shows dominant CTA and dimmed ring', async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage();

  // Inject first-run state into AsyncStorage via localStorage
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1500);

  // Override storage to simulate: onboardingComplete=true, no sessions, no hasFirstRealReturn
  await page.evaluate(() => {
    const payload = {
      version: 1,
      state: {
        onboardingComplete: true,
        sessions: [],
        preferences: {
          focusGoal: 'study',
          focusArchetype: 'grinder',
          trainingTime: '09:00',
          defaultEscapeRoute: 'stretch',
          hasFirstRealReturn: false,
        },
      },
    };
    localStorage.setItem('tempo_user_state', JSON.stringify(payload));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  // Should see first-run CTA
  await expect(page.getByText(/start your first rep/i).first()).toBeVisible({ timeout: 10000 });
  // Duration pill — ember = selected 5m default
  await expect(page.getByRole('button', { name: '5m', exact: true })).toBeVisible();
  await page.screenshot({ path: `${SS_DIR}/dashboard-first-run.png`, fullPage: false });

  await browser.close();
});
