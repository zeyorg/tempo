const { chromium } = require('@playwright/test');
const { spawn } = require('child_process');
const npxCommand = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const path = require('path');
const fs = require('fs');

const PORT = Number(process.env.TEMPO_PLAYWRIGHT_PORT || 8199);
const APP_URL = `http://localhost:${PORT}`;
const outDir = path.join(__dirname, 'screenshots');
fs.mkdirSync(outDir, { recursive: true });

const seed = {
  version: 1,
  state: {
    sessions: [],
    shutdownNotes: [],
    onboardingComplete: true,
    preferences: {
      pushPermissionAsked: true,
      notificationsAsked: true,
      notificationsEnabled: false,
      hasFirstRealReturn: true,
      onboardingPaywallChoice: 'free',
    },
  },
};

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForServer() {
  const started = Date.now();
  let lastError;
  while (Date.now() - started < 120_000) {
    try {
      const res = await fetch(APP_URL);
      if (res.ok || res.status === 404) return;
    } catch (error) {
      lastError = error;
    }
    await wait(1000);
  }
  throw lastError || new Error('Expo web server did not start');
}

async function main() {
  const expo = spawn(npxCommand, ['expo', 'start', '--web', '--port', String(PORT)], {
    cwd: path.resolve(__dirname, '..'),
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CI: '1' },
  });
  expo.stdout.on('data', chunk => process.stdout.write(chunk));
  expo.stderr.on('data', chunk => process.stderr.write(chunk));

  let browser;
  try {
    await waitForServer();
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    await context.addInitScript(value => {
      localStorage.setItem('tempo_user_state', JSON.stringify(value));
    }, seed);
    const page = await context.newPage();
    await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });

    let bodyText = '';
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await page.waitForTimeout(2500);
      bodyText = await page.locator('body').innerText({ timeout: 5000 }).catch(() => '');
      if (/Start Rep|Plan rep|Welcome|Tempo/i.test(bodyText)) break;
      await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    }
    if (!/Start Rep|Plan rep|Welcome|Tempo/i.test(bodyText)) {
      await page.screenshot({ path: path.join(outDir, 'background-return-debug-unexpected.png'), fullPage: true });
      throw new Error(`Unexpected app text: ${bodyText.slice(0, 500)}`);
    }

    const start = page.getByRole('button', { name: /^Start Rep$/ }).first();
    await start.waitFor({ state: 'visible', timeout: 30_000 });
    await page.screenshot({ path: path.join(outDir, 'background-return-00-dashboard.png'), fullPage: true });
    await start.click();

    const ritualStart = page.getByRole('button', { name: /^Start Rep$/ }).last();
    if (await page.getByText('Pre-rep ritual').isVisible().catch(() => false)) {
      for (const label of ['Do Not Disturb on', 'Close distracting apps', 'Desk cleared']) {
        const button = page.getByRole('button', { name: new RegExp(label, 'i') });
        if (await button.isVisible().catch(() => false)) await button.click();
      }
      const breathButton = page.getByRole('button', { name: /breath/i });
      if (await breathButton.isVisible().catch(() => false)) await breathButton.click();
      await ritualStart.click();
    }

    await page.getByText(/I want to escape/i).waitFor({ state: 'visible', timeout: 30_000 });
    await page.screenshot({ path: path.join(outDir, 'background-return-01-live-rep.png'), fullPage: true });

    await page.evaluate(() => {
      window.dispatchEvent(new CustomEvent('tempo:simulate-background-check', { detail: { durationSeconds: 4 * 60 + 12 } }));
    });
    await page.getByText('Caught the drift.').waitFor({ state: 'visible', timeout: 15_000 });
    await page.screenshot({ path: path.join(outDir, 'background-return-02-return-gate.png'), fullPage: true });

    const metrics = await page.evaluate(() => {
      const items = Array.from(document.querySelectorAll('div, span, button')).map(el => {
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        const rect = el.getBoundingClientRect();
        return text && rect.width > 0 && rect.height > 0
          ? { text, x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) }
          : null;
      }).filter(Boolean);
      return items.filter(item => /Caught the drift|Continue rep|Surf urge|I gave in|End rep|RETURN GATE|honest return/i.test(item.text));
    });
    fs.writeFileSync(path.join(outDir, 'background-return-02-return-gate.metrics.json'), JSON.stringify(metrics, null, 2));

    await page.getByRole('button', { name: /Surf the urge/i }).click();
    await page.getByText(/Urge surf|Return moment/i).waitFor({ state: 'visible', timeout: 15_000 });
    await page.screenshot({ path: path.join(outDir, 'background-return-03-urge-surf.png'), fullPage: true });

    console.log(`Saved screenshots and metrics to ${outDir}`);
  } finally {
    if (browser) await browser.close();
    expo.kill('SIGTERM');
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
