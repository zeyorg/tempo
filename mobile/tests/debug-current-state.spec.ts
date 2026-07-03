import { test, expect } from '@playwright/test';
import path from 'path';

test('debug current app state', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });

  // Wait for bundle
  const response = await page.goto('http://localhost:8100', { waitUntil: 'networkidle', timeout: 60000 });
  console.log('Response status:', response?.status());

  // Wait for React to render
  await page.waitForTimeout(3000);

  // Capture initial state
  await page.screenshot({ path: 'tests/screenshots/debug-state-initial.png', fullPage: false });

  // Log console errors
  page.on('console', msg => {
    if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text());
  });

  // Check what screen is showing
  const bodyText = await page.evaluate(() => document.body.innerText);
  console.log('Body text (first 500 chars):', bodyText.slice(0, 500));

  // Check if there's a layout issue
  const appFrame = await page.locator('[style*="border-radius"]').first().boundingBox();
  console.log('App frame bounds:', JSON.stringify(appFrame));

  // Wait for animations
  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'tests/screenshots/debug-state-after-animations.png', fullPage: false });
});
