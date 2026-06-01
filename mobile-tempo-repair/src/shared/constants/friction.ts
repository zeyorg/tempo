import { EscapeRoute, FrictionAction } from '../types';

export const FRICTION_ACTIONS: FrictionAction[] = [
  { id: 'phone-across-room', route: 'Phone', kind: 'check', label: 'Put phone across the room', description: 'Make the first escape take a few extra steps.' },
  { id: 'phone-dnd', route: 'Phone', kind: 'check', label: 'Turn on Do Not Disturb' },
  { id: 'phone-check-time', route: 'Phone', kind: 'write', label: 'Decide the next phone check time' },

  { id: 'youtube-close-tabs', route: 'YouTube', kind: 'check', label: 'Close feed and video tabs' },
  { id: 'youtube-work-surface', route: 'YouTube', kind: 'write', label: 'Write the exact work surface to keep open' },
  { id: 'youtube-first-action', route: 'YouTube', kind: 'write', label: 'Write the exact first action' },

  { id: 'reddit-close-feeds', route: 'Reddit/X', kind: 'check', label: 'Close feed tabs' },
  { id: 'reddit-work-only', route: 'Reddit/X', kind: 'check', label: 'Open only the work surface' },
  { id: 'reddit-first-action', route: 'Reddit/X', kind: 'write', label: 'Write the exact first action' },

  { id: 'email-close-inbox', route: 'Email', kind: 'check', label: 'Close the inbox' },
  { id: 'email-silence', route: 'Email', kind: 'check', label: 'Silence inbox notifications' },
  { id: 'email-next-check', route: 'Email', kind: 'write', label: 'Write the next allowed check time' },

  { id: 'messages-silence', route: 'Messages', kind: 'check', label: 'Silence message alerts' },
  { id: 'messages-close', route: 'Messages', kind: 'check', label: 'Close chat windows' },
  { id: 'messages-next-check', route: 'Messages', kind: 'write', label: 'Write the next allowed reply time' },

  { id: 'switching-first-action', route: 'Task switching', kind: 'write', label: 'Write the exact first action' },
  { id: 'switching-done-enough', route: 'Task switching', kind: 'write', label: 'Define done enough for this rep' },
  { id: 'switching-hide-windows', route: 'Task switching', kind: 'check', label: 'Hide unrelated windows' },

  { id: 'anxiety-shrink-goal', route: 'Anxiety', kind: 'write', label: 'Shrink the goal to the smallest output' },
  { id: 'anxiety-first-physical', route: 'Anxiety', kind: 'write', label: 'Name the first physical action' },
  { id: 'anxiety-short-rep', route: 'Anxiety', kind: 'choose', label: 'Use a 5 or 10 minute target' },

  { id: 'fatigue-lower-duration', route: 'Fatigue', kind: 'choose', label: 'Lower the duration' },
  { id: 'fatigue-light-mode', route: 'Fatigue', kind: 'check', label: 'Choose Light mode or Reset' },
  { id: 'fatigue-training-recovery', route: 'Fatigue', kind: 'write', label: 'Decide: training or recovery?' },

  { id: 'zoning-task-visible', route: 'Zoning out', kind: 'check', label: 'Make the task visible' },
  { id: 'zoning-first-sentence', route: 'Zoning out', kind: 'write', label: 'Put the first action in one sentence' },
  { id: 'zoning-short-rep', route: 'Zoning out', kind: 'choose', label: 'Use a shorter rep' },

  { id: 'other-name-pull', route: 'Other', kind: 'write', label: 'Name what will pull you' },
  { id: 'other-make-harder', route: 'Other', kind: 'write', label: 'Make that escape 10 seconds harder' },
  { id: 'other-first-action', route: 'Other', kind: 'write', label: 'Write the exact first action' },
];

export function getFrictionActionsForRoute(route?: EscapeRoute): FrictionAction[] {
  if (!route || route === 'None') return [];
  return FRICTION_ACTIONS.filter(action => action.route === route);
}

export function getFrictionActionLabel(id?: string): string | undefined {
  return FRICTION_ACTIONS.find(action => action.id === id)?.label;
}
