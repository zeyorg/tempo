import { test, expect } from '@playwright/test';

const port = Number(process.env.TEMPO_PLAYWRIGHT_PORT || 8249);
const appUrl = `http://localhost:${port}`;

test.use({ viewport: { width: 375, height: 812 } });

// 30 completed 15-min reps earns the "Skip ritual" unlock (canSkipRitual).
function thirtyQualifyingSessions() {
  const now = Date.now();
  return Array.from({ length: 30 }, (_, i) => ({
    id: `seed-${i}`,
    startTime: now - (i + 1) * 3600_000,
    endTime: now - (i + 1) * 3600_000 + 15 * 60_000,
    durationSeconds: 15 * 60,
    mode: 'Focus',
    depth: 'Shallow',
    type: 'planned',
    goal: 'seeded rep',
  }));
}

function seededState(preferences: Record<string, unknown> = {}, sessions: unknown[] = []) {
  return {
    version: 1,
    state: {
      sessions,
      onboardingComplete: true,
      preferences: {
        hasCompletedWarmup: true,
        hasFirstRealReturn: true,
        pushPermissionAsked: true,
        notificationsAsked: true,
        notificationsEnabled: false,
        ...preferences,
      },
    },
  };
}

test.describe('TEM-250 ritual checklist editor', () => {
  test('free user tapping Edit sees the upgrade paywall, skip stays available', async ({ page }) => {
    await page.addInitScript(value => {
      localStorage.setItem('tempo_user_state', JSON.stringify(value));
    }, seededState({ onboardingPaywallChoice: 'free' }, thirtyQualifyingSessions()));
    await page.goto(appUrl, { waitUntil: 'domcontentloaded' });

    const start = page.getByRole('button', { name: /^Start Rep$/ }).first();
    await expect(start).toBeVisible({ timeout: 30_000 });
    await start.click();

    await expect(page.getByText('Set the stage.')).toBeVisible({ timeout: 15_000 });
    const editButton = page.getByRole('button', { name: /Edit ritual checklist, Pro feature/ });
    await expect(editButton).toBeVisible();
    await editButton.click();

    // Free user: paywall sheet opens, not the editor.
    await expect(page.getByText('Premium', { exact: true }).first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Edit checklist')).toHaveCount(0);

    await page.screenshot({ path: 'tests/artifacts/tem250-free-paywall.png' });

    // Dismiss the paywall and confirm the earned skip-ritual unlock is untouched
    // by the Pro gate on editing -- skipping stays free regardless.
    await page.getByLabel('Close', { exact: true }).click();
    await expect(page.getByText('Skip ritual')).toBeVisible({ timeout: 10_000 });
  });

  test('pro user can add, remove, and reorder ritual checklist items, and edits persist', async ({ page }) => {
    // Seed via evaluate + a single reload (not addInitScript): addInitScript re-runs
    // on every subsequent reload/navigation in this test, which would stomp the
    // in-progress edit back to the original seed when we reload later to check
    // persistence.
    await page.goto(appUrl, { waitUntil: 'domcontentloaded' });
    await page.evaluate(value => {
      localStorage.setItem('tempo_user_state', JSON.stringify(value));
    }, seededState({ onboardingPaywallChoice: 'annual' }));
    await page.reload({ waitUntil: 'domcontentloaded' });

    const start = page.getByRole('button', { name: /^Start Rep$/ }).first();
    await expect(start).toBeVisible({ timeout: 30_000 });
    await start.click();

    await expect(page.getByText('Set the stage.')).toBeVisible({ timeout: 15_000 });
    const editButton = page.getByRole('button', { name: 'Edit ritual checklist' });
    await expect(editButton).toBeVisible();
    await editButton.click();

    await expect(page.getByText('Edit checklist')).toBeVisible({ timeout: 10_000 });

    // Add a custom item.
    await page.getByPlaceholder('e.g. Water bottle filled').fill('Water bottle filled');
    await page.getByRole('button', { name: 'Add checklist item' }).click();
    await expect(page.getByText('Water bottle filled')).toBeVisible();

    // Remove the default "Take 3 deep breaths" item. Note: the ritual screen
    // underneath the modal still shows the old (unsaved) checklist, so we don't
    // assert absence here -- that's checked below once the edit is saved.
    await page.getByRole('button', { name: 'Remove Take 3 deep breaths' }).click();
    await expect(page.getByRole('button', { name: 'Remove Take 3 deep breaths' })).toHaveCount(0);

    // Move the newly added item up one slot.
    await page.getByRole('button', { name: 'Move Water bottle filled up' }).click();

    await page.screenshot({ path: 'tests/artifacts/tem250-pro-editor.png' });

    await page.getByRole('button', { name: 'Save checklist' }).click();

    // Editor closes, ritual screen reflects the edited checklist.
    await expect(page.getByText('Edit checklist')).toHaveCount(0);
    await expect(page.getByText('Water bottle filled')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Take 3 deep breaths')).toHaveCount(0);

    await page.screenshot({ path: 'tests/artifacts/tem250-pro-checklist-updated.png' });

    // Wait for the storage-write effect to flush before reloading.
    await expect
      .poll(async () => page.evaluate(() => localStorage.getItem('tempo_user_state')))
      .toContain('Water bottle filled');

    // Reload to confirm the custom checklist persisted to storage.
    await page.reload({ waitUntil: 'domcontentloaded' });
    const startAgain = page.getByRole('button', { name: /^Start Rep$/ }).first();
    await expect(startAgain).toBeVisible({ timeout: 30_000 });
    await startAgain.click();
    await expect(page.getByText('Water bottle filled')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Take 3 deep breaths')).toHaveCount(0);
  });
});
