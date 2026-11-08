import fs from 'fs';
import path from 'path';
import { expect, test, type Locator, type Page } from '@playwright/test';

// Board captures for TEM-274 round 2. Test-only: the browser clock is pinned to the approved boards' day
// (Tue 27 Oct 2026, 10:00 in Manila), the board's sample reps are seeded in this file only, and the Expo web dev
// overlay is hidden in these screenshots. Product code is not changed for any of this.
test.use({ viewport: { width: 375, height: 812 }, timezoneId: 'Asia/Manila' });
test.setTimeout(300_000);

const SHOT_DIR = path.join(process.env.LOCALAPPDATA ?? '', 'hermes', 'profiles', 'developer', 'outputs', 'tempo-tem274-visual-r2');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const BOARD_NOW = new Date('2026-10-27T10:00:00+08:00');
const MON = '2026-10-26';
const TUE = '2026-10-27';
const WED = '2026-10-28';
const FRI = '2026-10-30';
const MINUTE = 60_000;
const MEASURE = process.env.TEMPO_BOARD_MEASURE === '1';

function at(dayKey: string, hhmm: string): number {
  return new Date(`${dayKey}T${hhmm}:00+08:00`).getTime();
}

// The approved boards' sample rows. Modes are picked so the app's own labels read "Focus / Deep" and "Focus / Shallow".
function boardState() {
  const reviewStart = at(MON, '16:20');
  const draftStart = at(TUE, '09:10');
  return {
    sessions: [
      {
        id: 'board-review-notes', type: 'Focus', mode: 'Intense', depth: 'Deep', goal: 'Review lecture notes', category: 'Study',
        outcome: 'completed', startTime: reviewStart, endTime: reviewStart + 22 * MINUTE, durationSeconds: 22 * 60,
        targetDurationMinutes: 25, pauses: [], parkedThoughts: [],
      },
      {
        id: 'board-draft-intro', type: 'Focus', mode: 'Intense', depth: 'Deep', goal: 'Draft the introduction', category: 'Study',
        outcome: 'returned', startTime: draftStart, endTime: draftStart + 27 * MINUTE, durationSeconds: 27 * 60,
        targetDurationMinutes: 25,
        pauses: [{ type: 'urge', startTime: draftStart + 12 * MINUTE, durationSeconds: 0, pausedAtElapsedSeconds: 720 }],
        parkedThoughts: [], planReference: { kind: 'one-off', sourceId: 'board-plan-draft', occurrenceDayKey: TUE },
      },
    ],
    shutdownNotes: [],
    onboardingComplete: true,
    repCategories: [{ id: 'study', name: 'Study', color: '#5c8567', sortOrder: 0, updatedAt: 0 }],
    plannedReps: [
      {
        id: 'board-plan-read', dayKey: TUE, time: '14:00', goal: 'Read chapter 4', durationMinutes: 25,
        mode: 'Intense', depth: 'Deep', category: 'Study', reminderEnabled: true, createdAt: 1, updatedAt: 1,
      },
      {
        id: 'board-plan-outline-tue', dayKey: TUE, goal: 'Outline the essay', durationMinutes: 15,
        mode: 'Light', depth: 'Shallow', category: 'Study', reminderEnabled: false, createdAt: 1, updatedAt: 1,
      },
      {
        id: 'board-plan-outline-mon', dayKey: MON, goal: 'Outline the essay', durationMinutes: 15,
        mode: 'Light', depth: 'Shallow', category: 'Study', reminderEnabled: false, createdAt: 1, updatedAt: 1,
      },
      {
        id: 'board-plan-methods', dayKey: FRI, time: '11:00', goal: 'Draft the methods', durationMinutes: 45,
        mode: 'Moderate', depth: 'Deep', category: 'Study', reminderEnabled: true, createdAt: 1, updatedAt: 1,
      },
    ],
    preferences: {
      onboardingPaywallChoice: 'annual',
      scheduledReps: [{
        id: 'board-series-writing', hour: 9, minute: 0, daysOfWeek: [3], durationMinutes: 30,
        mode: 'Intense', depth: 'Deep', category: 'Study', label: 'Morning writing', enabled: true,
      }],
    },
  };
}

