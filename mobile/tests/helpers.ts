import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

export const APP_URL = 'http://localhost:8136';

export const STORAGE = {
  version: 1,
  state: {
    sessions: [],
    shutdownNotes: [],
    onboardingComplete: true,
    preferences: {
      pushPermissionAsked: true,
      notificationsAsked: true,
      notificationsEnabled: false,
    },
  },
};

export async function prime(page: Page) {
  await page.addInitScript(storage => {
    window.localStorage.setItem('tempo_user_state', JSON.stringify(storage));
  }, STORAGE);
}

export async function completeRitual(page: Page) {
  await expect(page.getByText('Pre-rep ritual')).toBeVisible({ timeout: 10000 });
  for (const label of ['Do Not Disturb on', 'Close distracting apps', 'Desk cleared', 'Take 3 deep breaths']) {
    await page.getByRole('button', { name: new RegExp(label, 'i') }).click();
  }
  await page.getByRole('button', { name: /^Start Rep$/ }).last().click();
}
