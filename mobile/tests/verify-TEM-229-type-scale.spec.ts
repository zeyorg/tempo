import { expect, type Page, test } from '@playwright/test';

const PORT = process.env.PORT ?? '8128';
const BASE_URL = `http://localhost:${PORT}`;
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR ?? 'tests/screenshots/TEM-229-after';
const STORAGE_KEY = 'tempo_user_state';
const EXPECT_TIMEOUT = 15000;

const SEEDED_STATE = {
  version: 1,
  state: {
    sessions: [],
    shutdownNotes: [],
    onboardingComplete: true,
    repCategories: [
      { id: 'cat-work', name: 'Work', color: '#a33028' },
      { id: 'cat-study', name: 'Study', color: '#5c8567' },
    ],
    preferences: {
      onboardingPaywallChoice: 'annual',
      trainingFrequency: 4,
      hasFirstRealReturn: true,
      pushPermissionAsked: true,
      notificationsAsked: true,
      notificationsEnabled: false,
      scheduledReps: [{
        id: 'scheduled-proof',
        label: 'Read stats chapter',
        category: 'Work',
        hour: 10,
        minute: 0,
        daysOfWeek: [1, 3, 5],
        durationMinutes: 25,
        enabled: true,
      }],
    },
  },
};

async function seedApp(page: Page) {
  await page.addInitScript(([key, value]) => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, [STORAGE_KEY, SEEDED_STATE]);
}

async function screenshot(page: Page, name: string) {
  await page.screenshot({ path: `${SCREENSHOT_DIR}/${name}.png`, fullPage: false });
}

async function bootToProfile(page: Page) {
  await seedApp(page);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  const youTab = page.getByRole('tab', { name: /you/i });
  await expect(youTab).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await youTab.click();
}

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('TEM-229 settings and category management screenshots', async ({ page }) => {
  await bootToProfile(page);
  await page.getByRole('button', { name: 'Open settings' }).click();
  await expect(page.getByText('How you train')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByText('Scheduled reps').first()).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await screenshot(page, 'settings');

  await page.getByRole('button', { name: 'Manage rep categories' }).click();
  await expect(page.getByText('Rep categories').last()).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByRole('button', { name: /Rename Work/ })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await screenshot(page, 'category-management');
});

test('TEM-229 auth screenshots', async ({ page }) => {
  await bootToProfile(page);

  await page.getByRole('button', { name: /^create account$/i }).click();
  await expect(page.getByText('Create Account', { exact: true })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByText("Happy to see you here!")).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await screenshot(page, 'auth-sign-up');

  await page.getByLabel('Back to profile').click();
  await expect(page.getByRole('button', { name: /^sign in$/i })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await expect(page.getByText('Welcome Back')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await screenshot(page, 'auth-sign-in');

  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('tempo:simulate-deeplink', { detail: { url: 'tempo://reset-password' } }));
  });
  await expect(page.getByText('Reset Password')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByText('Confirm Password')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await screenshot(page, 'auth-reset-password');
});

test('TEM-229 onboarding step screenshots', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('button', { name: "Let's go" })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await screenshot(page, 'onboarding-01-welcome');

  await page.getByRole('button', { name: "Let's go" }).click();
  await expect(page.getByText('Why are you')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await screenshot(page, 'onboarding-02-goal');
  await page.getByRole('button', { name: /Deep work/ }).click();
  await page.getByRole('button', { name: 'Next' }).click();

  await expect(page.getByText('How often will you train?')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await screenshot(page, 'onboarding-03-rhythm');
  const frequencySlider = page.getByRole('slider');
  const sliderBox = await frequencySlider.boundingBox();
  if (!sliderBox) throw new Error('Frequency slider was not measurable');
  await page.mouse.click(sliderBox.x + sliderBox.width * 0.5, sliderBox.y + sliderBox.height * 0.5);
  await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled({ timeout: EXPECT_TIMEOUT });
  await page.getByRole('button', { name: 'Next' }).click();

  await expect(page.getByText('What pulls you out?')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await screenshot(page, 'onboarding-04-escape-routes');
  await page.getByRole('button', { name: 'Phone' }).click();
  await page.getByRole('button', { name: /Continue/ }).click();

  await expect(page.getByText("Let's do your first")).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await screenshot(page, 'onboarding-05-guided-rep');
  await page.getByRole('button', { name: 'Start my first rep' }).click();
  await expect(page.getByRole('button', { name: /I want to escape/ })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await page.getByRole('button', { name: /I want to escape/ }).click();
  await expect(page.getByText('Urge surf', { exact: true })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  const backButton = page.getByRole('button', { name: /I'm back/ });
  await expect(backButton).toBeEnabled({ timeout: EXPECT_TIMEOUT });
  await backButton.click();
  await expect(page.getByText('You came back.')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  const continueButton = page.getByRole('button', { name: 'Continue' });
  await expect(continueButton).toBeEnabled({ timeout: EXPECT_TIMEOUT });
  await continueButton.click();

  await expect(page.getByText('Your focus archetype')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await screenshot(page, 'onboarding-06-focus-baseline');
  await page.getByRole('button', { name: /Continue/ }).click();

  const trialButton = page.getByRole('button', { name: 'Start 7-day free trial' });
  await expect(trialButton).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByText('See whether coming back is getting easier.')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByText('Locked analytics preview')).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await page.waitForTimeout(500);
  await screenshot(page, 'onboarding-07-paywall');

  const initialButtonBox = await trialButton.boundingBox();
  await page.mouse.wheel(0, 1200);
  await page.waitForTimeout(300);
  const scrolledButtonBox = await trialButton.boundingBox();
  expect(initialButtonBox).not.toBeNull();
  expect(scrolledButtonBox).not.toBeNull();
  expect(Math.abs(scrolledButtonBox!.y - initialButtonBox!.y)).toBeLessThan(2);
  await expect(page.getByRole('button', { name: /Annual plan/ })).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await page.getByRole('button', { name: /Monthly plan/ }).click();
  await expect(page.getByText('Monthly plan').last()).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(page.getByText('$7.99', { exact: true }).last()).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await screenshot(page, 'onboarding-08-paywall-plans');
});
