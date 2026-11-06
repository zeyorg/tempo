import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 } });

test('reps filter and locked category keep their text readable', async ({ page }) => {
  test.skip(process.env.PLAYWRIGHT_BETA_PREMIUM_UNLOCK !== 'false', 'Requires Premium unlock disabled for the locked category state');
  const now = new Date('2026-10-27T10:00:00+08:00');
  await page.clock.setFixedTime(now);
  await page.addInitScript(() => {
    localStorage.setItem('tempo_user_state', JSON.stringify({ version: 2, ownerId: null, state: {
      onboardingComplete: true, preferences: {}, shutdownNotes: [],
      sessions: [{ id: 'layout-rep', type: 'Focus', mode: 'Intense', depth: 'Deep', goal: 'Layout test rep', outcome: 'completed', startTime: new Date('2026-10-27T09:00:00+08:00').getTime(), durationSeconds: 1200, targetDurationMinutes: 25, pauses: [], parkedThoughts: [] }],
    }}));
  });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Reps', exact: true }).click();
  await page.getByRole('button', { name: /^Filter history/ }).click();
  const label = page.getByText('Reflection tags', { exact: true });
  await expect(label).toBeVisible();
  const reflectionLines = await label.evaluate(el => { const range = document.createRange(); range.setStart(el.firstChild!, 0); range.setEnd(el.firstChild!, 10); return range.getClientRects().length; });
  expect(reflectionLines).toBe(1);
  await page.getByRole('button', { name: 'Show results', exact: true }).click();
  await page.getByLabel('Completed rep Layout test rep,').click();
  const locked = page.getByRole('button', { name: 'Unlock rep categories with Premium' });
  await expect(locked).toBeVisible();
  const detail = locked.getByText('Unlock per-category return patterns and see which projects pull you back fastest.', { exact: true });
  await expect(detail).toBeVisible();
  const metrics = await detail.evaluate(el => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, lineClamp: getComputedStyle(el).webkitLineClamp }));
  expect(metrics.lineClamp).toBe('none');
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight);
  await locked.click();
  await expect(page.getByText('Premium includes', { exact: true })).toBeVisible();
});
