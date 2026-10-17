// F-058: the app wiring. AppRoot cannot be rendered by this repo's test runner, so the
// connections are checked against the source (same approach as notificationAccountLifecycleRegression).
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const read = (relative: string) => fs.readFileSync(path.join(__dirname, relative), 'utf8');

test('F-058: AppRoot offers the old-data copy, merges only on the user\'s choice, and deletes accounts through the copy-aware path', () => {
  const appRoot = read('../src/app/AppRoot.tsx');
  assert.match(appRoot, /subscribeLegacyBackupCreated\(\(\) => setLegacyBackupCheck/);
  assert.match(appRoot, /loadLegacyBackup\(\)/);
  assert.match(appRoot, /showLegacyBackupPrompt\(backup, \{/);
  assert.match(appRoot, /addLegacyItemsToAccount\(previous, backup\.legacy\)/);
  assert.match(appRoot, /completeLocalAccountDeletion\(freshState\)/);
  assert.match(appRoot, /prepareLocalAccountReset\(freshState, \{ deletesAccount: true \}\)/);
});

test('F-058: the prompt cannot be dismissed by accident and marks the delete choice as destructive', () => {
  const prompt = read('../src/shared/lib/legacyBackupPrompt.ts');
  assert.match(prompt, /cancelable: false/);
  assert.match(prompt, /style: 'destructive'/);
});

test('F-058: storage exposes the copy-aware deletion and the change listener to the app', () => {
  const storageIndex = read('../src/storage/index.ts');
  assert.match(storageIndex, /export function subscribeLegacyBackupCreated/);
  assert.match(storageIndex, /export async function completeLocalAccountDeletion/);
});
