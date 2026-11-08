import { expect, test, type Page } from '@playwright/test';

// Home Start rep. A device whose local cache belongs to an account but holds no
// signed-in session must say why it cannot start, not ignore the tap. Local-only and
// legacy caches must still start a rep straight from Home.
test.use({ viewport: { width: 375, height: 812 } });

const ACCOUNT_OWNER = 'account-owner-probe';
const SIGN_IN_COPY = 'Sign in to start reps. The reps on this device belong to your account.';
const SIGN_IN_SCREEN_TEXT = 'Sign in to pick up your training right where you left off.';
const EMBER = 'rgb(163, 48, 40)'; // #a33028, the Tempo ember token

type OwnerSeed = 'legacy' | 'local' | 'account';

async function openHome(page: Page, owner: OwnerSeed, firstRun: boolean) {
  await page.addInitScript(({ owner, accountOwner, firstRun }) => {
    const state = {
      sessions: [],
      shutdownNotes: [],
      onboardingComplete: true,
      preferences: firstRun ? {} : { hasFirstRealReturn: true },
      repCategories: [{ id: 'work', name: 'Work', color: '#a33028', sortOrder: 0, updatedAt: 0 }],
    };
    // 'legacy' is a pre-envelope cache: a bare state with no owner, which loads as legacy-unknown.
    // A version-2 envelope without ownerId is quarantined instead, so it cannot serve as this control.
    const payload = owner === 'legacy'
      ? state
      : { version: 2, ownerId: owner === 'account' ? accountOwner : null, state };
    localStorage.setItem('tempo_user_state', JSON.stringify(payload));
  }, { owner, accountOwner: ACCOUNT_OWNER, firstRun });
  await page.goto('/');
}

test('local-only cache: primary Start Rep opens the ritual with no sign-in notice', async ({ page }) => {
  await openHome(page, 'local', false);
  const start = page.getByRole('button', { name: 'Start Rep', exact: true });
  await expect(start).toBeVisible({ timeout: 60_000 });
  await start.click();
  await expect(page.getByText('Pre-rep ritual')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(SIGN_IN_COPY)).toHaveCount(0);
});

test('legacy cache with no owner: primary Start Rep still opens the ritual', async ({ page }) => {
  await openHome(page, 'legacy', false);
  const start = page.getByRole('button', { name: 'Start Rep', exact: true });
  await expect(start).toBeVisible({ timeout: 60_000 });
  await start.click();
  await expect(page.getByText('Pre-rep ritual')).toBeVisible({ timeout: 10_000 });
});

test('local-only cache: first-run start opens the ritual', async ({ page }) => {
  await openHome(page, 'local', true);
  const start = page.getByRole('button', { name: 'Start your first rep', exact: true });
  await expect(start).toBeVisible({ timeout: 60_000 });
  await start.click();
  await expect(page.getByText('Pre-rep ritual')).toBeVisible({ timeout: 10_000 });
});

test('first-run start button renders its ember fill, not a bare label', async ({ page }) => {
  await openHome(page, 'local', true);
  const start = page.getByRole('button', { name: 'Start your first rep', exact: true });
  await expect(start).toBeVisible({ timeout: 60_000 });
  const fill = await start.evaluate(element => getComputedStyle(element).backgroundColor);
  expect(fill).toBe(EMBER);
});

test('account cache without a session: primary Start Rep is disabled, explains sign-in, and starts nothing', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await openHome(page, 'account', false);
  await expect(page.getByText(SIGN_IN_COPY).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
  const start = page.getByRole('button', { name: 'Start Rep', exact: true });
  await expect(start).toHaveAttribute('aria-disabled', 'true');
  await start.click({ force: true });
  await page.waitForTimeout(2_500);
  await expect(page.getByText('Pre-rep ritual')).toHaveCount(0);
  expect(pageErrors).toEqual([]);
  await page.screenshot({ path: 'test-results/home-start-signed-out-375x812.png' });
  await page.getByTestId('home-start-sign-in').click();
  await expect(page.getByText(SIGN_IN_SCREEN_TEXT)).toBeVisible({ timeout: 15_000 });
});

test('account cache without a session: first-run start is disabled with the same explanation', async ({ page }) => {
  await openHome(page, 'account', true);
  await expect(page.getByText(SIGN_IN_COPY).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
  const start = page.getByRole('button', { name: 'Start your first rep', exact: true });
  await expect(start).toHaveAttribute('aria-disabled', 'true');
  await start.click({ force: true });
  await page.waitForTimeout(2_500);
  await expect(page.getByText('Pre-rep ritual')).toHaveCount(0);
});
