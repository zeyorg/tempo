const moduleLoader = require('module') as any;
const originalModuleLoad = moduleLoader._load;
const reviewUrls: string[] = [];
let rejectReviewLink = false;
moduleLoader._load = (request: string, parent: unknown, isMain: boolean) => {
  const loaded = originalModuleLoad.call(moduleLoader, request, parent, isMain);
  if (request !== 'react-native') return loaded;
  return {
    ...loaded,
    Linking: {
      openURL: async (url: string) => {
        reviewUrls.push(url);
        if (rejectReviewLink) throw new Error('App Store unavailable');
      },
    },
  };
};
const ratingModulePath = require.resolve('../src/shared/lib/rating');
delete require.cache[ratingModulePath];
const { shouldQueueAppStoreRating, shouldRequestAppStoreRating, openAppStoreReviewPage, handleRateTempoPress, shouldShowRateTempoRow } = require(ratingModulePath);
moduleLoader._load = originalModuleLoad;

import type { SessionData, UserPreferences } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function session(overrides: Partial<SessionData> = {}): SessionData {
  const startTime = Date.now() - 60_000;
  return {
    id: 'rating-rep',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + 60_000,
    durationSeconds: 60,
    targetDurationMinutes: 1,
    goal: 'Focus',
    outcome: 'completed',
    pauses: [],
    ...overrides,
  };
}

test('rating prompt is allowed when never prompted before', () => {
  assert.strictEqual(shouldRequestAppStoreRating(undefined, '1.0.0'), true);
  assert.strictEqual(shouldRequestAppStoreRating({}, '1.0.0'), true);
});

test('rating prompt is blocked within the cooldown window', () => {
  const prefs: UserPreferences = { ratingPrompted: true, ratingPromptedAt: Date.now() - 10 * 24 * 60 * 60 * 1000 };
  assert.strictEqual(shouldRequestAppStoreRating(prefs, '1.0.0'), false);
});

test('rating prompt is allowed again once the cooldown has elapsed', () => {
  const prefs: UserPreferences = { ratingPrompted: true, ratingPromptedAt: Date.now() - 121 * 24 * 60 * 60 * 1000 };
  assert.strictEqual(shouldRequestAppStoreRating(prefs, '1.0.0'), true);
});

test('rating prompt is asked at most once per app version, with the cooldown still applying across versions', () => {
  const yearAgo = Date.now() - 365 * 24 * 60 * 60 * 1000;
  assert.strictEqual(shouldRequestAppStoreRating({ ratingPromptedAt: yearAgo, ratingPromptedVersion: '1.0.0' }, '1.0.0'), false);
  assert.strictEqual(shouldRequestAppStoreRating({ ratingPromptedAt: Date.now() - 10 * 24 * 60 * 60 * 1000, ratingPromptedVersion: '1.0.0' }, '1.1.0'), false);
  assert.strictEqual(shouldRequestAppStoreRating({ ratingPromptedAt: yearAgo, ratingPromptedVersion: '1.0.0' }, '1.1.0'), true);
});

