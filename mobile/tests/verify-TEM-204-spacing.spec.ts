import { expect, type Locator, test } from '@playwright/test';

const baseURL = process.env.TEMPO_PREVIEW_URL ?? 'http://localhost:8194';
const seed = {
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
    },
  },
};

test.use({ viewport: { width: 375, height: 812 } });

async function waitForStableLayout(locator: Locator) {
  await expect(locator).toBeVisible();
  await locator.evaluate(async element => {
    const box = () => {
      const rect = element.getBoundingClientRect();
      return `${Math.round(rect.x)}:${Math.round(rect.y)}:${Math.round(rect.width)}:${Math.round(rect.height)}`;
    };

    let previous = box();
    let stableFrames = 0;
    const deadline = performance.now() + 3000;

    while (stableFrames < 3 && performance.now() < deadline) {
      await new Promise(requestAnimationFrame);
      const next = box();
      stableFrames = next === previous ? stableFrames + 1 : 0;
      previous = next;
    }

    if (stableFrames < 3) {
      throw new Error('Layout did not settle before screenshot');
    }
  });
}

test('TEM-204 spacing audit surfaces render on mobile viewport', async ({ page }) => {
  await page.addInitScript(storage => {
    localStorage.setItem('tempo_user_state', JSON.stringify(storage));
  }, seed);

  await page.goto(baseURL);
  await expect(page.getByRole('tab', { name: /home/i })).toBeVisible({ timeout: 60000 });
  await waitForStableLayout(page.getByRole('button', { name: /start your first rep|start rep/i }).first());
  await page.screenshot({ path: 'test-results/TEM-204-dashboard.png', fullPage: false });

  await page.getByRole('button', { name: /plan session/i }).click();
  await waitForStableLayout(page.getByText('Plan rep'));
  for (const label of ['Shallow', 'Light', 'Moderate', 'Deep']) {
    await page.getByRole('button', { name: new RegExp(`^${label}\\b`, 'i') }).click();
    await waitForStableLayout(page.getByRole('button', { name: new RegExp(`^${label}\\b`, 'i') }));
    await page.screenshot({ path: `test-results/TEM-204-plan-${label.toLowerCase()}.png`, fullPage: false });
  }

  await page.getByRole('textbox').first().fill('Spacing verification rep');
  await page.getByRole('button', { name: /^Start Rep$/ }).last().click();
  await waitForStableLayout(page.getByText('Set the stage.'));
  await page.screenshot({ path: 'test-results/TEM-204-timer-ritual.png', fullPage: false });
  for (const label of ['Do Not Disturb on', 'Close distracting apps', 'Desk cleared', 'Take 3 deep breaths']) {
    await page.getByRole('button', { name: new RegExp(label, 'i') }).click();
  }
  await page.getByRole('button', { name: /^Start Rep$/ }).last().click();
  await waitForStableLayout(page.getByText('Spacing verification rep'));
  await page.screenshot({ path: 'test-results/TEM-204-timer-running.png', fullPage: false });

  const body = page.locator('body');
  await expect(body).toContainText(/Tempo|rep|Duration|Return|Focus|Spacing/i);
});
