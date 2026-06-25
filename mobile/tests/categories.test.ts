import {
  getCategoryAnalytics,
  matchesCategoryFilter,
  moveCategory,
  resolveSessionCategoryLabel,
  UNCATEGORISED_LABEL,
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

test('reorders categories without mutating ids', () => {
  const [first, second] = categories;
  const moved = moveCategory(categories, second.id, 'up');
  assert.strictEqual(moved[0].id, second.id);
  assert.strictEqual(moved[1].id, first.id);
});
