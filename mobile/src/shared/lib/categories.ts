import {
  createDefaultCategories,
  isReservedCategoryName,
  UNCATEGORISED_BUCKET_KEY,
  UNCATEGORISED_LABEL,
} from '../constants/categories';
import { RepCategory, SessionData, UserState } from '../types';
import { getRepStatus, isCountableFocusRep } from './trainingMetrics';
import { nextSemanticEditTime } from './semanticEditClock';

export { UNCATEGORISED_LABEL, UNCATEGORISED_BUCKET_KEY, isReservedCategoryName };

/** Must stay aligned with the `length(name) <= 80` Supabase category constraint. */
export const CATEGORY_NAME_MAX_LENGTH = 80;

export function normalizeCategoryRecords(categories: RepCategory[] = []): RepCategory[] {
  return categories.map((category, index) => ({
    ...category,
    sortOrder: Number.isFinite(category.sortOrder) ? category.sortOrder : index,
    updatedAt: Number.isFinite(category.updatedAt) ? category.updatedAt : 0,
  }));
}

export function ensureRepCategories(state: UserState): RepCategory[] {
  if (state.repCategories) {
    return normalizeCategoryRecords(state.repCategories)
      .filter(category => !category.deletedAt)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }
  return createDefaultCategories();
}

export function applyCategoryListEdit(
  previousRecords: RepCategory[] = [],
  nextActive: RepCategory[],
  now?: number,
): RepCategory[] {
  const previous = normalizeCategoryRecords(previousRecords);
  const editTime = now ?? nextSemanticEditTime(Math.max(
    0,
    ...previous.flatMap(category => [category.updatedAt ?? 0, category.deletedAt ?? 0]),
  ));
  const previousById = new Map(previous.map(category => [category.id, category]));
  const nextIds = new Set(nextActive.map(category => category.id));

  const activeRecords = nextActive.map((category, sortOrder) => {
    const prior = previousById.get(category.id);
    const changed =
      !prior ||
      prior.name !== category.name ||
      prior.color !== category.color ||
      prior.sortOrder !== sortOrder ||
      Boolean(prior.deletedAt);
    return {
      ...category,
      sortOrder,
      updatedAt: changed ? editTime : prior.updatedAt,
      deletedAt: undefined,
    };
  });

  const retainedRecords = previous
    .filter(category => !nextIds.has(category.id))
    .map(category => category.deletedAt
      ? category
      : { ...category, updatedAt: editTime, deletedAt: editTime });

  return [...activeRecords, ...retainedRecords];
}

function categoryNameSet(categories: RepCategory[]): Set<string> {
  return new Set(categories.map(category => category.name));
}

export function findCategoryByName(categories: RepCategory[], name?: string | null): RepCategory | null {
  if (!name) return null;
  return categories.find(category => category.name === name) ?? null;
}

export type CategoryNameRejection = 'empty' | 'too_long' | 'reserved' | 'duplicate';

/**
 * Validate a proposed category name for creation or rename.
 * `excludeId` is the category being renamed, so it does not collide with itself.
 * `tombstonedNames` (F-064) are names still held by soft-deleted categories —
 * without checking these too, deleting a category and reusing its name silently
 * reattributes that category's historical reps to the new, unrelated record.
 * Returns null when the name is acceptable.
 */
export function validateCategoryName(
  name: string,
  categories: RepCategory[],
  excludeId?: string,
  tombstonedNames: string[] = [],
): CategoryNameRejection | null {
  const trimmed = name.trim();
  if (!trimmed) return 'empty';
  if (Array.from(trimmed).length > CATEGORY_NAME_MAX_LENGTH) return 'too_long';
  if (isReservedCategoryName(trimmed)) return 'reserved';
  const lower = trimmed.toLowerCase();
  if (categories.some(category => category.id !== excludeId && category.name.toLowerCase() === lower)) {
    return 'duplicate';
  }
  if (tombstonedNames.some(tombstoned => tombstoned.toLowerCase() === lower)) {
    return 'duplicate';
  }
  return null;
}

/**
 * Maps old name -> new name for every category whose name changed between
 * `previousActive` and `nextActive` (matched by stable id). Feeds both F-017
 * (migrate scheduledReps referencing the old name) and F-059 (translate a
 * preserved Plan Session draft's category reference) from one rename detection.
 */
export function computeCategoryRenameMap(
  previousActive: RepCategory[],
  nextActive: RepCategory[],
): Map<string, string> {
  const renameMap = new Map<string, string>();
  const previousById = new Map(previousActive.map(category => [category.id, category]));
  for (const next of nextActive) {
    const prior = previousById.get(next.id);
    if (prior && prior.name !== next.name) {
      renameMap.set(prior.name, next.name);
    }
  }
  return renameMap;
}

/**
 * F-106: smarter default seed for a new category's color -- first palette color
 * unused by any active category, or (once the palette is fully used) the color
 * used by the fewest active categories, ties broken by palette order. Not a
 * validation block: the user can still manually override via the swatch picker.
 */
export function pickDefaultCategoryColor(
  activeCategories: RepCategory[],
  palette: readonly string[],
): string {
  const usageCounts = new Map<string, number>(palette.map(color => [color, 0]));
  for (const category of activeCategories) {
    if (usageCounts.has(category.color)) {
      usageCounts.set(category.color, (usageCounts.get(category.color) ?? 0) + 1);
    }
  }
  const unused = palette.find(color => (usageCounts.get(color) ?? 0) === 0);
  if (unused) return unused;
  let best = palette[0];
  let bestCount = usageCounts.get(best) ?? 0;
  for (const color of palette) {
    const count = usageCounts.get(color) ?? 0;
    if (count < bestCount) {
      best = color;
      bestCount = count;
    }
  }
  return best;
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
  buckets.set(UNCATEGORISED_BUCKET_KEY, { reps: [], color: null });

  for (const session of focusSessions) {
    let key = UNCATEGORISED_BUCKET_KEY;
    let color: string | null = null;
    if (session.category && activeNames.has(session.category)) {
      key = session.category;
      color = findCategoryByName(categories, session.category)?.color ?? null;
    }
    const bucket = buckets.get(key)!;
    bucket.reps.push(session);
    if (color) bucket.color = color;
  }

  const rows: CategoryAnalyticsRow[] = [];
  for (const category of categories) {
    const bucket = buckets.get(category.name);
    if (!bucket || bucket.reps.length === 0) continue;
    rows.push(buildCategoryRow(category.name, bucket.color, bucket.reps));
  }

  const uncategorised = buckets.get(UNCATEGORISED_BUCKET_KEY);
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
