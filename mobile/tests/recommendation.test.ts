import { getQuickRepDefaults, getRecommendedSession } from '../src/shared/lib/recommendation';
import { SessionData, UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const DAY_MS = 24 * 60 * 60 * 1000;

function session(overrides: Partial<SessionData> = {}): SessionData {
  return {
    id: `s-${Math.random()}`,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: Date.now(),
    endTime: Date.now() + 20 * 60 * 1000,
    durationSeconds: 20 * 60,
    targetDurationMinutes: 20,
    goal: 'Test',
    outcome: 'completed',
    ...overrides,
  };
}

function state(sessions: SessionData[]): UserState {
  return { sessions, onboardingComplete: true };
}

// F-140: DashboardScreen's primary CTA must read from getRecommendedSession
// (risk-aware), not getQuickRepDefaults (hardcoded-false signals) -- this
// pins the actual divergence between the two so a future edit can't
// accidentally re-collapse them back to the same output.
test('F-140: getRecommendedSession pulls back after an overestimated last rep while getQuickRepDefaults does not', () => {
  // 12 x 45m Deep reps (well clear of the recovery/failure thresholds, none
  // "today" so today's Focus Tank stays full) train stamina up through several
  // levels, establishing a recent-median base of 45m with a stamina ceiling
  // comfortably at or above it -- so the 0.7x overestimated-last cut (capped
  // at 25m) is not swallowed by the ceiling clamp the way a small base would be.
  const sessions: SessionData[] = Array.from({ length: 12 }, (_, i) =>
    session({
      startTime: Date.now() - (12 - i) * DAY_MS,
      durationSeconds: 45 * 60,
      targetDurationMinutes: 45,
      ...(i === 11 ? { earlyEndReason: 'Overestimated duration' as const } : {}),
    }),
  );

  const recommended = getRecommendedSession(state(sessions), true);
  const quickRep = getQuickRepDefaults(state(sessions), true);

  assert.notStrictEqual(recommended.kind, 'recovery', 'capacity/failures should not trigger recovery here');
  assert.ok(
    recommended.durationMinutes < quickRep.durationMinutes,
    `expected recommended (${recommended.durationMinutes}m) to pull back below quickRep (${quickRep.durationMinutes}m)`,
  );
  assert.strictEqual(recommended.mode, 'Light', 'overestimated-last must also force Light mode');
});

// F-141: the reason/why copy-selection priority must match the actual
// duration/mode computation's priority -- when ACWR>1.3 overreach protection
// is what actually reduced the number, the copy must say so, not fall
// through to the (copy-only, non-adjusting) "phone nearby" branch just
// because that tag also happened to be present.
test('F-141: overreach-protection copy wins over the phone-nearby copy when both signals are present', () => {
  const sessions: SessionData[] = [
    // Chronic baseline (outside the last 7 days): 4 x 20m reps over the prior 3 weeks.
    session({ startTime: Date.now() - 27 * DAY_MS, durationSeconds: 20 * 60 }),
    session({ startTime: Date.now() - 20 * DAY_MS, durationSeconds: 20 * 60 }),
    session({ startTime: Date.now() - 15 * DAY_MS, durationSeconds: 20 * 60 }),
    session({ startTime: Date.now() - 9 * DAY_MS, durationSeconds: 20 * 60 }),
    // Acute burst (last 7 days): 2 x 40m reps -- pushes ACWR well above 1.3.
    session({ startTime: Date.now() - 3 * DAY_MS, durationSeconds: 40 * 60 }),
    session({
      startTime: Date.now() - 1 * DAY_MS,
      durationSeconds: 40 * 60,
      // The most recent rep also carries a "Phone nearby" reflection tag,
      // but no "Too long" tag and no overestimated-last -- ACWR overreach
      // is the ONLY thing that actually altered the computed number.
      reflectionTags: ['Phone nearby'],
    }),
  ];

  const { reason, why } = getRecommendedSession(state(sessions), true);
  assert.ok(
    reason.includes('pushed hard recently'),
    `expected the ACWR overreach reason, got: ${reason}`,
  );
  assert.ok(
    why?.includes('acute load this week is higher'),
    `expected the ACWR overreach "why", got: ${why}`,
  );
  assert.ok(!reason.includes('phone face down'), 'phone-nearby copy must not win when overreach protection fired');
});

test('F-141: the phone-nearby copy still surfaces when it is the only signal present', () => {
  // Only 2 sessions total in the last 28 days -> getACWR's own "too little
  // history" guard returns the neutral 1.0, so ACWR cannot be what selects
  // the copy here -- isolating hasRecentPhone as the sole active signal.
  const sessions: SessionData[] = [
    session({ startTime: Date.now() - 10 * DAY_MS, durationSeconds: 20 * 60 }),
    session({ startTime: Date.now() - 1 * DAY_MS, durationSeconds: 20 * 60, reflectionTags: ['Phone nearby'] }),
  ];

  const { reason } = getRecommendedSession(state(sessions), true);
  assert.ok(reason.includes('phone face down'), `expected the phone-nearby reason, got: ${reason}`);
});
