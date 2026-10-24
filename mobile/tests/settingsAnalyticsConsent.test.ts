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

test('analytics consent disclosure stays gated off by default', () => {
  assert.strictEqual(ANALYTICS_CONSENT_UI_ENABLED, false);
  assert.ok(settingsSource.includes('ANALYTICS_CONSENT_UI_ENABLED && ('), 'consent section is guarded by the explicit flag');
});

test('signed-in copy says what PostHog receives, and only while the toggle is on', () => {
  assert.ok(settingsSource.includes('When this is on, PostHog receives a random analytics ID, screen names, onboarding steps, basic app-use events, app error types but not their messages, and limited events about reps, urges, and returns.'));
  assert.ok(settingsSource.includes('Events use broad duration and outcome categories, plus app version and device platform.'));
  assert.ok(settingsSource.includes('Our server keeps a private record linking your account to this random analytics ID so we can find it if you delete your account.'), 'signed-in copy discloses the account-to-ID record used for deletion');
  assert.ok(settingsSource.includes('Your goals, notes, escape routes, account IDs, emails, and free text are not sent. You can turn this off any time in Settings.'));
});

test('signed-out copy says nothing is sent until the user signs in', () => {
  assert.ok(settingsSource.includes('{accountEmail ? ('), 'copy is chosen by the signed-in state');
  assert.ok(settingsSource.includes('Sign in to share analytics. Until you do, PostHog receives nothing, even when this is on. You can turn this off any time in Settings.'));
  assert.ok(!settingsSource.includes('PostHog receives screen names, onboarding steps, basic app-use events, and limited events about reps, urges, and returns.'), 'the unconditional copy is gone');
  assert.ok(!settingsSource.includes('route names'), '"route names" is replaced by "escape routes"');
});

test('Settings does not load or save analytics consent itself', () => {
  assert.ok(!settingsSource.includes('restoreAnalyticsConsent'), 'AppRoot owns the load');
  assert.ok(!settingsSource.includes('setAnalyticsConsent'), 'AppRoot owns the save');
  assert.ok(!settingsSource.includes("from '../shared/lib/posthog'"), 'Settings does not import the consent module');
});

test('Settings renders the consent state and handlers AppRoot passes down', () => {
  const start = settingsSource.indexOf('export function SettingsView');
  const end = settingsSource.indexOf('}) {', start);
  assert.ok(start >= 0 && end > start, 'SettingsView signature found');
  const props = settingsSource.slice(start, end);
  for (const name of ['analyticsConsent', 'analyticsConsentReady', 'analyticsConsentSaving', 'analyticsConsentError', 'analyticsConsentRetryChoice', 'onLoadAnalyticsConsent', 'onUpdateAnalyticsConsent']) {
    assert.ok(new RegExp(`\\b${name}\\b`).test(props), `SettingsView takes ${name}`);
  }
  assert.ok(settingsSource.includes('void onUpdateAnalyticsConsent(next)'), 'the toggle saves through AppRoot');
  assert.ok(settingsSource.includes('void onUpdateAnalyticsConsent(analyticsConsentRetryChoice)'), 'the save retry goes through AppRoot');
  assert.ok(settingsSource.includes('void onLoadAnalyticsConsent()'), 'the load retry goes through AppRoot');
});
