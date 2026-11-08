import fs from 'fs';
import path from 'path';

// TEM-328 wiring: the durable identity and the launch/boundary sweep must be
// attached to the real screen and coordinator, not only exist as helpers.
declare const test: (name: string, fn: () => void) => void;

const timerSource = fs.readFileSync(path.join(__dirname, '../src/screens/TimerScreen.tsx'), 'utf8');
const appRootSource = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');

function section(source: string, start: string, end: string): string {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a + start.length);
  assert.ok(a >= 0, `missing section start ${start}`);
  assert.ok(b > a, `missing section end ${end}`);
  return source.slice(a, b);
}

function assertInOrder(text: string, first: string, second: string): void {
  const a = text.indexOf(first);
  const b = text.indexOf(second);
  assert.ok(a >= 0, `missing ${first}`);
  assert.ok(b > a, `${second} must follow ${first}`);
}

test('TimerScreen reserves and records the nudge identity before scheduling', () => {
  const body = section(timerSource, 'createIdleWrapUpNudgeCoordinator({', 'onIdChange:');
  assert.ok(body.includes('createId: createIdleWrapUpNudgeId'));
  assert.ok(body.includes('scheduleWithId: scheduleIdleWrapUpNudgeWithId'));
  assert.ok(body.includes('scheduleAtWithId: scheduleIdleWrapUpNudgeAtWithId'));
  assert.ok(body.includes('recordPending: recordPendingIdleNudgeCancel'));
  assert.ok(body.includes('cancel: cancelIdleWrapUpNudge'));
});

test('AppRoot sweeps abandoned idle nudges before resuming a rep', () => {
  const body = section(appRootSource, 'const resumeAttemptGeneration', '.then(async ([repStatus, authenticatedOwner]) => {');
  assertInOrder(body, 'sweepPendingIdleNudgeCancels(Date.now(), cancelIdleWrapUpNudge)', 'readActiveRepStatus()');
});

test('AppRoot retries the idle sweep when an account boundary clears the rep record', () => {
  const body = section(appRootSource, 'if (clearSnapshot && persisted?.idleNudgeId)', 'activeRepOwnerRef.current = undefined;');
  assert.ok(body.includes('cancelIdleWrapUpNudge(persisted.idleNudgeId)'));
  assertInOrder(body, 'if (clearSnapshot) {', 'sweepPendingIdleNudgeCancels(Date.now(), cancelIdleWrapUpNudge)');
});
