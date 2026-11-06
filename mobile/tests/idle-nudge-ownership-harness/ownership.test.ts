import assert from 'assert';
import { createIdleWrapUpNudgeCoordinator } from '../../src/shared/lib/notifications';

// Isolated ownership regression for the idle wrap-up nudge. Not part of `npm test`.
// Cases named "safety:" are RED on purpose: they show nudges that outlive their rep.
// Native scheduling and cancellation are synthetic. The durable record models the
// single active-rep slot, and each writer copies AppRoot.tsx. Nothing mounts AppRoot
// or TimerScreen.

declare const test: (name: string, fn: () => void | Promise<void>) => void;

type ActiveRepRecord = { screen: 'timer' | 'rate'; idleNudgeId: string | null };
type Durable = { record: ActiveRepRecord | null };
type Native = ReturnType<typeof createNative>;

const DUE_IN_MS = 60_000;
const settle = () => new Promise<void>(resolve => setImmediate(resolve));

function createNative() {
  const clock = 1_000_000;
  let sequence = 0;
  let holdResolutions = false;
  let failCancels = false;
  const held: Array<() => void> = [];
  const pending = new Set<string>();
  const cancelAttempts: string[] = [];
  return {
    pending,
    cancelAttempts,
    now: () => clock,
    // The OS accepts the request at once. Only the JS promise resolves late.
    holdScheduleResolutions: (on: boolean) => { holdResolutions = on; },
    releaseHeldScheduleResolutions: () => { for (const release of held.splice(0)) release(); },
    failCancellations: (on: boolean) => { failCancels = on; },
    schedule: (_delaySeconds: number): Promise<string | null> => {
      const id = `nudge-${++sequence}`;
      pending.add(id);
      if (!holdResolutions) return Promise.resolve(id);
      return new Promise<string | null>(resolve => { held.push(() => resolve(id)); });
    },
    cancel: (id: string | null): Promise<boolean> => {
      if (id === null) return Promise.resolve(true);
      cancelAttempts.push(id);
      if (failCancels) return Promise.resolve(false);
      pending.delete(id);
      return Promise.resolve(true);
    },
  };
}

// notifications.ts:349, 373-374 publish only while mounted. The publish target is the
// AppRoot writer, which replaces the whole record (AppRoot.tsx:1244-1283).
function mountTimer(native: Native, durable: Durable, seededId: string | null) {
  return createIdleWrapUpNudgeCoordinator({
    initialId: seededId,
    schedule: native.schedule,
    cancel: native.cancel,
    now: native.now,
    onIdChange: id => { durable.record = { screen: 'timer', idleNudgeId: id }; },
  });
}

// AppRoot.tsx:3478-3496 (and 3508-3526 for leave): the rep is rated, and the record keeps no nudge ID.
const finishWriter = (durable: Durable) => { durable.record = { screen: 'rate', idleNudgeId: null }; };
// AppRoot.tsx:3533: discard clears the whole record.
const discardWriter = (durable: Durable) => { durable.record = null; };

// AppRoot resume (AppRoot.tsx:1113-1224) seeds TimerScreen from the durable record.
async function relaunchRunningRep(native: Native, durable: Durable) {
  const record = durable.record;
  if (!record || record.screen !== 'timer') return;
  const relaunched = mountTimer(native, durable, record.idleNudgeId);
  await relaunched.setMounted(true);
  await relaunched.setDesiredDueAt(native.now() + DUE_IN_MS);
  await settle();
}

test('control: a nudge resolved after finish is cancelled and nothing stays pending', async () => {
  const native = createNative();
  const durable: Durable = { record: { screen: 'timer', idleNudgeId: null } };
  const timer = mountTimer(native, durable, null);
  native.holdScheduleResolutions(true);
  await timer.setMounted(true);
  const due = timer.setDesiredDueAt(native.now() + DUE_IN_MS);
  await settle();
  finishWriter(durable);
  const unmount = timer.setMounted(false);
  native.releaseHeldScheduleResolutions();
  await Promise.all([due, unmount]);
  await settle();
  assert.deepStrictEqual(native.cancelAttempts, ['nudge-1']);
  assert.strictEqual(native.pending.size, 0);
});

test('safety: a nudge resolved after finish does not stay pending when both cancellations fail', async () => {
  const native = createNative();
  const durable: Durable = { record: { screen: 'timer', idleNudgeId: null } };
  const timer = mountTimer(native, durable, null);
  native.holdScheduleResolutions(true);
  native.failCancellations(true);
  await timer.setMounted(true);
  const due = timer.setDesiredDueAt(native.now() + DUE_IN_MS);
  await settle();
  finishWriter(durable);
  const unmount = timer.setMounted(false);
  native.releaseHeldScheduleResolutions();
  await Promise.all([due, unmount]);
  await settle();
  // Preconditions: one retry, then give up. The rated record never learned nudge-1.
  assert.deepStrictEqual(native.cancelAttempts, ['nudge-1', 'nudge-1']);
  assert.strictEqual(durable.record?.idleNudgeId ?? null, null);
  assert.strictEqual(native.pending.has('nudge-1'), false, 'a nudge scheduled after finish must not stay pending for a finished rep');
});

