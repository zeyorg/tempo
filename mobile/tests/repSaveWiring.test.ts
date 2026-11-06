import fs from 'fs';
import path from 'path';
import { createRepSaveHarness } from './repSaveHarness';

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
