import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

test('free You uses the same clearly labelled unblurred example in empty and populated states', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/screens/AnalyticsScreen.tsx'), 'utf8');
  const section = source.slice(source.indexOf('function LockedPremiumAnalyticsSection'), source.indexOf('function PremiumTrendsCard'));
  const empty = source.slice(source.indexOf('function ProgressEmptyState'), source.indexOf('function UrgeInsightsCard'));
  assert.ok(empty.includes('<LockedPremiumAnalyticsSection onUnlock={onUnlock} />'));
  assert.ok(source.includes('<LockedPremiumAnalyticsSection onUnlock={() => setPremiumAnalyticsPaywallOpen(true)} />'));
  assert.ok(section.includes('Example data, not your stats'));
  assert.ok(section.includes('Unlock your analytics'));
  assert.ok(!section.includes('BlurView'));
  assert.ok(!section.includes('<PremiumAnalyticsPreview'));
});