async function seedBoard(page: Page) {
  const state = boardState();
  await page.addInitScript(({ state: seeded }) => {
    if (sessionStorage.getItem('reps-board-seeded')) return;
    sessionStorage.setItem('reps-board-seeded', '1');
    localStorage.setItem('tempo_user_state', JSON.stringify({ version: 2, ownerId: null, state: seeded }));
  }, { state });
}

async function openBoardReps(page: Page) {
  await page.clock.setFixedTime(BOARD_NOW);
  await seedBoard(page);
  await page.goto('/');
  await page.getByRole('tab', { name: 'Reps', exact: true }).click();
  await expect(page.getByText('Your reps', { exact: true })).toBeVisible({ timeout: 60_000 });
  // The intro overlay and the pager slide both finish within this window; captures are taken after it.
  await page.waitForTimeout(2500);
}

// React Native Web renders each switch as a role=switch wrapper plus the real checkbox input; the input is the control.
function switchInput(page: Page, label: string) {
  return page.locator(`input[role="switch"][aria-label="${label}"]`);
}

async function choosePlanPickerOption(page: Page, rowLabel: string, optionLabel: string) {
  await page.getByRole('button', { name: rowLabel, exact: true }).click();
  await page.getByRole('button', { name: optionLabel, exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dismiss picker', exact: true })).toBeHidden();
}

function planRow(page: Page, goal: string) {
  return page.getByLabel(`Planned rep ${goal}`, { exact: true });
}

// Moves the rep-length slider to a fraction of its track. The RN slider on web is a pointer-driven view.
async function setDurationFilterAt(page: Page, ratio: number) {
  const slider = page.getByLabel(/^Rep length filter/).first();
  const box = await slider.boundingBox();
  expect(box, 'rep-length slider should have layout bounds').not.toBeNull();
  await page.mouse.click(box!.x + box!.width * ratio, box!.y + box!.height / 2);
}

// Test-only: hides the Expo web dev overlay in the board captures. Product code keeps it. It hides small fixed squares in
// the bottom-left corner (shadow roots included) and reports how many it hid, so a no-op is visible in the measurements.
async function hideDevOverlay(page: Page): Promise<number> {
  return page.evaluate(() => {
    function walk(root: Document | ShadowRoot, out: HTMLElement[]): HTMLElement[] {
      for (const el of Array.from(root.querySelectorAll<HTMLElement>('*'))) {
        out.push(el);
        if (el.shadowRoot) walk(el.shadowRoot, out);
      }
      return out;
    }
    let hidden = 0;
    for (const el of walk(document, [])) {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (style.position === 'fixed' && rect.width > 0 && rect.width <= 80 && rect.height <= 80 && rect.left < 80 && rect.bottom > 700) {
        el.style.setProperty('display', 'none', 'important');
        hidden += 1;
      }
    }
    return hidden;
  });
}

async function capture(page: Page, name: string) {
  const hidden = await hideDevOverlay(page);
  measure(`hidden:${name}`, hidden);
  await page.screenshot({ path: path.join(SHOT_DIR, name) });
}

// Measurement-only probe: lists every fixed-position element in the bottom-left corner so the ⚡ source is identified from the DOM.
async function overlayCandidates(page: Page) {
  return page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('body *')).flatMap(el => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (style.position !== 'fixed' || rect.left > 120 || rect.bottom < 600) return [];
    return [{
      tag: el.tagName,
      id: el.id,
      className: String(el.className).slice(0, 160),
      text: (el.textContent ?? '').trim().slice(0, 40),
      rect: [Math.round(rect.x), Math.round(rect.y), Math.round(rect.width), Math.round(rect.height)],
      zIndex: style.zIndex,
      html: el.outerHTML.slice(0, 400),
    }];
  }));
}

