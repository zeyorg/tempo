import { serializeToCSV } from '../src/shared/lib/exportHistory';
import { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function session(category: string, goal = 'ship'): SessionData {
  return {
    id: 's1',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: Date.UTC(2026, 0, 1),
    endTime: Date.UTC(2026, 0, 1, 0, 30),
    durationSeconds: 1800,
    goal,
    category,
    outcome: 'completed',
  };
}

test('CSV export neutralizes spreadsheet formulas', () => {
  const csv = serializeToCSV([session('=IMPORTXML("https://evil.test","//x")')]);
  assert.ok(csv.includes(',"\'=IMPORTXML(""https://evil.test"",""//x"")"'));
});

test('CSV export carries the rep goal so a row says what it was for', () => {
  const csv = serializeToCSV([session('Work', 'Write the launch post')]);
  const [header, row] = csv.trim().split('\n');
  assert.strictEqual(header, 'date,goal,duration_minutes,urges,returns,outcome,category');
  assert.strictEqual(row, '2026-01-01,Write the launch post,30,0,0,completed,Work');
});

test('CSV export escapes a goal containing commas and quotes', () => {
  const csv = serializeToCSV([session('Work', 'Draft "v2", then ship')]);
  assert.ok(csv.includes('"Draft ""v2"", then ship"'), csv);
});

test('CSV export neutralizes a formula typed into the goal field', () => {
  // `goal` is free text the user types, so it is an injection vector too.
  const csv = serializeToCSV([session('Work', '=HYPERLINK("https://evil.test")')]);
  assert.ok(csv.includes('"\'=HYPERLINK(""https://evil.test"")"'), csv);
});

test('CSV export emits the goal column even with no sessions', () => {
  assert.strictEqual(serializeToCSV([]), 'date,goal,duration_minutes,urges,returns,outcome,category\n');
});
