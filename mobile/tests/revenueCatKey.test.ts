import assert from 'assert';
import { readFileSync } from 'fs';
import path from 'path';
import { isBlockedTestKey } from '../src/shared/lib/revenueCatKey';

declare const test: (name: string, fn: () => void) => void;

test('a Test Store key is refused outside development builds', () => {
  assert.strictEqual(isBlockedTestKey('test_abc', false), true);
  assert.strictEqual(isBlockedTestKey('test_abc', true), false);
  assert.strictEqual(isBlockedTestKey('appl_abc', false), false);
});

test('every EAS build profile explicitly selects a supported environment', () => {
  const eas = JSON.parse(readFileSync(path.join(__dirname, '..', 'eas.json'), 'utf8'));
  const expected = { development: 'development', preview: 'preview', beta: 'preview', production: 'production' };
  for (const [profile, environment] of Object.entries(expected)) {
    assert.strictEqual(eas.build[profile].environment, environment, profile);
  }
});

test('no non-development eas.json profile sets a Test Store key', () => {
  const eas = JSON.parse(readFileSync(path.join(__dirname, '..', 'eas.json'), 'utf8'));
  for (const [profile, config] of Object.entries<{ env?: Record<string, string> }>(eas.build)) {
    const key = config.env?.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY ?? '';
    assert.strictEqual(isBlockedTestKey(key, profile === 'development'), false, profile);
  }
});
