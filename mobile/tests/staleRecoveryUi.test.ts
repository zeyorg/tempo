import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const promptSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'screens', 'UnfinishedRepScreen.tsx'), 'utf8');
const rateSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'screens', 'RateSessionScreen.tsx'), 'utf8');
const appRootSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'AppRoot.tsx'), 'utf8');

test('stale recovery prompt offers explicit review and discard choices', () => {
  assert.match(promptSource, /Unfinished rep found/);
  assert.match(promptSource, /Review and save/);
  assert.match(promptSource, /Discard/);
});

test('recovery-aware rating exposes name, actual duration, target, category, outcome, urges, and reflection', () => {
  for (const label of ['Name this rep', 'Duration', 'Target', 'Category', 'Outcome', 'Urges', 'Add reflection']) {
    assert.match(rateSource, new RegExp(label));
  }
  assert.match(rateSource, /recoveredFromStaleRep/);
  assert.match(rateSource, /targetDurationMinutes: editedTargetMinutes \|\| undefined/);
  assert.match(rateSource, /const candidate = isRecoveredRep \? recoveredSessionForOutcome : sessionForOutcome/);
});

test('stale prompt remains durable until review or discard and both choices clean up native activity state', () => {
  const staleBranch = appRootSource.slice(
    appRootSource.indexOf('if (isSessionTooStaleToResume'),
    appRootSource.indexOf('const pendingAction = persisted.liveActivityId'),
  );
  assert.match(staleBranch, /setStaleRecovery\(persisted\)/);
  assert.doesNotMatch(staleBranch, /saveActiveRep\(null\)/);
  assert.match(appRootSource, /screen: 'rate'/);
  assert.match(appRootSource, /cleanUpActivity\(\);[\s\S]*saveActiveRep\(null\)/);
});

test('recovered manual history cannot trigger the first-live-rep celebration, but does sync challenge progress', () => {
  assert.match(appRootSource, /const isFirstQualifyingRep =[\s\S]*!savedSession\.isManual/);
  // F-087: a recovered stale rep must run the same syncChallengeProgress
  // every other save path already runs, not a hardcoded newlyCompleted: [].
  assert.doesNotMatch(appRootSource, /savedSession\.recoveredFromStaleRep[\s\S]{0,80}newlyCompleted: \[\]/);
  assert.match(appRootSource, /const \{ state: synced, newlyCompleted \} = syncChallengeProgress\(withSession\)/);
});
