import { shouldUseFloatingNav } from '../src/modules/floatingNavSupport';

test('uses the native floating nav only for a supported iOS native module', () => {
  assert.strictEqual(shouldUseFloatingNav('ios', true), true);
  assert.strictEqual(shouldUseFloatingNav('ios', false), false);
  assert.strictEqual(shouldUseFloatingNav('android', true), false);
  assert.strictEqual(shouldUseFloatingNav('web', true), false);
});
