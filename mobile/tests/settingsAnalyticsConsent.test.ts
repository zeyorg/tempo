export {};

declare const require: (moduleName: string) => unknown;
declare const __dirname: string;
declare const test: (name: string, fn: () => void) => void;
declare const assert: {
  strictEqual(actual: unknown, expected: unknown): void;
  ok(value: unknown, message?: string): void;
};

const fs = require('fs') as { readFileSync(filePath: string, encoding: string): string };
const path = require('path') as { join(...parts: string[]): string };
const { ANALYTICS_CONSENT_UI_ENABLED } = require('../src/shared/constants/posthog') as {
  ANALYTICS_CONSENT_UI_ENABLED: boolean;
};
const settingsSource = fs.readFileSync(path.join(__dirname, '../src/screens/SettingsScreen.tsx'), 'utf8');

test('analytics consent disclosure stays gated off by default and explains collection and opt-out', () => {
  assert.strictEqual(ANALYTICS_CONSENT_UI_ENABLED, false);
  assert.ok(settingsSource.includes('ANALYTICS_CONSENT_UI_ENABLED && ('), 'consent section is guarded by the explicit flag');
  assert.ok(settingsSource.includes('PostHog receives screen names, onboarding steps, basic app-use events, and limited events about reps, urges, and returns.'));
  assert.ok(settingsSource.includes('Your goals, notes, route names, account IDs, emails, and free text are not sent.'));
  assert.ok(settingsSource.includes('You can turn this off any time in Settings.'));
  assert.ok(settingsSource.includes('setAnalyticsConsent(next)'));
});

test('analytics consent telemetry records only successful opt-in after persistence', () => {
  const update = settingsSource.slice(settingsSource.indexOf('const updateAnalyticsConsent'), settingsSource.indexOf('const saveCustomRoute'));
  const persisted = update.indexOf('await setAnalyticsConsent(next)');
  const event = update.indexOf("track('analytics_consent_changed'");
  assert.ok(persisted >= 0);
  assert.ok(event > persisted);
  assert.ok(update.includes("if (next) track('analytics_consent_changed', { choice: 'granted' })"));
});
