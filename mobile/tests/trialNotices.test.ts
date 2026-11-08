import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void | Promise<void>) => void;

// Required inside each test so a missing module fails only that test.
const loadTrialNotices = () => require('../src/shared/lib/trialNotices');

test('the Day 0 notice confirms the trial in calm copy', () => {
  const { trialNoticeText } = loadTrialNotices();

  assert.strictEqual(
    trialNoticeText({ kind: 'started' }),
    'Your 7-day Premium trial is active. Full access unlocked.',
  );
});

test('trial notices never use urgency or sales language', () => {
  const { trialNoticeText } = loadTrialNotices();

  assert.doesNotMatch(trialNoticeText({ kind: 'started' }), /subscribe|hurry|last chance|ends soon|don't miss/i);
});

test('the Day 0 notice is raised once, by the trial purchase, and the banner is mounted at the app root', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('const handleUpgrade = useCallback');
  const end = source.indexOf('const handleRestorePurchases = useCallback', start);

  assert.strictEqual(source.split("setTrialNotice({ kind: 'started' })").length - 1, 1);
  assert.ok(start !== -1 && end !== -1);
  assert.ok(source.slice(start, end).includes("setTrialNotice({ kind: 'started' })"));
  assert.ok(source.includes('<TrialNoticeBanner notice={trialNotice} onDismiss={dismissTrialNotice} />'));
});

// A fake of the device-local record: one account, or none, has a trial this device started.
function fakeTrialStore(welcomeOwner: string | null, cancelNotice: string | null = null) {
  const record = { welcomeOwner, cancelNotice };
  return {
    record,
    getWelcomeOwner: async () => record.welcomeOwner,
    setWelcomeOwner: async (ownerId: string | null) => { record.welcomeOwner = ownerId; },
    getCancelNotice: async () => record.cancelNotice,
    setCancelNotice: async (key: string) => { record.cancelNotice = key; },
  };
}

test('the Day 7 welcome reads "Welcome to Premium"', () => {
  const { trialNoticeText } = loadTrialNotices();

  assert.strictEqual(trialNoticeText({ kind: 'welcome' }), 'Welcome to Premium');
});

test('the Day 7 welcome shows once, and only after a trial this device started converts to a paid period', async () => {
  const { announceTrialState } = loadTrialNotices();
  const store = fakeTrialStore('user-a');
  const shown: string[] = [];
  const show = (notice: { kind: string }) => { shown.push(notice.kind); };

  await announceTrialState({ ownerId: 'user-a', period: 'trial', store, show });
  assert.deepStrictEqual(shown, [], 'nothing while the trial is still running');

  await announceTrialState({ ownerId: 'user-a', period: 'paid', store, show });
  assert.deepStrictEqual(shown, ['welcome']);

  await announceTrialState({ ownerId: 'user-a', period: 'paid', store, show });
  assert.deepStrictEqual(shown, ['welcome'], 'the welcome is never repeated');
});

test('a plan bought without a trial on this device gets no Day 7 welcome', async () => {
  const { announceTrialState } = loadTrialNotices();
  const shown: string[] = [];

  await announceTrialState({ ownerId: 'user-a', period: 'paid', store: fakeTrialStore(null), show: (notice: { kind: string }) => { shown.push(notice.kind); } });
  assert.deepStrictEqual(shown, []);
});

test('a trial that ends without converting clears its record and shows nothing', async () => {
  const { announceTrialState } = loadTrialNotices();
  const store = fakeTrialStore('user-a');
  const shown: string[] = [];

  await announceTrialState({ ownerId: 'user-a', period: 'none', store, show: (notice: { kind: string }) => { shown.push(notice.kind); } });
  assert.deepStrictEqual(shown, []);
  assert.strictEqual(store.record.welcomeOwner, null);
});

test('another account\'s pending trial never shows its welcome to the signed-in account', async () => {
  const { announceTrialState } = loadTrialNotices();
  const store = fakeTrialStore('user-b');
  const shown: string[] = [];

  await announceTrialState({ ownerId: 'user-a', period: 'paid', store, show: (notice: { kind: string }) => { shown.push(notice.kind); } });
  assert.deepStrictEqual(shown, []);
  assert.strictEqual(store.record.welcomeOwner, 'user-b');
});

test('two overlapping account reads announce the welcome once', async () => {
  const { createTrialNoticeAnnouncer } = loadTrialNotices();
  const store = fakeTrialStore('user-a');
  const shown: string[] = [];
  const announce = createTrialNoticeAnnouncer(store, (notice: { kind: string }) => { shown.push(notice.kind); });

  await Promise.all([
    announce({ ownerId: 'user-a', period: 'paid' }),
    announce({ ownerId: 'user-a', period: 'paid' }),
  ]);
  assert.deepStrictEqual(shown, ['welcome']);
});

test('a refresh hands the customer info to the announcer, and a purchase records the trial it started for its account', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const refreshStart = source.indexOf('const refreshRevenueCatEntitlement = useCallback(');
  const refreshEnd = source.indexOf('const observeAuthenticatedOwner', refreshStart);
  const purchaseStart = source.indexOf('const handleUpgrade = useCallback');
  const purchaseEnd = source.indexOf('const handleRestorePurchases = useCallback', purchaseStart);

  assert.ok(refreshStart !== -1 && refreshEnd !== -1);
  assert.ok(source.slice(refreshStart, refreshEnd).includes('announceTrialNotices({'));
  assert.ok(purchaseStart !== -1 && purchaseEnd !== -1);
  assert.ok(source.slice(purchaseStart, purchaseEnd).includes('setTrialWelcomeOwner(result.trial ? ownerId : null)'));
});

