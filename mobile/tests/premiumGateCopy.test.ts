import assert from 'assert';
import {
  PREMIUM_GATE_CTA_LABEL,
  PREMIUM_GATE_FEATURE_GROUPS,
  PREMIUM_GATE_HEADLINE,
  PREMIUM_GATE_PREVIEW_SECTIONS,
} from '../src/shared/constants/premiumGate';

declare const test: (name: string, fn: () => void) => void;

test('premium analytics gate copy is Tempo-specific and outcome focused', () => {
  assert.strictEqual(PREMIUM_GATE_HEADLINE, 'See what breaks focus — and what brings you back.');
  assert.ok(PREMIUM_GATE_CTA_LABEL.toLowerCase().includes('training'));
  assert.ok(PREMIUM_GATE_CTA_LABEL.toLowerCase().includes('data'));
});

test('premium analytics gate groups match locked analytics acceptance criteria', () => {
  assert.deepStrictEqual(
    PREMIUM_GATE_FEATURE_GROUPS.map(group => group.title),
    ['Trends', 'Urge Patterns', 'Records', 'History'],
  );
  assert.deepStrictEqual(PREMIUM_GATE_PREVIEW_SECTIONS, ['Return trend', 'Urge timing', 'Records', 'History']);
});
