import assert from 'assert';
import fs from 'fs';
import path from 'path';
import {
  getPremiumGateCtaLabel,
  PREMIUM_GATE_FEATURE_GROUPS,
  PREMIUM_GATE_HEADLINE,
  PREMIUM_GATE_SUBHEAD,
  PREMIUM_GATE_PREVIEW_SECTIONS,
} from '../src/shared/constants/premiumGate';

declare const test: (name: string, fn: () => void) => void;

test('premium analytics gate copy is Tempo-specific and outcome focused', () => {
  assert.strictEqual(PREMIUM_GATE_HEADLINE, 'Train your focus with better insights.');
  assert.strictEqual(PREMIUM_GATE_SUBHEAD, 'See what pulls you away and how often you come back.');
  assert.strictEqual(getPremiumGateCtaLabel(7), 'Start 7-day free trial');
});

test('analytics preview describes the return rate as a ratio of reps', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/shared/components/PremiumAnalyticsPreview.tsx'), 'utf8');
  assert.ok(source.includes('Returned reps / reps with urges'));
  assert.ok(!source.includes('Returns + urge attempts'));
});

test('analytics preview urge example agrees with its 10 AM peak label', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/shared/components/PremiumAnalyticsPreview.tsx'), 'utf8');
  const match = source.match(/const URGE_BARS = \[([^\]]+)\]/);
  assert.ok(match, 'example urge bars must be present');
  const counts = match[1].split(',').map(value => Number(value.trim()));
  assert.strictEqual(counts.length, 12);
  assert.strictEqual(counts[10], 6);
  assert.strictEqual(Math.max(...counts), counts[10]);
  assert.ok(source.includes('10 AM · 6 urges'));
  assert.ok(source.includes('>Example</Text>'));
});

test('analytics preview labels the time range of its hourly example', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/shared/components/PremiumAnalyticsPreview.tsx'), 'utf8');
  assert.ok(source.includes('>12 AM</Text>'));
  assert.ok(source.includes('>11 AM</Text>'));
});

test('premium analytics gate groups match locked analytics acceptance criteria', () => {
  assert.deepStrictEqual(
    PREMIUM_GATE_FEATURE_GROUPS,
    [
      { title: 'Return trends', detail: 'See whether coming back is getting easier.' },
      { title: 'Urge patterns', detail: 'Learn when and where escapes usually begin.' },
    ],
  );
  assert.deepStrictEqual(PREMIUM_GATE_PREVIEW_SECTIONS, ['Return trend', 'Urge timing', 'Records', 'History']);
});

test('paywall keeps the preview before plans and the disclosure with the purchase action', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/shared/components/PaywallView.tsx'), 'utf8');
  const benefitsIndex = source.indexOf('Premium includes');
  const previewIndex = source.indexOf('<PremiumAnalyticsPreview compact />');
  const plansIndex = source.indexOf('{/* Plan selection */}');

  assert.ok(previewIndex < benefitsIndex);
  assert.ok(previewIndex < plansIndex);
  assert.ok(!source.includes('!compact && <View'));
  assert.ok(!source.includes('compact && <View className="mt-3">'));
  assert.ok(!source.includes('plan={PAYWALL_LIVE ? PAYWALL_PLAN_OPTIONS[planId]'));
  assert.ok(source.includes('style={{ flex: 1, minHeight: 0 }}'));
  assert.ok(source.indexOf('</ScrollView>') < source.indexOf('<PaywallContinueButton', plansIndex));
  assert.ok(source.includes("revenueCatPlanDetails?.[planId]?.localizedPrice ?? '—'"));
  assert.ok(source.includes('PAYWALL_PLAN_OPTIONS[selectedPlan].label'));
  assert.ok(source.includes('getPlanFinePrint(selectedPlan, selectedOffer?.localizedPrice, selectedOffer?.trialEligible)'));
  assert.ok(source.lastIndexOf('getPlanFinePrint(selectedPlan, selectedOffer?.localizedPrice, selectedOffer?.trialEligible)') > source.indexOf('</ScrollView>'));
  assert.ok(source.lastIndexOf('getPlanFinePrint(selectedPlan, selectedOffer?.localizedPrice, selectedOffer?.trialEligible)') < source.indexOf('<PaywallContinueButton', plansIndex));
  assert.ok(!source.includes('Your ${archetypeLabel} training map.'));
});

test('paywall lets users retry a missing App Store price lookup', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/shared/components/PaywallView.tsx'), 'utf8');
  assert.ok(source.includes('const canRetryPrice ='));
  assert.ok(source.includes("canRetryPrice ? 'Retry price'"));
  assert.ok(source.includes('!canPurchase && !canRetryPrice'));
});

test('trial confirmation shows the reminder row only when notifications are allowed', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/screens/OnboardingScreen.tsx'), 'utf8');

  assert.ok(source.includes('renews automatically at ${priceLabel}. Cancel anytime in Apple settings.'));
  assert.ok(source.includes('...(reminderAllowed ? [reminderBeat] : []),'));
  assert.ok(source.includes('Tempo reminds you on ${reminderDate}, ${PAYWALL_TRIAL.reminderTiming}.'));
});

test('purchase review sheet says the plan renews automatically', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/screens/OnboardingScreen.tsx'), 'utf8');

  assert.ok(source.includes('is billed today at ${priceLabel}. It renews automatically. Cancel anytime in Apple settings.'));
  assert.ok(!source.includes('is billed today at ${priceLabel}. Cancel anytime.'));
});

test('beta confirmation avoids promising future pricing notices', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/screens/OnboardingScreen.tsx'), 'utf8');
  const betaStart = source.indexOf('const betaBeats = [');
  const trialStart = source.indexOf('const trialBeats = [', betaStart);

  assert.ok(betaStart >= 0 && trialStart > betaStart, 'beta beats should be present before trial beats');
  const betaCopy = source.slice(betaStart, trialStart);
  assert.ok(betaCopy.includes('Billing is not switched on, so you are never charged.'));
  assert.doesNotMatch(betaCopy, /We will tell you well before anything costs money\./);
});
