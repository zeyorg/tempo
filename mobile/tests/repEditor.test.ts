import { applyRepEdits, splitRepMinutes } from '../src/shared/lib/repEditor';
import type { SessionData } from '../src/shared/types';
import { getRepStatus, hasMeaningfulReturn } from '../src/shared/lib/trainingMetrics';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const rep: SessionData = {
  id: 'rep',
  type: 'Focus',
  mode: 'Light',
  depth: 'Deep',
  startTime: 1_000,
  endTime: 601_000,
  durationSeconds: 10 * 60,
  targetDurationMinutes: 15,
  goal: 'Read',
  outcome: 'failed',
};

test('rep editor shows long durations as hours and minutes', () => {
  assert.deepStrictEqual(splitRepMinutes(629), { hours: '10', minutes: '29' });
});

test('rep editor saves duration, target, and outcome as one coherent rep update', () => {
  const updated = applyRepEdits(rep, {
    goal: 'Write outline',
    actualHours: '10',
    actualMinutes: '29',
    targetHours: '1',
    targetMinutes: '30',
    outcome: 'completed',
  });

  assert.strictEqual(updated.goal, 'Write outline');
  assert.strictEqual(updated.durationSeconds, 10 * 60 * 60 + 29 * 60);
  assert.strictEqual(updated.endTime, rep.startTime + updated.durationSeconds * 1_000);
  assert.strictEqual(updated.targetDurationMinutes, 90);
  assert.strictEqual(updated.outcome, 'completed');
});

test('rep editor stamps the semantic edit time', () => {
  const edited = applyRepEdits(rep, {
    goal: 'Edited',
    actualHours: '0',
    actualMinutes: '25',
    targetHours: '0',
    targetMinutes: '30',
    outcome: 'completed',
  }, 9_999);
  assert.strictEqual(edited.updatedAt, 9_999);
});

test('rep editor clears an optional target with zero hours and minutes', () => {
  const updated = applyRepEdits(rep, {
    goal: rep.goal,
    actualHours: '0',
    actualMinutes: '30',
    targetHours: '0',
    targetMinutes: '0',
    outcome: 'failed',
  });

  assert.strictEqual(updated.targetDurationMinutes, undefined);
});

// F-066: shortening actual time must not leave an urge "firing" after the
// rep's own newly recomputed end -- pauses/urge timing has to shrink with it.
test('rep editor clamps urge timing to a shortened actual duration', () => {
  const repWithUrge: SessionData = {
    ...rep,
    durationSeconds: 30 * 60,
    endTime: rep.startTime + 30 * 60 * 1_000,
    pauses: [
      { type: 'urge', startTime: rep.startTime + 25 * 60 * 1_000, durationSeconds: 50, pausedAtElapsedSeconds: 1500, returnedToFocusAtElapsedSeconds: 1550 },
    ],
  };

  const updated = applyRepEdits(repWithUrge, {
    goal: repWithUrge.goal,
    actualHours: '0',
    actualMinutes: '5',
    targetHours: '0',
    targetMinutes: '30',
    outcome: 'failed',
  });

  assert.strictEqual(updated.durationSeconds, 300);
  const urge = updated.pauses?.[0];
  assert.strictEqual(urge?.pausedAtElapsedSeconds, 300);
  assert.strictEqual(urge?.returnedToFocusAtElapsedSeconds, 300);
});

test('rep editor leaves in-bounds urge timing untouched when duration is extended', () => {
  const repWithUrge: SessionData = {
    ...rep,
    durationSeconds: 5 * 60,
    endTime: rep.startTime + 5 * 60 * 1_000,
    pauses: [
      { type: 'urge', startTime: rep.startTime + 60 * 1_000, durationSeconds: 30, pausedAtElapsedSeconds: 60, returnedToFocusAtElapsedSeconds: 90 },
    ],
  };

  const updated = applyRepEdits(repWithUrge, {
    goal: repWithUrge.goal,
    actualHours: '0',
    actualMinutes: '30',
    targetHours: '0',
    targetMinutes: '30',
    outcome: 'failed',
  });

  const urge = updated.pauses?.[0];
  assert.strictEqual(urge?.pausedAtElapsedSeconds, 60);
  assert.strictEqual(urge?.returnedToFocusAtElapsedSeconds, 90);
});

// TEM-318: Log's edit goes through applyRepEdits, which refuses Clean on a rep with an
// urge or a named escape route and keeps the stored outcome. A rep already saved as Clean stays Clean.
test('rep editor refuses Clean on a rep with an urge and keeps the stored outcome', () => {
  const repWithUrge: SessionData = {
    ...rep,
    outcome: 'returned',
    pauses: [{ type: 'urge', startTime: rep.startTime + 60 * 1_000, durationSeconds: 30, pausedAtElapsedSeconds: 60, returnedToFocusAtElapsedSeconds: 90 }],
  };
  const updated = applyRepEdits(repWithUrge, {
    goal: repWithUrge.goal,
    actualHours: '0',
    actualMinutes: '10',
    targetHours: '0',
    targetMinutes: '10',
    outcome: 'completed',
  });
  assert.strictEqual(updated.outcome, 'returned');
});

