import { test, expect, chromium, Browser } from '@playwright/test';
import { STORAGE } from './helpers';
import { buildStateAtLevel } from './fixtures/repFixtures';

const APP_URL = 'http://localhost:8099';

const LEVELS = [
  { level: 1, target: 15, required: 2 },
  { level: 2, target: 20, required: 3 },
  { level: 4, target: 45, required: 4 },
  { level: 5, target: 60, required: 5 },
  { level: 7, target: 90, required: 6 },
  { level: 8, target: 120, required: 7 },
  { level: 9, target: 150, required: 0 },
];

// This used to drive the in-app Dev Tools screen (5 taps on the logo, then
// "Rebuild history at level N"). That screen was removed from the product, so
// each level's rep history is now seeded straight into storage with the very
// builder Dev Tools used to call.
//
// One context per level, deliberately: addInitScript re-runs on every
// navigation, so seeding a level into an existing context and reloading would
// just be overwritten by the context's original init script.
async function openAtLevel(browser: Browser, level: number) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const state = buildStateAtLevel(STORAGE.state as any, level);
  await context.addInitScript(seeded => {
    localStorage.setItem('tempo_user_state', JSON.stringify(seeded));
  }, { version: 1, state, ownerId: null });
  const page = await context.newPage();
  await page.goto(APP_URL);
  return { context, page };
}

test('stamina ring keeps segment gaps consistent across levels', async () => {
  const browser = await chromium.launch({ headless: true });
  const errors: string[] = [];

  for (const level of LEVELS) {
    const { context, page } = await openAtLevel(browser, level.level);
    page.on('pageerror', error => errors.push(error.message));

    await expect(page.getByText(String(level.target), { exact: true })).toBeVisible({ timeout: 20000 });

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
    await context.close();
  }

  expect(errors).toEqual([]);
  await browser.close();
});
