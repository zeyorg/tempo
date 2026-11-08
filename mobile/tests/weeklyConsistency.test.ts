import assert from 'assert';
import { getWeeklyConsistency, normalizeTrainingFrequency, recordTrainingFrequencyChange, getCalendarCommitmentHits } from '../src/shared/lib/weeklyConsistency';
import { SessionData } from '../src/shared/types';

function rep(iso: string): SessionData {
  const startTime = new Date(`${iso}T12:00:00`).getTime();
  return {
    id: iso,
    type: 'Focus',
    mode: 'Light',
    depth: 'Deep',
    startTime,
    endTime: startTime + 1_200_000,
    durationSeconds: 1_200,
    goal: 'weekly consistency rep',
  };
}

test('training frequency accepts 1-7 and normalizes invalid preferences', () => {
  for (let frequency = 1; frequency <= 7; frequency++) {
    assert.strictEqual(normalizeTrainingFrequency(frequency), frequency);
  }
  assert.strictEqual(normalizeTrainingFrequency(undefined), 3);
  assert.strictEqual(normalizeTrainingFrequency(Number.NaN), 3);
  assert.strictEqual(normalizeTrainingFrequency(0), 1);
  assert.strictEqual(normalizeTrainingFrequency(8), 7);
});

test('weekly consistency uses a local Monday-to-Sunday boundary and the planned target', () => {
  const now = new Date('2026-06-26T12:00:00').getTime(); // Friday
  const info = getWeeklyConsistency([
    rep('2026-06-21'),
    rep('2026-06-22'),
    rep('2026-06-24'),
    rep('2026-06-26'),
  ], { targetDays: 4, now });

  assert.strictEqual(info.daysTrainedThisWeek, 3);
  assert.strictEqual(info.daysElapsedThisWeek, 5);
  assert.strictEqual(info.label, 'This week: 3/4');
  assert.strictEqual(info.compactLabel, 'This week: 3/4');
});

test('weekly consistency defaults to three target days', () => {
  const now = new Date('2026-06-22T12:00:00').getTime(); // Monday
  const info = getWeeklyConsistency([], { targetDays: undefined, now });

  assert.strictEqual(info.daysElapsedThisWeek, 1);
  assert.strictEqual(info.targetDays, 3);
  assert.strictEqual(info.label, 'This week: 0/3');
});

test('weekly labels show both incomplete and complete four-day goals', () => {
  const now = new Date('2026-06-26T12:00:00').getTime();
  const twoDays = [rep('2026-06-22'), rep('2026-06-24')];
  const fourDays = [...twoDays, rep('2026-06-25'), rep('2026-06-26')];

  assert.strictEqual(
    getWeeklyConsistency(twoDays, { targetDays: 4, now }).compactLabel,
    'This week: 2/4',
  );
  assert.strictEqual(
    getWeeklyConsistency(fourDays, { targetDays: 4, now }).compactLabel,
    'This week: 4/4',
  );
});

test('an incomplete current week preserves the run of prior completed weeks', () => {
  const now = new Date('2026-06-26T12:00:00').getTime();
  const info = getWeeklyConsistency([
    rep('2026-06-08'),
    rep('2026-06-10'),
    rep('2026-06-12'),
    rep('2026-06-15'),
    rep('2026-06-17'),
    rep('2026-06-19'),
    rep('2026-06-22'),
    rep('2026-06-24'),
  ], { targetDays: 3, now });

  assert.strictEqual(info.consecutiveConsistentWeeks, 2);
  assert.strictEqual(info.label, 'This week: 2/3. 2 weeks consistent');
  assert.strictEqual(info.compactLabel, 'This week: 2/3');
});

test('the current week joins the run once its target is reached', () => {
  const now = new Date('2026-06-26T12:00:00').getTime();
  const info = getWeeklyConsistency([
    rep('2026-06-08'), rep('2026-06-10'), rep('2026-06-12'),
    rep('2026-06-15'), rep('2026-06-17'), rep('2026-06-19'),
    rep('2026-06-22'), rep('2026-06-24'), rep('2026-06-26'),
  ], { targetDays: 3, now });

  assert.strictEqual(info.consecutiveConsistentWeeks, 3);
  assert.strictEqual(info.label, 'This week: 3/3. 3 weeks consistent');
  assert.strictEqual(info.compactLabel, 'This week: 3/3');
});

