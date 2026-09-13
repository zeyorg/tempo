import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const logSource = fs.readFileSync(path.join(__dirname, '../src/screens/LogScreen.tsx'), 'utf8');
const recoverySource = fs.readFileSync(path.join(__dirname, '../src/screens/RecoveryScreen.tsx'), 'utf8');
const analyticsSource = fs.readFileSync(path.join(__dirname, '../src/screens/AnalyticsScreen.tsx'), 'utf8');

test('log follows updated day navigation props after its first mount', () => {
  // The Log now takes an exact date key rather than an array offset, and
  // resolves it against the rolling window so older dates still land right.
  assert.match(logSource, /resolveDayKeySelection\(initialDayKey, LOG_DAY_WINDOW, now\)/);
  assert.match(logSource, /\}, \[initialDayKey\]\);/);
});

test('log derives its day window from the shared day key, not a mount-only clock', () => {
  assert.match(logSource, /const now = useMemo\(\s*\(\) => \(dayKey \? timeFromDayKey\(dayKey\) : Date\.now\(\)\),\s*\[dayKey\],\s*\);/);
  assert.doesNotMatch(logSource, /const \[now\] = useState\(\(\) => Date\.now\(\)\)/);
});

test('rep editing uses explicit state so unnamed reps remain editable', () => {
  assert.match(logSource, /const \[isEditing, setIsEditing\] = useState\(false\);/);
  assert.match(logSource, /\{isEditing && \(/);
  assert.doesNotMatch(logSource, /\{editGoal !== '' && \(/);
});

test('log closes a detached session detail after authoritative removal', () => {
  const refresh = logSource.slice(
    logSource.indexOf('if (!selected) return;'),
    logSource.indexOf('if (selected) {'),
  );
  assert.match(refresh, /if \(fresh\) setSelected\(fresh\);/);
  assert.match(refresh, /else setSelected\(null\);/);
});

// Replaces the old "prompts natively before using the web fallback" check.
// Alert.prompt is iOS-only and window.prompt is web-only, so that pairing left
// Android with no input surface at all; the custom reset length now goes
// through the in-app TextInputSheet on every platform.
test('recovery custom duration uses the in-app input sheet, not a platform prompt', () => {
  assert.ok(recoverySource.includes('TextInputSheet'));
  assert.ok(recoverySource.includes('CUSTOM_RESET_DURATION_INPUT'));
  assert.ok(!recoverySource.includes('Alert.prompt'));
  assert.ok(!recoverySource.includes('window.prompt'));
});

// F-107: RecoveryScreen's tank preview must use a real Unicode arrow, matching
// PlanSessionScreen's near-identical "current% -> after%" widget, not a
// literal broken-looking "->" string.
test('recovery tank preview uses a real arrow glyph, matching PlanSessionScreen', () => {
  assert.match(recoverySource, /\{tankPreview\.currentPct\}% → \{tankPreview\.afterPct\}% remaining/);
  assert.ok(!recoverySource.includes("{'->'}"));
});

// F-022: the cap-messaging computation (positiveLoad/existingRecovery) must use
// the same countable-session filter calculateDailyLoad already applies to the
// before/after tank totals shown right next to it, or the two halves of the
// same preview can disagree about which sessions count.
test('recovery cap-messaging preview filters today\'s sessions through isCountableLoadSession', () => {
  const tankPreview = recoverySource.slice(
    recoverySource.indexOf('const tankPreview = useMemo'),
    recoverySource.indexOf('const handleCustomDuration'),
  );
  assert.match(tankPreview, /todayLoadSessions = userState\.sessions\.filter\(session => session\.startTime >= getStartOfToday\(\) && isCountableLoadSession\(session\)\)/);
});

test('the signed-in profile explains cloud sync success, progress, and failure without relying on color', () => {
  assert.ok(analyticsSource.includes('syncStatus?: CloudSyncStatus'));
  assert.ok(analyticsSource.includes('Cloud sync on'));
  assert.ok(analyticsSource.includes('Syncing your reps'));
  assert.ok(analyticsSource.includes('Sync needs attention'));
  assert.ok(analyticsSource.includes('Your reps are safe on this device. Check your connection.'));
  assert.ok(analyticsSource.includes('accessibilityLiveRegion="polite"'));
});
