import { shouldRequestAppStoreRating } from '../src/shared/lib/rating';
import { UserPreferences } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('rating prompt is allowed when never prompted before', () => {
  assert.strictEqual(shouldRequestAppStoreRating(undefined), true);
  assert.strictEqual(shouldRequestAppStoreRating({}), true);
});

test('rating prompt is blocked within the cooldown window', () => {
  const prefs: UserPreferences = { ratingPrompted: true, ratingPromptedAt: Date.now() - 10 * 24 * 60 * 60 * 1000 };
  assert.strictEqual(shouldRequestAppStoreRating(prefs), false);
});

test('rating prompt is allowed again once the cooldown has elapsed', () => {
  const prefs: UserPreferences = { ratingPrompted: true, ratingPromptedAt: Date.now() - 121 * 24 * 60 * 60 * 1000 };
  assert.strictEqual(shouldRequestAppStoreRating(prefs), true);
});
