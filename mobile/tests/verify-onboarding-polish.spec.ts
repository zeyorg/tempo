import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 } });
test.setTimeout(90000);

test('onboarding selection, rhythm and reveal describe the chosen inputs', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: "Let's go" }).click();
  await expect(page.getByText('Choose the main reason you want to train focus.')).toBeVisible();
  const deep = page.getByRole('button', { name: 'Deep work' });
  await deep.click();
  await page.getByRole('button', { name: 'Next' }).click();
  const rhythm = page.getByTestId('onboarding-step-rhythm');
  await rhythm.getByTestId('frequency-option-7').click();
  const labels = rhythm.getByText('Daily', { exact: true });
  await expect(labels).toHaveCount(2);
  const bounds = await labels.nth(0).boundingBox();
  const container = await rhythm.boundingBox();
  expect(bounds && container && Math.abs((bounds.x + bounds.width / 2) - (container.x + container.width / 2))).toBeLessThan(2);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Phone', exact: true }).click();
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.getByRole('button', { name: 'Start my first rep' }).click();
  await expect(page.getByText('An urge hit')).toHaveCSS('font-size', '24px', { timeout: 15000 });
  // The escape button pulses continuously, so the stability check never passes. Force the tap, as the "I'm back" step does.
  await page.getByRole('button', { name: 'I want to escape. Start an urge surf' }).click({ timeout: 15000, force: true });
  await page.getByRole('button', { name: "I'm back" }).click({ timeout: 30000, force: true });
  await page.getByRole('button', { name: 'Continue', exact: true }).click({ timeout: 15000 });
  await expect(page.getByText('Your focus archetype')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('You selected a digital escape route. Practice noticing the urge and returning to your rep.')).toBeVisible();
  await expect(page.getByText('Your training target')).toBeVisible();
  await expect(page.getByText('full to start')).toHaveCount(0);
  await expect(page.getByText(/possible in your first month/)).toHaveCount(0);
  const revealContinue = page.getByRole('button', { name: 'Continue →' });
  const continueBounds = await revealContinue.boundingBox();
  expect(continueBounds).not.toBeNull();
  expect(continueBounds!.y + continueBounds!.height).toBeLessThanOrEqual(812);
  const scrollBottom = await page.getByText('Escaped', { exact: true }).evaluate(el => {
    let parent = el.parentElement;
    while (parent && !/(auto|scroll)/.test(getComputedStyle(parent).overflowY)) parent = parent.parentElement;
    return parent?.getBoundingClientRect().bottom ?? null;
  });
  expect(scrollBottom).not.toBeNull();
  expect(continueBounds!.y - scrollBottom!).toBeGreaterThanOrEqual(12);
  await page.screenshot({ path: 'test-results/onboarding-archetype-initial.png' });
  const escaped = page.getByText('Escaped', { exact: true });
  const beforeScroll = await escaped.boundingBox();
  await page.mouse.move(200, 500);
  await page.mouse.wheel(0, 500);
  await expect.poll(async () => (await escaped.boundingBox())!.y).toBeLessThan(beforeScroll!.y);
  // Every reveal item must be reachable above the persistent action, including
  // the disclosure content added after the scroll view first renders.
  for (const text of ['Clean', 'Returned', 'Escaped', "You left and didn't return.", 'This fills in as you train.']) {
    const item = page.getByText(text, { exact: true });
    await item.scrollIntoViewIfNeeded();
    const box = await item.boundingBox();
    expect(box, text).not.toBeNull();
    expect(box!.y, text).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height, text).toBeLessThanOrEqual(continueBounds!.y);
    expect(await item.evaluate(el => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!hit && (hit === el || el.contains(hit));
    }), text).toBe(true);
  }
  await page.screenshot({ path: 'test-results/onboarding-archetype-scrolled.png' });
  await page.getByRole('button', { name: 'How we calculated this' }).click();
  await expect(page.getByText('Escape routes', { exact: true })).toBeVisible();
  const disclosureEnd = page.getByText('Phone', { exact: true }).last();
  await disclosureEnd.scrollIntoViewIfNeeded();
  const disclosureBox = await disclosureEnd.boundingBox();
  expect(disclosureBox!.y + disclosureBox!.height).toBeLessThanOrEqual(continueBounds!.y);
  await revealContinue.click();
  await page.getByRole('button', { name: /close/i }).first().click();
  const plans = page.getByRole('button', { name: 'See annual and monthly plans' });
  const free = page.getByRole('button', { name: 'Continue with free access', exact: true });
  await expect(plans).toBeVisible();
  await expect(free).toBeVisible();
  // Compare positions once the sheet has stopped moving.
  await expect.poll(async () => {
    const [planBox, freeBox] = await Promise.all([plans.boundingBox(), free.boundingBox()]);
    return planBox && freeBox ? planBox.y - freeBox.y : Number.POSITIVE_INFINITY;
  }).toBeLessThan(0);
  await expect(page.getByText('$2.99', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/onboarding-polish.png' });
});