test('rating prompt eligibility requires a completed countable Clean focus rep', () => {
  const clean = session();
  const zeroTargetClean = session({ targetDurationMinutes: 0 });
  const veryLongClean = session({ durationSeconds: 60 * 60 * 24 });
  const legacyClean = session({ pauses: undefined });
  const exactlyOneMinute = session({ durationSeconds: 60, targetDurationMinutes: 1 });
  const returned = session({ outcome: 'returned', pauses: [{ type: 'urge', startTime: Date.now(), durationSeconds: 1 }] });
  const returnedWithoutUrge = session({ outcome: 'returned' });
  const completedWithUrge = session({ outcome: 'completed', pauses: [{ type: 'urge', startTime: Date.now(), durationSeconds: 1 }] });
  const failed = session({ outcome: 'failed' });
  const validPause = session({ pauses: [{ type: 'valid', startTime: Date.now(), durationSeconds: 1 }] });
  const namedEscape = session({ actualEscapeRoutes: ['Phone'] });
  const legacyNamedEscape = session({ actualEscapeRoute: 'Phone' });
  const predictedEscape = session({ predictedEscapeRoute: 'Phone' });

  assert.strictEqual(shouldQueueAppStoreRating(clean, [], {}, true, '1.0.0'), true);
  assert.strictEqual(shouldQueueAppStoreRating(zeroTargetClean, [], {}, true, '1.0.0'), true);
  assert.strictEqual(shouldQueueAppStoreRating(veryLongClean, [], {}, true, '1.0.0'), true);
  assert.strictEqual(shouldQueueAppStoreRating(legacyClean, [], {}, true, '1.0.0'), true);
  assert.strictEqual(shouldQueueAppStoreRating(exactlyOneMinute, [], {}, true, '1.0.0'), true);
  assert.strictEqual(shouldQueueAppStoreRating(validPause, [], {}, true, '1.0.0'), true);
  assert.strictEqual(shouldQueueAppStoreRating(predictedEscape, [], {}, true, '1.0.0'), true);
  assert.strictEqual(shouldQueueAppStoreRating(namedEscape, [], {}, true, '1.0.0'), false);
  assert.strictEqual(shouldQueueAppStoreRating(legacyNamedEscape, [], {}, true, '1.0.0'), false);
  assert.strictEqual(shouldQueueAppStoreRating(completedWithUrge, [], {}, true, '1.0.0'), false);
  assert.strictEqual(shouldQueueAppStoreRating(returnedWithoutUrge, [], {}, true, '1.0.0'), false);
  assert.strictEqual(shouldQueueAppStoreRating(failed, [], {}, true, '1.0.0'), false);
  assert.strictEqual(shouldQueueAppStoreRating(session({ durationSeconds: 59 }), [], {}, true, '1.0.0'), false);
  assert.strictEqual(shouldQueueAppStoreRating(session({ isEmergencyUrge: true }), [], {}, true, '1.0.0'), false);
  assert.strictEqual(shouldQueueAppStoreRating(session({ mode: 'Recovery' }), [], {}, true, '1.0.0'), false);
});

test('rating prompt waits for the first non-manual qualifying Clean rep after onboarding', () => {
  const clean = session();
  const returned = session({ outcome: 'returned', pauses: [{ type: 'urge', startTime: Date.now(), durationSeconds: 1 }] });
  const priorValidPause = session({ id: 'prior-valid-pause', pauses: [{ type: 'valid', startTime: Date.now(), durationSeconds: 1 }] });
  const priorNamedEscape = session({ id: 'prior-named-escape', actualEscapeRoutes: ['Phone'] });
  const manualClean = session({ id: 'manual-clean', isManual: true });

  assert.strictEqual(shouldQueueAppStoreRating(clean, [returned, manualClean], {}, true, '1.0.0'), true);
  assert.strictEqual(shouldQueueAppStoreRating(clean, [priorValidPause], {}, true, '1.0.0'), false);
  assert.strictEqual(shouldQueueAppStoreRating(clean, [priorNamedEscape], {}, true, '1.0.0'), true);
  assert.strictEqual(shouldQueueAppStoreRating(clean, [session({ id: 'prior-clean' })], {}, true, '1.0.0'), false);
  assert.strictEqual(shouldQueueAppStoreRating(manualClean, [], {}, true, '1.0.0'), false);
  assert.strictEqual(shouldQueueAppStoreRating(clean, [], {}, false, '1.0.0'), false);
});

test('a later rating request retries a failed StoreReview import', async () => {
  let imports = 0;
  let requests = 0;
  const previousLoad = moduleLoader._load;
  delete require.cache[ratingModulePath];
  moduleLoader._load = (request: string, parent: unknown, isMain: boolean) => {
    if (request === 'expo-store-review') {
      imports++;
      if (imports === 1) throw new Error('temporary import failure');
      return { isAvailableAsync: async () => true, requestReview: async () => { requests++; } };
    }
    return previousLoad.call(moduleLoader, request, parent, isMain);
  };
  try {
    const { requestAppStoreRating } = require(ratingModulePath);
    await requestAppStoreRating();
    assert.strictEqual(requests, 0);
    await requestAppStoreRating();
    assert.strictEqual(imports, 2);
    assert.strictEqual(requests, 1);
  } finally {
    moduleLoader._load = previousLoad;
    delete require.cache[ratingModulePath];
  }
});

