import { createDefaultCategories, UNCATEGORISED_LABEL } from '../constants/categories';
import { RepCategory, SessionData, UserState } from '../types';
import { getRepStatus, isCountableFocusRep } from './trainingMetrics';

export { UNCATEGORISED_LABEL };

export function ensureRepCategories(state: UserState): RepCategory[] {
  if (state.repCategories && state.repCategories.length > 0) {
    return state.repCategories;
  }
  return createDefaultCategories();
}

export function categoryNameSet(categories: RepCategory[]): Set<string> {
  return new Set(categories.map(category => category.name));
}

export function findCategoryByName(categories: RepCategory[], name?: string | null): RepCategory | null {
  if (!name) return null;
  return categories.find(category => category.name === name) ?? null;
}

/** Resolve display label — orphaned names become Uncategorised. */
export function resolveSessionCategoryLabel(
  session: SessionData,
  categories: RepCategory[],
): string {
  if (!session.category) return UNCATEGORISED_LABEL;
  return findCategoryByName(categories, session.category) ? session.category : UNCATEGORISED_LABEL;
}

export function resolveSessionCategoryColor(
  session: SessionData,
  categories: RepCategory[],
): string | null {
  const label = resolveSessionCategoryLabel(session, categories);
  if (label === UNCATEGORISED_LABEL) return null;
  return findCategoryByName(categories, label)?.color ?? null;
}

export function matchesCategoryFilter(
  session: SessionData,
  categories: RepCategory[],
  categoryFilter: string | null,
): boolean {
  if (!categoryFilter || categoryFilter === 'any') return true;
  const label = resolveSessionCategoryLabel(session, categories);
  return label === categoryFilter;
}

export interface CategoryAnalyticsRow {
  label: string;
  color: string | null;
  repCount: number;
  returnRate: number | null;
  returnedCount: number;
  attemptsCount: number;
}

export function getCategoryAnalytics(
  sessions: SessionData[],
  categories: RepCategory[],
): CategoryAnalyticsRow[] {
  const focusSessions = sessions.filter(isCountableFocusRep);
  const activeNames = categoryNameSet(categories);
  const buckets = new Map<string, { reps: SessionData[]; color: string | null }>();

  for (const category of categories) {
    buckets.set(category.name, { reps: [], color: category.color });
  }
  buckets.set(UNCATEGORISED_LABEL, { reps: [], color: null });

  for (const session of focusSessions) {
    let label = UNCATEGORISED_LABEL;
    let color: string | null = null;
    if (session.category && activeNames.has(session.category)) {
      label = session.category;
      color = findCategoryByName(categories, session.category)?.color ?? null;
    }
    const bucket = buckets.get(label)!;
    bucket.reps.push(session);
    if (color) bucket.color = color;
  }

  const rows: CategoryAnalyticsRow[] = [];
  for (const category of categories) {
    const bucket = buckets.get(category.name);
    if (!bucket || bucket.reps.length === 0) continue;
    rows.push(buildCategoryRow(category.name, bucket.color, bucket.reps));
  }

  const uncategorised = buckets.get(UNCATEGORISED_LABEL);
  if (uncategorised && uncategorised.reps.length > 0) {
    rows.push(buildCategoryRow(UNCATEGORISED_LABEL, null, uncategorised.reps));
  }

  return rows.sort((a, b) => b.repCount - a.repCount);
}

function buildCategoryRow(label: string, color: string | null, reps: SessionData[]): CategoryAnalyticsRow {
  const returnedCount = reps.filter(session => getRepStatus(session) === 'returned').length;
  const attemptsCount = reps.filter(session => {
    const status = getRepStatus(session);
    return status === 'returned' || status === 'failed';
  }).length;
  const returnRate = attemptsCount >= 3 ? returnedCount / attemptsCount : null;

  return {
    label,
    color,
    repCount: reps.length,
    returnRate,
    returnedCount,
    attemptsCount,
  };
}

export function moveCategory(categories: RepCategory[], id: string, direction: 'up' | 'down'): RepCategory[] {
  const index = categories.findIndex(category => category.id === id);
  if (index < 0) return categories;
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= categories.length) return categories;
  const next = [...categories];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
