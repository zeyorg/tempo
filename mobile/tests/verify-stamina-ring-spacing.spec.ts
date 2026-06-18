import { test, expect, chromium, Page } from '@playwright/test';

const APP_URL = 'http://localhost:8099';
const STORAGE = JSON.stringify({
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
});

const LEVELS = [
  { level: 1, target: 15, required: 2 },
  { level: 2, target: 20, required: 3 },
  { level: 4, target: 45, required: 4 },
  { level: 5, target: 60, required: 5 },
  { level: 7, target: 90, required: 6 },
  { level: 8, target: 120, required: 7 },
  { level: 9, target: 150, required: 0 },
];

async function openDevTools(page: Page) {
  const logo = page.getByText('Tempo').first();
  await expect(logo).toBeVisible({ timeout: 12000 });
  for (let i = 0; i < 5; i += 1) {
    await logo.click();
  }
  await expect(page.getByText('Dev tools')).toBeVisible({ timeout: 8000 });
}

async function setLevel(page: Page, level: number) {
  await page.getByRole('button', { name: String(level), exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: new RegExp(`Rebuild history at level ${level}`) }).click();
  await expect(page.getByText(`L${level}`, { exact: true })).toBeVisible({ timeout: 8000 });
  await page.getByRole('button', { name: /back to dashboard/i }).click();
}

test('stamina ring keeps segment gaps consistent across levels', async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await context.addInitScript(state => {
    localStorage.setItem('tempo_user_state', state);
  }, STORAGE);
  const page = await context.newPage();

  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto(APP_URL);

  for (const level of LEVELS) {
    await openDevTools(page);
    await setLevel(page, level.level);

    await expect(page.getByText(String(level.target), { exact: true })).toBeVisible({ timeout: 8000 });

    const geometry = await page.locator('svg').evaluateAll(svgs => {
      const ringSvg = svgs.find(svg => Array.from(svg.querySelectorAll('circle')).some(circle => circle.getAttribute('stroke') === '#5c8567')) ?? svgs[0];
      const circles = Array.from(ringSvg.querySelectorAll('circle'));
      const greySegments = Array.from(ringSvg.querySelectorAll('path'))
        .filter(path => path.getAttribute('fill') === '#d1cabf')
        .map(path => path.getAttribute('d') ?? '');
      const peakRings = circles.filter(circle => circle.getAttribute('stroke') === '#a33028' && !circle.hasAttribute('stroke-dasharray'));
      return { greySegments, peakRingCount: peakRings.length };
    });

    if (level.required > 0) {
      expect(geometry.greySegments).toHaveLength(level.required);
      for (const path of geometry.greySegments) {
        expect(path).toContain('A');
      }
      expect(geometry.peakRingCount).toBe(0);
    } else {
      expect(geometry.greySegments).toHaveLength(0);
      expect(geometry.peakRingCount).toBe(1);
      await expect(page.getByText('Top tier, keep training')).toBeVisible();
    }

    await page.screenshot({
      path: `tests/screenshots/stamina-ring-level-${level.level}.png`,
      fullPage: false,
    });
  }

  expect(errors).toEqual([]);
  await browser.close();
});
