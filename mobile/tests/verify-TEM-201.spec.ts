import { expect, test } from '@playwright/test';

const APP_URL = process.env.TEMPO_BASE_URL ?? 'http://localhost:8301';
const STORAGE_KEY = 'tempo_user_state';

function priorLevelOneRep() {
  const startTime = Date.now() - 26 * 60 * 60 * 1000;
  return {
    id: 'tem-201-prior-rep',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + 15 * 60 * 1000,
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    goal: 'Prior level-one rep',
    outcome: 'completed',
    pauses: [],
  };
}

async function seedReadyState(page: import('@playwright/test').Page) {
  await page.addInitScript(([key, value]) => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, [
    STORAGE_KEY,
    {
      version: 1,
      state: {
        onboardingComplete: true,
        sessions: [priorLevelOneRep()],
        shutdownNotes: [],
        preferences: {
          hasFirstRealReturn: true,
          pushPermissionAsked: true,
          notificationsAsked: true,
          notificationsEnabled: false,
          trainingFrequency: 3,
        },
        repCategories: [
          { id: 'work', label: 'Work', color: '#a33028', archived: false },
          { id: 'study', label: 'Study', color: '#5c8567', archived: false },
        ],
      },
    },
  ]);
}

test.use({
  viewport: { width: 375, height: 812 },
  hasTouch: true,
  video: 'on',
});

test('TEM-201 level-up and rep-complete celebrations stay readable in motion', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await seedReadyState(page);
  await page.goto(APP_URL);

  await page.getByRole('button', { name: /Start Rep|Start your first rep/ }).first().click({ force: true });
  await expect(page.getByText('Pre-rep ritual')).toBeVisible({ timeout: 10000 });
  for (const label of ['Do Not Disturb on', 'Close distracting apps', 'Desk cleared', 'Take 3 deep breaths']) {
    await page.getByRole('button', { name: new RegExp(label, 'i') }).click({ force: true });
  }
  await page.getByRole('button', { name: /^Start Rep$/ }).last().click({ force: true });

  await expect(page.getByText('Dev · finish now')).toBeVisible({ timeout: 10000 });
  await page.getByRole('button', { name: 'Dev finish rep now' }).click({ force: true });
  const saveRep = page.getByRole('button', { name: 'Save Rep' });
  await expect(saveRep).toBeVisible({ timeout: 10000 });
  await saveRep.click({ force: true });

  await expect(page.getByText(/Rep complete|The comeback is the rep/)).toBeVisible({ timeout: 10000 });
  await page.screenshot({ path: 'test-results/TEM-201-rep-complete-fade-in.png', fullPage: false });
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'test-results/TEM-201-rep-complete-hold.png', fullPage: false });

  await expect(page.getByText('Stamina up')).toBeVisible({ timeout: 6000 });
  await page.screenshot({ path: 'test-results/TEM-201-level-up-fade-in.png', fullPage: false });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/TEM-201-level-up-effects.png', fullPage: false });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: 'test-results/TEM-201-level-up-handoff.png', fullPage: false });
  await expect(page.getByText('Focus Tank grew')).toBeVisible({ timeout: 6000 });

  expect(pageErrors).toEqual([]);
});
