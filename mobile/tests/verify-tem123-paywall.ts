import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true });
  const page = await ctx.newPage();

  await page.goto('http://localhost:8122');
  await page.waitForLoadState('networkidle');

  // Welcome
  await page.getByText("Let's go").click();
  await page.waitForTimeout(400);

  // Frequency
  await page.getByText('3× week').click();
  await page.waitForTimeout(200);
  await page.getByText('Next').click();
  await page.waitForTimeout(400);

  // Escape route
  await page.getByText('Short-form content').click();
  await page.waitForTimeout(200);
  await page.getByText("That's mine").click();
  await page.waitForTimeout(800);

  // Slide 1 (THE REP) → escape
  await page.getByText('I want to escape').click();
  await page.waitForTimeout(400);

  // Slide 2 (THE URGE) → wait 1200ms for Return to task auto-show
  await page.getByText('Return to task').waitFor({ state: 'visible', timeout: 5000 });
  await page.getByText('Return to task').click();
  await page.waitForTimeout(600);

  // Slide 3 (THE RETURN) → TAP TO CONTINUE pill
  try {
    await page.getByText('TAP TO CONTINUE').waitFor({ state: 'visible', timeout: 3000 });
    await page.getByText('TAP TO CONTINUE').click();
  } catch { await page.mouse.click(187, 420); }
  await page.waitForTimeout(800);

  // Slide 4 (THE PAYOFF / analytics teaser) → Unlock link
  try {
    await page.getByText(/Unlock your full dashboard/i).waitFor({ state: 'visible', timeout: 3000 });
    await page.getByText(/Unlock your full dashboard/i).click();
  } catch { await page.mouse.click(187, 420); }

  // Wait for the "calculating" loading screen to finish and paywall to appear
  // Paywall has "7-day free trial" badge or "Annual" plan card
  await page.waitForFunction(() =>
    document.body.innerText.includes('Annual') || document.body.innerText.includes('$0.77'),
    { timeout: 8000 }
  );
  await page.waitForTimeout(600); // let stagger animation settle

  // === PAYWALL SCREENSHOT ===
  await page.screenshot({ path: 'tem123-paywall.png', fullPage: false });
  const paywallText = await page.evaluate(() => document.body.innerText);
  console.log('Paywall body:', paywallText.substring(0, 400));

  // Tap Continue → trial confirmation
  const continueBtn = page.getByRole('button', { name: /^Continue$/i }).first();
  await continueBtn.waitFor({ state: 'visible', timeout: 3000 });
  await continueBtn.click();
  await page.waitForTimeout(700);

  // === TRIAL CONFIRMATION SCREENSHOT ===
  await page.screenshot({ path: 'tem123-trial-confirmation.png', fullPage: false });
  const trialText = await page.evaluate(() => document.body.innerText);
  console.log('Trial body:', trialText.substring(0, 300));

  await browser.close();
})();