test('rep editor refuses Clean on a rep with a named escape route and keeps the stored outcome', () => {
  const repWithRoute: SessionData = { ...rep, outcome: 'failed', actualEscapeRoutes: ['Phone'] };
  const updated = applyRepEdits(repWithRoute, {
    goal: repWithRoute.goal,
    actualHours: '0',
    actualMinutes: '10',
    targetHours: '0',
    targetMinutes: '10',
    outcome: 'completed',
  });
  assert.strictEqual(updated.outcome, 'failed');
});

test('rep editor keeps a rep already saved as Clean Clean when it still has an urge', () => {
  const cleanWithUrge: SessionData = {
    ...rep,
    outcome: 'completed',
    pauses: [{ type: 'urge', startTime: rep.startTime + 60 * 1_000, durationSeconds: 30, pausedAtElapsedSeconds: 60, returnedToFocusAtElapsedSeconds: 90 }],
  };
  const updated = applyRepEdits(cleanWithUrge, {
    goal: cleanWithUrge.goal,
    actualHours: '0',
    actualMinutes: '10',
    targetHours: '0',
    targetMinutes: '10',
    outcome: 'completed',
  });
  assert.strictEqual(updated.outcome, 'completed');
});

// A legacy Clean rep has no stored outcome; its Clean is derived from the duration. A
// duration-only edit must keep it Clean instead of re-deriving it to Escaped.
test('a duration-only edit keeps a legacy derived-Clean rep Clean', () => {
  const legacyClean: SessionData = {
    ...rep,
    durationSeconds: 23 * 60,
    endTime: rep.startTime + 23 * 60 * 1_000,
    targetDurationMinutes: 25,
    outcome: undefined,
    pauses: [{ type: 'urge', startTime: rep.startTime + 22 * 60 * 1_000, durationSeconds: 30, pausedAtElapsedSeconds: 22 * 60 }],
  };
  assert.strictEqual(getRepStatus(legacyClean), 'completed');

  const edited = applyRepEdits(legacyClean, {
    goal: legacyClean.goal,
    actualHours: '0',
    actualMinutes: '20',
    targetHours: '0',
    targetMinutes: '25',
    outcome: 'completed',
  });
  assert.strictEqual(getRepStatus(edited), 'completed');
});

// A refused Clean on a legacy rep with no stored outcome must not fall back to unset, which re-derives to Clean.
test('a refused Clean on a legacy rep with a route lands on Escaped, not a re-derived Clean', () => {
  const legacyRoute: SessionData = {
    ...rep,
    durationSeconds: 15 * 60,
    endTime: rep.startTime + 15 * 60 * 1_000,
    targetDurationMinutes: 25,
    outcome: undefined,
    actualEscapeRoute: 'Email',
    pauses: [],
  };
  assert.strictEqual(getRepStatus(legacyRoute), 'failed');

  const edited = applyRepEdits(legacyRoute, {
    goal: legacyRoute.goal,
    actualHours: '0',
    actualMinutes: '24',
    targetHours: '0',
    targetMinutes: '25',
    outcome: 'completed',
  });
  assert.strictEqual(edited.outcome, 'failed');
  assert.strictEqual(getRepStatus(edited), 'failed');
});

// TEM-318: a refused Clean takes the return the edited rep has. Shortening a rep can end a return
// that was real before the edit, so the fallback must read the edited rep, not the pre-edit one.
test('a refused Clean takes the return the edited rep has, not the pre-edit return', () => {
  const urgeRep: SessionData = {
    ...rep,
    durationSeconds: 25 * 60,
    endTime: rep.startTime + 25 * 60 * 1_000,
    targetDurationMinutes: 25,
    outcome: undefined,
    pauses: [{ type: 'urge', startTime: rep.startTime + 600_000, durationSeconds: 30, pausedAtElapsedSeconds: 600, returnedToFocusAtElapsedSeconds: 1000 }],
  };
  assert.strictEqual(getRepStatus(urgeRep), 'returned');

  // Edited to 20 minutes: the return now runs 1000 s to 1200 s, 200 s, under the 300 s minimum.
  const edited = applyRepEdits(urgeRep, {
    goal: urgeRep.goal,
    actualHours: '0',
    actualMinutes: '20',
    targetHours: '0',
    targetMinutes: '25',
    outcome: 'completed',
  });
  assert.strictEqual(edited.outcome, 'failed');
});

test('a refused Clean preserves a stored Returned outcome after its edited return falls below the minimum', () => {
  const returnedRep: SessionData = {
    ...rep,
    durationSeconds: 25 * 60 - 1,
    endTime: rep.startTime + (25 * 60 - 1) * 1_000,
    targetDurationMinutes: 25,
    outcome: 'returned',
    pauses: [{ type: 'urge', startTime: rep.startTime + 1_000_000, durationSeconds: 30, pausedAtElapsedSeconds: 1000, returnedToFocusAtElapsedSeconds: 1030 }],
  };
  assert.strictEqual(hasMeaningfulReturn(returnedRep), true, 'the original rep has a meaningful post-urge return');

  const edited = applyRepEdits(returnedRep, {
    goal: returnedRep.goal,
    actualHours: '0',
    actualMinutes: '20',
    targetHours: '0',
    targetMinutes: '25',
    outcome: 'completed',
  });

  assert.strictEqual(edited.durationSeconds, 20 * 60);
  assert.strictEqual(hasMeaningfulReturn(edited), false, 'only 170 seconds remain after the edited return');
  assert.strictEqual(edited.outcome, 'returned');
  assert.strictEqual(getRepStatus(edited), 'returned');
});
