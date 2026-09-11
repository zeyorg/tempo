import { stampLocalProfileEdits } from '../src/shared/lib/profileEditClocks';
import { UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const base = (extra: Partial<UserState> = {}): UserState => ({
  sessions: [],
  onboardingComplete: true,
  ...extra,
});

test('local preference edits stamp only the keys that changed', () => {
  const previous = base({
    preferences: { notificationsEnabled: false, soundEnabled: true },
    syncMetadata: { preferenceUpdatedAt: { notificationsEnabled: 100, soundEnabled: 200 } },
  });
  const next = {
    ...previous,
    preferences: { ...previous.preferences, notificationsEnabled: true },
  };
  const stamped = stampLocalProfileEdits(previous, next, 500);
  assert.deepStrictEqual(stamped.syncMetadata?.preferenceUpdatedAt, {
    notificationsEnabled: 500,
    soundEnabled: 200,
  });
});

test('clearing Tomorrow is a durable edit and unrelated session changes add no profile clock', () => {
  const previous = base({
    tomorrowsTask: { text: 'Read', shutdownDate: '2026-09-11', createdAt: 100 },
    syncMetadata: { tomorrowsTaskUpdatedAt: 200 },
  });
  const cleared = stampLocalProfileEdits(previous, { ...previous, tomorrowsTask: undefined }, 500);
  assert.strictEqual(cleared.syncMetadata?.tomorrowsTaskUpdatedAt, 500);

  const sessionOnlyNext = { ...previous, sessions: [] };
  const sessionOnly = stampLocalProfileEdits(previous, sessionOnlyNext, 600);
  assert.strictEqual(sessionOnly, sessionOnlyNext);
  assert.strictEqual(sessionOnly.syncMetadata, previous.syncMetadata);
});

test('an incoming state carrying a different clock is trusted instead of restamped as local', () => {
  const previous = base({
    preferences: { notificationsEnabled: false },
    syncMetadata: { preferenceUpdatedAt: { notificationsEnabled: 100 } },
  });
  const incoming = base({
    preferences: { notificationsEnabled: true },
    syncMetadata: { preferenceUpdatedAt: { notificationsEnabled: 700 } },
  });
  assert.strictEqual(stampLocalProfileEdits(previous, incoming, 900), incoming);
});
