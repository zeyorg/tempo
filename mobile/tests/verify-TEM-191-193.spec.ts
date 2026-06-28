import { test, expect, Page } from '@playwright/test';

const BASE_URL = process.env.TEMPO_BASE_URL ?? 'http://localhost:8190';

async function resetOnboarding(page: Page) {
  await page.goto(BASE_URL);
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: "Let's go" }).click();
}

async function advanceThroughRhythm(page: Page) {
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('How often will you train?')).toBeVisible();

  const slider = page.locator('[role="slider"], input[type="range"]').first();
  await expect(slider).toBeVisible();
  await slider.click({ position: { x: 170, y: 10 }, force: true });
  await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled();
  await page.getByRole('button', { name: 'Next' }).click();
}

async function rowHeight(page: Page, name: RegExp) {
  const box = await page.getByRole('button', { name }).first().boundingBox();
  expect(box).not.toBeNull();
  return box!.height;
}

async function expectRowSelected(page: Page, name: RegExp, selected: boolean) {
  const className = await page.getByRole('button', { name }).first().evaluate(el => String(el.getAttribute('class') ?? ''));
  if (selected) {
    expect(className).toContain('border-ember');
    expect(className).toContain('bg-ember/10');
  } else {
    expect(className).toContain('border-rule');
    expect(className).toContain('bg-paper-lift');
  }
}

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('TEM-191: goal rows use shared mobile sizing and stay single-select', async ({ page }) => {
  await resetOnboarding(page);
  await expect(page.getByText('Why are you\ntraining focus?')).toBeVisible();

  const deepWork = page.getByRole('button', { name: /Deep work/ });
  const studying = page.getByRole('button', { name: /Studying/ });

  expect(await rowHeight(page, /Deep work/)).toBeGreaterThanOrEqual(68);
  expect(await rowHeight(page, /Studying/)).toBeGreaterThanOrEqual(68);

  await deepWork.click();
  await expectRowSelected(page, /Deep work/, true);
  await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled();

  await studying.click();
  await expectRowSelected(page, /Studying/, true);
  await expectRowSelected(page, /Deep work/, false);

  await page.screenshot({ path: 'test-results/TEM-191-goal-single-select.png', fullPage: false });
});

test('TEM-193: escape routes use shared sizing, multi-select, Continue copy, and skip spacing', async ({ page }) => {
  await resetOnboarding(page);
  await page.getByRole('button', { name: /Deep work/ }).click();
  await advanceThroughRhythm(page);

  await expect(page.getByText('What pulls you out?')).toBeVisible();
  await expect(page.getByText('Select all that apply')).toBeVisible();
  await expect(page.getByText("That's mine")).toHaveCount(0);
  await expect(page.getByText('Those are mine')).toHaveCount(0);

  const continueButton = page.getByRole('button', { name: 'Continue →' });
  const skipButton = page.getByRole('button', { name: 'Skip for now' });
  await expect(continueButton).toBeDisabled();
  await expect(skipButton).toBeVisible();
  const continueBox = await continueButton.boundingBox();
  const skipBox = await skipButton.boundingBox();
  expect(continueBox).not.toBeNull();
  expect(skipBox).not.toBeNull();
  expect(continueBox!.y + continueBox!.height).toBeLessThan(skipBox!.y);

  expect(await rowHeight(page, /Phone/)).toBeGreaterThanOrEqual(68);
  expect(await rowHeight(page, /Email/)).toBeGreaterThanOrEqual(68);

  const phone = page.getByRole('button', { name: /Phone/ });
  const email = page.getByRole('button', { name: /Email/ });
  await phone.click();
  await expectRowSelected(page, /Phone/, true);
  await expect(continueButton).toBeEnabled();
  await page.screenshot({ path: 'test-results/TEM-193-one-route.png', fullPage: false });

  await email.click();
  await expectRowSelected(page, /Phone/, true);
  await expectRowSelected(page, /Email/, true);
  await page.screenshot({ path: 'test-results/TEM-193-multiple-routes.png', fullPage: false });
});

test('TEM-191/TEM-193: smaller iPhone keeps CTA visible on taller route rows', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await resetOnboarding(page);
  await page.getByRole('button', { name: /Deep work/ }).click();
  await advanceThroughRhythm(page);

  const continueButton = page.getByRole('button', { name: 'Continue →' });
  await expect(continueButton).toBeVisible();
  await expect(continueButton).toBeDisabled();

  const box = await continueButton.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(667);

  await page.screenshot({ path: 'test-results/TEM-191-193-small-iphone.png', fullPage: false });
});
