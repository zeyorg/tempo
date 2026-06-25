import { test, expect, chromium } from '@playwright/test';

const PREMIUM_SEED = JSON.stringify({
  version: 1,
  state: {
    sessions: [],
    repCategories: [
      { id: 'cat-work', name: 'Work', color: '#a33028' },
      { id: 'cat-study', name: 'Study', color: '#5c8567' },
    ],
    shutdownNotes: [],
    onboardingComplete: true,
    preferences: {
      onboardingPaywallChoice: 'annual',
      hasFirstRealReturn: true,
      pushPermissionAsked: true,
      notificationsAsked: true,
      notificationsEnabled: false,
    },
  },
});

const FREE_SEED = JSON.stringify({
  version: 1,
  state: {
    sessions: [],
    repCategories: [
      { id: 'cat-work', name: 'Work', color: '#a33028' },
    ],
    shutdownNotes: [],
    onboardingComplete: true,
    preferences: {
      onboardingPaywallChoice: 'free',
      hasFirstRealReturn: true,
      pushPermissionAsked: true,
      notificationsAsked: true,
      notificationsEnabled: false,
    },
  },
});

test('TEM-176: premium user sees category picker on Plan session', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await context.newPage();

    await context.addInitScript((state) => {
      localStorage.setItem('tempo_user_state', state);
    }, PREMIUM_SEED);

    await page.goto('http://localhost:8176');
    await expect(page.getByRole('tab', { name: /home/i })).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: /plan session/i }).click();
    await expect(page.getByText('Plan rep')).toBeVisible({ timeout: 8000 });
    await expect(page.getByText('Category')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Work', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Study', exact: true })).toBeVisible();

    await page.screenshot({ path: 'tests/screenshots/TEM-176-plan-category-picker.png' });
  } finally {
    await browser.close();
  }
});

test('TEM-176: free user sees premium lock on category picker', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await context.newPage();

    await context.addInitScript((state) => {
      localStorage.setItem('tempo_user_state', state);
    }, FREE_SEED);

    await page.goto('http://localhost:8176');
    await expect(page.getByRole('tab', { name: /home/i })).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: /plan session/i }).click();
    await expect(page.getByRole('button', { name: /unlock rep categories/i })).toBeVisible({ timeout: 8000 });

    await page.getByRole('button', { name: /unlock rep categories/i }).click();
    await expect(page.getByText('Start with a free trial')).toBeVisible({ timeout: 8000 });

    await page.screenshot({ path: 'tests/screenshots/TEM-176-free-paywall.png' });
  } finally {
    await browser.close();
  }
});
