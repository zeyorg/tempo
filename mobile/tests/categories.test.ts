import {
  applyCategoryListEdit,
  CATEGORY_NAME_MAX_LENGTH,
  computeCategoryRenameMap,
  ensureRepCategories,
  getCategoryAnalytics,
  isReservedCategoryName,
  matchesCategoryFilter,
  moveCategory,
  pickDefaultCategoryColor,
  resolveSessionCategoryLabel,
  UNCATEGORISED_BUCKET_KEY,
  UNCATEGORISED_LABEL,
  validateCategoryName,
} from '../src/shared/lib/categories';
import { createDefaultCategories } from '../src/shared/constants/categories';
import { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function session(overrides: Partial<SessionData> = {}): SessionData {
  return {
    id: 's1',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: Date.now(),
    endTime: Date.now() + 25 * 60 * 1000,
    durationSeconds: 25 * 60,
    targetDurationMinutes: 25,
    goal: 'Test',
    outcome: 'completed',
    ...overrides,
  };
}

const categories = createDefaultCategories();
const work = categories.find(c => c.name === 'Work')!;

test('default categories include Work, Study, Creative, Admin, Other', () => {
  assert.deepStrictEqual(categories.map(c => c.name), ['Work', 'Study', 'Creative', 'Admin', 'Other']);
});

test('orphaned category names resolve to Uncategorised', () => {
  assert.strictEqual(resolveSessionCategoryLabel(session({ category: 'Deleted Cat' }), categories), UNCATEGORISED_LABEL);
});

test('active custom category names resolve to their label', () => {
  const custom = [{ id: 'c1', name: 'Client rep', color: '#a33028' }];
  assert.strictEqual(resolveSessionCategoryLabel(session({ category: 'Client rep' }), custom), 'Client rep');
});

test('matches category filter including uncategorised bucket', () => {
  const tagged = session({ category: work.name });
  const orphan = session({ category: 'Gone' });
  const bare = session();

  assert.strictEqual(matchesCategoryFilter(tagged, categories, work.name), true);
  assert.strictEqual(matchesCategoryFilter(orphan, categories, UNCATEGORISED_LABEL), true);
  assert.strictEqual(matchesCategoryFilter(bare, categories, UNCATEGORISED_LABEL), true);
  assert.strictEqual(matchesCategoryFilter(tagged, categories, UNCATEGORISED_LABEL), false);
});

test('aggregates per-category return rate and rep count', () => {
  const rows = getCategoryAnalytics([
    session({ category: work.name, outcome: 'returned', pauses: [{ type: 'urge', startTime: 1, durationSeconds: 30, pausedAtElapsedSeconds: 60, returnedToFocusAtElapsedSeconds: 120 }] }),
    session({ category: work.name, outcome: 'returned', pauses: [{ type: 'urge', startTime: 2, durationSeconds: 30, pausedAtElapsedSeconds: 60, returnedToFocusAtElapsedSeconds: 120 }] }),
    session({ category: work.name, outcome: 'failed' }),
    session({ category: 'Removed', outcome: 'completed' }),
  ], categories);

  const workRow = rows.find(r => r.label === work.name);
  const uncRow = rows.find(r => r.label === UNCATEGORISED_LABEL);
  assert.strictEqual(workRow?.repCount, 3);
  assert.ok(workRow && Math.abs(workRow.returnRate! - 2 / 3) < 0.001);
  assert.strictEqual(uncRow?.repCount, 1);
});

test('sub-60s reps are excluded from category analytics', () => {
  const rows = getCategoryAnalytics([
    session({ category: work.name, outcome: 'returned', durationSeconds: 59 }),
    session({ category: work.name, outcome: 'completed', durationSeconds: 1500 }),
  ], categories);

  const workRow = rows.find(r => r.label === work.name);
  assert.strictEqual(workRow?.repCount, 1, 'sub-60s rep must not count');
});

test('reserved name check ignores capitalization and surrounding whitespace', () => {
  for (const candidate of ['Uncategorised', 'uncategorised', 'UNCATEGORISED', '  Uncategorised  ', '\tuNcAtEgOrIsEd\n']) {
    assert.strictEqual(isReservedCategoryName(candidate), true, `${JSON.stringify(candidate)} must be reserved`);
  }
  assert.strictEqual(isReservedCategoryName('Uncategorised reps'), false);
  assert.strictEqual(isReservedCategoryName('Work'), false);
});

test('creation rejects the reserved name in any capitalization or whitespace form', () => {
  for (const candidate of ['Uncategorised', 'uncategorised', ' UNCATEGORISED ', '  UnCategorised']) {
    assert.strictEqual(
      validateCategoryName(candidate, categories),
      'reserved',
      `${JSON.stringify(candidate)} must be rejected on create`,
    );
  }
});

test('rename rejects the reserved name without touching the existing category', () => {
  const before = categories.map(c => c.name);
  assert.strictEqual(validateCategoryName('  uncategorised ', categories, work.id), 'reserved');
  assert.deepStrictEqual(categories.map(c => c.name), before, 'validation must not mutate categories');
});

test('duplicate-name validation still works for create and rename', () => {
  assert.strictEqual(validateCategoryName('Study', categories), 'duplicate');
  assert.strictEqual(validateCategoryName('  sTuDy  ', categories), 'duplicate');
  // Renaming a category to a name held by another category is a duplicate...
  assert.strictEqual(validateCategoryName('Study', categories, work.id), 'duplicate');
  // ...but a category never collides with itself.
  assert.strictEqual(validateCategoryName('Work', categories, work.id), null);
});

test('valid and empty names are classified correctly', () => {
  assert.strictEqual(validateCategoryName('Client rep', categories), null);
  assert.strictEqual(validateCategoryName('   ', categories), 'empty');
});

test('category names enforce the synced 80-character boundary', () => {
  assert.strictEqual(CATEGORY_NAME_MAX_LENGTH, 80);
  assert.strictEqual(validateCategoryName('a'.repeat(CATEGORY_NAME_MAX_LENGTH), categories), null);
  assert.strictEqual(validateCategoryName('a'.repeat(CATEGORY_NAME_MAX_LENGTH + 1), categories), 'too_long');
});

test('analytics fallback bucket is keyed by an internal sentinel, not the display label', () => {
  assert.notStrictEqual(UNCATEGORISED_BUCKET_KEY, UNCATEGORISED_LABEL);
});

test('a display-label collision cannot overwrite a real category bucket', () => {
  // Legacy/imported data may still contain a category literally named "Uncategorised".
  const collided = [...categories, { id: 'collide', name: UNCATEGORISED_LABEL, color: '#a33028' }];
  const rows = getCategoryAnalytics([
    session({ id: 'a', category: UNCATEGORISED_LABEL, outcome: 'completed' }),
    session({ id: 'b', category: UNCATEGORISED_LABEL, outcome: 'completed' }),
    session({ id: 'c', category: 'Deleted Cat', outcome: 'completed' }),
    session({ id: 'd', outcome: 'completed' }),
    session({ id: 'e', category: work.name, outcome: 'completed' }),
  ], collided);

  const matching = rows.filter(r => r.label === UNCATEGORISED_LABEL);
  assert.strictEqual(matching.length, 2, 'real category and fallback stay in separate buckets');

  const realCategoryRow = matching.find(r => r.color !== null);
  const fallbackRow = matching.find(r => r.color === null);
  assert.strictEqual(realCategoryRow?.repCount, 2, 'real category keeps its own two reps');
  assert.strictEqual(fallbackRow?.repCount, 2, 'orphaned + untagged reps land in one fallback bucket');
  assert.strictEqual(rows.find(r => r.label === work.name)?.repCount, 1);
});

test('orphaned and untagged reps share exactly one fallback bucket', () => {
  const rows = getCategoryAnalytics([
    session({ id: 'a', category: 'Gone', outcome: 'completed' }),
    session({ id: 'b', category: 'Also Gone', outcome: 'completed' }),
    session({ id: 'c', outcome: 'completed' }),
  ], categories);

  const fallbackRows = rows.filter(r => r.label === UNCATEGORISED_LABEL);
  assert.strictEqual(fallbackRows.length, 1);
  assert.strictEqual(fallbackRows[0].repCount, 3);
});

test('reorders categories without mutating ids', () => {
  const [first, second] = categories;
  const moved = moveCategory(categories, second.id, 'up');
  assert.strictEqual(moved[0].id, second.id);
  assert.strictEqual(moved[1].id, first.id);
});

test('ensureRepCategories hides tombstones and follows synced sortOrder', () => {
  const state = {
    sessions: [],
    onboardingComplete: true,
    repCategories: [
      { id: 'later', name: 'Later', color: '#111111', sortOrder: 2, updatedAt: 1_000 },
      { id: 'gone', name: 'Gone', color: '#222222', sortOrder: 0, updatedAt: 2_000, deletedAt: 2_000 },
      { id: 'first', name: 'First', color: '#333333', sortOrder: 1, updatedAt: 1_000 },
    ],
  };
  assert.deepStrictEqual(ensureRepCategories(state).map(category => category.id), ['first', 'later']);
});

test('applyCategoryListEdit retains deleted records as tombstones', () => {
  const before = [
    { id: 'a', name: 'Study', color: '#111111', sortOrder: 0, updatedAt: 1_000 },
    { id: 'b', name: 'Work', color: '#222222', sortOrder: 1, updatedAt: 1_000 },
  ];
  const nextActive = [{ ...before[0], name: 'Studying' }];
  const records = applyCategoryListEdit(before, nextActive, 5_000);
  assert.strictEqual(records.find(category => category.id === 'a')!.updatedAt, 5_000);
  assert.strictEqual(records.find(category => category.id === 'a')!.name, 'Studying');
  assert.strictEqual(records.find(category => category.id === 'b')!.deletedAt, 5_000);
});

test('applyCategoryListEdit stamps every category whose order changed', () => {
  const before = [
    { id: 'a', name: 'Study', color: '#111111', sortOrder: 0, updatedAt: 1_000 },
    { id: 'b', name: 'Work', color: '#222222', sortOrder: 1, updatedAt: 1_000 },
  ];
  const records = applyCategoryListEdit(before, [before[1], before[0]], 6_000);
  assert.deepStrictEqual(records.filter(category => !category.deletedAt).map(category => category.id), ['b', 'a']);
  assert.ok(records.every(category => category.updatedAt === 6_000));
});

// F-064: deleting a category then reusing its name must not silently revive it.
test('duplicate-name validation also rejects names still held by a tombstoned category', () => {
  assert.strictEqual(validateCategoryName('Old Client', categories, undefined, ['Old Client']), 'duplicate');
  assert.strictEqual(validateCategoryName('  old client  ', categories, undefined, ['Old Client']), 'duplicate', 'case/whitespace insensitive');
  assert.strictEqual(validateCategoryName('Old Client', categories, undefined, ['Something Else']), null, 'unrelated tombstones do not block');
  // Renaming a category to its own tombstoned name is still blocked -- excludeId only exempts self-collision against ACTIVE categories.
  assert.strictEqual(validateCategoryName('Old Client', categories, work.id, ['Old Client']), 'duplicate');
});

// F-017/F-059: shared rename-detection mechanism.
test('computeCategoryRenameMap only reports categories whose name actually changed', () => {
  const before = [
    { id: 'a', name: 'Work', color: '#111111', sortOrder: 0, updatedAt: 0 },
    { id: 'b', name: 'Study', color: '#222222', sortOrder: 1, updatedAt: 0 },
  ];
  const after = [
    { id: 'a', name: 'Client Work', color: '#111111', sortOrder: 0, updatedAt: 0 },
    { id: 'b', name: 'Study', color: '#222222', sortOrder: 1, updatedAt: 0 },
  ];
  const map = computeCategoryRenameMap(before, after);
  assert.strictEqual(map.size, 1);
  assert.strictEqual(map.get('Work'), 'Client Work');
  assert.strictEqual(map.has('Study'), false);
});

test('computeCategoryRenameMap is empty when nothing was renamed (add/delete/reorder only)', () => {
  const before = [{ id: 'a', name: 'Work', color: '#111111', sortOrder: 0, updatedAt: 0 }];
  const afterAdd = [...before, { id: 'b', name: 'New', color: '#222222', sortOrder: 1, updatedAt: 0 }];
  assert.strictEqual(computeCategoryRenameMap(before, afterAdd).size, 0);
  assert.strictEqual(computeCategoryRenameMap(before, []).size, 0, 'deletions are not renames');
});

// F-106: smarter default color seed for new categories.
test('pickDefaultCategoryColor chooses the first palette color unused by any active category', () => {
  const palette = ['#a', '#b', '#c'] as const;
  const active = [{ id: '1', name: 'X', color: '#a' }];
  assert.strictEqual(pickDefaultCategoryColor(active, palette), '#b');
});

test('pickDefaultCategoryColor falls back to the least-used color, tie-broken by palette order, once every color is taken', () => {
  const palette = ['#a', '#b', '#c'] as const;
  const active = [
    { id: '1', name: 'X', color: '#a' },
    { id: '2', name: 'Y', color: '#a' },
    { id: '3', name: 'Z', color: '#b' },
    { id: '4', name: 'W', color: '#c' },
  ];
  // #a used twice, #b and #c used once each -- #b wins the tie by palette order.
  assert.strictEqual(pickDefaultCategoryColor(active, palette), '#b');
});

test('pickDefaultCategoryColor returns the first palette color when no categories exist yet', () => {
  const palette = ['#a', '#b', '#c'] as const;
  assert.strictEqual(pickDefaultCategoryColor([], palette), '#a');
});

test('pickDefaultCategoryColor ignores tombstoned categories -- they are never part of the active list passed in', () => {
  // Sanity check documenting the contract: callers pass ensureRepCategories()'s
  // active-only output, so a deleted category's old color is free to reuse.
  const palette = ['#a', '#b'] as const;
  const activeOnly = [{ id: '1', name: 'X', color: '#a' }];
  assert.strictEqual(pickDefaultCategoryColor(activeOnly, palette), '#b');
});
