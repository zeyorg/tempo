import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 } });
test.setTimeout(60000);

test('onboarding MotionPressable styles render and reduced-motion GuidedRep continues', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: "Let's go" }).click();

  const deepWork = page.getByRole('button', { name: 'Deep work' });
  const goalStyle = await deepWork.evaluate(element => {
    const style = getComputedStyle(element);
    return {
      flexDirection: style.flexDirection,
      minHeight: style.minHeight,
      borderBottomWidth: style.borderBottomWidth,
    };
  });
  expect(goalStyle).toEqual({ flexDirection: 'row', minHeight: '76px', borderBottomWidth: '1px' });
  await page.screenshot({ path: 'test-results/guided-reduced-motion-goal.png' });

  await deepWork.click();
  await page.getByRole('button', { name: 'Next' }).click();

  const firstFrequency = page.getByTestId('frequency-option-1');
  const frequencyStyle = await firstFrequency.evaluate(element => {
    const style = getComputedStyle(element);
    return { minHeight: style.minHeight, flexGrow: style.flexGrow };
  });
  expect(frequencyStyle).toEqual({ minHeight: '44px', flexGrow: '1' });

  const reminderRow = page.getByTestId('onboarding-reminder-row');
  const reminderStyle = await reminderRow.evaluate(element => {
    const style = getComputedStyle(element);
    return { flexDirection: style.flexDirection, minHeight: style.minHeight };
  });
  expect(reminderStyle).toEqual({ flexDirection: 'row', minHeight: '52px' });
  await page.screenshot({ path: 'test-results/guided-reduced-motion-rhythm.png' });

  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Other' }).click();
  await page.getByLabel('Name your other escape route').fill('Discord');
  await page.getByRole('button', { name: 'Continue' }).click();

  await page.getByRole('button', { name: 'Start my first rep' }).click();
  await expect(page.getByText('Discord is pulling you away from your rep.')).toBeVisible({ timeout: 10000 });
  await page.getByRole('button', { name: 'I want to escape. Start an urge surf' }).click();
  await page.getByRole('button', { name: "I'm back" }).click({ timeout: 10000 });

  const continueButton = page.getByRole('button', { name: 'Continue', exact: true });
  await expect.poll(() => continueButton.evaluate(button => {
    const ack = button.closest('[data-testid="guided-return-ack"]');
    const reveal = ack?.lastElementChild;
    if (!reveal) return null;
    const style = getComputedStyle(reveal);
    return { opacity: style.opacity, pointerEvents: style.pointerEvents };
  })).toEqual({ opacity: '1', pointerEvents: 'auto' });

  await continueButton.click();
  await expect(page.getByText('Building your Focus Baseline...')).toBeVisible({ timeout: 10000 });
});
