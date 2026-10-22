import { expect, test, type Locator, type Page } from '@playwright/test';

// Locked analytics preview (compact): the Top route donut and the Urge timing bars.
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
  const preview = page
    .getByLabel('Locked Premium analytics preview. Start training with data.', { exact: true })
    .first();
  await preview.scrollIntoViewIfNeeded({ timeout: 300_000 });
  return preview;
}

test('locked preview: 38% clears the donut ring and urge bars fill the card', async ({ page }) => {
  test.setTimeout(600_000);
  const preview = await openLockedPreview(page);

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
    let card: HTMLElement | null = leaf('Urge timing') ?? null;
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

    return {
      labelReach,
      holeRadius,
      barCount: bars.length,
      barsToCardBottom: card.getBoundingClientRect().bottom - barBottom,
      tallestBar: Math.max(...barHeights),
      shortestBar: Math.min(...barHeights),
    };
  });

  expect(metrics.barCount).toBe(12);
  expect.soft(metrics.labelReach, '38% label corners must sit inside the donut hole').toBeLessThan(metrics.holeRadius);
  expect.soft(metrics.barsToCardBottom, 'urge bars must reach the card bottom').toBeLessThanOrEqual(10);
  expect.soft(metrics.tallestBar, 'urge bars must grow past the old 27px cap').toBeGreaterThan(OLD_MAX_BAR_PX);
  expect.soft(metrics.shortestBar, 'urge bars must keep proportional heights').toBeLessThan(metrics.tallestBar / 2);
});