test('a cancelled trial says Premium access continues until the trial ends', () => {
  const { trialNoticeText } = loadTrialNotices();
  const { formatPaywallDate } = require('../src/shared/constants/paywall');
  const endsAt = new Date('2026-06-22T10:00:00.000Z');

  assert.strictEqual(
    trialNoticeText({ kind: 'cancelled', endsAt }),
    `You've canceled. Premium access continues until ${formatPaywallDate(endsAt)}.`,
  );
});

test('the cancel notice shows once per cancelled trial, and again for a later trial', async () => {
  const { announceTrialState } = loadTrialNotices();
  const store = fakeTrialStore(null);
  const shown: string[] = [];
  const show = (notice: { kind: string }) => { shown.push(notice.kind); };
  const firstEnd = new Date('2026-06-22T10:00:00.000Z');
  const laterEnd = new Date('2026-07-22T10:00:00.000Z');

  await announceTrialState({ ownerId: 'user-a', period: 'trial', cancelledTrialEndsAt: firstEnd, store, show });
  await announceTrialState({ ownerId: 'user-a', period: 'trial', cancelledTrialEndsAt: firstEnd, store, show });
  assert.deepStrictEqual(shown, ['cancelled'], 'a repeated customer-info update does not repeat the notice');

  await announceTrialState({ ownerId: 'user-a', period: 'trial', cancelledTrialEndsAt: laterEnd, store, show });
  assert.deepStrictEqual(shown, ['cancelled', 'cancelled']);
});

test('a trial still set to renew shows no cancel notice', async () => {
  const { announceTrialState } = loadTrialNotices();
  const store = fakeTrialStore(null);
  const shown: string[] = [];

  await announceTrialState({ ownerId: 'user-a', period: 'trial', cancelledTrialEndsAt: null, store, show: (notice: { kind: string }) => { shown.push(notice.kind); } });
  assert.deepStrictEqual(shown, []);
  assert.strictEqual(store.record.cancelNotice, null);
});

test('a refresh passes the cancelled trial end date to the announcer', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const refreshStart = source.indexOf('const refreshRevenueCatEntitlement = useCallback(');
  const refreshEnd = source.indexOf('const observeAuthenticatedOwner', refreshStart);

  assert.ok(refreshStart !== -1 && refreshEnd !== -1);
  assert.ok(source.slice(refreshStart, refreshEnd).includes('cancelledTrialEndsAt(customerInfo)'));
});

for (const boundary of ['getWelcomeOwner', 'setWelcomeOwner', 'getCancelNotice', 'setCancelNotice'] as const) {
  test(`queued trial notice stops after account changes during ${boundary}`, async () => {
    const { createTrialNoticeAnnouncer } = loadTrialNotices();
    const store = fakeTrialStore('user-a');
    const shown: string[] = [];
    const writes: string[] = [];
    let current = true;
    let release!: () => void;
    let started!: () => void;
    const entered = new Promise<void>(resolve => { started = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; });
    const guardedStore = Object.fromEntries(Object.entries(store).filter(([, value]) => typeof value === 'function').map(([name, operation]) => [name, async (...args: unknown[]) => {
      if (name.startsWith('set')) writes.push(name);
      const value = await (operation as (...args: unknown[]) => unknown)(...args);
      if (name === boundary) { started(); await gate; }
      return value;
    }]));
    const announce = createTrialNoticeAnnouncer(guardedStore, (notice: { kind: string }) => { shown.push(notice.kind); });
    const run = announce({ ownerId: 'user-a', period: boundary.includes('Welcome') ? 'paid' : 'trial', cancelledTrialEndsAt: new Date('2026-06-22'), isCurrent: () => current });
    await entered;
    current = false;
    const writesAtSwitch = [...writes];
    release();
    await run;
    assert.deepStrictEqual(writes, writesAtSwitch, 'no subsequent storage writes after the switch');
    assert.deepStrictEqual(shown, [], 'no stale notice after the awaited storage operation');
  });
}

test('a notice invalidated before queued execution does not read or write storage', async () => {
  const { createTrialNoticeAnnouncer } = loadTrialNotices();
  let reads = 0;
  let current = true;
  const store = fakeTrialStore('user-a');
  store.getWelcomeOwner = async () => { reads += 1; return 'user-a'; };
  const shown: string[] = [];
  const announce = createTrialNoticeAnnouncer(store, (notice: { kind: string }) => { shown.push(notice.kind); });
  const run = announce({ ownerId: 'user-a', period: 'paid', isCurrent: () => current });
  current = false;
  await run;
  assert.strictEqual(reads, 0);
  assert.strictEqual(store.record.welcomeOwner, 'user-a');
  assert.deepStrictEqual(shown, []);
  current = true;
  await announce({ ownerId: 'user-a', period: 'paid', isCurrent: () => current });
  assert.deepStrictEqual(shown, ['welcome'], 'a later valid notice still runs');
});

test('account deletion clears the Day 7 record inside the confirmed marker-bound cleanup', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('const handleDeleteAccount = useCallback(');
  const end = source.indexOf('// Deep-link handler for password recovery', start);
  const deletion = source.slice(start, end);
  const storageIndex = fs.readFileSync(path.join(__dirname, '../src/storage/index.ts'), 'utf8');

  assert.ok(start !== -1 && end !== -1);
  // The clear belongs to the marker-bound storage cleanup, so a failure leaves a
  // retryable confirmed marker instead of an untracked partial cleanup.
  assert.ok(!deletion.includes('clearTrialWelcomeOwnerFor'), 'AppRoot must not clear outside the marker');
  assert.match(storageIndex, /clearTrialWelcomeOwnerFor\(ownerId\)/);
  // The reminder owner survives deletion because Apple still bills the Apple ID.
  assert.ok(!deletion.includes('setTrialReminderOwner('));
});
