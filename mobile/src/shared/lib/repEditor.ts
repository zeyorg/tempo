import type { PauseBlock, RepOutcome, SessionData } from '../types';
import { nextSemanticEditTime } from './semanticEditClock';
import { getRepStatus, guardCleanOutcome, refusedCleanFallback } from './trainingMetrics';

type RepEditInput = {
  goal: string;
  actualHours: string;
  actualMinutes: string;
  targetHours: string;
  targetMinutes: string;
  outcome: RepOutcome;
};

function wholeNumber(value: string) {
  return Math.max(0, Math.floor(Number(value) || 0));
}

function totalMinutes(hours: string, minutes: string) {
  return wholeNumber(hours) * 60 + wholeNumber(minutes);
}

export function splitRepMinutes(minutes: number) {
  const safeMinutes = Math.max(0, Math.round(minutes));
  return {
    hours: String(Math.floor(safeMinutes / 60)),
    minutes: String(safeMinutes % 60),
  };
}

// Keeps urge/pause timing inside the edited rep's own new bounds (F-066) --
// otherwise a shortened rep can retain a pause that "fires" after its own
// recomputed endTime, and RepTimeline has to silently clamp the dot to render it.
function clampPausesToDuration(pauses: PauseBlock[] | undefined, durationSeconds: number): PauseBlock[] | undefined {
  if (!pauses) return pauses;
  return pauses.map(pause => {
    if (pause.type === 'background') return pause;
    const pausedAt = typeof pause.pausedAtElapsedSeconds === 'number'
      ? Math.min(pause.pausedAtElapsedSeconds, durationSeconds)
      : pause.pausedAtElapsedSeconds;
    const returnedAt = typeof pause.returnedToFocusAtElapsedSeconds === 'number'
      ? Math.max(pausedAt ?? 0, Math.min(pause.returnedToFocusAtElapsedSeconds, durationSeconds))
      : pause.returnedToFocusAtElapsedSeconds;
    return { ...pause, pausedAtElapsedSeconds: pausedAt, returnedToFocusAtElapsedSeconds: returnedAt };
  });
}

export function applyRepEdits(session: SessionData, input: RepEditInput, now?: number): SessionData {
  const durationSeconds = totalMinutes(input.actualHours, input.actualMinutes) * 60;
  const targetMinutes = totalMinutes(input.targetHours, input.targetMinutes);

  const edited: SessionData = {
    ...session,
    goal: input.goal.trim(),
    durationSeconds,
    endTime: session.startTime + durationSeconds * 1_000,
    targetDurationMinutes: targetMinutes || undefined,
    pauses: clampPausesToDuration(session.pauses, durationSeconds),
  };

  return {
    ...edited,
    // A rep already read as Clean keeps the edit's outcome. A refused Clean is judged on the edited rep,
    // whose return can shorten with the duration, and never stays unset (an unset outcome can re-derive to Clean).
    outcome: getRepStatus(session) === 'completed'
      ? input.outcome
      : guardCleanOutcome(input.outcome, edited, refusedCleanFallback(session.outcome, edited, session.outcome === undefined)),
    updatedAt: now ?? nextSemanticEditTime(session.updatedAt),
  };
}
