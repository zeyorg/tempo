import { createShutdownCloseController, SHUTDOWN_CLOSE_DELAY_MS } from '../src/shared/lib/shutdownClose';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

/** Minimal manual clock so close/cancel/unmount interleavings are deterministic. */
function makeHarness() {
  const pending = new Map<number, () => void>();
  let nextHandle = 1;
  const completions: { firstTask: string; openLoops: string }[] = [];
  const closedStates: boolean[] = [];
  let cancelled = 0;

  const controller = createShutdownCloseController({
    schedule: (fn, delayMs) => {
      assert.strictEqual(delayMs, SHUTDOWN_CLOSE_DELAY_MS);
      const handle = nextHandle++;
      pending.set(handle, fn);
      return handle;
    },
    cancel: handle => {
      pending.delete(handle as number);
    },
    onClosedChange: closed => closedStates.push(closed),
    onComplete: (firstTask, openLoops) => completions.push({ firstTask, openLoops }),
  });

  return {
    controller,
    completions,
    closedStates,
    cancelCount: () => cancelled,
    onCancel: () => { cancelled += 1; },
    pendingCount: () => pending.size,
    flush: () => {
      const fns = [...pending.values()];
      pending.clear();
      fns.forEach(fn => fn());
    },
  };
}

test('a normal close saves the shutdown entry exactly once', () => {
  const h = makeHarness();
  h.controller.close('Draft the outline', 'Reply to Sam');
  assert.deepStrictEqual(h.closedStates, [true]);
  assert.strictEqual(h.completions.length, 0, 'completion is deferred, not immediate');

  h.flush();
  assert.deepStrictEqual(h.completions, [{ firstTask: 'Draft the outline', openLoops: 'Reply to Sam' }]);
});

test('rapid repeated taps do not duplicate notes or navigation calls', () => {
  const h = makeHarness();
  h.controller.close('a', 'b');
  h.controller.close('a', 'b');
  h.controller.close('a', 'b');

  assert.strictEqual(h.pendingCount(), 1, 'only one timer is ever scheduled');
  assert.deepStrictEqual(h.closedStates, [true]);
  h.flush();
  assert.strictEqual(h.completions.length, 1);
});

test('unmounting during the delay clears the pending save and navigation', () => {
  const h = makeHarness();
  h.controller.close('a', 'b');
  h.controller.dispose();

  assert.strictEqual(h.pendingCount(), 0, 'pending timeout is cleared on dispose');
  h.flush();
  assert.strictEqual(h.completions.length, 0, 'no delayed completion after unmount');
});

test('once closing begins Back cannot create a contradictory cancel flow', () => {
  const h = makeHarness();
  h.controller.close('a', 'b');

  const allowed = h.controller.requestCancel(h.onCancel);
  assert.strictEqual(allowed, false);
  assert.strictEqual(h.cancelCount(), 0);

  h.flush();
  assert.strictEqual(h.completions.length, 1, 'the committed close still completes');
});

test('cancelling before close never writes shutdown data', () => {
  const h = makeHarness();
  const allowed = h.controller.requestCancel(h.onCancel);

  assert.strictEqual(allowed, true);
  assert.strictEqual(h.cancelCount(), 1);
  assert.strictEqual(h.completions.length, 0);
  assert.strictEqual(h.pendingCount(), 0);
  assert.strictEqual(h.controller.isClosed(), false);
});
