import { canSaveAsClean } from '../src/shared/lib/trainingMetrics';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

// TEM-318: Clean needs no urge and no named escape route. The rule is live, so
// removing the last blocker makes Clean available again.
test('an urge blocks saving a rep as Clean', () => {
  assert.strictEqual(canSaveAsClean(1, 0), false);
  assert.strictEqual(canSaveAsClean(3, 0), false);
});

test('a named escape route blocks saving a rep as Clean, with or without an urge', () => {
  assert.strictEqual(canSaveAsClean(0, 1), false);
  assert.strictEqual(canSaveAsClean(1, 2), false);
});

test('a rep with no urge and no escape route can still be saved as Clean', () => {
  assert.strictEqual(canSaveAsClean(0, 0), true);
});

test('removing the last urge or escape route re-allows Clean', () => {
  assert.strictEqual(canSaveAsClean(1, 0), false);
  assert.strictEqual(canSaveAsClean(0, 0), true);
  assert.strictEqual(canSaveAsClean(0, 1), false);
  assert.strictEqual(canSaveAsClean(0, 0), true);
});
