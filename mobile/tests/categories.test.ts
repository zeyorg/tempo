import {
  getCategoryAnalytics,
  isReservedCategoryName,
  matchesCategoryFilter,
  moveCategory,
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
