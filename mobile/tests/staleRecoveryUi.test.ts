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

// F2: an auto-picked Returned on a recovered rep is re-checked on every edit, and a preset Returned
// is re-checked once the user edits its urges (a removed urge leaves no return to count).
test('recovered reps re-check Returned on every edit, and an urge edit re-checks a preset (F2)', () => {
  assert.match(rateSource, /if \(isRecovery \|\| selectedOutcome !== 'returned' \|\| \(activeSession\.outcome === 'returned' && !outcomeManuallySetRef\.current\)\) return;/);
  assert.match(rateSource, /const changeRecoveredUrgeCount = \(delta: number\) => \{\s*setCleanRetired\(true\);\s*(?:\/\/[^\r\n]*\s*)?outcomeManuallySetRef\.current = true;/);
});

// A bare indexOf comparison passes when a marker is missing (-1 < n), so both markers must exist.
function assertInOrder(text: string, first: string, second: string): void {
  const a = text.indexOf(first);
  const b = text.indexOf(second);
  assert.ok(a >= 0 && b >= 0 && a < b, 'marker missing or out of order: ' + first + ' / ' + second);
}

test('stale prompt remains durable until review or discard and both choices clean up native activity state', () => {
  const staleBranch = appRootSource.slice(
    appRootSource.indexOf('if (isSessionTooStaleToResume'),
    appRootSource.indexOf('const pendingAction = persisted.liveActivityId'),
  );
  const recoveryBranch = appRootSource.slice(
    appRootSource.indexOf("if (screen === 'unfinishedRep' && staleRecovery)"),
    appRootSource.indexOf("if (screen === 'onboarding')"),
  );
  const reviewStart = recoveryBranch.indexOf('const review = async () =>');
  const discardStart = recoveryBranch.indexOf('const discard = () =>');
  const review = recoveryBranch.slice(reviewStart, discardStart);
  const discard = recoveryBranch.slice(discardStart);
  assert.match(staleBranch, /setStaleRecovery\(persisted\)/);
  assert.doesNotMatch(staleBranch, /writeActiveRep(?:WithNotice)?\(null\)/);
  assert.match(appRootSource, /screen: 'rate'/);
  assertInOrder(review, 'await writeActiveRep(reviewSnapshot)', 'cleanUpActivity()');
  assertInOrder(review, 'cleanUpActivity()', "navigate('rate')");
  assertInOrder(discard, 'writeActiveRep(null)', 'cleanUpActivity()');
  assertInOrder(discard, 'cleanUpActivity()', "navigate('dashboard', 'back')");
  // A failed persist must return before native cleanup or navigation.
  const reviewFailure = review.slice(review.indexOf('catch (error)'), review.indexOf('cleanUpActivity()'));
  assert.match(reviewFailure, /showActiveRepWriteFailure\(\);\s*return;/);
  // Discard cleans up only inside the successful write branch.
  assertInOrder(discard, '.then(', 'cleanUpActivity()');
  assertInOrder(discard, 'cleanUpActivity()', '.catch(');
});

test('recovered manual history cannot trigger the first-live-rep celebration, but does sync challenge progress', () => {
  assert.match(appRootSource, /const isFirstQualifyingRep =[\s\S]*!savedSession\.isManual/);
  // F-087: a recovered stale rep must run the same syncChallengeProgress
  // every other save path already runs, not a hardcoded newlyCompleted: [].
  assert.doesNotMatch(appRootSource, /savedSession\.recoveredFromStaleRep[\s\S]{0,80}newlyCompleted: \[\]/);
  assert.match(appRootSource, /const \{ state: synced, newlyCompleted \} = syncChallengeProgress\(withSession\)/);
});
