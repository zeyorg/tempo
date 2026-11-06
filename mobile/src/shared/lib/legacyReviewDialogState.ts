// State for the app-controlled old-copy review dialog (TEM-326). Presentation waits for in-flight
// operations, coalesces re-list requests, and rejects actions captured under an earlier owner generation.

export type LegacyReviewOpenStep = { key: string; generation: number };

export type LegacyReviewDialogState = {
  generation: number;
  busy: number;
  open: LegacyReviewOpenStep | null;
  pendingRelist: boolean;
};

export type LegacyReviewAction = { generation: number; key: string };

export function initialLegacyReviewDialogState(): LegacyReviewDialogState {
  return { generation: 0, busy: 0, open: null, pendingRelist: false };
}

export function beginLegacyReviewOperation(state: LegacyReviewDialogState): LegacyReviewDialogState {
  return { ...state, busy: state.busy + 1 };
}

// Clears a pending re-list only when nothing is running and no step is open. Callers list copies once when relistNow is true.
export function takeLegacyReviewRelist(state: LegacyReviewDialogState): { state: LegacyReviewDialogState; relistNow: boolean } {
  const relistNow = state.pendingRelist && state.busy === 0 && state.open === null;
  return { state: relistNow ? { ...state, pendingRelist: false } : state, relistNow };
}

export function endLegacyReviewOperation(state: LegacyReviewDialogState): { state: LegacyReviewDialogState; relistNow: boolean } {
  return takeLegacyReviewRelist({ ...state, busy: Math.max(0, state.busy - 1) });
}

export function requestLegacyReviewRelist(state: LegacyReviewDialogState): LegacyReviewDialogState {
  return { ...state, pendingRelist: true };
}

// An owner, auth or adoption change closes any open step and makes every action captured before it stale.
export function advanceLegacyReviewGeneration(state: LegacyReviewDialogState): LegacyReviewDialogState {
  return { ...state, generation: state.generation + 1, open: null, pendingRelist: true };
}

// A listing started under an older generation, or while busy or another step is open, cannot present.
export function presentLegacyReviewStep(state: LegacyReviewDialogState, generation: number, key: string): LegacyReviewDialogState {
  if (generation !== state.generation || state.busy > 0 || state.open !== null) return state;
  return { ...state, open: { key, generation: state.generation } };
}

export function closeLegacyReviewStep(state: LegacyReviewDialogState): LegacyReviewDialogState {
  return { ...state, open: null };
}

export function isLegacyReviewActionCurrent(state: LegacyReviewDialogState, action: LegacyReviewAction): boolean {
  return state.open !== null
    && action.generation === state.generation
    && state.open.generation === action.generation
    && state.open.key === action.key;
}
