import { SessionData } from '../types';
import { todayKeyFromTime } from './dateTime';

/**
 * Serialize sessions to a CSV string.
 *
 * Columns: date, goal, duration_minutes, urges, returns, outcome, category
 *
 * - `date`             ISO date string of the session start (YYYY-MM-DD)
 * - `goal`             what the rep was for, or '' when absent
 * - `duration_minutes` actual elapsed minutes (rounded to 2 dp)
 * - `urges`            count of pause blocks with type === 'urge'
 * - `returns`          count of urge pauses that have returnedToFocusAtElapsedSeconds set
 * - `outcome`          'completed' | 'returned' | 'failed' | '' when not set
 * - `category`         rep category name, or '' when absent
 *
 * `goal` sits second because it is the column a human scans first — a CSV
 * without it cannot say what any rep was actually for, which is the whole
 * reason to open the export in a spreadsheet.
 */
export function serializeToCSV(sessions: SessionData[]): string {
  const header = 'date,goal,duration_minutes,urges,returns,outcome,category';
  if (sessions.length === 0) return header + '\n';

  const rows = sessions.map(s => {
    // Local calendar day, matching how the in-app Log screen buckets the same
    // session (`todayKeyFromTime` via logFilters.ts) -- not the UTC day, which
    // can disagree with the local day near local midnight (F-007).
    const date = todayKeyFromTime(s.startTime);
    const goal = csvEscape(s.goal ?? '');
    const durationMinutes = parseFloat((s.durationSeconds / 60).toFixed(2));
    const pauses = s.pauses ?? [];
    const urges = pauses.filter(p => p.type === 'urge').length;
    const returns = pauses.filter(
      p => p.type === 'urge' && p.returnedToFocusAtElapsedSeconds != null,
    ).length;
    const outcome = s.outcome ?? '';
    const category = csvEscape(s.category ?? '');
    return `${date},${goal},${durationMinutes},${urges},${returns},${outcome},${category}`;
  });

  return header + '\n' + rows.join('\n') + '\n';
}

/**
 * Serialize sessions to a JSON string — a direct array of SessionData objects.
 */
export function serializeToJSON(sessions: SessionData[]): string {
  return JSON.stringify(sessions, null, 2);
}

/** Neutralize spreadsheet formulas, then quote CSV syntax characters. */
function csvEscape(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return '"' + safe.replace(/"/g, '""') + '"';
  }
  return safe;
}
