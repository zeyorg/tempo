const { spawn } = require('child_process');
const { chromium } = require('playwright');

const PORT = 8156;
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
    await locator.waitFor({ state: 'visible', timeout: 10000 });
    await locator.click();
    await page.waitForTimeout(300);
  } catch (error) {
    const body = await page.evaluate(() => document.body.innerText);
    console.log(`Failed at ${label}. Body:`, body.slice(0, 1000));
    await page.screenshot({ path: `tem156-failed-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`, fullPage: false });
    throw error;
  }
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

  const slider = page.locator('input[type="range"]').first();
  if (await slider.isVisible().catch(() => false)) {
    await slider.evaluate(element => {
      element.value = '3';
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForTimeout(300);
  } else {
    await page.mouse.click(187, 360);
    await page.waitForTimeout(300);
  }
  await tapVisible(page, page.getByText('Next'), 'Next frequency');

  await tapVisible(page, page.getByText('Short-form content'), 'Short-form content');
  await tapVisible(page, page.getByText("That's mine"), 'Escape route next');

  await tapVisible(page, page.getByText('I want to escape'), 'I want to escape');
  await tapVisible(page, page.getByText('Return to task'), 'Return to task');

  try {
    await tapVisible(page, page.getByText('TAP TO CONTINUE'), 'Tap to continue');
  } catch {
    await page.mouse.click(187, 420);
    await page.waitForTimeout(500);
  }

  try {
    await tapVisible(page, page.getByText(/Unlock your full dashboard/i), 'Unlock dashboard');
  } catch {
    await page.mouse.click(187, 420);
    await page.waitForTimeout(500);
  }

  await page.waitForFunction(() => document.body.innerText.includes('Annual plan') || document.body.innerText.includes('$0.77'), { timeout: 12000 });
  await page.waitForTimeout(700);
}

async function verifyViewport(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
  await context.addInitScript(() => localStorage.clear());
  const page = await context.newPage();
  page.on('console', message => console.log(`[browser:${message.type()}] ${message.text()}`));
  page.on('pageerror', error => console.log(`[browser:pageerror] ${error.message}`));
  await reachPaywall(page);

  await tapVisible(page, page.getByRole('button', { name: 'Close paywall' }), 'Close paywall');
  await page.getByText('Not ready to start a trial?').waitFor({ state: 'visible', timeout: 5000 });
  await page.getByText('Continue with free access').waitFor({ state: 'visible', timeout: 5000 });
  await page.getByText('Keep viewing plans').waitFor({ state: 'visible', timeout: 5000 });
  await page.screenshot({ path: `tem156-exit-drawer-${width}x${height}.png`, fullPage: false });

  await tapVisible(page, page.getByText('Keep viewing plans'), 'Keep viewing plans');
  await page.getByText('Annual plan').waitFor({ state: 'visible', timeout: 5000 });

  await tapVisible(page, page.getByRole('button', { name: 'Close paywall' }), 'Close paywall again');
  await tapVisible(page, page.getByText('Continue with free access'), 'Continue free');
  await page.waitForTimeout(700);

  const events = await page.evaluate(() => window.__tempoPaywallEvents?.map(event => event.name) ?? []);
  const required = [
    'paywall_viewed',
    'paywall_close_tapped',
    'paywall_exit_drawer_shown',
    'paywall_exit_drawer_returned_to_paywall',
    'paywall_exit_drawer_dismissed_to_free',
  ];
  for (const event of required) {
    if (!events.includes(event)) throw new Error(`Missing analytics event ${event}. Events: ${events.join(', ')}`);
  }
  console.log(`${width}x${height} passed`, events.join(', '));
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
  }
})();
