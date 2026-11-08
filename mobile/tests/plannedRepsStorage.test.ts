import { createUserStateStore, USER_STATE_KEY } from '../src/storage/userStateStore';
import type { PlannedRep, SessionData, UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

function backend() {
  const values = new Map<string, string>();
  return {
    values,
    storage: {
      getItem: async (key: string) => values.get(key) ?? null,
      getAllKeys: async () => [...values.keys()],
      setItem: async (key: string, value: string) => { values.set(key, value); },
      removeItem: async (key: string) => { values.delete(key); },
    },
  };
}

test('local profile storage relaunch preserves planned rows, tombstones, owner, and session plan references', async () => {
  const { storage, values } = backend();
  const plan: PlannedRep = {
    id: 'plan-local',
    dayKey: '2026-10-27',
    time: '09:05',
    goal: 'Write',
    durationMinutes: 25,
    mode: 'Moderate',
    depth: 'Deep',
    category: 'Study',
    predictedEscapeRoute: 'Phone',
    reminderEnabled: false,
    createdAt: 1_000,
    updatedAt: 3_000,
    deletedAt: 3_000,
  };
  const reference = { kind: 'one-off' as const, sourceId: plan.id, occurrenceDayKey: '2026-10-26' };
  const session: SessionData = {
    id: 'session-local',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: 1_000,
    endTime: 61_000,
    durationSeconds: 60,
    goal: 'Write',
    planReference: reference,
  };
  const state: UserState = { sessions: [session], plannedReps: [plan], onboardingComplete: true };
  await createUserStateStore(storage).save(state, 'account-a');

  const relaunched = await createUserStateStore(storage).load();
  assert.deepStrictEqual(relaunched, { state, ownerId: 'account-a' });
  assert.strictEqual(JSON.parse(values.get(USER_STATE_KEY)!).version, 2);
});
