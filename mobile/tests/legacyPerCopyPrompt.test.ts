import type { LegacyBackup } from '../src/storage/legacyBackupStore';
import { LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';
import { buildLegacyCopyReview, nextLegacyCopyReviewStep } from '../src/shared/lib/legacyBackupPrompt';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const backup = (status: 'pending' | 'kept' = 'pending'): LegacyBackup => ({
  version: 1, status, ownerId: null, savedAt: 1, missingReps: 1, missingNotes: 0,
  legacy: { sessions: [], onboardingComplete: true } as LegacyBackup['legacy'],
});
const copy = (index: number, value: LegacyBackup | null = backup()) => ({ key: index === 0 ? LEGACY_BACKUP_KEY : `${LEGACY_BACKUP_KEY}:preserved:${index}`, index, backup: value });

test('all imports precede declarations', () => {
  const ts = require('typescript') as typeof import('typescript');
  const fs = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');
  const file = path.join(process.cwd(), 'src/shared/lib/legacyBackupPrompt.ts');
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  let seenDeclaration = false;
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement)) assert.strictEqual(seenDeclaration, false, 'import appears after a declaration');
    else seenDeclaration = true;
  }
});
test('main comes first across gaps', () => {
  const steps = buildLegacyCopyReview([copy(0), copy(3), copy(8)]);
  assert.deepStrictEqual(steps.map(s => s.key), [copy(0).key, copy(3).key, copy(8).key]);
});
test('kept copies are skipped', () => {
  assert.deepStrictEqual(buildLegacyCopyReview([copy(0, backup('kept')), copy(2, backup('kept')), copy(4)]).map(s => s.key), [copy(4).key]);
});
test('unreadable copies are counted and not offered', () => {
  const steps = buildLegacyCopyReview([copy(0), copy(2, null), copy(3, null), copy(4)]);
  assert.deepStrictEqual(steps.map(s => s.key), [copy(0).key, copy(4).key]);
  assert.ok(steps[0].body.includes('2 old copies cannot be read. They are removed only if you choose Keep my account only.'));
});
test('nothing missing has the account already has everything body', () => {
  const step = buildLegacyCopyReview([copy(0, { ...backup(), missingReps: 0, missingNotes: 0 })])[0];
  assert.strictEqual(step.body, 'Your account already has everything saved on this phone before you signed in. Add to my account adds nothing new. The old copies stay on this phone. Keep my account only deletes all old copies from this phone.');
  assert.ok(!step.body.includes('Found'));
});
test('missing items have the approved main body', () => {
  const step = buildLegacyCopyReview([copy(0)])[0];
  assert.strictEqual(step.body, "Found 1 rep saved on this phone before you signed in. Your account doesn't have them yet. Add to my account adds only the reps and end-of-day notes it is missing. The old copies stay on this phone. Keep my account only deletes all old copies from this phone.");
});
test('main offers the approved choices and confirmation', () => {
  const step = buildLegacyCopyReview([copy(0)])[0];
  assert.deepStrictEqual(step.options, [{ label: 'Add to my account', action: 'add' }, { label: 'Keep my account only', action: 'deleteAll', confirmation: { title: 'Keep my account only?', message: "This permanently deletes all old copies from this phone, including any data that was not added to your account. Your existing account data is not affected. This can't be undone." } }]);
});
test('secondary offers only keep and delete', () => {
  const step = buildLegacyCopyReview([copy(4)])[0];
  assert.deepStrictEqual(step.options, [{ label: 'Keep', action: 'keep' }, { label: 'Delete', action: 'delete', confirmation: { title: 'Delete this old copy?', message: "This permanently deletes this old copy from this phone. This can't be undone." } }]);
});
test('unreadable copies alone yield a deletion step', () => {
  const steps = buildLegacyCopyReview([copy(0, backup('kept')), copy(2, null)]);
  assert.strictEqual(steps.length, 1);
  assert.strictEqual(steps[0].key, copy(2).key);
  assert.strictEqual(steps[0].body, '1 old copy cannot be read. Choose Keep my account only to delete all old copies from this phone, including any you have not reviewed. Choose Not now to keep everything for now.');
});
test('unreadable-only step comes before pending secondary copies', () => {
  const steps = buildLegacyCopyReview([copy(0, backup('kept')), copy(4), copy(2, null), copy(3, null)]);
  assert.deepStrictEqual(steps[0], {
    key: copy(2).key, title: 'Old data on this phone',
    body: '2 old copies cannot be read. Choose Keep my account only to delete all old copies from this phone, including any you have not reviewed. Choose Not now to keep everything for now.',
    options: [{ label: 'Keep my account only', action: 'deleteAll', confirmation: { title: 'Keep my account only?', message: "This permanently deletes all old copies from this phone, including any data that was not added to your account. Your existing account data is not affected. This can't be undone." } }, { label: 'Not now', action: 'later' }],
  });
  assert.strictEqual(steps[1].key, copy(4).key);
  assert.strictEqual(steps.length, 2);
});
test('unreadable-only body explains deletion includes unreviewed copies', () => {
  const step = buildLegacyCopyReview([copy(2, null), copy(4)])[0];
  assert.ok(step.body.includes('Choose Keep my account only to delete all old copies from this phone, including any you have not reviewed.'));
});
test('later ends review without advancing to a pending copy', () => {
  const entries = [copy(2, null), copy(4)];
  assert.strictEqual(nextLegacyCopyReviewStep(entries, copy(2).key, 'later'), null);
});
test('input is not mutated', () => {
  const entries = [copy(0), copy(3), copy(7, null)];
  const before = JSON.stringify(entries);
  buildLegacyCopyReview(entries);
  assert.strictEqual(JSON.stringify(entries), before);
});
test('next step advances then ends', () => {
  assert.strictEqual(typeof nextLegacyCopyReviewStep, 'function');
  const entries = [copy(0), copy(3), copy(8)];
  const steps = buildLegacyCopyReview(entries);
  assert.deepStrictEqual(nextLegacyCopyReviewStep(entries, steps[0].key, 'add'), steps[1]);
  assert.deepStrictEqual(nextLegacyCopyReviewStep(entries, steps[1].key, 'keep'), steps[2]);
  assert.strictEqual(nextLegacyCopyReviewStep(entries, steps[2].key, 'delete'), null);
  assert.strictEqual(nextLegacyCopyReviewStep(entries, steps[0].key, 'deleteAll'), null);
});
