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
  assert.match(appRoot, /completeLegacyBackupAdd\(/);
  assert.match(appRoot, /completeLocalAccountDeletion\(freshState\)/);
  assert.match(appRoot, /prepareLocalAccountReset\(freshState, \{ deletesAccount: true \}\)/);
});

test('F-058: Add keeps the backup, while Keep my account only deletes it', () => {
  const appRoot = read('../src/app/AppRoot.tsx').replace(/\r\n/g, '\n');
  const addChoice = appRoot.match(/onAdd:\s*\(\)\s*=>\s*\{([\s\S]*?)(?=\n\s*onKeepAccountOnly:)/)?.[1];
  const keepStart = appRoot.indexOf('onKeepAccountOnly:');
  const keepEnd = appRoot.indexOf('\n          },\n        });', keepStart);
  const keepChoice = keepStart >= 0 && keepEnd > keepStart ? appRoot.slice(keepStart, keepEnd) : undefined;
  assert.ok(addChoice, 'Add to my account must have its own callback');
  assert.ok(keepChoice, 'Keep my account only must have its own callback');
  assert.match(addChoice, /addLegacyItemsToAccount\(previous, backup\.legacy\)/);
  assert.match(addChoice, /completeLegacyBackupAdd\(/);
  assert.match(addChoice, /persistenceBarrierRef\.current\.runExact/);
  assert.match(addChoice, /keepLegacyBackup/);
  assert.match(keepChoice, /deleteLegacyBackup\(\)/);
  assert.doesNotMatch(keepChoice, /keepLegacyBackup\(\)/);
});

test('F-058: failed keep-only cleanup tells the user the copy remains on this phone', () => {
  const appRoot = read('../src/app/AppRoot.tsx');
  assert.match(appRoot, /deleteLegacyBackup\(\)\.catch\(err => \{/);
  assert.match(appRoot, /Alert\.alert\(\s*'Could not delete the old copy'/);
  assert.match(appRoot, /The old copy may still be on this phone\. Your account is unchanged\./);
});

test('F-058: the prompt confirms Keep my account only as a destructive choice', () => {
  const prompt = read('../src/shared/lib/legacyBackupPrompt.ts');
  assert.match(prompt, /cancelable: false/);
  assert.match(prompt, /style: 'destructive'/);
  assert.match(prompt, /confirmKeepOnly\(choices\.onKeepAccountOnly, showAlert\)/);
  assert.doesNotMatch(prompt, /text: 'Delete the old data'/);
});

test('F-058: storage exposes the copy-aware deletion and the change listener to the app', () => {
  const storageIndex = read('../src/storage/index.ts');
  assert.match(storageIndex, /export function subscribeLegacyBackupCreated/);
  assert.match(storageIndex, /export async function completeLocalAccountDeletion/);
});
