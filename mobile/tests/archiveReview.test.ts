import { archiveReviewGuard, toArchivedCopyRows } from '../src/shared/lib/archiveReview';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('archive review stays current only for the same resolved owner outside a boundary', () => {
  let owner = 'account-a';
  let boundary = false;
  const isCurrent = archiveReviewGuard(() => owner, 'account-a', () => boundary);
  assert.strictEqual(isCurrent(), true);
  boundary = true;
  assert.strictEqual(isCurrent(), false);
  boundary = false;
  owner = 'account-b';
  assert.strictEqual(isCurrent(), false);
});

test('archive review refuses absent and legacy owners', () => {
  assert.strictEqual(archiveReviewGuard(() => null, null, () => false)(), false);
  assert.strictEqual(archiveReviewGuard(() => 'legacy-unknown', 'legacy-unknown', () => false)(), false);
});

test('archive rows show session counts without rep content', () => {
  const rows = toArchivedCopyRows([
    { key: 'archive-1', state: { sessions: [{ goal: 'private note' }, {}] } },
    { key: 'archive-2', state: { sessions: [] } },
  ] as never);
  assert.deepStrictEqual(rows, [
    { key: 'archive-1', sessionCount: 2 },
    { key: 'archive-2', sessionCount: 0 },
  ]);
  assert.ok(!JSON.stringify(rows).includes('private note'));
});
