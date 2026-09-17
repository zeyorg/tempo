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
      { title: 'Full history', detail: 'Review every rep, urge, return, and record.' },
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
  assert.ok(source.includes("PAYWALL_PLAN_OPTIONS[selectedPlan].primaryPrice"));
  assert.ok(!source.includes('Your ${archetypeLabel} training map.'));
});
