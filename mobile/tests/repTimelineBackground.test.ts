import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const timelineSource = fs.readFileSync(
  path.join(__dirname, '../src/shared/components/RepTimeline.tsx'),
  'utf8',
);

test('RepTimeline shows legacy background pauses as background history, not urges or escapes', () => {
  const detailStart = timelineSource.indexOf('function detailSentence');
  const rowStart = timelineSource.indexOf('function TimelineRow(');
  const historyStart = timelineSource.indexOf('export function RepTimeline');
  assert.ok(detailStart >= 0 && rowStart > detailStart && historyStart > rowStart);

  const detail = timelineSource.slice(detailStart, rowStart);
  const row = timelineSource.slice(rowStart, historyStart);
  const history = timelineSource.slice(historyStart);

  assert.match(detail, /if \(pause\.type === 'background'\)[\s\S]*?App was in the background at/);
  assert.match(row, /const isBackground = pause\.type === 'background'/);
  assert.match(row, /isBackground \? 'App backgrounded' : pause\.category \|\| 'Urge'/);
  assert.match(row, /!isValid && !isBackground/);
  assert.match(row, /isValid \|\| isBackground \? COLORS\.inkSoft/);
  assert.match(history, /pause\.type === 'valid' \|\| pause\.type === 'background' \? COLORS\.inkSoft/);
});
