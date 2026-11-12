import { expect, test, type Locator, type Page } from '@playwright/test';

// Paywall order and scroll access across common viewport sizes.
const SEED_FLAG = 'paywall-first-screen-seeded';
const SEED_KEY = 'tempo_user_state';
// Envelope the storage layer accepts: version 2, local-only owner, onboarded user.
const SEED_VALUE = JSON.stringify({
  version: 2,
  ownerId: null,
  state: {
    sessions: [],
    shutdownNotes: [],
    onboardingComplete: true,
    preferences: { onboardingPaywallChoice: 'free' },
  },
});
const VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];
const CTA_NAME = /Continue to purchase|Retry price|Checking price|Start \d+-day free trial/;
const DISCLOSURE = /Annual plan: App Store pricing is unavailable right now/;

type Box = { top: number; bottom: number; height: number };

test('purchase action uses semibold type without changing the shared welcome button', async ({ page }, testInfo) => {
  test.setTimeout(600_000);
  await page.route(/supabase\.co/, route => route.abort());
  await page.goto('/', { timeout: 300_000 });
  const welcome = page.getByRole('button', { name: "Let's go" });
  await expect(welcome.getByText("Let's go")).toHaveCSS('font-weight', '700');
  await openPaywall(page);
  const cta = page.getByRole('button', { name: CTA_NAME }).first();
  await expect(cta.locator('div').filter({ hasText: CTA_NAME }).last()).toHaveCSS('font-weight', '600');
  await page.screenshot({ path: testInfo.outputPath('paywall.png') });
});

async function box(locator: Locator): Promise<Box> {
  const found = await locator.boundingBox();
  if (!found) throw new Error('element has no bounding box');
  return { top: found.y, bottom: found.y + found.height, height: found.height };
}

async function openPaywall(page: Page): Promise<void> {
  // Fail closed: a run must never reach a live Supabase project.
  await page.route(/supabase\.co/, route => route.abort());
  await page.addInitScript(
    ({ flag, key, value }: { flag: string; key: string; value: string }) => {
      if (sessionStorage.getItem(flag)) return;
      sessionStorage.setItem(flag, '1');
      localStorage.setItem(key, value);
    },
    { flag: SEED_FLAG, key: SEED_KEY, value: SEED_VALUE },
  );
  await page.goto('/', { timeout: 300_000 });
  await page.getByRole('tab', { name: 'You', exact: true }).click({ timeout: 300_000 });
  await page.getByRole('button', { name: 'Upgrade to Premium' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /Annual plan/ }).first()).toBeVisible({ timeout: 300_000 });
  // React Native Web slides the modal in from below the viewport.
  await expect.poll(async () => (await page.getByRole('button', { name: 'Close', exact: true }).last().boundingBox())?.y ?? Infinity).toBeLessThan(100);
}

