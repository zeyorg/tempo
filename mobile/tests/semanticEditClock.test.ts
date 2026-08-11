import { nextSemanticEditTime } from '../src/shared/lib/semanticEditClock';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('semantic edit time advances beyond a previously observed future client clock', () => {
  assert.strictEqual(nextSemanticEditTime(50_000, 1_000), 50_001);
});

test('semantic edit time uses the wall clock when it is already newer', () => {
  assert.strictEqual(nextSemanticEditTime(5_000, 50_000), 50_000);
});

test('semantic edit time remains monotonic when wall time moves backwards', () => {
  const first = nextSemanticEditTime(10_000, 9_000);
  const second = nextSemanticEditTime(first, 8_000);
  assert.strictEqual(second, first + 1);
});
