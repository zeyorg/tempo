import fs from 'fs';
import path from 'path';

// TEM-328 wiring: the durable identity and the launch/boundary sweeps must be
// attached to the real screen and coordinator, and a sweep must never include
// the request a current or in-flight rep still owns.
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
  assert.ok(body.includes('recordPending: recordPendingIdleNudgeCancel'));
  assert.ok(body.includes('cancel: cancelIdleWrapUpNudge'));
  assert.ok(!body.includes('scheduleWithId'), 'the identifier travels through the schedule callback');
});

test('launch recovery sweeps after the persisted rep is known and keeps its nudge', () => {
  const body = section(appRootSource, 'Promise.all([readActiveRepStatus(), authOwnerPromise])', 'const handleTimerProgressChange');
  assertInOrder(body, 'activeRepOwnerRef.current = persisted.ownerId;', 'sweepPendingIdleNudgeCancels(Date.now(), cancelIdleWrapUpNudge, persisted.idleNudgeId ? [persisted.idleNudgeId] : [])');
  assertInOrder(body, 'sweepPendingIdleNudgeCancels(Date.now(), cancelIdleWrapUpNudge, persisted.idleNudgeId ? [persisted.idleNudgeId] : [])', 'const persistedId = persisted.sessionConfig.id;');
  assert.match(body, /await sweepPendingIdleNudgeCancels\(Date\.now\(\), cancelIdleWrapUpNudge\)\s*[\r\n]+\s*\.catch\(/, 'a launch with no rep sweeps every record');
});

test('account boundary sweep excludes the live and in-flight requests', () => {
  const body = section(appRootSource, 'if (clearSnapshot && persisted?.idleNudgeId)', 'activeRepOwnerRef.current = undefined;');
  assert.ok(body.includes('cancelIdleWrapUpNudge(persisted.idleNudgeId)'));
  assert.ok(body.includes('const ownedIds = [persisted?.idleNudgeId, timerResumeState?.idleNudgeId, staleRecovery?.idleNudgeId]'));
  assert.ok(body.includes('sweepPendingIdleNudgeCancels(Date.now(), cancelIdleWrapUpNudge, ownedIds)'));
});

test('stale recovery records an unconfirmed pre-ledger nudge for the next launch', () => {
  const body = section(appRootSource, 'const cleanUpActivity = () => {', 'const review = async () => {');
  assertInOrder(body, 'cancelIdleWrapUpNudge(id)', 'recordPendingIdleNudgeCancel(id, Date.now())');
});
