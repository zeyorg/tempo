import { test, expect } from '@playwright/test';

for (const fail of [false, true]) test(`mounted startup ${fail ? 'failed schedule retries after restart' : 'successful scheduling control'}`, async ({ page, context }) => {
  const logs: string[] = [];
  page.on('console', message => logs.push(message.text()));
  await context.route('**/*', route => new URL(route.request().url()).origin === new URL(test.info().project.use.baseURL as string).origin ? route.continue() : route.abort());
  await page.addInitScript(({ fail }) => {
    if (localStorage.getItem('fixture_seeded')) return;
    localStorage.setItem('fixture_seeded', 'true');
    localStorage.setItem('tempo_pending_reminder_cancellation', 'true');
    localStorage.setItem('fake_fail', String(fail));
    localStorage.setItem('fake_notifications', JSON.stringify([{identifier:'unrelated'}]));
    localStorage.setItem('tempo_user_state', JSON.stringify({version:2,ownerId:null,state:{sessions:[],shutdownNotes:[],onboardingComplete:true,preferences:{notificationsEnabled:true,notificationsDeferred:false,trainingDays:[1],scheduledReps:[{id:'synthetic',enabled:true,daysOfWeek:[1],hour:9,minute:0,durationMinutes:25,category:'Work'}]},repCategories:[{id:'work',name:'Work',color:'#a37a4f',sortOrder:0,updatedAt:0}]}}));
  }, { fail });
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => Number(localStorage.getItem('fake_attempts') || 0)), {timeout:30000}).toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  const first = await page.evaluate(() => ({attempts:Number(localStorage.getItem('fake_attempts')), pending:localStorage.getItem('tempo_pending_reminder_cancellation'), notifications:JSON.parse(localStorage.getItem('fake_notifications') || '[]')}));
  expect(logs).toContain('REMINDER_MOUNT_SENTINEL_4HX8');
  await page.evaluate(() => localStorage.setItem('fake_fail', 'false'));
  await page.reload();
  await page.waitForTimeout(5000);
  const after = await page.evaluate(() => ({attempts:Number(localStorage.getItem('fake_attempts')), pending:localStorage.getItem('tempo_pending_reminder_cancellation'), notifications:JSON.parse(localStorage.getItem('fake_notifications') || '[]')}));
  console.log('REMINDER_MOUNT_RESULT', JSON.stringify({fail, first, after}));
  expect(first.notifications.some((n: any) => n.identifier === 'unrelated')).toBe(true);
  if (fail) {
    expect(first.pending, 'a failed rebuild retains the retry marker').toBe('true');
    expect(after.attempts, 'restart requests scheduling again after failure').toBeGreaterThan(first.attempts);
    expect(after.pending, 'a successful rebuild clears the retry marker').toBeNull();
    expect(after.notifications.some((n: any) => n.identifier === 'tempo-rep-synthetic-1')).toBe(true);
  } else {
    expect(first.pending).toBeNull();
    expect(first.notifications.some((n: any) => n.identifier === 'tempo-rep-synthetic-1')).toBe(true);
  }
});

