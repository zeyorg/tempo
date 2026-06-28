const { spawn } = require('child_process');
const { chromium } = require('playwright');

const PORT = 8197;
const BASE_URL = `http://localhost:${PORT}`;

function startExpo() {
  const child = spawn('npx', ['expo', 'start', '--web', '--port', String(PORT)], {
    cwd: process.cwd(),
    shell: true,
    env: { ...process.env, CI: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', data => process.stdout.write(`[expo] ${data}`));
  child.stderr.on('data', data => process.stderr.write(`[expo] ${data}`));
  return child;
}

async function waitForServer(page) {
  const deadline = Date.now() + 90000;
  let lastError;
  while (Date.now() < deadline) {
    try {
      await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 8000 });
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
      await page.waitForFunction(() => document.body.innerText.length > 0, { timeout: 12000 });
      return;
    } catch (error) {
      lastError = error;
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
  }
  throw lastError ?? new Error('Expo web server did not become ready');
}

async function tapVisible(page, locator, label) {
  try {
    await locator.waitFor({ state: 'visible', timeout: 12000 });
    await locator.click();
    await page.waitForTimeout(350);
  } catch (error) {
    const body = await page.evaluate(() => document.body.innerText);
    console.log(`Failed at ${label}. Body:`, body.slice(0, 1200));
    await page.screenshot({ path: `tem196-197-failed-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`, fullPage: false });
    throw error;
  }
}

async function clickNearestButtonByText(page, text, label) {
  await page.waitForFunction(value => document.body.innerText.includes(value), text, { timeout: 12000 });
  const box = await page.evaluate(value => {
    const nodes = Array.from(document.querySelectorAll('*'));
    const exact = nodes.find(node => node.textContent?.trim() === value);
    if (!(exact instanceof HTMLElement)) return null;
    let target = exact;
    let fallback = exact;
    const viewportWidth = window.innerWidth;
    while (target.parentElement) {
      const role = target.getAttribute('role');
      const tabIndex = target.getAttribute('tabindex');
      const rect = target.getBoundingClientRect();
      const looksLikeTapTarget = rect.width >= 44 && rect.height >= 32 && rect.width < viewportWidth - 32;
      if (looksLikeTapTarget) fallback = target;
      if ((role === 'button' || tabIndex === '0') && looksLikeTapTarget) break;
      target = target.parentElement;
    }
    const finalTarget = target.parentElement ? target : fallback;
    const rect = finalTarget.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width, height: rect.height, role: finalTarget.getAttribute('role'), tabIndex: finalTarget.getAttribute('tabindex'), text: finalTarget.textContent?.trim().slice(0, 80) };
  }, text);
  if (!box) throw new Error(`Could not find ${label}`);
  console.log(`Clicking ${label}`, box);
  await page.mouse.click(box.x, box.y);
  await page.waitForTimeout(500);
}

async function reachPaywall(page) {
  await waitForServer(page);
  await page.evaluate(() => {
    window.__tempoPaywallEvents = [];
  });

  await tapVisible(page, page.getByText("Let's go"), "Let's go");

  if (await page.getByText('Deep work').isVisible().catch(() => false)) {
    await tapVisible(page, page.getByText('Deep work'), 'Deep work goal');
    await tapVisible(page, page.getByText('Next'), 'Next goal');
  }

  const slider = page.getByRole('slider').first();
  if (await slider.isVisible().catch(() => false)) {
    const box = await slider.boundingBox();
    if (!box) throw new Error('Frequency slider has no bounding box');
    const startX = box.x + (box.width * 2) / 6;
    const endX = box.x + (box.width * 3) / 6;
    const y = box.y + box.height / 2;
    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(endX, y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(400);
  } else if (await page.locator('input[type="range"]').first().isVisible().catch(() => false)) {
    await page.locator('input[type="range"]').first().evaluate(element => {
      element.value = '3';
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForTimeout(300);
  } else {
    await page.mouse.click(187, 430);
    await page.waitForTimeout(300);
  }
  await tapVisible(page, page.getByText('Next'), 'Next frequency');

  await tapVisible(page, page.getByText('Short-form content'), 'Short-form content');
  await tapVisible(page, page.getByText("That's mine"), 'Escape route next');

  if (await page.getByText('Start my first rep').isVisible().catch(() => false)) {
    await tapVisible(page, page.getByText('Start my first rep'), 'Start my first rep');
  }
  await tapVisible(page, page.getByText('I want to escape'), 'I want to escape');
  await page.getByText("I'm back").waitFor({ state: 'visible', timeout: 12000 });
  await page.getByText("I'm back").click({ force: true });
  await page.waitForTimeout(500);

  for (let attempt = 0; attempt < 16; attempt += 1) {
    const body = await page.evaluate(() => document.body.innerText);
    if (body.includes('Annual plan') || body.includes('No charge today')) break;
    const labels = [
      page.getByText('TAP TO CONTINUE'),
      page.getByText(/Unlock your full dashboard/i),
      page.getByText('Continue →'),
      page.getByText('Continue'),
    ];
    let clicked = false;
    for (const locator of labels) {
      if (await locator.isVisible().catch(() => false)) {
        await locator.click({ force: true });
        clicked = true;
        break;
      }
    }
    if (!clicked) await page.mouse.click(187, 420);
    await page.waitForTimeout(900);
  }

  const finalPaywallBody = await page.evaluate(() => document.body.innerText);
  if (!finalPaywallBody.includes('Annual plan') && !finalPaywallBody.includes('No charge today')) {
    throw new Error(`Paywall did not appear. Body: ${finalPaywallBody.slice(0, 1200)}`);
  }
  await page.waitForTimeout(700);
}

async function verifyViewport(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
  await context.addInitScript(() => localStorage.clear());
  const page = await context.newPage();
  page.on('console', message => console.log(`[browser:${message.type()}] ${message.text()}`));
  page.on('pageerror', error => console.log(`[browser:pageerror] ${error.message}`));

  await reachPaywall(page);
  await page.screenshot({ path: `tem196-paywall-${width}x${height}.png`, fullPage: false });

  await tapVisible(page, page.getByRole('button', { name: 'Close paywall' }), 'Close paywall');
  await page.getByText('Want a smaller first step?').waitFor({ state: 'visible', timeout: 5000 });
  await page.getByRole('button', { name: 'Continue with free access' }).waitFor({ state: 'visible', timeout: 5000 });
  await page.screenshot({ path: `tem197-exit-sheet-open-${width}x${height}.png`, fullPage: false });

  // Outside tap must dismiss only the sheet and return to the paywall, never complete onboarding/free.
  await page.mouse.click(Math.round(width / 2), 96);
  await page.waitForTimeout(600);
  if (await page.getByText('Want a smaller first step?').isVisible().catch(() => false)) {
    throw new Error('Outside tap did not dismiss the exit sheet');
  }
  await page.getByText(/Annual plan|7-day free trial|No charge today/i).first().waitFor({ state: 'visible', timeout: 5000 });
  const stateAfterOutsideTap = await page.evaluate(() => localStorage.getItem('tempo_user_state'));
  if (stateAfterOutsideTap && JSON.parse(stateAfterOutsideTap).onboardingComplete) {
    throw new Error('Outside tap completed onboarding unexpectedly');
  }

  await tapVisible(page, page.getByRole('button', { name: 'Close paywall' }), 'Close paywall again');
  await tapVisible(page, page.getByRole('button', { name: 'Continue with free access' }), 'Continue free');
  await page.waitForTimeout(700);

  const events = await page.evaluate(() => window.__tempoPaywallEvents?.map(event => event.name) ?? []);
  for (const event of ['paywall_viewed', 'paywall_close_tapped', 'paywall_exit_drawer_shown', 'paywall_exit_drawer_returned_to_paywall', 'paywall_exit_drawer_dismissed_to_free']) {
    if (!events.includes(event)) throw new Error(`Missing analytics event ${event}. Events: ${events.join(', ')}`);
  }

  console.log(`${width}x${height} passed: outside tap stayed on paywall; explicit free button completed free plan.`);
  await context.close();
}

(async () => {
  const expo = startExpo();
  const browser = await chromium.launch({ headless: true });
  try {
    await verifyViewport(browser, 375, 812);
    await verifyViewport(browser, 360, 740);
  } finally {
    await browser.close().catch(() => undefined);
    expo.kill('SIGTERM');
    setTimeout(() => process.exit(0), 250).unref();
  }
})();
