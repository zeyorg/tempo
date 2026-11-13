import { test, expect } from '@playwright/test';

for (const scenario of ['control', 'same-owner', 'before-dismissal', 'before-timeout', 'during-availability', 'during-request'] as const) test(`rating real auth listener ${scenario}`, async ({page, context}) => {
  const logs: string[] = [];
  page.on('console', m => logs.push(m.text()));
  await context.route('**/*', route => { const u = new URL(route.request().url()); return u.origin === new URL(test.info().project.use.baseURL as string).origin ? route.continue() : route.abort(); });
  await page.addInitScript(({scenario}) => {
    (window as any).__holdAvailability = scenario === 'during-availability';
    (window as any).__holdRequest = scenario === 'during-request';
    const startTime = Date.now() - 1200000;
    localStorage.setItem('tempo_user_state', JSON.stringify({version:2,ownerId:null,state:{sessions:[],shutdownNotes:[],onboardingComplete:true,preferences:{notificationsEnabled:false,notificationsDeferred:true},repCategories:[{id:'work',name:'Work',color:'#a37a4f',sortOrder:0,updatedAt:0}]}}));
    const sessionConfig = {id:'synthetic-owner-rep',type:'Focus',mode:'Moderate',depth:'Deep',startTime,durationSeconds:1200,targetDurationMinutes:25,goal:'Synthetic rep',category:'Work',pauses:[],parkedThoughts:[]};
    localStorage.setItem('tempo_active_rep', JSON.stringify({version:1,ownerId:null,screen:'rate',sessionConfig,repState:'paused',accumulatedMs:1200000,runStartMs:null,pauses:[],pauseStart:null,parkedThoughts:[],targetMinutes:25,liveActivityId:null,savedAt:Date.now()}));
  }, {scenario});
  await page.goto('/');
  await expect(page.getByRole('button',{name:'Save Rep'})).toBeVisible({timeout:30000});
  expect(logs).toContain('OWNER_RATING_HARNESS_SENTINEL_FPUVDZR7');
  await page.getByRole('button',{name:'Save Rep'}).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tempo_user_state') || '{}').state?.sessions?.length),{timeout:15000}).toBe(1);
  const dismissal = page.getByText('Tap anywhere to dismiss');
  await expect(dismissal).toBeVisible();
  if (scenario === 'before-dismissal') {
    expect(await page.evaluate(() => (window as any).__fakeAuthSwitch('synthetic-owner-b'))).toBeGreaterThan(0);
    await expect(dismissal).toBeHidden();
  } else {
    await dismissal.click();
  }
  if (scenario === 'same-owner') expect(await page.evaluate(() => (window as any).__fakeAuthSwitch(null))).toBeGreaterThan(0);
  if (scenario === 'before-timeout') expect(await page.evaluate(() => (window as any).__fakeAuthSwitch('synthetic-owner-b'))).toBeGreaterThan(0);
  if (scenario === 'during-availability') {
    await expect.poll(() => page.evaluate(() => typeof (window as any).__releaseAvailability),{timeout:12000}).toBe('function');
    expect(await page.evaluate(() => { const count = (window as any).__fakeAuthSwitch('synthetic-owner-b'); (window as any).__releaseAvailability(); return count; })).toBeGreaterThan(0);
  }
  if (scenario === 'during-request') {
    await expect.poll(() => page.evaluate(() => typeof (window as any).__releaseRequest),{timeout:12000}).toBe('function');
    expect(await page.evaluate(() => { const count = (window as any).__fakeAuthSwitch('synthetic-owner-b'); (window as any).__releaseRequest(); return count; })).toBeGreaterThan(0);
  }
  await page.waitForTimeout(3500);
  const result = await page.evaluate(() => ({requests:(window as any).__requests || 0,prompted:JSON.parse(localStorage.getItem('tempo_user_state') || '{}').state?.preferences?.ratingPrompted}));
  console.log('OWNER_RESULT', scenario, JSON.stringify(result));
  expect(result.requests).toBe(['control','same-owner','during-request'].includes(scenario) ? 1 : 0);
  expect(result.prompted === true).toBe(['control','same-owner'].includes(scenario));
});
