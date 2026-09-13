import { getScheduledRepName, migrateScheduledRepCategoryNames, removeScheduledRep } from '../src/shared/lib/scheduledRep';
import { ScheduledRep } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function makeRep(overrides: Partial<ScheduledRep> = {}): ScheduledRep {
  return {
    id: 'rep-1',
    hour: 9,
    minute: 0,
    durationMinutes: 25,
    daysOfWeek: [1, 2, 3, 4, 5],
    mode: 'Moderate',
    depth: 'Deep',
    label: 'Morning writing',
    enabled: true,
    ...overrides,
  } as ScheduledRep;
}

const reps = [
  makeRep({ id: 'a', label: 'Morning writing' }),
  makeRep({ id: 'b', label: '  ' , category: 'Deep Work' }),
  makeRep({ id: 'c', label: undefined, category: undefined }),
];

test('the confirmation names the selected scheduled rep', () => {
  assert.strictEqual(getScheduledRepName(reps[0]), 'Morning writing');
  assert.strictEqual(getScheduledRepName(reps[1]), 'Deep Work', 'blank label falls back to category');
  assert.strictEqual(getScheduledRepName(reps[2]), 'Focus rep');
});

test('cancelling leaves every scheduled rep unchanged', () => {
  // Cancel is modelled as never calling removeScheduledRep; a null id is the
  // same no-op path the screen takes when nothing is pending.
  assert.strictEqual(removeScheduledRep(reps, null), reps);
});

test('confirming removes exactly the selected scheduled rep', () => {
  const next = removeScheduledRep(reps, 'b');
  assert.deepStrictEqual(next.map(r => r.id), ['a', 'c']);
  assert.strictEqual(reps.length, 3, 'the original list is not mutated');
});

test('a stale or repeated confirm cannot delete another rep', () => {
  const afterFirst = removeScheduledRep(reps, 'b');
  const afterSecond = removeScheduledRep(afterFirst, 'b');
  assert.strictEqual(afterSecond, afterFirst, 'removing an absent id is a no-op');
  assert.deepStrictEqual(afterSecond.map(r => r.id), ['a', 'c']);
});

// F-017: renaming a category must migrate any scheduled rep still pointing at the old name.
test('migrateScheduledRepCategoryNames rewrites only reps matching the renamed category', () => {
  const renameMap = new Map([['Deep Work', 'Client Work']]);
  const next = migrateScheduledRepCategoryNames(reps, renameMap);
  assert.strictEqual(next.find(r => r.id === 'b')?.category, 'Client Work');
  assert.strictEqual(next.find(r => r.id === 'a')?.category, undefined, 'reps without a category are untouched');
  assert.strictEqual(next.find(r => r.id === 'c')?.category, undefined);
  assert.strictEqual(reps.find(r => r.id === 'b')?.category, 'Deep Work', 'original list is not mutated');
});

test('migrateScheduledRepCategoryNames is a no-op when the rename map is empty', () => {
  const next = migrateScheduledRepCategoryNames(reps, new Map());
  assert.strictEqual(next, reps);
});

test('migrateScheduledRepCategoryNames never touches a category name that was not renamed', () => {
  const renameMap = new Map([['Unrelated', 'Also Unrelated']]);
  const next = migrateScheduledRepCategoryNames(reps, renameMap);
  assert.strictEqual(next.find(r => r.id === 'b')?.category, 'Deep Work');
});
