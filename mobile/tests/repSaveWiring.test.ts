import fs from 'fs';
import path from 'path';
import { createRepSaveHarness } from './repSaveHarness';
import { syncChallengeProgress } from '../src/shared/lib/challenges';
import { todayKey } from '../src/shared/lib/dateTime';

test('rep save merges live state inside the queued operation before writing', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('const handleSaveRating');
  const end = source.indexOf('const handleCompleteShutdown', start);
  assert.ok(start >= 0 && end > start);
  const save = source.slice(start, end);
  const queued = save.indexOf('persistenceBarrierRef.current.runExact(');
  const merge = save.indexOf('mergeRepSave(userStateRef.current', queued);
  const write = save.indexOf('await saveUserState(', queued);
  assert.ok(queued >= 0 && merge > queued && write > merge, 'live merge must precede the queued write');
});

test('terminal barrier refusal blocks the rating screen and keeps the active rep snapshot', async () => {
  const harness = createRepSaveHarness({ writes: ['terminal'] });
  const result = await harness.save();
  assert.strictEqual(result, 'blocked');
  assert.strictEqual(harness.barrier.hasTerminalError(), true);
  assert.deepStrictEqual(harness.calls.activeRepWrites, []);
  assert.strictEqual(harness.calls.sessionCleared, 0);
  assert.strictEqual(harness.calls.navigations, 0);
});

test('rep save checks owner and boundary before writing and gates publication after writing', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('const handleSaveRating');
  const end = source.indexOf('const handleCompleteShutdown', start);
  assert.ok(start >= 0 && end > start);
  const save = source.slice(start, end);
  const write = save.indexOf('await saveUserState(');
  const decisions = [...save.matchAll(/decideRepSavePublication\(/g)].map(match => match.index!);
  assert.ok(decisions.length >= 3, 'check at handler entry, before the write, and after the write');
  assert.ok(decisions[0] < decisions[1] && decisions[1] < write && decisions[2] > write);
  assert.ok(!save.slice(0, save.indexOf('if (!savedSession.isEmergencyUrge)')).includes('if (!isCurrentOperation()) return;'));
});

test('a confirmed rep with a stale rating screen retains challenge progress, first-rep flags and concurrent edits', async () => {
  const todayNoon = new Date();
  todayNoon.setHours(12, 0, 0, 0);
  const now = todayNoon.getTime();
  const userStateRef = { current: {
    sessions: [],
    preferences: { customReflectionTags: ['original'] } as Record<string, unknown>,
    activeChallenges: [{ id: 'starter-3day', startDate: todayKey(), progress: 0 }],
    onboardingComplete: true,
  } };
  let currentGeneration = true;
  let releaseWrite!: () => void;
  let enteredWrite!: () => void;
  const heldWrite = new Promise<void>(resolve => { releaseWrite = resolve; });
  const writeStarted = new Promise<void>(resolve => { enteredWrite = resolve; });
  const harness = createRepSaveHarness({ integration: {
    userStateRef,
    ratingOperationGuard: () => currentGeneration,
    activeSession: {
      id: 'rated-session', mode: 'Focus', durationSeconds: 600,
      startTime: now - 600_000, endTime: now,
      pauses: [], isManual: false, isEmergencyUrge: false, updatedAt: now - 600_000,
    },
    syncChallengeProgress,
    didSessionGoOverTarget: () => true,
    saveUserState: async () => { enteredWrite(); await heldWrite; },
    setUserStateRaw: (state: typeof userStateRef.current) => { userStateRef.current = state; },
  } });

  const saving = harness.save();
  await writeStarted;
  userStateRef.current = {
    ...userStateRef.current,
    preferences: { customReflectionTags: ['concurrent'] },
  };
  currentGeneration = false;
  releaseWrite();

  assert.strictEqual(await saving, 'saved-stopped');
  assert.strictEqual(harness.calls.sessionCleared, 0);
  assert.deepStrictEqual(userStateRef.current.sessions.map((session: { id: string }) => session.id), ['rated-session']);
  assert.deepStrictEqual(userStateRef.current.preferences.customReflectionTags, ['concurrent']);
  assert.strictEqual(userStateRef.current.preferences.hasFirstRealReturn, true);
  assert.strictEqual(userStateRef.current.preferences.hasSeenOvertimeReassurance, true);
  assert.strictEqual(userStateRef.current.activeChallenges[0].progress, 1);

  // The next persistence pass must not replace the confirmed side effects
  // with the pre-save in-memory copy.
  let nextPersisted: any;
  const next = createRepSaveHarness({ integration: {
    userStateRef,
    activeSession: {
      id: 'next-session', mode: 'Focus', durationSeconds: 600,
      startTime: now + 600_000, endTime: now + 1_200_000,
      pauses: [], isManual: false, isEmergencyUrge: false, updatedAt: now + 600_000,
    },
    syncChallengeProgress,
    saveUserState: async (state: unknown) => { nextPersisted = state; },
    setUserStateRaw: (state: typeof userStateRef.current) => { userStateRef.current = state; },
  } });
  await next.save();
  assert.deepStrictEqual(nextPersisted.sessions.map((session: { id: string }) => session.id), ['rated-session', 'next-session']);
  assert.deepStrictEqual(nextPersisted.preferences.customReflectionTags, ['concurrent']);
  assert.strictEqual(nextPersisted.preferences.hasFirstRealReturn, true);
  assert.strictEqual(nextPersisted.preferences.hasSeenOvertimeReassurance, true);
  assert.strictEqual(nextPersisted.activeChallenges[0].progress, 1);
});
