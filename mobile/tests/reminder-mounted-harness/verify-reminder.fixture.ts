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
    expect(first.pending, 'confirmed cancellation clears the cancellation marker').toBeNull();
    expect(after.attempts, 'restart requests scheduling again after failure').toBeGreaterThan(first.attempts);
    expect(after.notifications.some((n: any) => n.identifier === 'tempo-rep-synthetic-1')).toBe(true);
  } else {
    expect(first.pending).toBeNull();
    expect(first.notifications.some((n: any) => n.identifier === 'tempo-rep-synthetic-1')).toBe(true);
  }
});