// Measurement-only probes. overlayProbe lists bolt glyphs and fixed bottom-left elements, including inside shadow roots,
// so the dev overlay can be attributed from the DOM. labelWidths reads canvas advance widths on the loaded fonts.
async function overlayProbe(page: Page) {
  return page.evaluate(() => {
    function walk(root: Document | ShadowRoot, out: HTMLElement[]): HTMLElement[] {
      for (const el of Array.from(root.querySelectorAll<HTMLElement>('*'))) {
        out.push(el);
        if (el.shadowRoot) walk(el.shadowRoot, out);
      }
      return out;
    }
    const rectOf = (el: Element) => {
      const r = el.getBoundingClientRect();
      return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
    };
    const all = walk(document, []);
    const boltText = all
      .filter(el => el.childElementCount === 0 && (el.textContent ?? '').includes('\u26a1'))
      .map(el => ({ tag: el.tagName, rect: rectOf(el), inShadow: el.getRootNode() instanceof ShadowRoot, html: el.outerHTML.slice(0, 300) }));
    const fixedBottomLeft = all.flatMap(el => {
      const style = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (style.position !== 'fixed' || r.left > 120 || r.bottom < 600) return [];
      return [{ tag: el.tagName, rect: rectOf(el), inShadow: el.getRootNode() instanceof ShadowRoot, html: el.outerHTML.slice(0, 300) }];
    });
    return {
      elements: all.length,
      boltText,
      fixedBottomLeft,
      iframes: Array.from(document.querySelectorAll('iframe')).map(f => f.src || f.id || f.className),
    };
  });
}

async function labelWidths(page: Page) {
  return page.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return null;
    const out: Record<string, number> = {};
    for (const word of ['Type', 'Outcome', 'Effort', 'Reflection', 'Category', 'Duration']) {
      for (const px of [16, 15]) {
        ctx.font = `400 ${px}px "SourceSerif4-Bold"`;
        out[`serif${px} ${word}`] = Math.round(ctx.measureText(word).width * 10) / 10;
      }
    }
    ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    out['sans11bold Moderate'] = Math.round(ctx.measureText('Moderate').width * 10) / 10;
    ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    out['sans12bold Returned'] = Math.round(ctx.measureText('Returned').width * 10) / 10;
    return out;
  });
}

// Text advance width against the chip's own width, so an overflowing chip shows in the numbers.
async function chipFit(locator: Locator) {
  const target = locator.first();
  try {
    await target.waitFor({ state: 'attached', timeout: READ_TIMEOUT_MS });
    return await target.evaluate(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return {
        chipWidth: Math.round(element.getBoundingClientRect().width * 10) / 10,
        contentWidth: Math.round(range.getBoundingClientRect().width * 10) / 10,
      };
    });
  } catch {
    return { missing: true };
  }
}

const measurements: Record<string, unknown> = {};

// Measurement reads never wait out the test budget: a locator that is not on the page is recorded as missing after 5 s.
const READ_TIMEOUT_MS = 5_000;

async function box(locator: Locator) {
  const target = locator.first();
  try {
    await target.waitFor({ state: 'attached', timeout: READ_TIMEOUT_MS });
    const b = await target.boundingBox({ timeout: READ_TIMEOUT_MS });
    if (!b) return { missing: true };
    return { x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, w: Math.round(b.width * 10) / 10, h: Math.round(b.height * 10) / 10 };
  } catch {
    return { missing: true };
  }
}

async function style(locator: Locator) {
  const target = locator.first();
  try {
    await target.waitFor({ state: 'attached', timeout: READ_TIMEOUT_MS });
    return await target.evaluate(element => {
      const cs = getComputedStyle(element as HTMLElement);
      return { fontSize: cs.fontSize, fontFamily: cs.fontFamily.slice(0, 48), fontWeight: cs.fontWeight, color: cs.color, backgroundColor: cs.backgroundColor };
    });
  } catch {
    return { missing: true };
  }
}

// Writes the file after every step, so a later failure cannot discard the measurements already taken.
function measure(key: string, value: unknown) {
  if (!MEASURE) return;
  measurements[key] = value;
  fs.writeFileSync(path.join(SHOT_DIR, 'measurements.json'), JSON.stringify(measurements, null, 2));
}

