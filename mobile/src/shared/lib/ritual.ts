import { RitualItem, RitualState, UserPreferences } from '../types';

export const DEFAULT_FOCUS_RITUAL_ITEMS: RitualItem[] = [
  { id: 'dndOn', label: 'Do Not Disturb on', sub: 'Silence everything except what you choose.' },
  { id: 'distractingAppsClosed', label: 'Close distracting apps', sub: 'One task open. Nothing pulling your eyes.' },
  { id: 'deskCleared', label: 'Desk cleared', sub: 'Physical space reflects mental space.' },
  { id: 'threeBreaths', label: 'Take 3 deep breaths', sub: "Reset. You're stepping up to the bar." },
];

export const RESET_RITUAL_ITEMS: RitualItem[] = [
  { id: 'threeBreaths', label: 'Take one settling breath', sub: 'Downshift first. The next rep can wait.' },
];

// Pro users can replace the pre-rep checklist; free users (or a Pro user who never
// edited it) always see the default. An empty saved list still falls back to the
// default rather than showing a checklist with nothing to check.
export function getFocusRitualItems(preferences?: UserPreferences): RitualItem[] {
  const custom = preferences?.customRitualItems;
  return custom && custom.length > 0 ? custom : DEFAULT_FOCUS_RITUAL_ITEMS;
}

// Builds a RitualState keyed by item id, all set to the same checked value.
// Used both for the initial (all-unchecked) state and for "Skip ritual" (all-checked).
export function buildRitualState(items: RitualItem[], checked: boolean): RitualState {
  const state: RitualState = {};
  items.forEach(item => { state[item.id] = checked; });
  return state;
}
