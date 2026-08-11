import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'supabase', 'useCloudSync.ts'), 'utf8');

test('debounced pushes stay blocked until account ownership was verified by a successful pull', () => {
  assert.match(source, /ownershipVerifiedRef\.current/);
  assert.match(source, /if \(!ownershipVerifiedRef\.current\) return;/);
  assert.match(source, /if \(!result\.verified\) return;/);
});
