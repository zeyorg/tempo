import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 } });

test('category names expose and enforce the synced 80-character limit', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 1,
      ownerId: null,
      state: {
        sessions: [],
        shutdownNotes: [],
        onboardingComplete: true,
        preferences: { onboardingPaywallChoice: 'annual' },
        repCategories: [
          { id: 'work', name: 'Work', color: '#a33028', sortOrder: 0, updatedAt: 1 },
          { id: 'study', name: 'Study', color: '#5c8567', sortOrder: 1, updatedAt: 1 },
        ],
      },
    }));
  });

  await page.goto('/');
  await page.getByRole('tab', { name: 'You', exact: true }).click();
  await page.getByRole('button', { name: 'Open settings' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Manage rep categories' }).click();
  await expect(page.getByText('Rep categories').last()).toBeVisible();

  await page.getByRole('button', { name: 'Add category' }).click();
  const name = page.getByLabel('New category name');
  await name.fill('x'.repeat(90));
  await expect(name).toHaveValue('x'.repeat(80));
  await expect(page.getByText('80/80')).toBeVisible();
  await expect(page.getByLabel('Maximum 80 characters reached')).toBeVisible();
  await page.screenshot({ path: 'test-results/category-name-boundary.png', fullPage: true });
});
