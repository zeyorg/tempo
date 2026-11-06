import type { SessionData, UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const rep: SessionData = {
  id: 'rep-1', type: 'Focus', mode: 'Moderate', depth: 'Deep',
  startTime: 1, endTime: 61, durationSeconds: 60, goal: 'Focus',
  reflectionTags: ['Focused'],
};
const state = (): UserState => ({ sessions: [], onboardingComplete: true });
const merge: typeof import('../src/shared/lib/repSaveMerge').mergeRepSave = (...args) =>
  require('../src/shared/lib/repSaveMerge').mergeRepSave(...args);

test('rep save preserves a tag added after capture', () => {
  const captured = state();
  const latest: UserState = { ...captured, preferences: { customReflectionTags: ['Novel tag'] } };
  const result = merge(latest, 'owner-a', 'owner-a', rep);
  assert.equal(result.status, 'merged');
  if (result.status === 'merged') {
    assert.deepStrictEqual(result.state.preferences?.customReflectionTags, ['Novel tag']);
    assert.deepStrictEqual(result.state.sessions, [rep]);
  }
});

test('rep save adds one rep without losing other reps or notes', () => {
  const other = { ...rep, id: 'other', reflectionNote: 'keep' };
  const latest = { ...state(), sessions: [other] };
  const result = merge(latest, null, null, rep);
  assert.equal(result.status, 'merged');
  if (result.status === 'merged') assert.deepStrictEqual(result.state.sessions, [other, rep]);
});

test('identical retry returns the latest state unchanged', () => {
  const latest = { ...state(), sessions: [{ ...rep, reflectionTags: ['Focused'] }] };
  const result = merge(latest, 'owner-a', 'owner-a', { ...rep });
  assert.equal(result.status, 'unchanged');
  if (result.status === 'unchanged') assert.strictEqual(result.state, latest);
});

test('different content with the same ID refuses the merge', () => {
  const latest = { ...state(), sessions: [{ ...rep, goal: 'Other' }] };
  assert.deepStrictEqual(merge(latest, 'owner-a', 'owner-a', rep), { status: 'conflict' });
});

test('changed owner refuses the merge even on a matching retry', () => {
  const latest = { ...state(), sessions: [rep] };
  assert.deepStrictEqual(merge(latest, 'owner-a', 'owner-b', rep), { status: 'owner-changed' });
});

test('rep save refuses a rep deleted in the latest account state', () => {
  const latest = { ...state(), sessionTombstones: [{ id: rep.id, deletedAt: 100 }] };
  const before = JSON.stringify(latest);
  assert.deepStrictEqual(merge(latest, 'owner-a', 'owner-a', rep), { status: 'conflict' });
  assert.strictEqual(JSON.stringify(latest), before);
});

test('rep save respects the latest account history reset cutoff', () => {
  const latest = { ...state(), sessionHistoryResetAt: 100 };
  for (const startTime of [99, 100]) {
    assert.deepStrictEqual(merge(latest, 'owner-a', 'owner-a', { ...rep, startTime }), { status: 'conflict' });
  }
  assert.strictEqual(merge(latest, 'owner-a', 'owner-a', { ...rep, startTime: 101 }).status, 'merged');
});

test('an unrelated deletion does not block saving a new rep', () => {
  const latest = { ...state(), sessionTombstones: [{ id: 'another-rep', deletedAt: 100 }] };
  const result = merge(latest, 'owner-a', 'owner-a', rep);
  assert.strictEqual(result.status, 'merged');
  if (result.status === 'merged') {
    assert.deepStrictEqual(result.state.sessions, [rep]);
    assert.deepStrictEqual(result.state.sessionTombstones, latest.sessionTombstones);
  }
});

test('merging creates a new state without mutating either input', () => {
  const latest = state();
  const inputRep = { ...rep, reflectionTags: [...rep.reflectionTags!] };
  const before = JSON.stringify({ latest, inputRep });
  Object.freeze(latest.sessions);
  Object.freeze(latest);
  Object.freeze(inputRep.reflectionTags);
  Object.freeze(inputRep);
  const result = merge(latest, null, null, inputRep);
  assert.equal(result.status, 'merged');
  if (result.status === 'merged') {
    assert.notStrictEqual(result.state, latest);
    assert.notStrictEqual(result.state.sessions, latest.sessions);
  }
  assert.equal(JSON.stringify({ latest, inputRep }), before);
});


test('publication refuses a changed owner', () => {
  const { decideRepSavePublication } = require('../src/shared/lib/repSaveMerge');
  assert.equal(decideRepSavePublication({ writtenOwnerId: 'owner-a', currentOwnerId: 'owner-b', boundaryInProgress: false, memoryChangedSinceMerge: false }), 'owner-changed');
});

test('publication refuses an active boundary', () => {
  const { decideRepSavePublication } = require('../src/shared/lib/repSaveMerge');
  assert.equal(decideRepSavePublication({ writtenOwnerId: 'owner-a', currentOwnerId: 'owner-a', boundaryInProgress: true, memoryChangedSinceMerge: false }), 'boundary');
});

test('publication merges again after memory changes', () => {
  const { decideRepSavePublication } = require('../src/shared/lib/repSaveMerge');
  assert.equal(decideRepSavePublication({ writtenOwnerId: 'owner-a', currentOwnerId: 'owner-a', boundaryInProgress: false, memoryChangedSinceMerge: true }), 'merge-again');
});

test('publication publishes stable memory', () => {
  const { decideRepSavePublication } = require('../src/shared/lib/repSaveMerge');
  assert.equal(decideRepSavePublication({ writtenOwnerId: 'owner-a', currentOwnerId: 'owner-a', boundaryInProgress: false, memoryChangedSinceMerge: false }), 'publish');
});

test('owner change beats an active boundary', () => {
  const { decideRepSavePublication } = require('../src/shared/lib/repSaveMerge');
  assert.equal(decideRepSavePublication({ writtenOwnerId: 'owner-a', currentOwnerId: 'owner-b', boundaryInProgress: true, memoryChangedSinceMerge: false }), 'owner-changed');
});

test('boundary beats a memory change', () => {
  const { decideRepSavePublication } = require('../src/shared/lib/repSaveMerge');
  assert.equal(decideRepSavePublication({ writtenOwnerId: 'owner-a', currentOwnerId: 'owner-a', boundaryInProgress: true, memoryChangedSinceMerge: true }), 'boundary');
});