test('weekly consistency keeps consecutive weeks across a DST boundary', () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = 'America/New_York';

  try {
    const now = new Date('2026-03-20T12:00:00').getTime();
    const info = getWeeklyConsistency([
      rep('2026-03-02'),
      rep('2026-03-04'),
      rep('2026-03-06'),
      rep('2026-03-09'),
      rep('2026-03-11'),
      rep('2026-03-13'),
      rep('2026-03-16'),
      rep('2026-03-18'),
      rep('2026-03-20'),
    ], { targetDays: 3, now });

    assert.strictEqual(info.daysTrainedThisWeek, 3);
    assert.strictEqual(info.daysElapsedThisWeek, 5);
    assert.strictEqual(info.consecutiveConsistentWeeks, 3);
    assert.strictEqual(info.label, 'This week: 3/3. 3 weeks consistent');
  } finally {
    if (previousTimezone === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = previousTimezone;
    }
  }
});

test('weekly consistency crosses month boundaries using local calendar days', () => {
  const now = new Date('2026-07-01T12:00:00').getTime();
  const info = getWeeklyConsistency([
    rep('2026-06-29'),
    rep('2026-06-30'),
    rep('2026-07-01'),
  ], { targetDays: 4, now });

  assert.strictEqual(info.daysTrainedThisWeek, 3);
  assert.strictEqual(info.compactLabel, 'This week: 3/4');
});

// F-103 (a): no history at all is byte-for-byte identical to the pre-fix
// behavior -- an account that has never changed its target sees no difference.
test('with no trainingFrequencyHistory, behavior is unchanged from a single scalar target', () => {
  const now = new Date('2026-06-26T12:00:00').getTime();
  const sessions = [
    rep('2026-06-08'), rep('2026-06-10'), rep('2026-06-12'),
    rep('2026-06-15'), rep('2026-06-17'), rep('2026-06-19'),
    rep('2026-06-22'), rep('2026-06-24'), rep('2026-06-26'),
  ];
  const withoutHistoryField = getWeeklyConsistency(sessions, { targetDays: 3, now });
  const withEmptyHistory = getWeeklyConsistency(sessions, { targetDays: 3, now, trainingFrequencyHistory: [] });

  assert.deepStrictEqual(withEmptyHistory, withoutHistoryField);
  assert.strictEqual(withoutHistoryField.consecutiveConsistentWeeks, 3);
});

// F-103's approved decision: a change made this week takes effect the NEXT
// calendar week, so this week's display and streak must keep the old target
// until that Monday. Display and evaluation always agree.
test('a new target takes effect the following calendar week, not the current one', () => {
  const changedAt = new Date('2026-06-18T12:00:00').getTime();
  const history = recordTrainingFrequencyChange(undefined, 3, 5, changedAt);
  const sessions = [rep('2026-06-15'), rep('2026-06-17')];
  const current = getWeeklyConsistency(sessions, { targetDays: 5, now: changedAt, trainingFrequencyHistory: history });
  assert.strictEqual(current.targetDays, 3);
  assert.strictEqual(current.compactLabel, 'This week: 2/3');
  const next = getWeeklyConsistency(sessions, { targetDays: 5, now: new Date('2026-06-22T12:00:00').getTime(), trainingFrequencyHistory: history });
  assert.strictEqual(next.targetDays, 5);
  assert.strictEqual(next.compactLabel, 'This week: 0/5');
});

test('a target change mid-history does not retroactively rewrite weeks before it took effect', () => {
  const sessions = [
    rep('2026-06-08'), rep('2026-06-10'), rep('2026-06-12'), // week of 06-08, 3 reps
    rep('2026-06-15'), rep('2026-06-17'), rep('2026-06-19'), rep('2026-06-20'), rep('2026-06-21'), // changed week meets 5
    rep('2026-06-22'), rep('2026-06-24'), rep('2026-06-26'), // week of 06-22 (current), 3 reps
  ];
  // The change applies from the following Monday (06-22), not retroactively to
  // the week it was made in (06-15) nor to the completed week of 06-08.
  const changeMadeAt = new Date('2026-06-18T12:00:00').getTime();
  const history = recordTrainingFrequencyChange(undefined, 3, 5, changeMadeAt);

  const now = new Date('2026-06-26T12:00:00').getTime();
  const info = getWeeklyConsistency(sessions, { targetDays: 5, now, trainingFrequencyHistory: history });

  // The changed week meets five days, while the earlier week retains its target of three.
  assert.strictEqual(info.targetDays, 5);
  assert.strictEqual(info.daysTrainedThisWeek, 3);
  assert.strictEqual(info.consecutiveConsistentWeeks, 2);
  assert.strictEqual(info.label, 'This week: 3/5. 2 weeks consistent');
});

