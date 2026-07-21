import { RepCategory } from '../types';
import { createId } from '../../id';

export const UNCATEGORISED_LABEL = 'Uncategorised';

/**
 * Internal bucket key for the analytics fallback group. Never displayed —
 * keeping it distinct from UNCATEGORISED_LABEL means a real category whose
 * display name collides with the label can never overwrite the fallback bucket.
 */
export const UNCATEGORISED_BUCKET_KEY = '__tempo_uncategorised__';

/** Names Tempo reserves for itself and user categories may not take. */
const RESERVED_CATEGORY_NAMES = [UNCATEGORISED_LABEL];

/** True when `name` matches a reserved name, ignoring case and surrounding whitespace. */
export function isReservedCategoryName(name: string): boolean {
  const normalised = name.trim().toLowerCase();
  return RESERVED_CATEGORY_NAMES.some(reserved => reserved.toLowerCase() === normalised);
}

/** Curated palette from Tempo design tokens — no full color wheel. */
export const CATEGORY_COLOR_PALETTE = [
  '#a33028', // ember
  '#8c2824', // ember-deep
  '#5c8567', // sage
  '#a37a4f', // clay
  '#c2380a', // rust
  '#2e2622', // ink-mute
  '#3d3530', // ink-faint
  '#1e1714', // ink
  '#ddd4c4', // rule
] as const;

const DEFAULT_CATEGORY_DEFS: { name: string; color: string }[] = [
  { name: 'Work', color: '#a33028' },
  { name: 'Study', color: '#5c8567' },
  { name: 'Creative', color: '#a37a4f' },
  { name: 'Admin', color: '#2e2622' },
  { name: 'Other', color: '#3d3530' },
];

export function createDefaultCategories(): RepCategory[] {
  return DEFAULT_CATEGORY_DEFS.map(def => ({
    id: createId(),
    name: def.name,
    color: def.color,
  }));
}
