import { expect, type Page, test } from '@playwright/test';

// TEM-109: Focus Tank low-tank consequential friction.
//
// Below 30% capacity, the Dashboard's primary CTA is already preempted by the
// existing Recovery-suggestion logic (getRecommendedSession forces `kind:
// 'recovery'` whenever capacity < 30, regardless of anything else) -- so the
// Dashboard never actually renders a "Start Rep" button in this state. The
// button a user actually reaches to override and start a rep anyway is
// PlanSessionScreen's "Start Rep" (via the Dashboard's "Plan session" link).
// That is the button this test exercises for Phase 1.
//
// Verifies Phase 1 (Start Rep button mutes + "Low Tank" hint below 30%
// capacity, but stays tappable) and Phase 2 (RateSessionScreen shows a
// neutral acknowledgment when the rep was started while the tank was low).

const BASE_URL = process.env.TEMPO_BASE_URL ?? 'http://localhost:8108';
const STORAGE_KEY = 'tempo_user_state';
const EXPECT_TIMEOUT = 15000;

async function seedLowTankApp(page: Page) {
  await page.addInitScript(([key, value]) => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, [STORAGE_KEY, {
    version: 1,
    state: {
      onboardingComplete: true,
      preferences: {
        hasFirstRealReturn: true,
        pushPermissionAsked: true,
        notificationsAsked: true,
      },
      sessions: [
        // Level 1 daily cap is 120 pts. A 90-minute Moderate/Deep rep costs
        // 90 pts (factor 1.0/min) -> 30 pts (25%) remaining, under the 30% threshold.
        {
          id: 'seed-heavy-rep',
          type: 'Focus',
          mode: 'Moderate',
          depth: 'Deep',
          startTime: Date.now() - 5 * 60 * 1000,
          endTime: Date.now(),
          durationSeconds: 90 * 60,
          goal: 'Seeded heavy rep',
        },
      ],
    },
  }]);
}

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });
test.setTimeout(120000);

test('TEM-109 low tank mutes Start Rep and acknowledges it post-rep', async ({ page }) => {
  await seedLowTankApp(page);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 120000 });

  // Sanity: tank reads ~25%, under the 30% threshold. Dashboard shows the
  // existing (unmodified) Recovery suggestion, not a Start Rep button.
  await expect(page.getByText(/25%/).first()).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByRole('button', { name: 'Start a recovery reset' })).toBeVisible({ timeout: EXPECT_TIMEOUT });

  // Reach the actually-tappable Start Rep CTA via Plan session.
  await page.getByRole('button', { name: 'Plan session' }).click();
  await expect(page.getByText('Plan rep')).toBeVisible({ timeout: EXPECT_TIMEOUT });

  // Phase 1: Start Rep button shows the muted "Low Tank" hint and stays enabled/tappable
  // once a goal is entered (the button is only gated on having a goal, same as before).
  await page.locator('textarea, input').first().fill('Verification rep');
  const startButton = page.getByRole('button', { name: /Start Rep.*Low Tank/ });
  await expect(startButton).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(startButton).toBeEnabled();

  const bg = await startButton.evaluate(el => getComputedStyle(el).backgroundColor);
  // Muted desaturated ember (#7a413d = rgb(122, 65, 61)), not the vivid default ember (#a33028).
  expect(bg).toBe('rgb(122, 65, 61)');

  await page.screenshot({ path: 'tests/verify-low-tank-plansession.png' });

  // Phase 2: log a manual rep (skips ritual/timer) to reach RateSessionScreen quickly,
  // and confirm the neutral post-rep acknowledgment appears.
  await page.getByRole('button', { name: 'Log past rep' }).click();
  await expect(page.getByText('Log past rep', { exact: true })).toBeVisible({ timeout: EXPECT_TIMEOUT });

  await page.getByRole('button', { name: 'Log rep' }).click();

  await expect(page.getByText(/You were running on low today/)).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByText(/the pattern shows up over time/)).toBeVisible({ timeout: EXPECT_TIMEOUT });

  await page.screenshot({ path: 'tests/verify-low-tank-ratescreen.png' });
});
