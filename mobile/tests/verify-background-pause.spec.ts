import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 } });

test('historical background pause appears neutrally and survives reload', async ({ page }) => {
  const start = new Date();
  start.setHours(9, 0, 0, 0);
  const pause = { type: 'background', startTime: start.getTime() + 60000, durationSeconds: 30, reason: 'distraction', extra: 'preserved' };
  const state = { sessions: [{ id: 'background-test', type: 'Focus', mode: 'Moderate', depth: 'Deep', startTime: start.getTime(), endTime: start.getTime() + 900000, durationSeconds: 900, goal: 'Historical background test', outcome: 'completed', pauses: [pause] }], shutdownNotes: [], onboardingComplete: true };
  await page.addInitScript(({ state: seeded }) => {
    if (sessionStorage.getItem('background-seeded')) return;
    sessionStorage.setItem('background-seeded', '1');
    localStorage.setItem('tempo_user_state', JSON.stringify({ version: 2, ownerId: null, state: seeded }));
  }, { state });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Reps', exact: true }).click();
  await page.getByText('Historical background test', { exact: true }).click();
  const pauseRow = page.getByRole('button', { name: /App backgrounded/ });
  await expect(pauseRow).toBeVisible();
  await expect(page.getByText(/App was in the background at/)).toBeVisible();
  await expect(pauseRow.getByText('Escaped', { exact: true })).toHaveCount(0);
  await expect(pauseRow.getByText('Returned', { exact: true })).toHaveCount(0);
  await page.reload();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tempo_user_state')!));
  expect(saved.state.sessions[0].pauses[0]).toEqual(pause);
  expect(saved.state.sessions[0].outcome).toBe('completed');
});
