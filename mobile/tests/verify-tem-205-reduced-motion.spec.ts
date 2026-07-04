import { expect, test } from '@playwright/test';

test.use({
  viewport: { width: 375, height: 812 },
  reducedMotion: 'reduce',
});

test('TEM-205 reduced-motion smoke renders the app', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('http://localhost:8104', { waitUntil: 'networkidle' });

  await expect(page.locator('body')).toContainText(/Tempo|Start|Rep|Focus|Continue/i);
  await expect.poll(
    () => page.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches),
  ).toBe(true);

  await page.screenshot({
    path: 'test-results/tem-205-reduced-motion-smoke.png',
    fullPage: true,
  });

  expect(pageErrors).toEqual([]);
});