for (const viewport of VIEWPORTS) {
  test(`reference order remains scrollable at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    test.setTimeout(600_000);
    await page.setViewportSize(viewport);
    await openPaywall(page);
    const preview = page.getByText('Analytics preview', { exact: true }).last();
    const benefits = page.getByText('Premium includes', { exact: true }).last();
    const annual = page.getByRole('button', { name: /Annual plan/ }).first();
    const monthly = page.getByRole('button', { name: /Monthly plan/ }).first();
    const cta = page.getByRole('button', { name: CTA_NAME }).first();
    const disclosure = page.getByText(DISCLOSURE).last();
    const positions = await Promise.all([preview, benefits, annual, monthly, disclosure, cta].map(box));
    console.log(`${viewport.width}x${viewport.height}: preview top ${positions[0].top.toFixed(0)}, annual bottom ${positions[2].bottom.toFixed(0)}, CTA bottom ${positions[5].bottom.toFixed(0)}`);
    for (let i = 1; i < 4; i++) expect(positions[i].top).toBeGreaterThan(positions[i - 1].top);
    expect(positions[4].bottom).toBeLessThanOrEqual(positions[5].top);
    await cta.scrollIntoViewIfNeeded();
    expect((await box(cta)).bottom).toBeLessThanOrEqual(viewport.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}

test('See weekly plan scrolls to the existing weekly option above the purchase action', async ({ page }) => {
  test.setTimeout(600_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await openPaywall(page);

  const weekly = page.getByRole('button', { name: /Weekly plan/ }).first();
  const cta = page.getByRole('button', { name: CTA_NAME }).first();
  await expect(weekly).toHaveCount(1);
  const initialWeeklyTop = (await box(weekly)).top;
  await page.getByRole('button', { name: 'See weekly plan' }).first().click();
  await expect(weekly).toBeVisible();
  await expect.poll(async () => (await box(weekly)).top).toBeLessThan(initialWeeklyTop - 40);
  await expect.poll(async () => (await box(weekly)).bottom).toBeLessThanOrEqual((await box(cta)).top);
  const weeklyBox = await box(weekly);
  const ctaBox = await box(cta);
  expect(weeklyBox.top).toBeGreaterThanOrEqual(0);
  expect(weeklyBox.bottom, 'weekly row does not overlap the purchase action').toBeLessThanOrEqual(ctaBox.top);
  await expect(page.getByRole('button', { name: 'See weekly plan' })).toHaveCount(0);
});

test('selected plan disclosure stays with the purchase action when selection changes', async ({ page }) => {
  test.setTimeout(600_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await openPaywall(page);
  await page.getByRole('button', { name: /Monthly plan/ }).first().click();
  const message = 'Monthly plan: App Store pricing is unavailable right now.';
  const disclosure = page.getByText(message, { exact: true }).last();
  await expect(disclosure).toBeVisible();
  await disclosure.scrollIntoViewIfNeeded();
  const disclosureBox = await box(disclosure);
  const ctaBox = await box(page.getByRole('button', { name: CTA_NAME }).first());
  expect(disclosureBox.top).toBeGreaterThanOrEqual(0);
  expect(disclosureBox.bottom).toBeLessThanOrEqual(ctaBox.top);
});

test('purchase action stays completely visible while scrolling plans', async ({ page }) => {
  test.setTimeout(600_000);
  await page.setViewportSize({ width: 360, height: 740 });
  await openPaywall(page);
  const cta = page.getByRole('button', { name: CTA_NAME }).first();
  // The production CTA settles after the price lookup resolves and the modal entrance ends, so wait for the
  // disclosure and for two consecutive reads with the same CTA position before reading geometry.
  await expect(page.getByText(DISCLOSURE).last()).toBeVisible();
  let lastTop = Number.NaN;
  await expect.poll(async () => {
    const { top, bottom } = await box(cta);
    const settled = top === lastTop && bottom <= 740;
    lastTop = top;
    return settled;
  }).toBe(true);
  const initial = await box(cta);
  console.log(`CTA initially: top ${initial.top}, bottom ${initial.bottom}, height ${initial.height}`);
  expect(initial.top).toBeGreaterThanOrEqual(0);
  expect(initial.bottom).toBeLessThanOrEqual(740);
  await page.getByRole('button', { name: /Monthly plan/ }).first().scrollIntoViewIfNeeded();
  const afterScroll = await box(cta);
  expect(Math.abs(afterScroll.top - initial.top)).toBeLessThan(2);
  const monthly = page.getByRole('button', { name: /Monthly plan/ }).first();
  const annual = page.getByRole('button', { name: /Annual plan/ }).first();
  await monthly.click();
  await expect(page.getByText('Monthly plan: App Store pricing is unavailable right now.', { exact: true }).last()).toBeVisible();
  const weekly = page.getByRole('button', { name: /Weekly plan/ }).first();
  await weekly.scrollIntoViewIfNeeded();
  await weekly.click();
  await expect(page.getByText('Weekly plan: App Store pricing is unavailable right now.', { exact: true }).last()).toBeVisible();
  await annual.click();
  await expect(page.getByText(DISCLOSURE).last()).toBeVisible();
  for (const name of ['Restore purchases', 'Terms', 'Privacy']) {
    const link = page.getByRole(name === 'Restore purchases' ? 'button' : 'link', { name, exact: true }).last();
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeInViewport();
  }
});

test('purchase action stays visible with enlarged text on a short screen', async ({ page }) => {
  test.setTimeout(600_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 480 });
  await openPaywall(page);
  await page.addStyleTag({ content: 'body { zoom: 1.6 }' });
  const cta = page.getByRole('button', { name: CTA_NAME }).first();
  const bounds = await box(cta);
  expect(bounds.top).toBeGreaterThanOrEqual(0);
  expect(bounds.bottom).toBeLessThanOrEqual(480);
  await page.getByRole('button', { name: /Monthly plan/ }).first().scrollIntoViewIfNeeded();
  expect((await box(cta)).bottom).toBeLessThanOrEqual(480);
});
