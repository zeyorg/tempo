import type { RepOutcome, SessionData } from '../types';
import { nextSemanticEditTime } from './semanticEditClock';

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

export function applyRepEdits(session: SessionData, input: RepEditInput, now?: number): SessionData {
  const durationSeconds = totalMinutes(input.actualHours, input.actualMinutes) * 60;
  const targetMinutes = totalMinutes(input.targetHours, input.targetMinutes);

  return {
    ...session,
    goal: input.goal.trim(),
    durationSeconds,
    endTime: session.startTime + durationSeconds * 1_000,
    targetDurationMinutes: targetMinutes || undefined,
    outcome: input.outcome,
    updatedAt: now ?? nextSemanticEditTime(session.updatedAt),
  };
}
