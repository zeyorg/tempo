import { buildFocusTankBreakdown, formatSignedPoints, getFocusTankCapacityFill } from '../src/shared/lib/focusTankBreakdown';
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
    type: overrides.type || 'Problem Solving',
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
    session({ id: 'urge', startTime: todayAt(8, 30), isEmergencyUrge: true, type: 'Admin', depth: 'Shallow', durationSeconds: 30 }),
    session({ id: 'intense', startTime: todayAt(11), mode: 'Intense', durationSeconds: 20 * 60 }),
    session({ id: 'light', startTime: todayAt(9), mode: 'Light', durationSeconds: 10 * 60 }),
    session({ id: 'recovery', startTime: todayAt(12), mode: 'Recovery', depth: 'Shallow', durationSeconds: 12 * 60 }),
  ], now).rows;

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
  ]).rows[0];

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
  ]).rows[0];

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
    session({ id: 'emergency', isEmergencyUrge: true, type: 'Admin', depth: 'Shallow', durationSeconds: 30 }),
    session({ id: 'recovery', mode: 'Recovery', depth: 'Shallow', durationSeconds: 30 }),
  ]).rows;

  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].kind, 'recovery');
});

test('signed point formatting keeps zero neutral', () => {
  assert.strictEqual(formatSignedPoints(5), '+5 pts');
  assert.strictEqual(formatSignedPoints(-3), '-3 pts');
  assert.strictEqual(formatSignedPoints(0), '0 pts');
});

test('focus tank capacity fill preserves threshold boundaries', () => {
  assert.deepStrictEqual(getFocusTankCapacityFill(60), { tier: 'good', color: '#5c8567' });
  assert.deepStrictEqual(getFocusTankCapacityFill(59), { tier: 'warm', color: '#a37a4f' });
  assert.deepStrictEqual(getFocusTankCapacityFill(30), { tier: 'warm', color: '#a37a4f' });
  assert.deepStrictEqual(getFocusTankCapacityFill(29), { tier: 'low', color: '#c2380a' });
  assert.deepStrictEqual(getFocusTankCapacityFill(0), { tier: 'low', color: '#c2380a' });
});
