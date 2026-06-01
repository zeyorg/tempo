import { createId } from '../../id';
import { SessionData, SessionRating, UserState } from '../types';
import { todayKeyFromTime } from './dateTime';

export function buildDevThreeDayState(base: UserState): UserState {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const at = (daysAgo: number, hour: number, minute = 0) => {
    const date = new Date(now - daysAgo * day);
    date.setHours(hour, minute, 0, 0);
    return date.getTime();
  };
  const session = (
    partial: Omit<SessionData, 'id' | 'rating' | 'startTime' | 'endTime'> & {
      daysAgo: number;
      hour: number;
      minute?: number;
      rating?: SessionRating;
    }
  ): SessionData => {
    const startTime = at(partial.daysAgo, partial.hour, partial.minute);
    return {
      id: createId(),
      startTime,
      endTime: startTime + partial.durationSeconds * 1000,
      rating: partial.rating || {
        effort: partial.outcome === 'failed' ? 'High' : 'Medium',
        focus: partial.outcome === 'failed' ? 'Poor' : partial.outcome === 'returned' ? 'Okay' : 'Strong',
        difficulty: partial.outcome === 'failed' ? 'Hard' : 'Normal',
        energyAfter: partial.mode === 'Recovery' ? 'Energized' : 'Stable',
        distraction: partial.outcome === 'failed' ? 'High' : 'Low',
      },
      ...partial,
    };
  };

  const dayOneCompleted = session({
    daysAgo: 2,
    hour: 9,
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    goal: 'Answer 10 practice questions',
    type: 'Active Recall',
    mode: 'Light',
    depth: 'Deep',
    outcome: 'completed',
    predictedEscapeRoute: 'Phone',
    actualEscapeRoute: 'None',
    unloggedEscape: 'No',
    reflectionTags: ['Clear goal', 'Good environment'],
    pauses: [],
  });
  const dayOneFailed = session({
    daysAgo: 2,
    hour: 14,
    durationSeconds: 7 * 60,
    targetDurationMinutes: 15,
    goal: 'Review weak topic notes',
    type: 'Reading',
    mode: 'Light',
    depth: 'Deep',
    outcome: 'failed',
    predictedEscapeRoute: 'Phone',
    actualEscapeRoute: 'Phone',
    unloggedEscape: 'Checked phone',
    earlyEndReason: 'Distracted',
    reflectionTags: ['Phone nearby', 'Too long'],
    pauses: [{ type: 'urge', startTime: at(2, 14, 3), durationSeconds: 30, pausedAtElapsedSeconds: 180, returnedToFocusAtElapsedSeconds: 210 }],
  });
  const dayTwoReturned = session({
    daysAgo: 1,
    hour: 10,
    durationSeconds: 18 * 60,
    targetDurationMinutes: 15,
    goal: 'Draft one section',
    type: 'Writing',
    mode: 'Light',
    depth: 'Deep',
    outcome: 'returned',
    predictedEscapeRoute: 'YouTube',
    actualEscapeRoute: 'None',
    unloggedEscape: 'No',
    reflectionTags: ['Hard task', 'Good momentum'],
    pauses: [{ type: 'urge', startTime: at(1, 10, 5), durationSeconds: 30, pausedAtElapsedSeconds: 300, returnedToFocusAtElapsedSeconds: 330 }],
  });
  const dayTwoManual = session({
    daysAgo: 1,
    hour: 16,
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    goal: 'Fix one small bug',
    type: 'Problem Solving',
    mode: 'Light',
    depth: 'Deep',
    outcome: 'completed',
    isManual: true,
    predictedEscapeRoute: 'Task switching',
    actualEscapeRoute: 'None',
    unloggedEscape: 'No',
    reflectionTags: ['Clear goal'],
    pauses: [],
  });
  const todayFailed = session({
    daysAgo: 0,
    hour: 9,
    durationSeconds: 10 * 60,
    targetDurationMinutes: 25,
    goal: 'Solve one hard problem',
    type: 'Problem Solving',
    mode: 'Moderate',
    depth: 'Deep',
    outcome: 'failed',
    predictedEscapeRoute: 'YouTube',
    actualEscapeRoute: 'YouTube',
    unloggedEscape: 'Switched tab/app',
    earlyEndReason: 'Distracted',
    reflectionTags: ['Hard task', 'Phone nearby'],
    pauses: [{ type: 'urge', startTime: at(0, 9, 4), durationSeconds: 30, pausedAtElapsedSeconds: 240, returnedToFocusAtElapsedSeconds: 270 }],
  });
  const todayRecovery = session({
    daysAgo: 0,
    hour: 10,
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    goal: 'Take a quiet walk and let attention reset',
    type: 'Walk',
    mode: 'Recovery',
    depth: 'Shallow',
    outcome: 'completed',
    actualEscapeRoute: 'None',
    unloggedEscape: 'No',
    pauses: [],
  });
  const todayEmergency = session({
    daysAgo: 0,
    hour: 13,
    durationSeconds: 30,
    targetDurationMinutes: 0,
    goal: 'Emergency urge surf',
    type: 'Admin',
    mode: 'Light',
    depth: 'Shallow',
    outcome: 'completed',
    isEmergencyUrge: true,
    actualEscapeRoute: 'Messages',
    unloggedEscape: 'Switched tab/app',
    pauses: [{ type: 'urge', startTime: at(0, 13), durationSeconds: 30, pausedAtElapsedSeconds: 0, returnedToFocusAtElapsedSeconds: 30 }],
  });

  // Week 6 (days 42–36) — beginner phase, short noisy reps
  const w6a = session({ daysAgo: 42, hour: 10, durationSeconds: 5 * 60, targetDurationMinutes: 10, goal: 'First attempt', type: 'Reading', mode: 'Light', depth: 'Shallow', outcome: 'failed', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'Phone', unloggedEscape: 'Checked phone', earlyEndReason: 'Distracted', pauses: [{ type: 'urge', startTime: at(42, 10, 3), durationSeconds: 30, pausedAtElapsedSeconds: 180, returnedToFocusAtElapsedSeconds: 210 }] });
  const w6b = session({ daysAgo: 41, hour: 11, durationSeconds: 8 * 60, targetDurationMinutes: 10, goal: 'Try again', type: 'Reading', mode: 'Light', depth: 'Shallow', outcome: 'returned', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [{ type: 'urge', startTime: at(41, 11, 4), durationSeconds: 30, pausedAtElapsedSeconds: 240, returnedToFocusAtElapsedSeconds: 270 }] });
  const w6c = session({ daysAgo: 40, hour: 9, durationSeconds: 10 * 60, targetDurationMinutes: 10, goal: 'Chapter 1', type: 'Reading', mode: 'Light', depth: 'Shallow', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w6d = session({ daysAgo: 38, hour: 14, durationSeconds: 4 * 60, targetDurationMinutes: 10, goal: 'Notes', type: 'Writing', mode: 'Light', depth: 'Shallow', outcome: 'failed', predictedEscapeRoute: 'YouTube', actualEscapeRoute: 'YouTube', unloggedEscape: 'Switched tab/app', earlyEndReason: 'Distracted', pauses: [{ type: 'urge', startTime: at(38, 14, 2), durationSeconds: 30, pausedAtElapsedSeconds: 120, returnedToFocusAtElapsedSeconds: 150 }] });
  const w6e = session({ daysAgo: 37, hour: 10, durationSeconds: 10 * 60, targetDurationMinutes: 10, goal: 'Practice questions', type: 'Active Recall', mode: 'Light', depth: 'Shallow', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });

  // Week 5 (days 35–29) — habit forming
  const w5a = session({ daysAgo: 35, hour: 9, durationSeconds: 10 * 60, targetDurationMinutes: 10, goal: 'Morning rep', type: 'Reading', mode: 'Light', depth: 'Deep', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w5b = session({ daysAgo: 34, hour: 10, durationSeconds: 7 * 60, targetDurationMinutes: 10, goal: 'Note review', type: 'Reading', mode: 'Light', depth: 'Deep', outcome: 'failed', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'Phone', unloggedEscape: 'Checked phone', earlyEndReason: 'Distracted', pauses: [{ type: 'urge', startTime: at(34, 10, 4), durationSeconds: 30, pausedAtElapsedSeconds: 240, returnedToFocusAtElapsedSeconds: 270 }] });
  const w5c = session({ daysAgo: 33, hour: 11, durationSeconds: 12 * 60, targetDurationMinutes: 15, goal: 'Flashcards', type: 'Active Recall', mode: 'Light', depth: 'Deep', outcome: 'returned', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [{ type: 'urge', startTime: at(33, 11, 5), durationSeconds: 30, pausedAtElapsedSeconds: 300, returnedToFocusAtElapsedSeconds: 330 }] });
  const w5d = session({ daysAgo: 32, hour: 9, durationSeconds: 15 * 60, targetDurationMinutes: 15, goal: 'Essay paragraph', type: 'Writing', mode: 'Light', depth: 'Deep', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w5e = session({ daysAgo: 31, hour: 15, durationSeconds: 10 * 60, targetDurationMinutes: 15, goal: 'Reading set', type: 'Reading', mode: 'Light', depth: 'Deep', outcome: 'failed', predictedEscapeRoute: 'Messages', actualEscapeRoute: 'Messages', unloggedEscape: 'Switched tab/app', earlyEndReason: 'Distracted', pauses: [{ type: 'urge', startTime: at(31, 15, 6), durationSeconds: 30, pausedAtElapsedSeconds: 360, returnedToFocusAtElapsedSeconds: 390 }] });
  const w5f = session({ daysAgo: 29, hour: 10, durationSeconds: 15 * 60, targetDurationMinutes: 15, goal: 'Problem set', type: 'Problem Solving', mode: 'Light', depth: 'Deep', outcome: 'completed', predictedEscapeRoute: 'YouTube', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });

  // Week 4 (days 28–22) — getting it
  const w4a = session({ daysAgo: 28, hour: 9, durationSeconds: 15 * 60, targetDurationMinutes: 15, goal: 'Active recall', type: 'Active Recall', mode: 'Light', depth: 'Deep', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w4b = session({ daysAgo: 27, hour: 10, durationSeconds: 15 * 60, targetDurationMinutes: 15, goal: 'Writing draft', type: 'Writing', mode: 'Light', depth: 'Deep', outcome: 'returned', predictedEscapeRoute: 'YouTube', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [{ type: 'urge', startTime: at(27, 10, 7), durationSeconds: 30, pausedAtElapsedSeconds: 420, returnedToFocusAtElapsedSeconds: 450 }] });
  const w4c = session({ daysAgo: 26, hour: 11, durationSeconds: 15 * 60, targetDurationMinutes: 15, goal: 'Quiz prep', type: 'Active Recall', mode: 'Light', depth: 'Deep', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w4d = session({ daysAgo: 25, hour: 9, durationSeconds: 18 * 60, targetDurationMinutes: 20, goal: 'Stretch goal', type: 'Problem Solving', mode: 'Moderate', depth: 'Deep', outcome: 'returned', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [{ type: 'urge', startTime: at(25, 9, 8), durationSeconds: 30, pausedAtElapsedSeconds: 480, returnedToFocusAtElapsedSeconds: 510 }] });
  const w4e = session({ daysAgo: 24, hour: 15, durationSeconds: 20 * 60, targetDurationMinutes: 20, goal: 'Afternoon block', type: 'Writing', mode: 'Moderate', depth: 'Deep', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w4f = session({ daysAgo: 22, hour: 10, durationSeconds: 17 * 60, targetDurationMinutes: 20, goal: 'Mock test', type: 'Active Recall', mode: 'Moderate', depth: 'Deep', outcome: 'failed', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'Phone', unloggedEscape: 'Checked phone', earlyEndReason: 'Distracted', pauses: [{ type: 'urge', startTime: at(22, 10, 10), durationSeconds: 30, pausedAtElapsedSeconds: 600, returnedToFocusAtElapsedSeconds: 630 }] });

  // Week 3 (days 21–15) — solid
  const w3a = session({ daysAgo: 21, hour: 9, durationSeconds: 20 * 60, targetDurationMinutes: 20, goal: 'Section study', type: 'Reading', mode: 'Moderate', depth: 'Deep', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w3b = session({ daysAgo: 20, hour: 10, durationSeconds: 20 * 60, targetDurationMinutes: 20, goal: 'Essay rewrite', type: 'Writing', mode: 'Moderate', depth: 'Deep', outcome: 'completed', predictedEscapeRoute: 'Task switching', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w3c = session({ daysAgo: 19, hour: 14, durationSeconds: 20 * 60, targetDurationMinutes: 20, goal: 'Hard problems', type: 'Problem Solving', mode: 'Moderate', depth: 'Deep', outcome: 'returned', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [{ type: 'urge', startTime: at(19, 14, 9), durationSeconds: 30, pausedAtElapsedSeconds: 540, returnedToFocusAtElapsedSeconds: 570 }] });
  const w3d = session({ daysAgo: 17, hour: 9, durationSeconds: 20 * 60, targetDurationMinutes: 20, goal: 'Reading chunk', type: 'Reading', mode: 'Moderate', depth: 'Deep', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w3e = session({ daysAgo: 16, hour: 11, durationSeconds: 15 * 60, targetDurationMinutes: 20, goal: 'Active recall set', type: 'Active Recall', mode: 'Moderate', depth: 'Deep', outcome: 'failed', predictedEscapeRoute: 'YouTube', actualEscapeRoute: 'YouTube', unloggedEscape: 'Switched tab/app', earlyEndReason: 'Distracted', pauses: [{ type: 'urge', startTime: at(16, 11, 6), durationSeconds: 30, pausedAtElapsedSeconds: 360, returnedToFocusAtElapsedSeconds: 390 }] });
  const w3f = session({ daysAgo: 15, hour: 10, durationSeconds: 20 * 60, targetDurationMinutes: 20, goal: 'Writing block', type: 'Writing', mode: 'Moderate', depth: 'Deep', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });

  // Week 2 history (days 14–8) — builds a realistic prior training arc
  const w2a = session({ daysAgo: 14, hour: 9, durationSeconds: 10 * 60, targetDurationMinutes: 10, goal: 'First rep', type: 'Reading', mode: 'Light', depth: 'Shallow', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w2b = session({ daysAgo: 13, hour: 10, durationSeconds: 10 * 60, targetDurationMinutes: 10, goal: 'Read chapter intro', type: 'Reading', mode: 'Light', depth: 'Shallow', outcome: 'completed', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w2c = session({ daysAgo: 12, hour: 9, durationSeconds: 8 * 60, targetDurationMinutes: 15, goal: 'Practice questions', type: 'Active Recall', mode: 'Light', depth: 'Deep', outcome: 'failed', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'Phone', unloggedEscape: 'Checked phone', earlyEndReason: 'Distracted', pauses: [{ type: 'urge', startTime: at(12, 9, 5), durationSeconds: 30, pausedAtElapsedSeconds: 300, returnedToFocusAtElapsedSeconds: 330 }] });
  const w2d = session({ daysAgo: 12, hour: 15, durationSeconds: 15 * 60, targetDurationMinutes: 15, goal: 'Summarise notes', type: 'Writing', mode: 'Light', depth: 'Deep', outcome: 'completed', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w2e = session({ daysAgo: 11, hour: 10, durationSeconds: 12 * 60, targetDurationMinutes: 15, goal: 'Flashcard review', type: 'Active Recall', mode: 'Light', depth: 'Deep', outcome: 'returned', predictedEscapeRoute: 'YouTube', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [{ type: 'urge', startTime: at(11, 10, 7), durationSeconds: 30, pausedAtElapsedSeconds: 420, returnedToFocusAtElapsedSeconds: 450 }] });
  const w2f = session({ daysAgo: 9, hour: 9, durationSeconds: 20 * 60, targetDurationMinutes: 20, goal: 'Essay outline', type: 'Writing', mode: 'Moderate', depth: 'Deep', outcome: 'completed', predictedEscapeRoute: 'Task switching', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w2g = session({ daysAgo: 9, hour: 14, durationSeconds: 15 * 60, targetDurationMinutes: 15, goal: 'Read assigned pages', type: 'Reading', mode: 'Light', depth: 'Deep', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w2h = session({ daysAgo: 8, hour: 10, durationSeconds: 18 * 60, targetDurationMinutes: 20, goal: 'Problem set warmup', type: 'Problem Solving', mode: 'Moderate', depth: 'Deep', outcome: 'returned', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [{ type: 'urge', startTime: at(8, 10, 9), durationSeconds: 30, pausedAtElapsedSeconds: 540, returnedToFocusAtElapsedSeconds: 570 }] });

  // Week 1 history (days 7–3) — reps getting longer and cleaner
  const w1a = session({ daysAgo: 7, hour: 9, durationSeconds: 20 * 60, targetDurationMinutes: 20, goal: 'Timed practice test', type: 'Active Recall', mode: 'Moderate', depth: 'Deep', outcome: 'completed', predictedEscapeRoute: 'YouTube', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w1b = session({ daysAgo: 6, hour: 10, durationSeconds: 15 * 60, targetDurationMinutes: 20, goal: 'Hard reading set', type: 'Reading', mode: 'Moderate', depth: 'Deep', outcome: 'failed', predictedEscapeRoute: 'Task switching', actualEscapeRoute: 'Task switching', unloggedEscape: 'Switched tab/app', earlyEndReason: 'Distracted', pauses: [{ type: 'urge', startTime: at(6, 10, 6), durationSeconds: 30, pausedAtElapsedSeconds: 360, returnedToFocusAtElapsedSeconds: 390 }] });
  const w1c = session({ daysAgo: 6, hour: 15, durationSeconds: 20 * 60, targetDurationMinutes: 20, goal: 'Comeback rep', type: 'Writing', mode: 'Moderate', depth: 'Deep', outcome: 'completed', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w1d = session({ daysAgo: 5, hour: 9, durationSeconds: 25 * 60, targetDurationMinutes: 25, goal: 'Full essay draft', type: 'Writing', mode: 'Moderate', depth: 'Deep', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w1e = session({ daysAgo: 5, hour: 15, durationSeconds: 20 * 60, targetDurationMinutes: 20, goal: 'Problem set', type: 'Problem Solving', mode: 'Moderate', depth: 'Deep', outcome: 'returned', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [{ type: 'urge', startTime: at(5, 15, 11), durationSeconds: 30, pausedAtElapsedSeconds: 660, returnedToFocusAtElapsedSeconds: 690 }] });
  const w1f = session({ daysAgo: 4, hour: 10, durationSeconds: 25 * 60, targetDurationMinutes: 25, goal: 'Review weak topics', type: 'Active Recall', mode: 'Moderate', depth: 'Deep', outcome: 'completed', predictedEscapeRoute: 'YouTube', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });
  const w1g = session({ daysAgo: 3, hour: 9, durationSeconds: 25 * 60, targetDurationMinutes: 25, goal: 'Mock test section', type: 'Active Recall', mode: 'Intense', depth: 'Deep', outcome: 'completed', actualEscapeRoute: 'None', unloggedEscape: 'No', pauses: [] });

  const shutdownDate = todayKeyFromTime(at(1, 18));
  return {
    ...base,
    trainingGoal: base.trainingGoal || 'Exam Prep',
    onboardingComplete: true,
    sessions: [
      w6a, w6b, w6c, w6d, w6e,
      w5a, w5b, w5c, w5d, w5e, w5f,
      w4a, w4b, w4c, w4d, w4e, w4f,
      w3a, w3b, w3c, w3d, w3e, w3f,
      w2a, w2b, w2c, w2d, w2e, w2f, w2g, w2h,
      w1a, w1b, w1c, w1d, w1e, w1f, w1g,
      dayOneCompleted, dayOneFailed, dayTwoReturned, dayTwoManual, todayFailed, todayRecovery, todayEmergency,
    ],
    shutdownNotes: [
      ...(base.shutdownNotes || []),
      { id: createId(), date: shutdownDate, firstTask: 'Start with 10 practice questions', openLoops: 'Phone was the easiest escape route.', createdAt: at(1, 18) },
    ],
  };
}

export function buildDevEmptyState(): UserState {
  return {
    trainingGoal: 'Exam Prep',
    sessions: [],
    shutdownNotes: [],
    onboardingComplete: true,
    lastShutdownDate: undefined,
  };
}