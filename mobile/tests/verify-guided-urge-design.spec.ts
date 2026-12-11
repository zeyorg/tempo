import { expect, test } from '@playwright/test';
import path from 'node:path';

test.use({ viewport: { width: 375, height: 812 } });
test.setTimeout(90000);

test('guided urge keeps the selected route clear and the timer legible', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return ['127.0.0.1', 'localhost'].includes(url.hostname) || ['data:', 'blob:'].includes(url.protocol)
      ? route.continue() : route.abort();
  });
  await page.goto('/');
  await page.getByRole('button', { name: "Let's go" }).click();
  await page.getByRole('button', { name: 'Deep work' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Phone', exact: true }).click();
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.getByRole('button', { name: 'Start my first rep' }).click();
  await expect(page.getByText('Phone is pulling you away from your rep.')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('An urge hit', { exact: true })).toBeVisible();
  await expect(page.getByText('When you feel the pull, tap below.')).toBeVisible();
  const timer = page.getByTestId('guided-urge-timer');
  await expect(timer).toHaveCSS('opacity', '0.75');
  await page.screenshot({ path: process.env.TEMPO_SCREENSHOT_DIR ? path.join(process.env.TEMPO_SCREENSHOT_DIR, 'tempo-guided-urge.png') : testInfo.outputPath('urge.png') });
  await page.setViewportSize({ width: 320, height: 568 });
  const heading = page.getByText('An urge hit', { exact: true });
  const route = page.getByText('Phone is pulling you away from your rep.');
  const hint = page.getByText('When you feel the pull, tap below.');
  const escape = page.getByRole('button', { name: 'I want to escape. Start an urge surf' });
  for (const label of [heading, route, hint, escape.getByText('I want to escape')]) {
    await label.evaluate(element => {
      const style = getComputedStyle(element);
      const fontSize = parseFloat(style.fontSize);
      const lineHeight = parseFloat(style.lineHeight);
      element.style.fontSize = `${fontSize * 1.5}px`;
      if (Number.isFinite(lineHeight)) element.style.lineHeight = `${lineHeight * 1.5}px`;
    });
  }
  await expect(heading).toBeInViewport({ ratio: 1 });
  await expect(escape).toBeInViewport({ ratio: 1 });
  await timer.evaluate(element => element.scrollIntoView({ block: 'end' }));
  await expect(timer).toBeInViewport({ ratio: 0.95 });
  const timerBounds = await timer.boundingBox();
  const hintBounds = await hint.boundingBox();
  expect(timerBounds!.y + timerBounds!.height).toBeLessThan(hintBounds!.y);
  await page.screenshot({ path: testInfo.outputPath('urge-large-text.png') });
  await escape.click();
  const orb = page.getByTestId('guided-surf-orb');
  const returnButton = page.getByRole('button', { name: "I'm back" });
  await expect(returnButton).toBeInViewport({ ratio: 1, timeout: 30000 });
  await orb.evaluate(element => element.scrollIntoView({ block: 'end' }));
  await expect(orb).toBeInViewport({ ratio: 0.9 });
  const orbBounds = await orb.boundingBox();
  const returnBounds = await returnButton.boundingBox();
  expect(orbBounds!.y + orbBounds!.height).toBeLessThan(returnBounds!.y);
  await returnButton.click();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByText('The Quick-Slip')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Clean', { exact: true })).toHaveCSS('color', 'rgb(62, 104, 75)');
  await expect(page.getByText('Returned', { exact: true })).toHaveCSS('color', 'rgb(163, 48, 40)');
  await expect(page.getByText('Escaped', { exact: true })).toHaveCSS('color', 'rgb(162, 46, 9)');
  await page.getByText('Escaped', { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: process.env.TEMPO_SCREENSHOT_DIR ? path.join(process.env.TEMPO_SCREENSHOT_DIR, 'tempo-guided-archetype.png') : testInfo.outputPath('archetype.png') });
});
