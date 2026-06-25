import { test, expect, chromium } from '@playwright/test';

const FREE_SEED = JSON.stringify({
  version: 1,
  state: {
    sessions: [],
    repCategories: [{ id: 'cat-work', name: 'Work', color: '#a33028' }],
    shutdownNotes: [],
    onboardingComplete: true,
    preferences: {
      onboardingPaywallChoice: 'free',
      hasFirstRealReturn: true,
      pushPermissionAsked: true,
      notificationsAsked: true,
      notificationsEnabled: false,
      scheduledReps: [{
        id: 'legacy-rep',
        label: 'Read stats chapter',
        hour: 10,
        minute: 0,
        daysOfWeek: [1],
        durationMinutes: 25,
        enabled: true,
      }],
    },
  },
});

const PREMIUM_SEED = JSON.stringify({
  version: 1,
  state: {
    sessions: [],
    repCategories: [{ id: 'cat-work', name: 'Work', color: '#a33028' }],
    shutdownNotes: [],
    onboardingComplete: true,
    preferences: {
      onboardingPaywallChoice: 'annual',
      hasFirstRealReturn: true,
      pushPermissionAsked: true,
      notificationsAsked: true,
      notificationsEnabled: false,
      scheduledReps: [],
    },
  },
});

async function openApp(seed: string) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await context.addInitScript((state) => {
    localStorage.setItem('tempo_user_state', state);
  }, seed);
  const page = await context.newPage();
  await page.goto('http://localhost:8177');
  await expect(page.getByRole('tab', { name: 'You' })).toBeVisible({ timeout: 15000 });
  return { browser, page };
}

async function openSettings(seed: string) {
  const { browser, page } = await openApp(seed);
  await page.getByRole('tab', { name: 'You' }).click();
  await page.getByRole('button', { name: 'Open settings' }).click();
  await expect(page.getByText('How you train')).toBeVisible({ timeout: 8000 });
  return { browser, page };
}

test('TEM-178: free user can view existing scheduled reps but cannot create new ones', async () => {
  const { browser, page } = await openApp(FREE_SEED);
  try {
    await expect(page.getByText('Scheduled reps')).toBeVisible();
    await expect(page.getByText('Read stats chapter')).toBeVisible();
    await page.getByRole('tab', { name: 'You' }).click();
    await page.getByRole('button', { name: 'Open settings' }).click();
    await expect(page.getByText('10:00 AM').last()).toBeVisible();
    await page.getByRole('button', { name: /scheduled reps, premium feature/i }).scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: /scheduled reps, premium feature/i }).click();
    await expect(page.getByText('Unlock scheduled reps')).toBeVisible({ timeout: 8000 });
    await expect(page.getByText('Plan a specific rep with duration, depth mode, category, and start time.')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/TEM-178-free-scheduled-lock.png' });
  } finally {
    await browser.close();
  }
});

test('TEM-178: premium user can create a scheduled rep with duration, depth, category, and time', async () => {
  const { browser, page } = await openSettings(PREMIUM_SEED);
  try {
    await page.getByRole('button', { name: 'Add scheduled rep' }).scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Add scheduled rep' }).click();
    await page.getByPlaceholder('What are you working on?').fill('Write launch notes');
    await expect(page.getByText('Depth mode')).toBeVisible();
    await page.getByRole('button', { name: 'Deep' }).click();
    await page.getByRole('button', { name: 'Work' }).click();
    await page.getByRole('button', { name: '45m' }).click();
    await page.getByRole('button', { name: 'Add', exact: true }).click();

    await expect.poll(async () => page.evaluate(() => {
      const raw = localStorage.getItem('tempo_user_state');
      return raw ? JSON.parse(raw).state.preferences.scheduledReps?.[0] : null;
    })).toMatchObject({
      durationMinutes: 45,
      mode: 'Intense',
      depth: 'Deep',
      category: 'Work',
      label: 'Write launch notes',
      hour: 9,
      minute: 0,
    });
    await page.screenshot({ path: 'tests/screenshots/TEM-178-premium-scheduled-rep.png' });
  } finally {
    await browser.close();
  }
});
