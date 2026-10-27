import { expect, test, type Page } from '@playwright/test';

// This is a browser regression for Home and You analytics; the emergency surf
// stays in persisted history, but it must not enter the focus analytics.
test.use({ viewport: { width: 375, height: 812 } });
test.setTimeout(240_000);

async function seedSessions(page: Page, sessions: Record<string, unknown>[]) {
  await page.addInitScript(({ sessions }) => {
    if (sessionStorage.getItem('emergency-analytics-seeded')) return;
    sessionStorage.setItem('emergency-analytics-seeded', '1');
    localStorage.setItem('tempo_user_state', JSON.stringify({
      version: 2,
      ownerId: null,
      state: {
        sessions,
        shutdownNotes: [],
        onboardingComplete: true,
        preferences: {
          onboardingPaywallChoice: 'annual',
          hasSeenRingCoachmark: true,
        },
      },
    }));
  }, { sessions });
}

async function homeSignals(page: Page) {
  await page.getByRole('tab', { name: 'Home' }).click();
  await expect(page.locator('body')).toContainText(/1 rep\s*·\s*1 return\s*·\s*1 urge/);
  await expect(page.getByText('Likely escape route: Phone', { exact: true })).toBeVisible();
  return {
    todayCount: '1 rep · 1 return · 1 urge',
    likelyRoute: 'Likely escape route: Phone',
  };
}

async function youSignals(page: Page) {
  await page.getByRole('tab', { name: 'You' }).click();
  await expect(page.getByText('1 handled', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show deeper stats' }).click();
  await expect(page.getByText('Your urges', { exact: true })).toBeVisible();
  await expect(page.getByText('1 urge total', { exact: true })).toBeVisible();
  await expect(page.getByText('1 of 1 returned', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '8 AM: 1 urge', exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: '10 AM: 0 urges', exact: true })).toHaveCount(1);

  return {
    handled: await page.getByText('1 handled', { exact: true }).innerText(),
    totalUrges: await page.getByText('1 urge total', { exact: true }).innerText(),
    routeOutcome: await page.getByText('1 of 1 returned', { exact: true }).count(),
    phoneRoute: await page.getByText('Phone', { exact: true }).count(),
    emergencyRoute: await page.getByText('Other', { exact: true }).count(),
    emergencyHour: await page.getByRole('button', { name: '10 AM: 0 urges', exact: true }).count(),
  };
}

test('emergency surf stays stored without changing Home or You focus analytics', async ({ page }, testInfo) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const externalRequests: string[] = [];
  await page.route('**/*', async route => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.hostname === '127.0.0.1' || requestUrl.hostname === 'localhost') {
      await route.continue();
      return;
    }
    externalRequests.push(requestUrl.origin);
    await route.abort();
  });

  const date = new Date();
  const at = (hour: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, 0, 0, 0).getTime();
  const ordinary = {
    id: 'analytics-ordinary-returned',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: at(8),
    endTime: at(8) + 15 * 60_000,
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    goal: 'Read chapter',
    outcome: 'returned',
    actualEscapeRoute: 'Phone',
    actualEscapeRoutes: ['Phone'],
    pauses: [{
      type: 'urge',
      startTime: at(8) + 5 * 60_000,
      durationSeconds: 30,
      pausedAtElapsedSeconds: 5 * 60,
      returnedToFocusAtElapsedSeconds: 5 * 60 + 30,
    }],
  };
  const emergency = {
    id: 'analytics-emergency-surf',
    type: 'Focus',
    mode: 'Light',
    depth: 'Shallow',
    startTime: at(10),
    endTime: at(10) + 30_000,
    durationSeconds: 30,
    targetDurationMinutes: 0,
    goal: 'Emergency urge surf',
    outcome: 'completed',
    isEmergencyUrge: true,
    actualEscapeRoute: 'Other',
    pauses: [{
      type: 'urge',
      startTime: at(10),
      durationSeconds: 30,
      pausedAtElapsedSeconds: 0,
      returnedToFocusAtElapsedSeconds: 30,
    }],
  };

  await seedSessions(page, [ordinary]);
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'You' })).toBeVisible({ timeout: 60_000 });
  const baselineHome = await homeSignals(page);
  const baselineYou = await youSignals(page);

  const persistedWithEmergency = await page.evaluate((surf: Record<string, unknown>) => {
    const saved = JSON.parse(localStorage.getItem('tempo_user_state') ?? '{}');
    saved.state.sessions.push(surf);
    localStorage.setItem('tempo_user_state', JSON.stringify(saved));
    return saved.state.sessions;
  }, emergency);
  expect(persistedWithEmergency.some((session: Record<string, unknown>) => session.id === 'analytics-emergency-surf' && session.isEmergencyUrge === true)).toBe(true);

  await page.reload();
  const homeWithEmergency = await homeSignals(page);
  await page.waitForTimeout(1800); // Let the boot/entrance overlay finish before screenshot evidence.
  await page.screenshot({ path: testInfo.outputPath('home-after-emergency.png') });
  const youWithEmergency = await youSignals(page);
  await page.screenshot({ path: testInfo.outputPath('analytics-after-emergency.png') });
  expect(homeWithEmergency).toEqual(baselineHome);
  expect(youWithEmergency).toEqual(baselineYou);

  const storedEmergency = await page.evaluate(() => {
    const { sessions = [] } = JSON.parse(localStorage.getItem('tempo_user_state') ?? '{}').state ?? {};
    return sessions.find((session: Record<string, unknown>) => session.id === 'analytics-emergency-surf');
  });
  expect(storedEmergency).toMatchObject({ id: 'analytics-emergency-surf', isEmergencyUrge: true, durationSeconds: 30 });
  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
