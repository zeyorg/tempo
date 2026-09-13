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
  assert.match(dashboardSource, /useMemo\([\s\S]*?\[userState\.sessions, userState\.preferences\?\.trainingFrequency, userState\.preferences\?\.trainingFrequencyHistory, dayKey\]\)/);
});

test('analytics memoizes heavyweight session scans', () => {
  assert.match(analyticsSource, /const sessionAnalytics = useMemo\(/);
  assert.match(analyticsSource, /getWeeklyConsistency\(sessions, \{[\s\S]*?targetDays: userState\.preferences\?\.trainingFrequency/);
  assert.match(analyticsSource, /\[premium, userState\.sessions, userState\.preferences\?\.trainingFrequency, userState\.preferences\?\.trainingFrequencyHistory, dayKey\]/);
});

test('urge insight peak follows live data until the user selects an hour', () => {
  assert.match(analyticsSource, /const selectedHourByUser = useRef\(false\)/);
  assert.match(analyticsSource, /if \(!selectedHourByUser\.current\) setSelectedHour\(insights\.peakHour\)/);
  assert.match(analyticsSource, /selectedHourByUser\.current = true/);
});