// Two trainingFrequency changes within the same calendar week share an effective date.
// recordTrainingFrequencyChange must dedupe at write time (overwrite the
// same-week entry) so there is never a same-key tie for the resolver's sort
// to break -- a stable sort over insertion order would otherwise pick the
// FIRST (superseded) change once that week becomes historical.
test('two trainingFrequency changes in the same week collapse to the later, final value', () => {
  const firstChangeAt = new Date('2026-06-15T09:00:00').getTime(); // Monday of week-of-06-15
  const secondChangeAt = new Date('2026-06-17T09:00:00').getTime(); // Wednesday, same week
  const afterFirst = recordTrainingFrequencyChange(undefined, 3, 5, firstChangeAt);
  const afterSecond = recordTrainingFrequencyChange(afterFirst, 3, 7, secondChangeAt);

  const sharedEffectiveWeekStart = afterFirst[afterFirst.length - 1].effectiveFromWeekStart;
  const entriesForThatWeek = afterSecond.filter(e => e.effectiveFromWeekStart === sharedEffectiveWeekStart);
  assert.strictEqual(entriesForThatWeek.length, 1, 'must not keep two competing entries for the same effective week');
  assert.strictEqual(entriesForThatWeek[0].targetDays, 7, 'the second, later change must win over the first');

  // End-to-end: once that week becomes historical, it must be walked against
  // the final target (7), not the superseded one (5).
  const now = new Date('2026-06-29T12:00:00').getTime(); // two weeks after the effective week (06-15)
  const info = getWeeklyConsistency([
    rep('2026-06-22'), rep('2026-06-23'), rep('2026-06-24'), rep('2026-06-25'), rep('2026-06-26'),
  ], { targetDays: 7, now, trainingFrequencyHistory: afterSecond });

  // 5 trained days clears the superseded target (5) but not the real final
  // one (7) -- a buggy tie-break would count this week as consistent.
  assert.strictEqual(info.consecutiveConsistentWeeks, 0);
});

// Effective week and later lookups use local calendar boundaries across DST.
test('a training-frequency change before US spring DST starts exactly at the following local Monday', () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = 'America/New_York';

  try {
    // 2026-03-08 is the US spring-forward transition (2am -> 3am), inside the
    // week of Mon 2026-03-02..Sun 2026-03-08. A change made in that week
    // takes effect at Mon 2026-03-09 00:00 local time -- the next calendar
    // week, never the current one.
    const changeMadeAt = new Date('2026-03-05T12:00:00').getTime(); // Thursday, before the transition
    const history = recordTrainingFrequencyChange(undefined, 3, 5, changeMadeAt);
    const expectedEffectiveMonday = new Date('2026-03-09T00:00:00').getTime();
    assert.strictEqual(
      history[history.length - 1].effectiveFromWeekStart,
      expectedEffectiveMonday,
      'effective timestamp must be exact local midnight on March 9',
    );

    // End-to-end proof: 4 trained days in the week of March 9 meets the OLD
    // target (3) but not the NEW one (5). If the effective timestamp were an
    // hour late, resolveTargetDaysForWeek's `<=` comparison against exact
    // local-midnight Monday would exclude the new-target entry from this
    // week entirely and silently keep applying the OLD target, which 4
    // trained days would incorrectly satisfy.
    const sessions = [
      rep('2026-03-09'), rep('2026-03-10'), rep('2026-03-11'), rep('2026-03-12'),
    ];
    const now = new Date('2026-03-13T12:00:00').getTime();
    const info = getWeeklyConsistency(sessions, { targetDays: 5, now, trainingFrequencyHistory: history });

    assert.strictEqual(info.daysTrainedThisWeek, 4);
    assert.strictEqual(info.targetDays, 5);
    assert.strictEqual(
      info.consecutiveConsistentWeeks,
      0,
      'the week of March 9 must already be evaluated against the NEW target (5), which 4 trained days does not meet',
    );
  } finally {
    if (previousTimezone === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = previousTimezone;
    }
  }
});

test('manual history counts while sub-60 reps remain excluded', () => {
  const now = new Date('2026-06-26T12:00:00').getTime();
  const manual = { ...rep('2026-06-22'), isManual: true };
  const tooShort = { ...rep('2026-06-24'), durationSeconds: 59 };
  const info = getWeeklyConsistency([manual, tooShort], { targetDays: 2, now });

  assert.strictEqual(info.daysTrainedThisWeek, 1);
  assert.strictEqual(info.compactLabel, 'This week: 1/2');
});


test('a stored next-week target stays pending until its Monday and then applies to both metrics', () => {
  const history = [
    { effectiveFromWeekStart: 0, targetDays: 3 },
    { effectiveFromWeekStart: new Date('2026-06-22T00:00:00').getTime(), targetDays: 5 },
  ];
  const sessions = [rep('2026-06-15'), rep('2026-06-16'), rep('2026-06-17')];
  const before = { targetDays: 5, now: new Date('2026-06-21T12:00:00').getTime(), trainingFrequencyHistory: history };
  const after = { ...before, now: new Date('2026-06-22T12:00:00').getTime() };

  // Week of 06-15 still evaluates against the old target (3): all three days met it.
  assert.strictEqual(getWeeklyConsistency(sessions, before).targetDays, 3);
  assert.strictEqual(getWeeklyConsistency(sessions, before).consecutiveConsistentWeeks, 1);
  assert.strictEqual(getCalendarCommitmentHits(sessions, before), 1);

  // The following Monday promotes the stored target (5) in both metrics.
  assert.strictEqual(getWeeklyConsistency(sessions, after).targetDays, 5);
  assert.strictEqual(getWeeklyConsistency(sessions, after).consecutiveConsistentWeeks, 1);
  assert.strictEqual(getCalendarCommitmentHits(sessions, after), 1);
});

