import { buildFocusTankBreakdown, formatSignedPoints, getFocusLoadSessionsForDay, getFocusTankCapacityFill } from '../src/shared/lib/focusTankBreakdown';
import { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function todayAt(hour: number, minute = 0) {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return date.getTime();
}

function session(overrides: Partial<SessionData>): SessionData {
  const startTime = overrides.startTime ?? todayAt(9);
  const durationSeconds = overrides.durationSeconds ?? 30 * 60;

  return {
    id: overrides.id || `session-${startTime}`,
    type: overrides.type || 'Focus',
    mode: overrides.mode || 'Moderate',
    depth: overrides.depth || 'Deep',
    startTime,
    endTime: startTime + durationSeconds * 1000,
    durationSeconds,
    targetDurationMinutes: overrides.targetDurationMinutes ?? Math.round(durationSeconds / 60),
    goal: overrides.goal || 'Test rep',
    pauses: [],
    ...overrides,
  };
}

test('focus tank breakdown sorts today rows and formats per-rep load deltas', () => {
  const now = Date.now();
  const yesterday = now - 24 * 60 * 60 * 1000;
  const rows = buildFocusTankBreakdown([
    session({ id: 'old', startTime: yesterday, endTime: yesterday + 20 * 60 * 1000 }),
    session({ id: 'tiny', startTime: todayAt(8), mode: 'Light', durationSeconds: 30 }),
    session({ id: 'urge', startTime: todayAt(8, 30), isEmergencyUrge: true, type: 'Focus', depth: 'Shallow', durationSeconds: 30 }),
    session({ id: 'intense', startTime: todayAt(11), mode: 'Intense', durationSeconds: 20 * 60 }),
    session({ id: 'light', startTime: todayAt(9), mode: 'Light', durationSeconds: 10 * 60 }),
    session({ id: 'recovery', startTime: todayAt(12), mode: 'Recovery', depth: 'Shallow', durationSeconds: 12 * 60 }),
  ], true, now).rows;

  assert.strictEqual(rows.length, 3);
  assert.strictEqual(rows[0].kind, 'rep');
  assert.strictEqual(rows[0].label, 'Rep 1 · 10m · Light');
  if (rows[0].kind === 'rep') {
    assert.strictEqual(rows[0].durationCost, 10);
    assert.strictEqual(rows[0].intensityDelta, -3);
    assert.strictEqual(rows[0].ratingsDelta, null);
    assert.strictEqual(rows[0].totalCost, 7);
  }

  assert.strictEqual(rows[1].kind, 'rep');
  assert.strictEqual(rows[1].label, 'Rep 2 · 20m · Deep');
  if (rows[1].kind === 'rep') {
    assert.strictEqual(rows[1].intensityDelta, 10);
    assert.strictEqual(rows[1].totalCost, 30);
  }

  assert.strictEqual(rows[2].kind, 'recovery');
  assert.strictEqual(rows[2].label, 'Recovery · -9 pts restored');
});

test('focus tank breakdown shows rating multiplier deltas', () => {
  const row = buildFocusTankBreakdown([
    session({
      id: 'rated',
      mode: 'Moderate',
      durationSeconds: 40 * 60,
      rating: {
        focus: 'Strong',
        energyAfter: 'Drained',
        distraction: 'Low',
      },
    }),
  ], true).rows[0];

  assert.strictEqual(row.kind, 'rep');
  if (row.kind === 'rep') {
    assert.strictEqual(row.durationCost, 40);
    assert.strictEqual(row.intensityDelta, null);
    assert.strictEqual(row.ratingsDelta, 8);
    assert.strictEqual(row.totalCost, 48);
  }
});

test('focus tank breakdown keeps one-minute light reps with tiny effort savings', () => {
  const row = buildFocusTankBreakdown([
    session({
      id: 'one-minute-light',
      mode: 'Light',
      durationSeconds: 60,
    }),
  ], true).rows[0];

  assert.strictEqual(row.kind, 'rep');
  if (row.kind === 'rep') {
    assert.strictEqual(row.durationCost, 1);
    assert.strictEqual(row.intensityDelta, 0);
    assert.ok(Math.abs(row.intensityDeltaRaw - -0.3) < 0.001);
    assert.strictEqual(row.totalCost, 1);
  }
});

test('focus tank breakdown hides sub-minute focus attempts and emergency urges', () => {
  const rows = buildFocusTankBreakdown([
    session({ id: 'short-light', mode: 'Light', durationSeconds: 59 }),
    session({ id: 'short-moderate', mode: 'Moderate', durationSeconds: 30 }),
    session({ id: 'emergency', isEmergencyUrge: true, type: 'Focus', depth: 'Shallow', durationSeconds: 30 }),
    session({ id: 'recovery', mode: 'Recovery', depth: 'Shallow', durationSeconds: 30 }),
  ], true).rows;

  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].kind, 'recovery');
});

