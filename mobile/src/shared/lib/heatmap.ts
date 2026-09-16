import { differenceInCalendarDays } from 'date-fns';
import { SessionData } from '../types';
import { todayKeyFromTime } from './dateTime';
import { isCountableFocusRep } from './trainingMetrics';

export interface HeatmapCell {
  date: Date;
  key: string;
  count: number;
  minutes: number;
}

export function getHeatmapCells(sessions: SessionData[], weeks = 14): HeatmapCell[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - (weeks * 7 - 1));
  // Align to Sunday
  start.setDate(start.getDate() - start.getDay());

  const counts: Record<string, { count: number; minutes: number }> = {};
  for (const s of sessions) {
    if (!isCountableFocusRep(s)) continue;
    const key = todayKeyFromTime(s.startTime);
    if (!counts[key]) counts[key] = { count: 0, minutes: 0 };
    counts[key].count += 1;
    counts[key].minutes += Math.round((s.durationSeconds || 0) / 60);
  }

  const cells: HeatmapCell[] = [];
  // Calendar-day count (date-fns `differenceInCalendarDays`), not elapsed
  // milliseconds divided by a fixed 24h -- the latter drifts by an hour
  // across a DST transition inside the window, producing one extra/missing
  // cell relative to the calendar-based `setDate` walk below (F-008).
  const totalDays = differenceInCalendarDays(today, start) + 1;
  for (let i = 0; i < totalDays; i += 1) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const stat = counts[key] || { count: 0, minutes: 0 };
    cells.push({ date: d, key, count: stat.count, minutes: stat.minutes });
  }
  return cells;
}

export function heatmapIntensity(count: number): number {
  if (count <= 0) return 0;
  if (count === 1) return 0.32;
  if (count === 2) return 0.55;
  if (count === 3) return 0.75;
  return 1;
}
