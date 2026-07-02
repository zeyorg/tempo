import { test, expect, Page, TestInfo } from '@playwright/test';

// Seed an onboarded, anonymous (no email) user so the app boots straight to the
// tab shell and the Profile shows the anonymous CTAs.
const seededState = {
  version: 1,
  state: {
    sessions: [],
    shutdownNotes: [],
    onboardingComplete: true,
    preferences: { durationMinutes: 25, repDurationMinutes: 25, trainingFrequency: 4 },
  },
};

const PORT = process.env.PORT ?? '8099';

async function bootToProfile(page: Page) {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(state => {
    window.localStorage.setItem('tempo_user_state', JSON.stringify(state));
  }, seededState);
  // domcontentloaded (not networkidle): Supabase keeps background sockets open,
  // so the network never goes idle and networkidle flakes out.
  await page.goto(`http://localhost:${PORT}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  const youTab = page.getByRole('tab', { name: /you/i });
  await youTab.waitFor({ state: 'visible', timeout: 60000 });
  await youTab.click();
}

test('Profile (anonymous) shows both Create account and Sign in', async ({ page }, testInfo) => {
  await bootToProfile(page);
  await expect(page.getByRole('button', { name: /^create account$/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /^sign in$/i })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('profile-anon.png'), fullPage: true });
});

test('Create Account opens signup with NO Forgot Password', async ({ page }, testInfo) => {
  await bootToProfile(page);
  await page.getByRole('button', { name: /^create account$/i }).click();

  await expect(page.getByText("Happy to see you here!")).toBeVisible(); // signup subtitle
  await expect(page.getByPlaceholder('sample@gmail.com')).toBeVisible();
  await expect(page.getByText('Forgot Password?')).toHaveCount(0); // none on signup
  await expect(page.getByLabel('Back to profile')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('signup.png'), fullPage: true });
});

test('Signup validation: password < 12 shows inline min-length error', async ({ page }) => {
  await bootToProfile(page);
  await page.getByRole('button', { name: /^create account$/i }).click();

  await page.getByPlaceholder('sample@gmail.com').fill('someone@example.com');
  await page.getByPlaceholder('Enter your password').fill('short'); // 5 chars
  await page.getByRole('button', { name: /^sign up$/i }).click();

  await expect(page.getByText(/at least 12 characters/i)).toBeVisible();
});

test('Sign In opens with Forgot Password present', async ({ page }, testInfo) => {
  await bootToProfile(page);
  await page.getByRole('button', { name: /^sign in$/i }).click();

  await expect(page.getByText('Welcome Back')).toBeVisible(); // sign-in heading
  await expect(page.getByText('Forgot Password?')).toBeVisible();
  await expect(page.getByLabel('Back to profile')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('signin.png'), fullPage: true });
});

test('Forgot Password with empty email shows "Enter your email first."', async ({ page }) => {
  await bootToProfile(page);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.getByText('Forgot Password?').click();

  await expect(page.getByText('Enter your email first.')).toBeVisible(); // inline, no Alert
});

test('Deep link reset-password routes to Reset Password; unrelated URL does not', async ({ page }, testInfo) => {
  await bootToProfile(page);

  // Unrelated deep link must not disturb the current (profile) screen.
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent('tempo:simulate-deeplink', { detail: { url: 'tempo://dashboard' } }))
  );
  // Wait for the profile CTAs to confirm the screen didn't change, then assert absence.
  await expect(page.getByRole('button', { name: /^create account$/i })).toBeVisible();
  await expect(page.getByText('Choose a new password to finish resetting your account.')).toHaveCount(0);

  // A reset-password deep link routes to the Reset Password screen.
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent('tempo:simulate-deeplink', { detail: { url: 'tempo://reset-password' } }))
  );
  await expect(page.getByText('Choose a new password to finish resetting your account.')).toBeVisible();
  await expect(page.getByText('Confirm Password')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('reset-password.png'), fullPage: true });
});