// F-065: a Recovery row must apply the same 30%-of-positive-load cap
// calculateNetLoad already applies at the aggregate level, or the row can
// overstate what was actually restored and disagree with the header total.
test('a recovery row is capped to 30% of positive load, reconciling with the header total', () => {
  const breakdown = buildFocusTankBreakdown([
    session({ id: 'rep', mode: 'Moderate', startTime: todayAt(8), durationSeconds: 40 * 60 }), // raw load +40
    session({ id: 'recovery', mode: 'Recovery', depth: 'Shallow', startTime: todayAt(10), durationSeconds: 60 * 60 }), // raw load -45
  ], true);

  const recoveryRow = breakdown.rows.find(r => r.kind === 'recovery');
  assert.ok(recoveryRow && recoveryRow.kind === 'recovery');
  // Capped to 30% of the 40-point positive load (12), not the raw 45.
  assert.strictEqual((recoveryRow as { restoredPoints: number }).restoredPoints, 12);
  assert.strictEqual(recoveryRow!.label, 'Recovery · -12 pts restored');

  // The header's usedPoints (calculateNetLoad) must reconcile with the rows:
  // the 40-pt rep minus the same capped 12-pt recovery.
  assert.strictEqual(breakdown.usedPoints, 28);
});

test('a recovery row is not capped when its raw restoration is already under 30% of positive load', () => {
  const breakdown = buildFocusTankBreakdown([
    session({ id: 'rep', mode: 'Intense', startTime: todayAt(8), durationSeconds: 60 * 60 }), // raw load +90
    session({ id: 'recovery', mode: 'Recovery', depth: 'Shallow', startTime: todayAt(10), durationSeconds: 10 * 60 }), // raw load -7.5
  ], true);

  const recoveryRow = breakdown.rows.find(r => r.kind === 'recovery');
  assert.ok(recoveryRow && recoveryRow.kind === 'recovery');
  // Math.round(-7.5) rounds toward +Infinity in JS, i.e. -7, so the displayed
  // magnitude is 7 -- unchanged from the raw (uncapped) value since the cap
  // doesn't bind here.
  assert.strictEqual((recoveryRow as { restoredPoints: number }).restoredPoints, 7);
});

test('signed point formatting keeps zero neutral', () => {
  assert.strictEqual(formatSignedPoints(5), '+5 pts');
  assert.strictEqual(formatSignedPoints(-3), '-3 pts');
  assert.strictEqual(formatSignedPoints(0), '0 pts');
});

// F-008: `getFocusLoadSessionsForDay` used to compute `dayEnd = dayStart +
// 24h` in fixed milliseconds. 2026-03-08 is the US spring-forward transition
// in America/New_York, so that local calendar day is only 23 hours long --
// `dayStart + 24h` overshoots into the FIRST hour of the next calendar day
// (2026-03-09 01:00), wrongly scoping a session that starts there into
// 03-08's Focus Tank day.
test('a session in the first hour after a spring-forward day is not pulled into the prior (23h) day\'s window', () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = 'America/New_York';

  try {
    const dayStart = new Date(2026, 2, 8, 0, 0, 0, 0).getTime(); // local midnight, 2026-03-08
    const nextDayEarlySession = session({
      id: 'next-day-early',
      startTime: new Date(2026, 2, 9, 0, 30, 0, 0).getTime(), // local 00:30, 2026-03-09
    });

    const scoped = getFocusLoadSessionsForDay([nextDayEarlySession], dayStart);
    assert.strictEqual(scoped.length, 0, 'a session starting on 03-09 must not be scoped into 03-08');

    // Sanity: a session actually inside 03-08 (the short 23h day) is still included.
    const sameDaySession = session({ id: 'same-day', startTime: new Date(2026, 2, 8, 23, 0, 0, 0).getTime() });
    const includedSameDay = getFocusLoadSessionsForDay([sameDaySession], dayStart);
    assert.strictEqual(includedSameDay.length, 1);
  } finally {
    if (previousTimezone === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = previousTimezone;
    }
  }
});

test('focus tank capacity fill preserves threshold boundaries', () => {
  assert.deepStrictEqual(getFocusTankCapacityFill(60), { tier: 'good', color: '#5c8567', textColor: '#3d6648' });
  assert.deepStrictEqual(getFocusTankCapacityFill(59), { tier: 'warm', color: '#a37a4f', textColor: '#7a5533' });
  assert.deepStrictEqual(getFocusTankCapacityFill(30), { tier: 'warm', color: '#a37a4f', textColor: '#7a5533' });
  assert.deepStrictEqual(getFocusTankCapacityFill(29), { tier: 'low', color: '#c2380a', textColor: '#c2380a' });
  assert.deepStrictEqual(getFocusTankCapacityFill(0), { tier: 'low', color: '#c2380a', textColor: '#c2380a' });
});
