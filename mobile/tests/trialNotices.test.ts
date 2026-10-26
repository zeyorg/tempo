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
