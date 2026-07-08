import { test, expect } from '@playwright/test';

const BASE_URL = 'http://localhost:8098';

test('signup shows check-your-email state when Supabase requires confirmation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });

  // Fake a signUp response shaped like Supabase returns when "Confirm email" is
  // on: a user object with no access_token, so supabase-js resolves session: null.
  await page.route('**/auth/v1/signup*', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'test-user-id',
        aud: 'authenticated',
        role: 'authenticated',
        email: 'random-person@example.com',
        confirmation_sent_at: new Date().toISOString(),
        identities: [{ identity_id: 'id1' }],
      }),
    });
  });

  await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 60000 });

  // Skip onboarding so we land on the main app shell (same pattern as
  // tests/debug-dashboard.spec.ts).
  await page.evaluate(() => {
    const state = { sessions: [], shutdownNotes: [], onboardingComplete: true, preferences: { trainingFrequency: 3 } };
    localStorage.setItem('tempo_user_state', JSON.stringify({ version: 1, state }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  await page.getByLabel('You', { exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByLabel('Create account', { exact: true }).click();
  await page.waitForTimeout(500);

  await page.getByPlaceholder('sample@gmail.com').fill('random-person@example.com');
  await page.getByPlaceholder('Enter your password').fill('correcthorsebatterystaple');
  await page.getByLabel('Sign up', { exact: true }).click();
  await page.waitForTimeout(1500);

  await expect(page.getByText('Check Your Email')).toBeVisible();
  await expect(page.getByText(/We sent a verification link to random-person@example\.com/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back to Sign In', exact: true })).toBeVisible();
});
