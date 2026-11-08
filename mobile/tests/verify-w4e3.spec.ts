import { expect, test } from '@playwright/test';

// F-140: Dashboard's primary "Start Rep" CTA must read the risk-aware
// getRecommendedSession output, not the unadjusted getQuickRepDefaults one,
// after a signal (e.g. an overestimated last rep) that should shrink it.

test.use({ viewport: { width: 375, height: 812 } });
test.setTimeout(60000);

test('F-140: Start Rep CTA reflects the risk-aware recommendation after an overestimated last rep', async ({ page }) => {
  const DAY_MS = 24 * 60 * 60 * 1000;
  await page.addInitScript(({ dayMs }) => {
    const now = Date.now();
    const sessions = Array.from({ length: 12 }, (_, i) => ({
      id: `seed-${i}`,
      type: 'Focus',
      mode: 'Moderate',
      depth: 'Deep',
      startTime: now - (12 - i) * dayMs,
      endTime: now - (12 - i) * dayMs + 45 * 60 * 1000,
      durationSeconds: 45 * 60,
      targetDurationMinutes: 45,
      goal: 'Seed',
      outcome: 'completed',
      ...(i === 11 ? { earlyEndReason: 'Overestimated duration' } : {}),
    }));
    localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 1,
      ownerId: null,
      state: {
        sessions,
        shutdownNotes: [],
        onboardingComplete: true,
        preferences: { onboardingPaywallChoice: 'annual' },
      },
    }));
  }, { dayMs: DAY_MS });
  await page.goto('/');

  await expect(page.getByRole('button', { name: 'Start Rep' })).toBeVisible();
  // The unadjusted quickRep value (45m) must not be what the CTA offers --
  // the risk-aware recommendation should have pulled it down and forced Light mode.
  await expect(page.getByText('45m · Moderate')).toHaveCount(0);
  await expect(page.getByText(/25m · Light/i)).toBeVisible();
  await page.screenshot({ path: 'test-results/f140-dashboard-cta.png' });
});
