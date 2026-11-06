import { expect, test, type Locator, type Page } from '@playwright/test';

// Locked analytics preview (compact): the Top route donut and the When urges hit bars.
const SEED_FLAG = 'analytics-preview-seeded';
const SEED_KEY = 'tempo_user_state';
// Envelope the storage layer accepts: version 2, local-only owner, onboarded free user.
const SEED_VALUE = JSON.stringify({
  version: 2,
  ownerId: null,
  state: { sessions: [], shutdownNotes: [], onboardingComplete: true },
});
// The old fixed 34px bar strip capped bars at 27px (6 + 21).
const OLD_MAX_BAR_PX = 27;

async function openLockedPreview(page: Page): Promise<Locator> {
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
  await page.getByLabel('You', { exact: true }).first().click({ timeout: 300_000 });
  await page.getByRole('button', { name: 'Unlock your analytics' }).click();
  const preview = page
    .getByLabel(/^Locked Premium analytics preview with example data showing/)
    .last();
  await preview.scrollIntoViewIfNeeded({ timeout: 300_000 });
  return preview;
}

test('locked preview: 38% clears the donut ring and urge bars fill the card', async ({ page }) => {
  test.setTimeout(600_000);
  const preview = await openLockedPreview(page);
  await expect(preview.getByText('12 AM', { exact: true })).toBeVisible();
  await expect(preview.getByText('11 AM', { exact: true })).toBeVisible();

  const metrics = await preview.evaluate(root => {
    const leaf = (text: string) =>
      [...root.querySelectorAll<HTMLElement>('div')].find(el => el.childElementCount === 0 && el.textContent === text);

    // The label sits in an overlay View that is a sibling of the SVG inside the donut view.
    const label = leaf('38%');
    const svg = label?.parentElement?.parentElement?.querySelector('svg');
    const ring = svg?.querySelector('path');
    if (!label || !svg || !ring || !svg.viewBox.baseVal.width) throw new Error('donut label not found');
    // The background ring is two circles; the smaller arc radius is the hole.
    const radii: number[] = [];
    for (const match of (ring.getAttribute('d') ?? '').matchAll(/A([\d.]+),/g)) radii.push(Number(match[1]));
    const holeRadius = Math.min(...radii);
    // Dividing by the scale cancels the donut's entrance transform.
    const svgBox = svg.getBoundingClientRect();
    const scale = svgBox.width / svg.viewBox.baseVal.width;
    const cx = svgBox.left + svgBox.width / 2;
    const cy = svgBox.top + svgBox.height / 2;
    const box = label.getBoundingClientRect();
    const corners = [[box.left, box.top], [box.right, box.top], [box.left, box.bottom], [box.right, box.bottom]];
    const labelReach = Math.max(...corners.map(([x, y]) => Math.hypot(x - cx, y - cy) / scale));

    // The urge card is the nearest bordered, rounded ancestor of its title.
    let card: HTMLElement | null = leaf('When urges hit') ?? null;
    while (card) {
      const style = getComputedStyle(card);
      if (style.borderTopWidth === '1px' && parseFloat(style.borderTopLeftRadius) > 0) break;
      card = card.parentElement;
    }
    if (!card) throw new Error('urge card not found');
    const bars = [...card.querySelectorAll<HTMLElement>('div')].filter(el =>
      getComputedStyle(el).backgroundColor.startsWith('rgba(163, 48, 40'),
    );
    const barHeights = bars.map(bar => bar.getBoundingClientRect().height);
    const barBottom = Math.max(...bars.map(bar => bar.getBoundingClientRect().bottom));
    const start = leaf('12 AM')?.getBoundingClientRect();
    const end = leaf('11 AM')?.getBoundingClientRect();
    if (!start || !end) throw new Error('urge time labels not found');

    return {
      labelReach,
      holeRadius,
      barCount: bars.length,
      labelGap: Math.min(start.top, end.top) - barBottom,
      labelBottomGap: card.getBoundingClientRect().bottom - Math.max(start.bottom, end.bottom),
      labelSeparation: end.left - start.right,
      tallestBar: Math.max(...barHeights),
      shortestBar: Math.min(...barHeights),
    };
  });

  expect(metrics.barCount).toBe(12);
  expect.soft(metrics.labelReach, '38% label corners must sit inside the donut hole').toBeLessThan(metrics.holeRadius);
  expect.soft(metrics.labelGap, 'time labels must clear the bars').toBeGreaterThanOrEqual(0);
  expect.soft(metrics.labelGap, 'time labels must stay close to the bars').toBeLessThanOrEqual(8);
  expect.soft(metrics.labelBottomGap, 'time labels must fit inside the card').toBeGreaterThanOrEqual(0);
  expect.soft(metrics.labelBottomGap, 'time labels must reach the card bottom').toBeLessThanOrEqual(10);
  expect.soft(metrics.labelSeparation, 'time labels must not overlap').toBeGreaterThan(0);
  expect.soft(metrics.tallestBar, 'urge bars must grow past the old 27px cap').toBeGreaterThan(OLD_MAX_BAR_PX);
  expect.soft(metrics.shortestBar, 'urge bars must keep proportional heights').toBeLessThan(metrics.tallestBar / 2);
});

test('example return-rate labels clear their chart dots', async ({ page }) => {
  test.setTimeout(600_000);
  const preview = await openLockedPreview(page);
  await expect(preview.getByText('Example', { exact: true })).toBeVisible();
  const distances = await preview.evaluate(root => {
    const label = [...root.querySelectorAll('svg text')].find(el => el.textContent === '72%');
    const svg = label?.closest('svg');
    const dot = svg?.querySelector('circle:last-of-type');
    if (!label || !dot) throw new Error('return-rate label or dot not found');
    return { labelBottom: label.getBoundingClientRect().bottom, dotTop: dot.getBoundingClientRect().top };
  });
  expect(distances.labelBottom).toBeLessThan(distances.dotTop);
});
