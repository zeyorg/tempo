import { expect, test } from '@playwright/test';

for (const populated of [false, true]) {
  test(`You shows example analytics and opens the paywall (${populated ? 'with reps' : 'empty'})`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.route(/supabase\.co/, route => route.abort());
    const startTime = Date.now() - 86400000;
    const sessions = populated ? [{ id: 'example-test', type: 'Focus', mode: 'Moderate', depth: 'Deep', startTime, endTime: startTime + 900000, durationSeconds: 900, goal: 'Test rep', outcome: 'completed', pauses: [] }] : [];
    await page.addInitScript((sessions) => {
      localStorage.setItem('tempo_user_state', JSON.stringify({ version: 2, ownerId: null, state: { sessions, shutdownNotes: [], onboardingComplete: true } }));
    }, sessions);
    await page.goto('/');
    await page.getByLabel('You', { exact: true }).first().click();
    await expect(page.getByText('Example data, not your stats.', { exact: false })).toBeVisible();
    const heading = page.getByText('Premium Analytics', { exact: true });
    await expect(heading).toHaveCount(1);
    await expect(page.getByText('Premium analytics preview', { exact: true })).toHaveCount(0);
    await expect(heading).toHaveCSS('font-size', '24px');
    await expect(heading).toHaveCSS('font-family', /SourceSerif4/);
    await heading.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `C:/Users/ZEY/AppData/Local/hermes/profiles/developer/cache/scratch/locked-analytics-heading-${populated ? 'populated' : 'empty'}.png` });
    await expect(page.getByText('Return rate by week', { exact: true })).toBeVisible();
    await expect(page.getByText('How reps end', { exact: true })).toBeVisible();
    const button = page.getByRole('button', { name: 'Unlock your analytics' });
    await button.scrollIntoViewIfNeeded();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `C:/Users/ZEY/AppData/Local/hermes/profiles/developer/cache/scratch/locked-analytics-${populated ? 'populated' : 'empty'}.png` });
    await button.click();
    await expect(page.getByText('Premium includes', { exact: true }).last()).toBeVisible();
  });
}