test('board captures: day, week, month, filter sheet, plan editor, unfinished sheet', async ({ page }) => {
  await openBoardReps(page);
  await expect(page.getByText('Today, October 27', { exact: true })).toBeVisible();
  await expect(planRow(page, 'Read chapter 4')).toBeVisible();
  await expect(page.getByLabel('Completed rep Draft the introduction', { exact: true })).toBeVisible();
  await expect(planRow(page, 'Read chapter 4').getByText('25 min · Focus / Deep', { exact: true })).toBeVisible();
  await expect(planRow(page, 'Read chapter 4').getByRole('button', { name: 'Start Read chapter 4', exact: true })).toBeVisible();
  if (MEASURE) {
    const completed = page.getByLabel('Completed rep Draft the introduction', { exact: true });
    measure('overlayCandidates', await overlayCandidates(page));
    measure('overlayProbeDay', await overlayProbe(page));
    measure('labelWidths', await labelWidths(page));
    measure('day', {
      plannedRow: await box(planRow(page, 'Read chapter 4')),
      plannedTime: await box(page.getByText('2:00 PM', { exact: true })),
      plannedTitle: await box(planRow(page, 'Read chapter 4').getByText('Read chapter 4', { exact: true })),
      plannedTitleStyle: await style(planRow(page, 'Read chapter 4').getByText('Read chapter 4', { exact: true })),
      plannedMeta: await box(planRow(page, 'Read chapter 4').getByText('25 min · Focus / Deep', { exact: true })),
      plannedStart: await box(planRow(page, 'Read chapter 4').getByRole('button', { name: 'Start Read chapter 4', exact: true })),
      plannedOverflow: await box(page.getByRole('button', { name: 'More actions for Read chapter 4', exact: true })),
      completedRow: await box(completed),
      completedTime: await box(page.getByText('9:10 AM', { exact: true })),
      completedTitle: await box(completed.getByText('Draft the introduction', { exact: true })),
      completedTitleStyle: await style(completed.getByText('Draft the introduction', { exact: true })),
      completedFooter: await style(completed.getByText('Completed from a plan', { exact: true })),
      viewRep: await style(completed.getByText('View rep ›', { exact: true })),
      segmentDay: await box(page.getByRole('radio', { name: 'Day view' })),
      segmentWeek: await box(page.getByRole('radio', { name: 'Week view' })),
      showPlannedLabel: await style(page.getByText('Show planned reps', { exact: true })),
      showPlannedBox: await box(page.getByText('Show planned reps', { exact: true })),
      yourReps: await style(page.getByText('Your reps', { exact: true })),
      todayHeading: await style(page.getByText('Today, October 27', { exact: true })),
      weekDayTue: await box(page.getByRole('button', { name: /^Tuesday, October 27/ })),
      planRepButton: await box(page.getByRole('button', { name: 'Plan rep', exact: true })),
    });
  }
  await capture(page, '01-day.png');

  await page.getByRole('radio', { name: 'Week view' }).click();
  await expect(page.getByText('Tue, October 27', { exact: true })).toBeVisible();
  await page.waitForTimeout(800);
  await expect(planRow(page, 'Read chapter 4').getByText('25 min · Focus / Deep · Study', { exact: true })).toBeVisible();
  await expect(planRow(page, 'Read chapter 4').getByRole('button', { name: 'Start Read chapter 4', exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Completed rep Review lecture notes', { exact: true }).getByText('22 min · Study', { exact: true })).toBeVisible();
  if (MEASURE) {
    const compact = page.getByLabel('Completed rep Review lecture notes', { exact: true });
    const weekPlan = planRow(page, 'Read chapter 4');
    measure('week', {
      completedRow: await box(compact),
      completedTitle: await box(compact.getByText('Review lecture notes', { exact: true })),
      completedTime: await box(page.getByText('4:20 PM', { exact: true })),
      completedMeta: await box(compact.getByText('22 min · Study', { exact: true })),
      cleanPill: await style(compact.getByText('Clean', { exact: true })),
      plannedRow: await box(weekPlan),
      plannedTime: await box(page.getByText('2:00 PM', { exact: true })),
      plannedTitle: await box(weekPlan.getByText('Read chapter 4', { exact: true })),
      plannedMeta: await box(weekPlan.getByText('25 min · Focus / Deep · Study', { exact: true })),
      notCompleted: await box(planRow(page, 'Outline the essay').getByText('Not completed', { exact: true })),
      recurringChip: await box(page.getByText('Recurring', { exact: true })),
      sectionHeading: await style(page.getByText('Tue, October 27', { exact: true })),
      strip: await box(page.getByRole('button', { name: /^Wednesday, October 28/ })),
      weekToggle: await box(page.getByRole('radio', { name: 'Week view' })),
      footerPlanRep: await box(page.getByRole('button', { name: 'Plan rep', exact: true })),
    });
  }
  if (MEASURE) measure('overlayProbeWeek', await overlayProbe(page));
  await capture(page, '02-week.png');
  await page.getByRole('radio', { name: 'Day view' }).click();

  await page.getByRole('button', { name: 'Open month calendar', exact: true }).click();
  await expect(page.getByText('Choose a date to open Day view.', { exact: true })).toBeVisible();
  await page.waitForTimeout(800);
  if (MEASURE) {
    measure('month', {
      close: await box(page.getByRole('button', { name: 'Close calendar', exact: true }).last()),
      today: await box(page.getByRole('button', { name: 'Go to today in calendar', exact: true })),
      weekdayM: await style(page.getByText('M', { exact: true }).first()),
      cell27: await box(page.getByRole('button', { name: /^Tuesday, October 27, 2026/ })),
      cell26: await box(page.getByRole('button', { name: /^Monday, October 26, 2026/ })),
      title: await style(page.getByText('October 2026', { exact: true })),
    });
  }
  await capture(page, '03-month.png');
  await page.getByRole('button', { name: 'Close calendar', exact: true }).last().click();
  await expect(page.getByText('Choose a date to open Day view.', { exact: true })).toBeHidden();

  // The board's filter state: Outcome Returned and a 15-30m rep length (the "2 active filters" summary).
  await page.getByRole('button', { name: /^Filter history/ }).click();
  await page.getByRole('tab', { name: 'Returned', exact: true }).click();
  await setDurationFilterAt(page, 0.5);
  await expect(page.getByText('2 active filters', { exact: true })).toBeVisible();
  await page.waitForTimeout(800);
  if (MEASURE) {
    measure('filter', {
      title: await style(page.getByText('Filter history', { exact: true })),
      typeLabel: await box(page.getByText('Type', { exact: true })),
      outcomeLabel: await box(page.getByText('Outcome', { exact: true })),
      durationLabel: await box(page.getByText('Duration', { exact: true }).last()),
      effortLabel: await box(page.getByText('Effort', { exact: true })),
      reflectionLabel: await box(page.getByText('Reflection tags', { exact: true })),
      categoryLabel: await box(page.getByText('Category', { exact: true })),
      typeAll: await box(page.getByRole('tab', { name: 'All', exact: true })),
      outcomeReturned: await box(page.getByRole('tab', { name: 'Returned', exact: true })),
      outcomeReturnedStyle: await style(page.getByRole('tab', { name: 'Returned', exact: true })),
      effortAny: await box(page.getByRole('tab', { name: 'Any', exact: true }).nth(1)),
      clear: await box(page.getByRole('button', { name: 'Clear filters', exact: true }).last()),
      close: await box(page.getByRole('button', { name: 'Close filters', exact: true }).last()),
      showResults: await box(page.getByRole('button', { name: 'Show results', exact: true })),
      counterBar: await box(page.getByText('2 active filters', { exact: true })),
      shallowFit: await chipFit(page.getByRole('tab', { name: 'Shallow', exact: true })),
      lightFit: await chipFit(page.getByRole('tab', { name: 'Light', exact: true })),
      moderateFit: await chipFit(page.getByRole('tab', { name: 'Moderate', exact: true })),
      deepFit: await chipFit(page.getByRole('tab', { name: 'Deep', exact: true })),
      returnedFit: await chipFit(page.getByRole('tab', { name: 'Returned', exact: true })),
      allFit: await chipFit(page.getByRole('tab', { name: 'All', exact: true })),
      slider: await box(page.getByLabel(/^Rep length filter/).first()),
    });
  }
  await capture(page, '04-filter-sheet.png');
  await page.getByRole('button', { name: 'Clear filters', exact: true }).last().click();
  await page.getByRole('button', { name: 'Show results', exact: true }).click();
  await expect(page.getByText('Filter history', { exact: true })).toBeHidden();

  await page.getByRole('button', { name: 'Plan rep', exact: true }).click();
  await page.getByLabel('Plan goal').fill('Read chapter 4');
  await page.getByLabel('Plan date').fill(WED);
  await switchInput(page, 'Set a start time').click();
  await page.getByLabel('Plan start time').fill('14:00');
  await choosePlanPickerOption(page, 'Category None', 'Study');
  await choosePlanPickerOption(page, 'Predicted escape route Not set', 'Phone');
  await page.getByLabel('Plan start time').evaluate(element => element.blur());
  await page.getByRole('button', { name: 'Cancel plan', exact: true }).scrollIntoViewIfNeeded();
  if (MEASURE) {
    measure('editor', {
      goal: await box(page.getByLabel('Plan goal')),
      goalStyle: await style(page.getByLabel('Plan goal')),
      dateLabel: await box(page.getByText('Wed, October 28', { exact: true })),
      dateLabelStyle: await style(page.getByText('Wed, October 28', { exact: true })),
      timeLabel: await box(page.getByLabel('Plan start time')),
      timeLabelStyle: await style(page.getByLabel('Plan start time').locator('xpath=preceding-sibling::*[1]')),
      duration25: await box(page.getByRole('button', { name: '25 minutes', exact: true })),
      intensity: await box(page.getByRole('button', { name: /^Intensity /, })),
      depthShallow: await box(page.getByRole('button', { name: 'Depth Shallow', exact: true })),
      depthDeep: await box(page.getByRole('button', { name: 'Depth Deep', exact: true })),
      category: await box(page.getByRole('button', { name: /^Category /, })),
      escapeRoute: await box(page.getByRole('button', { name: /^Predicted escape route /, })),
      reminderSwitch: await box(page.getByRole('switch', { name: 'Remind me at start time', exact: true }).first()),
      save: await box(page.getByRole('button', { name: 'Save plan', exact: true })),
      cancel: await box(page.getByRole('button', { name: 'Cancel plan', exact: true })),
    });
  }
  await capture(page, '05-plan-editor.png');
  await page.getByRole('button', { name: 'Cancel plan', exact: true }).click();
  await expect(page.getByText('Your reps', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: /^Monday, October 26/ }).click();
  await expect(page.getByText('Not completed', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'More actions for Outline the essay', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Reschedule', exact: true })).toBeVisible();
  await page.waitForTimeout(800);
  if (MEASURE) {
    measure('unfinished', {
      start: await box(page.getByRole('button', { name: 'Start now', exact: true })),
      reschedule: await box(page.getByRole('button', { name: 'Reschedule', exact: true })),
      rescheduleLabel: await style(page.getByRole('button', { name: 'Reschedule', exact: true }).getByText('Reschedule', { exact: true })),
      remove: await box(page.getByRole('button', { name: 'Remove', exact: true })),
      removeLabel: await style(page.getByRole('button', { name: 'Remove', exact: true }).getByText('Remove', { exact: true })),
      removeIconPaint: await page.getByRole('button', { name: 'Remove', exact: true }).locator('svg').first().evaluate(element => ({ svgStroke: element.getAttribute('stroke'), pathStroke: element.querySelector('path')?.getAttribute('stroke') ?? null, pathFill: element.querySelector('path')?.getAttribute('fill') ?? null })),
      sheetTitle: await style(page.getByText('Outline the essay', { exact: true }).last()),
      sheetTitleBox: await box(page.getByText('Outline the essay', { exact: true }).last()),
    });
  }
  await capture(page, '06-unfinished-sheet.png');
  await page.getByRole('button', { name: 'Close plan actions', exact: true }).click();
});
