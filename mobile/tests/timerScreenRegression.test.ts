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
