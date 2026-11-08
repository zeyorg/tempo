import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const dashboardSource = fs.readFileSync(path.join(__dirname, '../src/screens/DashboardScreen.tsx'), 'utf8');
const analyticsSource = fs.readFileSync(path.join(__dirname, '../src/screens/AnalyticsScreen.tsx'), 'utf8');

test('dashboard refreshes scheduled-rep timing and clears its timer on unmount', () => {
  assert.match(dashboardSource, /setInterval\(\(\) => setNow\(new Date\(\)\), 30_000\)/);
  assert.match(dashboardSource, /return \(\) => clearInterval\(interval\)/);
  // The dev-tap timer this used to also assert on went away with the Dev Tools
  // screen; the scheduled-rep interval above is now the only timer here.
  assert.doesNotMatch(dashboardSource, /devTapTimer/);
  assert.match(dashboardSource, /<ScheduledRepPreview[\s\S]*?now=\{now\}/);
});

test('dashboard uses the shared local day key and memoizes session-derived analytics', () => {
  assert.match(dashboardSource, /import \{[^}]*todayKey[^}]*todayKeyFromTime[^}]*\} from '\.\.\/shared\/lib\/dateTime';/);
  assert.doesNotMatch(dashboardSource, /function todayKeyLocal/);
  // The shared day key is part of the deps so Today totals rebuild at midnight
  // without a new session being saved.
  assert.match(dashboardSource, /getWeeklyConsistency\(sessions, \{[\s\S]*?targetDays: userState\.preferences\?\.trainingFrequency/);
  assert.match(dashboardSource, /useMemo\([\s\S]*?\[userState\.sessions, userState\.preferences\?\.trainingFrequency, userState\.preferences\?\.trainingFrequencyHistory, dayKey, premium\]\)/);
});

test('analytics memoizes heavyweight session scans', () => {
  assert.match(analyticsSource, /const sessionAnalytics = useMemo\(/);
  assert.match(analyticsSource, /getWeeklyConsistency\(sessions, \{[\s\S]*?targetDays: userState\.preferences\?\.trainingFrequency/);
  assert.match(analyticsSource, /\[premium, userState\.sessions, userState\.preferences\?\.trainingFrequency, userState\.preferences\?\.trainingFrequencyHistory, dayKey\]/);
});

test('the analytics commitment card uses the effective current-week target, not a pending change', () => {
  assert.match(analyticsSource, /<CommitmentCard[\s\S]*?frequency=\{consistency\.targetDays\}/);
  assert.doesNotMatch(analyticsSource, /<CommitmentCard[\s\S]*?frequency=\{trainingFrequency\}/);
});

// F-098: the "urges" quick-stat must agree with the sibling reps/returns
// numbers in the same TodaySummaryStrip. Both getTodaySummary (reps/returns)
// and this urge count must apply the same countable-rep gate, or a sub-60s
// (non-emergency, non-Recovery) aborted rep with an urge pause can show
// "0 reps · 0 returns · 1 urge" for a rep that doesn't count as a rep at all
// yet by the app's own "sub-60s reps do not count" convention.
test('dashboard urge count is gated by isCountableFocusRep, matching the reps/returns numbers next to it', () => {
  assert.match(dashboardSource, /import \{ getUrgeCount, isCountableFocusRep \} from '\.\.\/shared\/lib\/trainingMetrics';/);
  const stats = dashboardSource.slice(
    dashboardSource.indexOf('function getDashboardTodayStats'),
    dashboardSource.indexOf('function getRecoveryActionReason'),
  );
  const todayUrges = stats.slice(stats.indexOf('const todayUrges ='), stats.indexOf('const lastRep ='));
  // Emergency surfs are excluded by isCountableFocusRep, so they do not
  // enter the Home focus-urge count.
  assert.doesNotMatch(todayUrges, /session\.isEmergencyUrge/);
  assert.match(todayUrges, /if \(!isCountableFocusRep\(session\)\) return sum;/);
  assert.match(todayUrges, /return sum \+ getUrgeCount\(session\);/);
  assert.doesNotMatch(todayUrges, /pauses\?\.filter/);
});

test('urge insight peak follows live data until the user selects an hour', () => {
  assert.match(analyticsSource, /const selectedHourByUser = useRef\(false\)/);
  assert.match(analyticsSource, /if \(!selectedHourByUser\.current\) setSelectedHour\(insights\.peakHour\)/);
  assert.match(analyticsSource, /selectedHourByUser\.current = true/);
});

test('You handled total uses focus-rep urges without emergency-surf additions', () => {
  assert.match(analyticsSource, /urgesHandled=\{metrics\.urgesHandled\}/);
});
