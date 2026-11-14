import { detectPersonalBest, getPersonalRecords } from '../src/shared/lib/personalBests';
import { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

let seq = 0;
function baseSession(overrides: Partial<SessionData> = {}): SessionData {
  seq += 1;
  const start = Date.now() - seq * 60 * 60 * 1000;
  return {
    id: `s-${seq}`,
    type: 'Focus',
    mode: 'Light',
    depth: 'Shallow', // Shallow keeps stamina level flat so range never masks other PRs
    startTime: start,
    endTime: start + 15 * 60 * 1000,
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    goal: 'pb test rep',
    pauses: [],
    ...overrides,
  };
}

function urgeAtMinute(minute: number) {
  const elapsed = minute * 60;
  return {
    id: `u-${seq}-${minute}`,
    type: 'urge' as const,
    startTime: Date.now(),
    endTime: Date.now() + 1000,
    durationSeconds: 30,
    pausedAtElapsedSeconds: elapsed,
    returnedToFocusAtElapsedSeconds: elapsed + 30,
  };
}

test('a later first urge than ever sets a fuse personal best', () => {
  const prior = [baseSession({ pauses: [urgeAtMinute(4)] })];
  const fresh = baseSession({ pauses: [urgeAtMinute(9)] });
  const pb = detectPersonalBest(prior, fresh, true);
  assert.ok(pb && pb.kind === 'fuse', `expected fuse PR, got ${pb?.kind ?? 'null'}`);
  assert.strictEqual(pb.label, 'Longest first urge yet');
  assert.strictEqual(pb.detail, 'You held off the first urge until minute 9.');
});

test('matching the previous best fuse is not a personal best', () => {
  // outcome 'completed' keeps these from also counting as comebacks, isolating the fuse tie.
  const prior = [baseSession({ outcome: 'completed', pauses: [urgeAtMinute(6)] })];
  const fresh = baseSession({ outcome: 'completed', pauses: [urgeAtMinute(6)] });
  assert.strictEqual(detectPersonalBest(prior, fresh, true), null);
});

test('the very first rep with an urge is not retroactively a PR', () => {
  const fresh = baseSession({ outcome: 'completed', pauses: [urgeAtMinute(5)] });
  assert.strictEqual(detectPersonalBest([], fresh, true), null);
});

test('a longer clean rep than before sets a clean personal best', () => {
  const prior = [baseSession({ outcome: 'completed', durationSeconds: 15 * 60, targetDurationMinutes: 15 })];
  const fresh = baseSession({ outcome: 'completed', durationSeconds: 22 * 60, targetDurationMinutes: 20 });
  const pb = detectPersonalBest(prior, fresh, true);
  assert.ok(pb && pb.kind === 'clean', `expected clean PR, got ${pb?.kind ?? 'null'}`);
});

// DATA-01: a valid manual pause does not make a completed rep ineligible for the
// clean record, matching the Rate and Log Clean rule.
test('a completed rep with a valid pause can still set a clean personal best', () => {
  const prior = [baseSession({ outcome: 'completed', durationSeconds: 15 * 60, targetDurationMinutes: 15 })];
  const fresh = baseSession({
    outcome: 'completed',
    durationSeconds: 22 * 60,
    targetDurationMinutes: 20,
    pauses: [{ type: 'valid' as const, startTime: Date.now(), durationSeconds: 60 }],
  });
  const pb = detectPersonalBest(prior, fresh, true);
  const cleanRecord = getPersonalRecords([prior[0], fresh]).find(record => record.kind === 'clean');

  assert.ok(pb && pb.kind === 'clean', `expected clean PR, got ${pb?.kind ?? 'null'}`);
  assert.strictEqual(cleanRecord?.value, '22m');
});

test('a second comeback in one day sets a returns personal best', () => {
  // Pinned "now" (2026-01-15T14:00:00 local), not the real Date.now() -- an
  // unfixed clock made this test's pass/fail depend on how close to local
  // midnight it happened to run (subtracting hours could cross a day
  // boundary and put the two "same day" fixtures in different dayKey buckets).
  const now = new Date('2026-01-15T14:00:00').getTime();
  const sameDay = (h: number) => now - h * 60 * 60 * 1000;
  const returned = (start: number): SessionData =>
    baseSession({
      startTime: start,
      endTime: start + 15 * 60 * 1000,
      outcome: 'returned',
      pauses: [urgeAtMinute(3)],
    });
  const prior = [returned(sameDay(2))];
  const fresh = returned(sameDay(1));
  const pb = detectPersonalBest(prior, fresh, true);
  assert.ok(pb && pb.kind === 'returns', `expected returns PR, got ${pb?.kind ?? 'null'}`);
});

test('a comeback just after midnight does not combine with one just before -- different days', () => {
  const returned = (start: number): SessionData =>
    baseSession({
      startTime: start,
      endTime: start + 15 * 60 * 1000,
      outcome: 'returned',
      pauses: [urgeAtMinute(3)],
    });
  const beforeMidnight = returned(new Date('2026-01-15T23:59:00').getTime());
  const afterMidnight = returned(new Date('2026-01-16T00:01:00').getTime());
  const pb = detectPersonalBest([beforeMidnight], afterMidnight, true);
  assert.ok(!pb || pb.kind !== 'returns', `expected no returns PR across a day boundary, got ${pb?.kind ?? 'null'}`);
});

test('getPersonalRecords returns nothing for an account with no countable reps', () => {
  assert.deepStrictEqual(getPersonalRecords([]), []);
});

test('an emergency urge surf cannot create a personal best or record', () => {
  const surf = baseSession({
    isEmergencyUrge: true,
    outcome: 'completed',
    durationSeconds: 45 * 60,
    targetDurationMinutes: 45,
    pauses: [urgeAtMinute(30)],
  });

  assert.strictEqual(detectPersonalBest([], surf, true), null);
  assert.deepStrictEqual(getPersonalRecords([surf]), []);
});

test('a legacy Clean rep with an urge does not inflate the longest clean record', () => {
  const legacyClean = baseSession({
    outcome: 'completed',
    durationSeconds: 45 * 60,
    targetDurationMinutes: 45,
    pauses: [urgeAtMinute(30)],
  });
  const actualClean = baseSession({
    outcome: 'completed',
    durationSeconds: 25 * 60,
    targetDurationMinutes: 25,
    pauses: [],
  });

  const cleanRecord = getPersonalRecords([legacyClean, actualClean]).find(record => record.kind === 'clean');
  assert.ok(cleanRecord, 'a real Clean rep should still produce a record');
  assert.strictEqual(cleanRecord?.value, '25m');
});

test('a legacy Clean rep with a named escape route does not inflate the longest clean record', () => {
  const legacyCleanWithRoute = baseSession({
    outcome: 'completed',
    durationSeconds: 45 * 60,
    targetDurationMinutes: 45,
    actualEscapeRoute: 'Phone',
  });
  const actualClean = baseSession({
    outcome: 'completed',
    durationSeconds: 25 * 60,
    targetDurationMinutes: 25,
    pauses: [],
  });

  const cleanRecord = getPersonalRecords([legacyCleanWithRoute, actualClean]).find(record => record.kind === 'clean');
  assert.ok(cleanRecord, 'a real Clean rep should still produce a record');
  assert.strictEqual(cleanRecord?.value, '25m');
});

// F-130: manual/backfilled entries never happened live, so they must not set a
// fuse, clean, or returns record -- mirrors the existing !isManual guard in
// stamina.ts / urgeInsights.ts / logFilters.ts. The range record is unaffected
// because it already delegates to getStaminaTracking, which excludes manual
// sessions internally.
test('getPersonalRecords excludes manual entries from fuse and clean records', () => {
  const manualOnly = [
    baseSession({ isManual: true, outcome: 'completed', durationSeconds: 40 * 60, targetDurationMinutes: 40, pauses: [urgeAtMinute(30)] }),
  ];
  const records = getPersonalRecords(manualOnly);
  const byKind = Object.fromEntries(records.map(r => [r.kind, r]));
  assert.ok(!('fuse' in byKind), 'a manual-only session must not set a fuse record');
  assert.ok(!('clean' in byKind), 'a manual-only session must not set a clean record');
});

test('a manual/backfilled rep never fires the personal-best celebration itself (F-130)', () => {
  const manualFresh = baseSession({ isManual: true, outcome: 'completed', pauses: [urgeAtMinute(20)] });
  assert.strictEqual(detectPersonalBest([], manualFresh, true), null);
});

test('detectPersonalBest ignores a manual entry when computing the prior fuse record (F-130)', () => {
  const livePriorBest = baseSession({ outcome: 'completed', pauses: [urgeAtMinute(5)] });
  // An inflated manual prior must not raise the bar a live rep has to clear.
  const manualPrior = baseSession({ isManual: true, outcome: 'completed', pauses: [urgeAtMinute(30)] });
  const freshLive = baseSession({ outcome: 'completed', pauses: [urgeAtMinute(9)] });
  const pb = detectPersonalBest([livePriorBest, manualPrior], freshLive, true);
  assert.ok(pb && pb.kind === 'fuse', `expected a fuse PR ignoring the inflated manual prior, got ${pb?.kind ?? 'null'}`);
});

test('getPersonalRecords surfaces range, fuse and clean records with real values', () => {
  const sessions = [
    baseSession({ outcome: 'completed', durationSeconds: 15 * 60, targetDurationMinutes: 15 }),
    baseSession({ outcome: 'completed', durationSeconds: 18 * 60, targetDurationMinutes: 15, pauses: [urgeAtMinute(7)] }),
  ];
  const records = getPersonalRecords(sessions);
  const byKind = Object.fromEntries(records.map(r => [r.kind, r]));
  assert.ok('range' in byKind, 'expected a range record');
  assert.strictEqual(byKind.fuse?.label, 'Longest first urge');
  assert.strictEqual(byKind.fuse?.value, '7m');
  assert.strictEqual(byKind.clean?.value, '15m');
  assert.ok(records.length >= 3, `expected range, fuse, and clean records; got ${records.length}`);
});
