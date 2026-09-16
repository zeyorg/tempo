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

// F-007: the exported date must match the LOCAL calendar day the in-app Log
// screen groups the same session under (todayKeyFromTime), not the UTC day --
// those disagree right around local midnight in a positive UTC offset. Force
// TZ=Asia/Manila (matching the ledger's own repro) so this fails regardless
// of the host machine's own default timezone.
test('CSV export uses the local calendar day, not the UTC day, near local midnight', () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = 'Asia/Manila';

  try {
    // Local wall-clock 2026-09-03 00:30 in Asia/Manila (UTC+8) is
    // 2026-09-02 16:30Z -- a UTC-based date would wrongly read 2026-09-02.
    const startTime = new Date(2026, 8, 3, 0, 30).getTime();
    const csv = serializeToCSV([session('Work')].map(s => ({ ...s, startTime })));
    const [, row] = csv.trim().split('\n');
    assert.ok(row.startsWith('2026-09-03,'), `expected local day 2026-09-03, got row: ${row}`);
  } finally {
    if (previousTimezone === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = previousTimezone;
    }
  }
});
