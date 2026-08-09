import assert from 'assert';
import {
  PAYWALL_CTA_LABEL,
  PAYWALL_LIVE,
  PAYWALL_PRICE_SUBLINE,
} from '../src/shared/constants/paywall';
import { PREMIUM_GATE_CTA_LABEL } from '../src/shared/constants/premiumGate';

declare const test: (name: string, fn: () => void) => void;

// The paywall grants premium with no billing wired up while PAYWALL_LIVE is
// true, so the copy must never promise a charge that cannot happen. These two
// assertions are what stop the "tapped the trial, nothing billed me" confusion
// from coming back if someone edits the strings without reading the flag.
test('beta paywall copy never promises a charge while PAYWALL_LIVE is true', () => {
  if (!PAYWALL_LIVE) return;
  assert.ok(
    !/trial|\$|\/(mo|yr)|per (month|year)/i.test(PAYWALL_CTA_LABEL),
    `CTA must not imply billing during beta, got: ${PAYWALL_CTA_LABEL}`,
  );
  assert.ok(
    /free/i.test(PAYWALL_CTA_LABEL) && /free/i.test(PAYWALL_PRICE_SUBLINE),
    'beta CTA and price subline should both say the plan is free',
  );
});

// The public-release path must fall back to the real purchase copy, so flipping
// PAYWALL_LIVE back to false restores behavior and wording in one move.
test('flipping PAYWALL_LIVE off restores the real purchase copy', () => {
  if (PAYWALL_LIVE) return;
  assert.strictEqual(PAYWALL_CTA_LABEL, PREMIUM_GATE_CTA_LABEL);
  assert.strictEqual(PAYWALL_PRICE_SUBLINE, 'No commitment · cancel anytime');
});
