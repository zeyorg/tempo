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

test('paywall leads with proof, then plans, while keeping purchase action pinned', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/shared/components/PaywallView.tsx'), 'utf8');
  const benefitsIndex = source.indexOf('Premium includes');
  const previewIndex = source.indexOf('<PremiumAnalyticsPreview compact />');
  const plansIndex = source.indexOf('{/* Plan selection */}');

  assert.ok(previewIndex < benefitsIndex);
  assert.ok(previewIndex < plansIndex);
  assert.ok(source.includes("position: 'absolute', left: 0, right: 0, bottom: 0"));
  assert.ok(source.includes("primaryPrice: revenueCatPlanDetails?.[planId]?.localizedPrice ?? '—'"));
  assert.ok(source.includes("PAYWALL_LIVE ? selectedPlanOption.primaryPrice : selectedOffer?.localizedPrice ?? '—'"));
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
