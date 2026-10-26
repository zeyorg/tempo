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
function fakeTrialStore(welcomeOwner: string | null) {
  const record = { welcomeOwner };
  return {
    record,
    getWelcomeOwner: async () => record.welcomeOwner,
    setWelcomeOwner: async (ownerId: string | null) => { record.welcomeOwner = ownerId; },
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
