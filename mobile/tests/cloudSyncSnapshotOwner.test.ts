// The debounced cloud push must be tagged with the owner the snapshot was
// captured under (F-057). The live account can change while the timer waits,
// so tagging the snapshot with the live id would send one account's data as another.
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const useCloudSync = fs.readFileSync(path.join(__dirname, '../src/supabase/useCloudSync.ts'), 'utf8');

test('the debounced push checks the owner captured with the snapshot, not only the live account', () => {
  assert.match(useCloudSync, /const ownerAtSchedule = ownerIdRef\.current;/);
  assert.match(useCloudSync, /if \(!userId \|\| userId !== ownerAtSchedule \|\|/);
});
