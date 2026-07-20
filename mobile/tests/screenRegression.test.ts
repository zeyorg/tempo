import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const logSource = fs.readFileSync(path.join(__dirname, '../src/screens/LogScreen.tsx'), 'utf8');
const recoverySource = fs.readFileSync(path.join(__dirname, '../src/screens/RecoveryScreen.tsx'), 'utf8');

test('log follows updated day navigation props after its first mount', () => {
  assert.match(logSource, /useEffect\(\(\) => \{\s*setDayView\(initialDayView\);\s*\}, \[initialDayView\]\);/);
});

test('rep editing uses explicit state so unnamed reps remain editable', () => {
  assert.match(logSource, /const \[isEditing, setIsEditing\] = useState\(false\);/);
  assert.match(logSource, /\{isEditing && \(/);
  assert.doesNotMatch(logSource, /\{editGoal !== '' && \(/);
});

test('recovery custom duration prompts natively before using the web fallback', () => {
  const nativePrompt = recoverySource.indexOf('if (Alert.prompt)');
  const webPrompt = recoverySource.indexOf("if (typeof window !== 'undefined'");
  assert.ok(nativePrompt >= 0);
  assert.ok(webPrompt > nativePrompt);
});
