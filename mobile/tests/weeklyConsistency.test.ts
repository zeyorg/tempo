import assert from 'assert';
import { getWeeklyConsistency, normalizeTrainingFrequency, recordTrainingFrequencyChange } from '../src/shared/lib/weeklyConsistency';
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

// F-103 (b): raising the target mid-history must not retroactively rewrite
// weeks that came before the change's effective week.
test('a target change mid-history does not retroactively rewrite weeks before it took effect', () => {
  const sessions = [
    rep('2026-06-08'), rep('2026-06-10'), rep('2026-06-12'), // week of 06-08, 3 reps
    rep('2026-06-15'), rep('2026-06-17'), rep('2026-06-19'), // week of 06-15, 3 reps
    rep('2026-06-22'), rep('2026-06-24'), rep('2026-06-26'), // week of 06-22 (current), 3 reps
  ];
  // Change made mid-week-of-06-15 -- takes effect the NEXT calendar week
  // (06-22), never retroactively applied to 06-15 or 06-08.
  const changeMadeAt = new Date('2026-06-18T12:00:00').getTime();
  const history = recordTrainingFrequencyChange(undefined, 3, 5, changeMadeAt);

  const now = new Date('2026-06-26T12:00:00').getTime();
  const info = getWeeklyConsistency(sessions, { targetDays: 5, now, trainingFrequencyHistory: history });

  // Current week (06-22) is evaluated at the NEW target (5) and only has 3
  // reps, so it does not join the run -- but the two PRIOR weeks (06-08,
  // 06-15) must still evaluate against the OLD target (3), which they meet,
  // so the streak must be 2, not collapse to 0.
  assert.strictEqual(info.targetDays, 5);
  assert.strictEqual(info.daysTrainedThisWeek, 3);
  assert.strictEqual(info.consecutiveConsistentWeeks, 2);
  assert.strictEqual(info.label, 'This week: 3/5. 2 weeks consistent');
});

// F-103 review follow-up: two trainingFrequency changes made within the same
// calendar week both compute the same "next Monday" effective date.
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
  const now = new Date('2026-06-29T12:00:00').getTime(); // the week right after the effective week (06-22)
  const info = getWeeklyConsistency([
    rep('2026-06-22'), rep('2026-06-23'), rep('2026-06-24'), rep('2026-06-25'), rep('2026-06-26'),
  ], { targetDays: 7, now, trainingFrequencyHistory: afterSecond });

  // 5 trained days clears the superseded target (5) but not the real final
  // one (7) -- a buggy tie-break would count this week as consistent.
  assert.strictEqual(info.consecutiveConsistentWeeks, 0);
});

// F-103 merge-blocker fix: nextLocalWeekStart used to add a fixed 7*24h in
// milliseconds, which lands an hour AFTER local midnight on the effective
// Monday whenever that week spans a US spring-forward DST transition (that
// week is only 167 real hours long). setDate-based calendar arithmetic must
// land exactly at local midnight instead, matching previousLocalWeekStart's
// existing (already-correct) approach.
test('a training-frequency change made before US spring DST takes effect exactly at local midnight the following Monday, not an hour late', () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = 'America/New_York';

  try {
    // 2026-03-08 is the US spring-forward transition (2am -> 3am), inside the
    // week of Mon 2026-03-02..Sun 2026-03-08. A change made in that week must
    // take effect at exactly Mon 2026-03-09 00:00 local time.
    const changeMadeAt = new Date('2026-03-05T12:00:00').getTime(); // Thursday, before the transition
    const history = recordTrainingFrequencyChange(undefined, 3, 5, changeMadeAt);
    const expectedEffectiveMonday = new Date('2026-03-09T00:00:00').getTime();
    assert.strictEqual(
      history[history.length - 1].effectiveFromWeekStart,
      expectedEffectiveMonday,
      'effective timestamp must be exact local midnight on March 9, not an hour later',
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