test('safety: a nudge resolved after unmount is cancelled after relaunch when its cancellations failed', async () => {
  const native = createNative();
  const durable: Durable = { record: { screen: 'timer', idleNudgeId: null } };
  const first = mountTimer(native, durable, null);
  native.holdScheduleResolutions(true);
  native.failCancellations(true);
  await first.setMounted(true);
  const due = first.setDesiredDueAt(native.now() + DUE_IN_MS);
  await settle();
  // TimerView unmounts while the rep stays active. No rep-ending writer runs.
  const unmount = first.setMounted(false);
  native.releaseHeldScheduleResolutions();
  await Promise.all([due, unmount]);
  await settle();
  assert.deepStrictEqual(native.cancelAttempts, ['nudge-1', 'nudge-1']);
  assert.strictEqual(durable.record?.idleNudgeId ?? null, null, 'precondition: nudge-1 was never published');
  assert.strictEqual(native.pending.has('nudge-1'), true, 'precondition: the stray nudge is pending before relaunch');
  // Force-quit, then relaunch into the same running rep with working cancellation.
  native.holdScheduleResolutions(false);
  native.failCancellations(false);
  await relaunchRunningRep(native, durable);
  assert.strictEqual(native.pending.has('nudge-1'), false, 'the relaunched app must cancel the stray nudge');
});

test('safety: a discarded rep does not leave its persisted nudge pending when cancellation fails', async () => {
  const native = createNative();
  const durable: Durable = { record: { screen: 'timer', idleNudgeId: null } };
  const timer = mountTimer(native, durable, null);
  await timer.setMounted(true);
  await timer.setDesiredDueAt(native.now() + DUE_IN_MS);
  await settle();
  assert.deepStrictEqual(durable.record, { screen: 'timer', idleNudgeId: 'nudge-1' }, 'precondition: nudge-1 is durable');
  native.failCancellations(true);
  discardWriter(durable);
  await timer.setMounted(false);
  await settle();
  assert.deepStrictEqual(native.cancelAttempts, ['nudge-1', 'nudge-1']);
  assert.strictEqual(durable.record, null, 'precondition: the discarded record is gone');
  assert.strictEqual(native.pending.has('nudge-1'), false, 'a discarded rep must not leave its persisted nudge pending');
});

test('safety: a finished rep does not leave its persisted nudge pending when cancellation fails', async () => {
  const native = createNative();
  const durable: Durable = { record: { screen: 'timer', idleNudgeId: null } };
  const timer = mountTimer(native, durable, null);
  await timer.setMounted(true);
  await timer.setDesiredDueAt(native.now() + DUE_IN_MS);
  await settle();
  assert.deepStrictEqual(durable.record, { screen: 'timer', idleNudgeId: 'nudge-1' }, 'precondition: nudge-1 is durable');
  native.failCancellations(true);
  finishWriter(durable);
  await timer.setMounted(false);
  await settle();
  assert.deepStrictEqual(native.cancelAttempts, ['nudge-1', 'nudge-1']);
  assert.strictEqual(durable.record?.idleNudgeId ?? null, null, 'precondition: the rated record dropped nudge-1');
  assert.strictEqual(native.pending.has('nudge-1'), false, 'a finished rep must not leave its persisted nudge pending');
});

test('control: a persisted nudge survives navigate-away and is cancelled on relaunch', async () => {
  const native = createNative();
  const durable: Durable = { record: { screen: 'timer', idleNudgeId: null } };
  const timer = mountTimer(native, durable, null);
  await timer.setMounted(true);
  await timer.setDesiredDueAt(native.now() + DUE_IN_MS);
  await settle();
  native.failCancellations(true);
  await timer.setMounted(false);
  await settle();
  assert.deepStrictEqual(durable.record, { screen: 'timer', idleNudgeId: 'nudge-1' }, 'the record keeps nudge-1 while the rep is active');
  native.failCancellations(false);
  await relaunchRunningRep(native, durable);
  assert.strictEqual(native.pending.has('nudge-1'), false);
});

test('control: an unmounted rep cannot overwrite the nudge ID of a newer rep', async () => {
  const native = createNative();
  const durable: Durable = { record: { screen: 'timer', idleNudgeId: null } };
  const old = mountTimer(native, durable, null);
  native.holdScheduleResolutions(true);
  await old.setMounted(true);
  const oldDue = old.setDesiredDueAt(native.now() + DUE_IN_MS);
  await settle();
  // The old rep ends while its schedule is still in flight.
  discardWriter(durable);
  const oldUnmount = old.setMounted(false);
  // A new rep starts and publishes its own nudge.
  native.holdScheduleResolutions(false);
  const fresh = mountTimer(native, durable, null);
  await fresh.setMounted(true);
  await fresh.setDesiredDueAt(native.now() + DUE_IN_MS);
  assert.deepStrictEqual(durable.record, { screen: 'timer', idleNudgeId: 'nudge-2' }, 'precondition: the new rep published nudge-2');
  native.releaseHeldScheduleResolutions();
  await Promise.all([oldDue, oldUnmount]);
  await settle();
  assert.strictEqual(durable.record?.idleNudgeId, 'nudge-2', 'the stale coordinator must not overwrite the new rep');
});
