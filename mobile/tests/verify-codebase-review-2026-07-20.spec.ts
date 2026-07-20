import { expect, test } from '@playwright/test';

const STORAGE_KEY = 'tempo_user_state';
const APP_URL = process.env.TEMPO_QA_URL || 'http://127.0.0.1:8221';

const state = {
  sessions: [
    {
      id: 'qa-returned-rep',
      goal: 'Read chapter 4',
      type: 'Deep',
      mode: 'Light',
      depth: 'Deep',
      durationSeconds: 25 * 60,
      targetDurationMinutes: 25,
      startTime: Date.now() - 85 * 60 * 1000,
      endTime: Date.now() - 60 * 60 * 1000,
      outcome: 'returned',
      pauseBlocks: [
        {
          id: 'qa-urge',
          type: 'urge',
          startTime: Date.now() - 50 * 60 * 1000,
          endTime: Date.now() - 49 * 60 * 1000,
          durationSeconds: 60,
          category: 'Phone',
        },
      ],
      actualEscapeRoutes: ['Phone'],
    },
  ],
  shutdownNotes: [],
  onboardingComplete: true,
  preferences: {
    trainingFrequency: 3,
    notificationsEnabled: false,
    notificationsAsked: true,
    pushPermissionAsked: true,
    scheduledReps: [
      {
        id: 'qa-scheduled-rep',
        label: 'Reading block',
        enabled: true,
        daysOfWeek: [new Date().getDay()],
        hour: new Date().getHours(),
        minute: new Date().getMinutes(),
        durationMinutes: 25,
        mode: 'Light',
        depth: 'Deep',
      },
    ],
  },
};

test('codebase review smoke: core tabs render at phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(({ key, value }) => {
    window.localStorage.setItem(key, JSON.stringify({ version: 1, state: value, ownerId: null }));
  }, { key: STORAGE_KEY, value: state });

  await page.goto(APP_URL);
  await expect(page.getByRole('button', { name: 'Open Focus Tank breakdown.' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('button', { name: 'Start Reading block rep' })).toBeVisible();

  await page.getByRole('tab', { name: 'Reps' }).click();
  await expect(page.getByText('Your reps')).toBeVisible();
  await expect(page.getByText('Read chapter 4')).toBeVisible();

  await page.getByRole('tab', { name: 'Reset' }).click();
  await expect(page.getByText('Start Reset')).toBeVisible();

  await page.getByRole('tab', { name: 'You' }).click();
  await expect(page.getByRole('button', { name: 'Open settings' })).toBeVisible();

  await page.screenshot({ path: 'tests/screenshots/codebase-review-2026-07-20.png', fullPage: false });
});
