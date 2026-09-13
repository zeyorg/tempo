import { expect, test } from '@playwright/test';

// Verifies F-081 (Emergency Urge Sheet custom "Other" substitution), F-092
// (Plan Session goal field 240-char cap), and F-106 (smart default color seed
// for new categories) against a seeded, onboarding-complete, premium state --
// avoiding a slow full onboarding run for findings that don't need it.
const PORT = 8199;
const BASE_URL = `http://127.0.0.1:${PORT}`;

test.use({ viewport: { width: 375, height: 812 } });
test.setTimeout(60000);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 1,
      ownerId: null,
      state: {
        // A prior session keeps Dashboard on its normal "Plan session" card
        // instead of the sessions.length === 0 first-run variant, which has
        // different CTAs entirely (needed for the F-092/F-106 navigation below).
        sessions: [{
          id: 'seed-1',
          type: 'Focus',
          mode: 'Moderate',
          depth: 'Deep',
          startTime: Date.now() - 3600_000,
          endTime: Date.now() - 3600_000 + 25 * 60 * 1000,
          durationSeconds: 25 * 60,
          targetDurationMinutes: 25,
          goal: 'Seed rep',
          outcome: 'completed',
        }],
        shutdownNotes: [],
        onboardingComplete: true,
        preferences: {
          onboardingPaywallChoice: 'annual',
          customDefaultEscapeRoute: 'Discord',
        },
        repCategories: [
          { id: 'work', name: 'Work', color: '#a33028', sortOrder: 0, updatedAt: 1 },
          { id: 'study', name: 'Study', color: '#5c8567', sortOrder: 1, updatedAt: 1 },
          { id: 'creative', name: 'Creative', color: '#a37a4f', sortOrder: 2, updatedAt: 1 },
          { id: 'admin', name: 'Admin', color: '#2e2622', sortOrder: 3, updatedAt: 1 },
          { id: 'other', name: 'Other', color: '#3d3530', sortOrder: 4, updatedAt: 1 },
        ],
      },
    }));
  });
  await page.goto(BASE_URL);
});

test('F-081: Emergency Urge Sheet substitutes the custom "Other" label', async ({ page }) => {
  await page.getByRole('button', { name: 'Emergency urge, open urge surf' }).click();
  await expect(page.getByText('Emergency urge').first()).toBeVisible();
  // The custom label must render; the literal word "Other" must not appear as a pill.
  await expect(page.getByText('Discord', { exact: true })).toBeVisible();
  await expect(page.getByText('Other', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/f081-emergency-urge-other-label.png' });
});

test('F-092: Plan Session goal field caps input at 240 characters', async ({ page }) => {
  await page.getByRole('button', { name: 'Plan session' }).first().click();
  const goalField = page.getByPlaceholder('What are you working on?');
  await expect(goalField).toBeVisible();
  await goalField.fill('a'.repeat(300));
  await expect(goalField).toHaveValue('a'.repeat(240));
  await page.screenshot({ path: 'test-results/f092-goal-maxlength.png' });
});

test('F-106: Add Category seeds the first unused palette color, not always the first swatch', async ({ page }) => {
  await page.getByRole('tab', { name: 'You' }).click();
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.getByRole('button', { name: 'Manage rep categories' }).click();
  await expect(page.getByText('Rep categories').last()).toBeVisible();
  await page.getByRole('button', { name: 'Add category' }).click();
  await expect(page.getByRole('button', { name: 'Color #8c2824' })).toBeVisible();

  // The visual "selected" ring is a dynamic-className detail on a wrapped
  // Pressable that this dev web build doesn't reliably reflect in computed
  // style, so verify the actual behavior end-to-end instead: submit the form
  // and read the persisted category record back out of the same
  // tempo_user_state localStorage key AppRoot itself reads/writes, confirming
  // the auto-picked color -- not the palette's first entry #a33028, already
  // taken by "Work" -- is what actually got saved.
  await page.getByLabel('New category name').fill('Client work');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByText('Client work')).toBeVisible();

  const persisted = await page.evaluate(() => localStorage.getItem('tempo_user_state'));
  const saved = JSON.parse(persisted ?? '{}');
  const newCategory = saved.state.repCategories.find((c: { name: string }) => c.name === 'Client work');
  expect(newCategory).toBeTruthy();
  expect(newCategory.color).toBe('#8c2824');
  await page.screenshot({ path: 'test-results/f106-default-color-seed.png' });
});