test('commitment resolves each week from the same effective history as the streak', () => {
  const now = new Date('2026-06-24T12:00:00').getTime();
  // Change made Monday 06-22 -> effective 06-29; this week still targets 3.
  const history = recordTrainingFrequencyChange(undefined, 3, 2, new Date('2026-06-22T12:00:00').getTime());
  const sessions = [
    rep('2026-06-15'), rep('2026-06-17'), rep('2026-06-19'),
    rep('2026-06-22'), rep('2026-06-23'),
    rep('2026-06-29'), rep('2026-06-30'),
  ];
  assert.strictEqual(getCalendarCommitmentHits(sessions, { targetDays: 2, now, trainingFrequencyHistory: history }), 1);
  // The Monday after applies the lowered target to the new week.
  const nextWeek = new Date('2026-06-30T12:00:00').getTime();
  assert.strictEqual(getCalendarCommitmentHits(sessions, { targetDays: 2, now: nextWeek, trainingFrequencyHistory: history }), 2);
});


test('a lowered target applies from the following week and a later raise supersedes it', () => {
  const changedAt = new Date('2026-06-24T12:00:00').getTime(); // week of 06-22
  const sessions = [
    rep('2026-06-15'), rep('2026-06-17'), rep('2026-06-19'),
    rep('2026-06-22'), rep('2026-06-23'), rep('2026-06-24'),
    rep('2026-06-29'), rep('2026-06-30'),
  ];
  const nextWeek = new Date('2026-06-30T12:00:00').getTime();

  // The change week itself is untouched: it still evaluates at the old target.
  const lowered = recordTrainingFrequencyChange(undefined, 3, 2, changedAt);
  const duringChangeWeek = getWeeklyConsistency(sessions, { targetDays: 2, now: changedAt, trainingFrequencyHistory: lowered });
  assert.strictEqual(duringChangeWeek.targetDays, 3);
  assert.strictEqual(duringChangeWeek.consecutiveConsistentWeeks, 2);

  // From the following Monday the lowered target applies to that week.
  assert.strictEqual(
    getWeeklyConsistency(sessions, { targetDays: 2, now: nextWeek, trainingFrequencyHistory: lowered }).consecutiveConsistentWeeks,
    3,
  );

  // A second change in the same week replaces the pending entry rather than stacking.
  const raised = recordTrainingFrequencyChange(lowered, 2, 4, changedAt);
  const raisedInfo = getWeeklyConsistency(sessions, { targetDays: 4, now: nextWeek, trainingFrequencyHistory: raised });
  assert.strictEqual(raisedInfo.targetDays, 4);
  // The new week no longer clears the raised target, so the run stops there
  // and keeps the two earlier weeks that still meet their own targets.
  assert.strictEqual(raisedInfo.consecutiveConsistentWeeks, 2);
});

test('target history and repeated edits retain their calendar week after changing time zones', () => {
  const previousTimezone = process.env.TZ;
  try {
    process.env.TZ = 'America/Los_Angeles';
    const history = recordTrainingFrequencyChange(undefined, 3, 5, new Date('2026-06-18T12:00:00').getTime());
    process.env.TZ = 'Asia/Manila';
    const sessions = [rep('2026-06-15'), rep('2026-06-16'), rep('2026-06-17'), rep('2026-06-18')];
    const now = new Date('2026-06-24T12:00:00').getTime();
    // The week of 06-15 keeps its old target (3) even though the change was
    // recorded while that week was current in a different timezone.
    assert.strictEqual(getWeeklyConsistency(sessions, { targetDays: 5, now, trainingFrequencyHistory: history }).consecutiveConsistentWeeks, 1);
    assert.strictEqual(getCalendarCommitmentHits(sessions, { targetDays: 5, now, trainingFrequencyHistory: history }), 1);
    const edited = recordTrainingFrequencyChange(history, 5, 2, new Date('2026-06-19T12:00:00').getTime());
    assert.strictEqual(edited.length, 2);
    assert.strictEqual(getWeeklyConsistency(sessions, { targetDays: 2, now, trainingFrequencyHistory: edited }).consecutiveConsistentWeeks, 1);
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  }
});