test('concurrent rating requests share the pending StoreReview import', async () => {
  let imports = 0;
  let requests = 0;
  const previousLoad = moduleLoader._load;
  delete require.cache[ratingModulePath];
  moduleLoader._load = (request: string, parent: unknown, isMain: boolean) => {
    if (request === 'expo-store-review') {
      imports++;
      return { isAvailableAsync: async () => true, requestReview: async () => { requests++; } };
    }
    return previousLoad.call(moduleLoader, request, parent, isMain);
  };
  try {
    const { requestAppStoreRating } = require(ratingModulePath);
    await Promise.all([requestAppStoreRating(), requestAppStoreRating()]);
    assert.strictEqual(imports, 1);
    assert.strictEqual(requests, 2);
    await requestAppStoreRating();
    assert.strictEqual(imports, 1);
    assert.strictEqual(requests, 3);
  } finally {
    moduleLoader._load = previousLoad;
    delete require.cache[ratingModulePath];
  }
});

test('the Settings review link passes Tempo’s exact App Store write-review URL to Linking.openURL', async () => {
  reviewUrls.length = 0;
  rejectReviewLink = false;

  assert.strictEqual(await openAppStoreReviewPage(), true);
  assert.deepStrictEqual(reviewUrls, ['itms-apps://itunes.apple.com/app/id6789775308?action=write-review']);
});

test('the Settings review link preserves its false fallback when opening fails', async () => {
  reviewUrls.length = 0;
  rejectReviewLink = true;
  try {
    assert.strictEqual(await openAppStoreReviewPage(), false);
    assert.deepStrictEqual(reviewUrls, ['itms-apps://itunes.apple.com/app/id6789775308?action=write-review']);
  } finally {
    rejectReviewLink = false;
  }
});

test('the Rate Tempo row renders only on iOS, the one platform where the review link opens', () => {
  assert.strictEqual(shouldShowRateTempoRow('ios'), true);
  assert.strictEqual(shouldShowRateTempoRow('android'), false);
  assert.strictEqual(shouldShowRateTempoRow('web'), false);
});

test('a failed Rate Tempo open alerts the user even when __DEV__ is off', async () => {
  const globals = globalThis as any;
  const hadDev = '__DEV__' in globals;
  const previousDev = globals.__DEV__;
  const alerts: string[][] = [];
  globals.__DEV__ = false;
  try {
    await handleRateTempoPress(async () => false, (title: string, message: string) => { alerts.push([title, message]); });
  } finally {
    if (hadDev) globals.__DEV__ = previousDev;
    else delete globals.__DEV__;
  }
  assert.deepStrictEqual(alerts, [['Rate Tempo', 'Could not open the App Store review page. Please try again later.']]);
});

test('a successful Rate Tempo open shows no alert', async () => {
  const alerts: string[][] = [];
  await handleRateTempoPress(async () => true, (title: string, message: string) => { alerts.push([title, message]); });
  assert.deepStrictEqual(alerts, []);
});

// Source-text wiring check, not a render test: it reads the Settings About block and checks the row and its
// divider sit behind the iOS gate, and that the row press reaches the review link.
test('the Settings About block gates Rate Tempo on iOS and wires it to the review link (source-text wiring check)', () => {
  const fs = require('fs');
  const path = require('path');
  const settings: string = fs.readFileSync(path.join(__dirname, '../src/screens/SettingsScreen.tsx'), 'utf8');
  const start = settings.indexOf('<SettingsLabel>About</SettingsLabel>');
  const end = settings.indexOf('</Card>', start);
  assert.ok(start > -1 && end > start, 'the About block must sit before its closing </Card>');
  const about = settings.slice(start, end);
  assert.ok(about.includes('{shouldShowRateTempoRow(Platform.OS) && ('), 'the Rate Tempo row is gated on iOS');
  assert.ok(about.includes('{shouldShowRateTempoRow(Platform.OS) && <View className="my-1 h-px bg-rule" />}'), 'the divider is gated on iOS');
  assert.ok(about.includes('handleRateTempoPress(openAppStoreReviewPage'), 'the row press calls handleRateTempoPress with the review link');
  assert.ok(!settings.includes('__DEV__'), 'SettingsScreen must not gate on __DEV__: the About rows must show in every build');
});
