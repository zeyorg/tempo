// Archive notice wiring: AppRoot cannot be rendered by this repo's test runner, so the
// connection is checked against source (same approach as legacyBackupWiring.test.ts).
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const read = (relative: string) => fs.readFileSync(path.join(__dirname, relative), 'utf8').replace(/\r\n/g, '\n');

test('AppRoot subscribes to the verified active-rep archive and shows a notice that does not claim recovery', () => {
  const appRoot = read('../src/app/AppRoot.tsx');
  assert.match(appRoot, /subscribeActiveRepArchived\(\(\) => \{/);
  const block = appRoot.slice(appRoot.indexOf('subscribeActiveRepArchived(() => {'));
  assert.match(block, /Alert\.alert\(\s*'Unfinished rep could not be read'/);
  assert.match(block, /could not restore it automatically/);
  assert.doesNotMatch(block.slice(0, 400), /recovered|restored your rep|saved your rep/i);
});
