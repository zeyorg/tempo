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
    type: 'Problem Solving',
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
  const pb = detectPersonalBest(prior, fresh);
  assert.ok(pb && pb.kind === 'fuse', `expected fuse PR, got ${pb?.kind ?? 'null'}`);
  assert.strictEqual(pb.label, 'Longest first urge yet');
  assert.strictEqual(pb.detail, 'You held off the first urge until minute 9.');
});

test('matching the previous best fuse is not a personal best', () => {
  // outcome 'completed' keeps these from also counting as comebacks, isolating the fuse tie.
  const prior = [baseSession({ outcome: 'completed', pauses: [urgeAtMinute(6)] })];
  const fresh = baseSession({ outcome: 'completed', pauses: [urgeAtMinute(6)] });
  assert.strictEqual(detectPersonalBest(prior, fresh), null);
});

test('the very first rep with an urge is not retroactively a PR', () => {
  const fresh = baseSession({ outcome: 'completed', pauses: [urgeAtMinute(5)] });
  assert.strictEqual(detectPersonalBest([], fresh), null);
});

test('a longer clean rep than before sets a clean personal best', () => {
  const prior = [baseSession({ outcome: 'completed', durationSeconds: 15 * 60, targetDurationMinutes: 15 })];
  const fresh = baseSession({ outcome: 'completed', durationSeconds: 22 * 60, targetDurationMinutes: 20 });
  const pb = detectPersonalBest(prior, fresh);
  assert.ok(pb && pb.kind === 'clean', `expected clean PR, got ${pb?.kind ?? 'null'}`);
});

test('a second comeback in one day sets a returns personal best', () => {
  const now = Date.now();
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
  const pb = detectPersonalBest(prior, fresh);
  assert.ok(pb && pb.kind === 'returns', `expected returns PR, got ${pb?.kind ?? 'null'}`);
});

test('getPersonalRecords returns nothing for an account with no countable reps', () => {
  assert.deepStrictEqual(getPersonalRecords([]), []);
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
