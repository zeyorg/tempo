import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const timerSource = fs.readFileSync(
  path.join(__dirname, '../src/screens/TimerScreen.tsx'),
  'utf8',
);

const functionBody = (name: string, nextName: string) => {
  const start = timerSource.indexOf(`const ${name} =`);
  const end = timerSource.indexOf(`const ${nextName} =`, start);
  assert.notStrictEqual(start, -1, `${name} was not found`);
  assert.notStrictEqual(end, -1, `${nextName} was not found after ${name}`);
  return timerSource.slice(start, end);
};

test('extending a reached target preserves the one-shot completion latch', () => {
  const addMinute = functionBody('addMinute', 'subtractMinute');
  assert.doesNotMatch(addMinute, /setTargetReached\(false\)/);
});

test('past-urge return pulse respects reduced motion', () => {
  const logPastUrge = functionBody('logPastUrge', 'triggerLeave');
  const guard = logPastUrge.indexOf('if (reduceMotion)');
  const pulse = logPastUrge.indexOf('pulse.value = withSequence');
  assert.ok(guard >= 0 && guard < pulse, 'reduced-motion guard must precede the pulse sequence');
});

test('urge countdown keeps one interval per urge state and clamps at zero', () => {
  assert.match(timerSource, /setInterval\(\(\) => setUrgeLeft\(v => Math\.max\(0, v - 1\)\), 1000\)/);
  assert.match(timerSource, /return \(\) => clearInterval\(id\);\s*\}, \[state\]\);/);
});

test('F-067: cold-resuming into an already-exhausted urge surf does not replay the surf-complete haptic', () => {
  // The guard must be seeded from urgeLeft's OWN cold-resume value, not a
  // fresh literal -- otherwise it can't distinguish "urgeLeft is already 0
  // because we just resumed past it" from "urgeLeft just ticked to 0 live".
  assert.match(timerSource, /const \[surfCompleteFired, setSurfCompleteFired\] = useState\(\(\) => urgeLeft === 0\);/);
  // The haptic effect must both check AND latch the guard, or a second
  // render with the same (state, urgeLeft) would replay it.
  const surfCompleteEffect = timerSource.slice(
    timerSource.indexOf("if (state === 'urge' && urgeLeft === 0"),
    timerSource.indexOf('}, [state, urgeLeft, surfCompleteFired]);') + 1,
  );
  assert.match(surfCompleteEffect, /!surfCompleteFired/);
  assert.match(surfCompleteEffect, /setSurfCompleteFired\(true\)/);
  // A genuine NEW urge surf must reset the latch, or the completion haptic
  // would never fire again after the first real one this rep.
  const triggerUrgeSurf = functionBody('triggerUrgeSurf', 'triggerLeave');
  assert.match(triggerUrgeSurf, /setSurfCompleteFired\(false\)/);
});

test('live timer urge-surf completion emits a content-free event on the one-shot path', () => {
  const start = timerSource.indexOf("if (state === 'urge' && urgeLeft === 0");
  const end = timerSource.indexOf('}, [state, urgeLeft, surfCompleteFired]);', start) + 1;
  const completionEffect = timerSource.slice(start, end);
  assert.ok(completionEffect.includes("track('urge_surf_completed')"));
  assert.ok(!/track\('urge_surf_completed',/.test(completionEffect));
  assert.ok(completionEffect.indexOf('!surfCompleteFired') < completionEffect.indexOf("track('urge_surf_completed')"));
});

test('urge start, logging and return telemetry is tied to the real timer transitions', () => {
  const triggerUrgeSurf = functionBody('triggerUrgeSurf', 'resyncOnForeground');
  const returnFocus = functionBody('returnFocus', 'startPause');
  const logPastUrge = functionBody('logPastUrge', 'triggerLeave');
  assert.ok(triggerUrgeSurf.includes("track('urge_surf_started')"));
  assert.ok(triggerUrgeSurf.includes("track('urge_logged', { context: 'during_rep' })"));
  assert.ok(returnFocus.includes("track('rep_returned')"));
  const correctionGuard = logPastUrge.indexOf("if (!correction || stateRef.current !== 'running') return;");
  const returnedEvent = logPastUrge.indexOf("track('rep_returned')");
  assert.ok(correctionGuard >= 0 && returnedEvent > correctionGuard, 'past return is recorded only after a valid correction');
  assert.ok(logPastUrge.includes("track('urge_logged', { context: 'during_rep' })"));
});
