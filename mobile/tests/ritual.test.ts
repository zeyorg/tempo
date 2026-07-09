import { buildRitualState, DEFAULT_FOCUS_RITUAL_ITEMS, getFocusRitualItems } from '../src/shared/lib/ritual';
import { RitualItem, UserPreferences } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const customItems: RitualItem[] = [
  { id: 'a', label: 'Water bottle filled' },
  { id: 'b', label: 'Notifications off' },
];

test('getFocusRitualItems falls back to the default checklist when no custom items are saved', () => {
  assert.deepStrictEqual(getFocusRitualItems(undefined), DEFAULT_FOCUS_RITUAL_ITEMS);
  assert.deepStrictEqual(getFocusRitualItems({}), DEFAULT_FOCUS_RITUAL_ITEMS);
});

test('getFocusRitualItems falls back to the default checklist when the saved custom list is empty', () => {
  const preferences: UserPreferences = { customRitualItems: [] };
  assert.deepStrictEqual(getFocusRitualItems(preferences), DEFAULT_FOCUS_RITUAL_ITEMS);
});

test('getFocusRitualItems returns the Pro user\'s saved custom checklist, in saved order', () => {
  const preferences: UserPreferences = { customRitualItems: customItems };
  assert.deepStrictEqual(getFocusRitualItems(preferences), customItems);
});

test('buildRitualState marks every item with the same checked value, keyed by id', () => {
  assert.deepStrictEqual(buildRitualState(customItems, false), { a: false, b: false });
  assert.deepStrictEqual(buildRitualState(customItems, true), { a: true, b: true });
});

test('buildRitualState on the default checklist marks all four default items', () => {
  const allChecked = buildRitualState(DEFAULT_FOCUS_RITUAL_ITEMS, true);
  assert.strictEqual(Object.keys(allChecked).length, 4);
  assert.ok(Object.values(allChecked).every(v => v === true));
});