test('a free user advancing trained range refreshes the scheduled reminder copy', async ({ page, context }) => {
  test.setTimeout(60_000);
  const logs: string[] = [];
  page.on('console', message => logs.push(message.text()));
  await context.route('**/*', route => new URL(route.request().url()).origin === new URL(test.info().project.use.baseURL as string).origin ? route.continue() : route.abort());
  await page.addInitScript(() => {
    const now = Date.now();
    const priorStart = now - 4_000_000;
    const startTime = now - 1_000_000;
    const previous = { id: 'prior-deep-rep', type: 'Focus', mode: 'Moderate', depth: 'Deep', startTime: priorStart, endTime: priorStart + 900_000, durationSeconds: 900, targetDurationMinutes: 15, goal: 'Prior rep', outcome: 'completed', rating: 'good', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] };
    localStorage.setItem('tempo_user_state', JSON.stringify({ version: 2, ownerId: null, state: { sessions: [previous], shutdownNotes: [], onboardingComplete: true, preferences: { notificationsEnabled: true, notificationsDeferred: false, trainingDays: [1] }, repCategories: [] } }));
    const sessionConfig = { id: 'second-deep-rep', type: 'Focus', mode: 'Moderate', depth: 'Deep', startTime, durationSeconds: 900, targetDurationMinutes: 15, goal: 'Second rep', pauses: [], parkedThoughts: [] };
    localStorage.setItem('tempo_active_rep', JSON.stringify({ version: 1, ownerId: null, screen: 'rate', sessionConfig, repState: 'paused', accumulatedMs: 900_000, runStartMs: null, pauses: [], pauseStart: null, parkedThoughts: [], targetMinutes: 15, liveActivityId: null, savedAt: now }));
    localStorage.setItem('fake_notifications', JSON.stringify([{ identifier: 'tempo-daily-morning-1', content: { title: 'Time for a rep', body: 'Your trained range is 15m. One rep keeps the week moving.' } }]));
    localStorage.setItem('fake_attempts', '0');
    localStorage.removeItem('tempo_pending_reminder_cancellation');
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Save Rep' })).toBeVisible({ timeout: 30_000 });
  expect(logs).toContain('REMINDER_MOUNT_SENTINEL_4HX8');
  await expect.poll(() => page.evaluate(() => Number(localStorage.getItem('fake_attempts') || 0)), { timeout: 15_000 }).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tempo_pending_reminder_cancellation')), { timeout: 15_000 }).toBeNull();
  const before = await page.evaluate(() => ({ attempts: Number(localStorage.getItem('fake_attempts')), pending: localStorage.getItem('tempo_pending_reminder_cancellation'), notifications: JSON.parse(localStorage.getItem('fake_notifications') || '[]') }));
  expect(before.pending).toBeNull();
  expect(before.notifications.find((n: any) => n.identifier === 'tempo-daily-morning-1')?.content.body).toContain('15m');
  await page.getByRole('button', { name: 'Save Rep' }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tempo_user_state') || '{}').state?.sessions?.length), { timeout: 15_000 }).toBe(2);
  await expect(page.getByText('Level 2', { exact: false }).first()).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => {
    const scheduled = JSON.parse(localStorage.getItem('fake_notifications') || '[]');
    return scheduled.find((n: any) => n.identifier === 'tempo-daily-morning-1')?.content?.body;
  }), { timeout: 10_000, message: 'the existing reminder should reflect the new 20-minute trained range' }).toContain('20m');
  expect(await page.evaluate(() => Number(localStorage.getItem('fake_attempts') || 0))).toBeGreaterThan(before.attempts);
});

for (const outcome of ['denied', 'granted'] as const) test(`notification opt-in waits for permission ${outcome}`, async ({ page, context }) => {
  test.setTimeout(60_000);
  await context.route('**/*', route => new URL(route.request().url()).origin === new URL(test.info().project.use.baseURL as string).origin ? route.continue() : route.abort());
  await page.addInitScript(() => {
    (window as any).__permissionStatus = 'undetermined';
    localStorage.setItem('tempo_user_state', JSON.stringify({ version: 2, ownerId: null, state: { sessions: [], shutdownNotes: [], onboardingComplete: true, preferences: { notificationsEnabled: false, notificationsDeferred: false, trainingDays: [1] }, repCategories: [] } }));
    localStorage.setItem('fake_notifications', '[]');
    localStorage.setItem('fake_attempts', '0');
    localStorage.removeItem('tempo_pending_reminder_cancellation');
  });
  await page.goto('/');
  await page.getByRole('tab', { name: 'You' }).click();
  await page.getByRole('button', { name: 'Open settings' }).click();
  const toggle = page.getByText('Notifications', { exact: true }).locator('..').locator('..').getByRole('switch');
  const toggleControl = toggle.locator('..');
  await expect(toggleControl).toBeVisible();
  await toggleControl.click();
  await expect.poll(() => page.evaluate(() => (window as any).__permissionRequested === true)).toBe(true);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tempo_user_state') || '{}').state?.preferences?.notificationsEnabled)).toBe(true);
  await page.waitForTimeout(1_000);
  expect(await page.evaluate(() => Number(localStorage.getItem('fake_attempts') || 0)), 'no scheduling may start while permission is unresolved').toBe(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('fake_notifications') || '[]'))).toEqual([]);
  await page.evaluate(status => (window as any).__resolvePermission(status), outcome);
  if (outcome === 'denied') {
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tempo_user_state') || '{}').state?.preferences?.notificationsEnabled)).toBe(false);
    await page.waitForTimeout(1_000);
    expect(await page.evaluate(() => Number(localStorage.getItem('fake_attempts') || 0)), 'denial must not leave or start a reminder').toBe(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('fake_notifications') || '[]'))).toEqual([]);
  } else {
    await expect.poll(() => page.evaluate(() => Number(localStorage.getItem('fake_attempts') || 0))).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('fake_notifications') || '[]').some((n: any) => n.identifier === 'tempo-daily-morning-1'))).toBe(true);
  }
});
