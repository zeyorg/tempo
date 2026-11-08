import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 } });
test.setTimeout(240_000);

// Browser geometry for the Reps header, the Show planned reps row and the Reflection tags filter label.
// Boxes come from getBoundingClientRect in CSS pixels at 375x812, where the screen content spans x 20 to 355.
const CONTENT_RIGHT_EDGE = 355;
const MIN_TOUCH_TARGET = 44;
// Test-only: models device text that renders wider than the 15px base label.
const REFLECTION_LABEL_TEXT_SCALE = 1.1;

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  return errors;
}

async function openReps(page: Page) {
  await page.clock.setFixedTime(new Date('2026-10-27T10:00:00+08:00'));
  await page.addInitScript(() => {
    localStorage.setItem('tempo_user_state', JSON.stringify({ version: 2, ownerId: null, state: {
      onboardingComplete: true, preferences: {}, shutdownNotes: [], sessions: [],
    }}));
  });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Reps', exact: true }).click();
  await expect(page.getByText('Your reps', { exact: true })).toBeVisible({ timeout: 120_000 });
  // The intro overlay and the pager slide both finish within this window, matching verify-reps-calendar.
  await page.waitForTimeout(2500);
}

// A non-today day keeps the selected-day assertions meaningful: header and toggle actions must not reset it.
async function selectThursdayOctober29(page: Page) {
  await page.getByRole('button', { name: 'Thursday, October 29', exact: true }).click();
  await expect(page.getByText('Thursday, October 29', { exact: true })).toBeVisible();
}

test('Reps header puts the title left and the calendar directly left of the filter', async ({ page }) => {
  const errors = collectPageErrors(page);
  await openReps(page);
  await selectThursdayOctober29(page);

  const calendarButton = page.getByRole('button', { name: 'Open month calendar', exact: true });
  const filterButton = page.getByRole('button', { name: /^Filter history/ });
  const title = await page.getByText('Your reps', { exact: true }).boundingBox();
  const calendar = await calendarButton.boundingBox();
  const filter = await filterButton.boundingBox();
  expect(title, 'title bounds').not.toBeNull();
  expect(calendar, 'calendar button bounds').not.toBeNull();
  expect(filter, 'filter button bounds').not.toBeNull();
  const t = title!;
  const c = calendar!;
  const f = filter!;

  expect.soft(t.x + t.width, 'title ends before the calendar button starts').toBeLessThanOrEqual(c.x);
  expect.soft(c.x + c.width, 'calendar button ends before the filter button starts').toBeLessThanOrEqual(f.x);
  expect.soft(f.x - (c.x + c.width), 'calendar sits immediately left of the filter').toBeLessThanOrEqual(8);
  expect.soft(Math.abs(f.x + f.width - CONTENT_RIGHT_EDGE), 'filter stays on the right content edge').toBeLessThanOrEqual(1);
  const center = (box: { y: number; height: number }) => box.y + box.height / 2;
  expect.soft(Math.abs(center(t) - center(c)), 'title and calendar share a vertical center').toBeLessThanOrEqual(3);
  expect.soft(Math.abs(center(c) - center(f)), 'calendar and filter share a vertical center').toBeLessThanOrEqual(1);
  expect.soft(c.width, 'calendar touch target width').toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  expect.soft(c.height, 'calendar touch target height').toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  expect.soft(f.width, 'filter touch target width').toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  expect.soft(f.height, 'filter touch target height').toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);

  // Behavior is unchanged: both controls still open their sheets, and the selected day survives each round trip.
  await calendarButton.click();
  await expect(page.getByText('October 2026', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close calendar', exact: true }).last().click();
  await expect(page.getByText('October 2026', { exact: true })).toBeHidden();
  await expect(page.getByText('Thursday, October 29', { exact: true })).toBeVisible();

  await filterButton.click();
  await expect(page.getByText('Filter history', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show results', exact: true }).click();
  await expect(page.getByText('Filter history', { exact: true })).toBeHidden();
  await expect(page.getByText('Thursday, October 29', { exact: true })).toBeVisible();

  expect(errors).toEqual([]);
});

test('Show planned reps keeps a compact switch inside a 44pt row and keeps the selected day', async ({ page }) => {
  const errors = collectPageErrors(page);
  await openReps(page);
  await selectThursdayOctober29(page);

  const toggle = page.getByRole('switch', { name: 'Show planned reps', exact: true });
  const switchInput = toggle.locator('input[role="switch"]');
  const switchRoot = switchInput.locator('xpath=..');
  const row = page.getByText('Show planned reps', { exact: true }).locator('xpath=..');
  await expect(switchInput).toBeChecked();

  const rowBox = await row.boundingBox();
  const switchBox = await switchRoot.boundingBox();
  expect(rowBox, 'row bounds').not.toBeNull();
  expect(switchBox, 'switch bounds').not.toBeNull();
  const layout = await switchRoot.evaluate(el => ({ width: (el as HTMLElement).offsetWidth, height: (el as HTMLElement).offsetHeight }));
  const rowRect = rowBox!;
  const sw = switchBox!;

  expect.soft(rowRect.height, 'row is at least a 44pt touch row').toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  expect.soft(sw.y - rowRect.y, 'switch clears the top border').toBeGreaterThanOrEqual(4);
  expect.soft(rowRect.y + rowRect.height - (sw.y + sw.height), 'switch clears the bottom border').toBeGreaterThanOrEqual(4);
  // The switch is drawn scaled down inside its layout box; the rendered box must be smaller than the layout box.
  expect.soft(sw.width, 'rendered switch is compact relative to its layout width').toBeLessThanOrEqual(layout.width * 0.85);
  expect.soft(sw.height, 'rendered switch is compact relative to its layout height').toBeLessThanOrEqual(layout.height * 0.85);

  await toggle.click();
  await expect(switchInput).not.toBeChecked();
  await toggle.click();
  await expect(switchInput).toBeChecked();
  await expect(page.getByText('Thursday, October 29', { exact: true })).toBeVisible();

  expect(errors).toEqual([]);
});

test('Reflection tags keeps its first word on one line at a larger text size', async ({ page }) => {
  const errors = collectPageErrors(page);
  await openReps(page);
  await page.getByRole('button', { name: /^Filter history/ }).click();

  const label = page.getByText('Reflection tags', { exact: true });
  await expect(label).toBeVisible();
  const firstWordLineCount = () => label.evaluate(el => {
    const range = document.createRange();
    range.setStart(el.firstChild!, 0);
    range.setEnd(el.firstChild!, 'Reflection'.length);
    return range.getClientRects().length;
  });
  expect(await firstWordLineCount(), 'Reflection stays on one line at the base size').toBe(1);

  await label.evaluate((el, scale) => { (el as HTMLElement).style.fontSize = `${15 * scale}px`; }, REFLECTION_LABEL_TEXT_SCALE);
  expect(await firstWordLineCount(), 'Reflection stays on one line at 110% label text').toBe(1);

  expect(errors).toEqual([]);
});
