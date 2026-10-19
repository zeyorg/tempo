import fs from 'fs';
import path from 'path';
import { cleanUpRecoveredLiveActivities } from '../src/shared/lib/recoveryLiveActivityCleanup';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('recovery cleanup consumes and ends the known activity before sweeping every orphan', () => {
  const calls: string[] = [];

  cleanUpRecoveredLiveActivities('known-activity', {
    consumePendingAction: activityId => {
      calls.push(`consume:${activityId}`);
    },
    endActivity: activityId => {
      calls.push(`end:${activityId}`);
    },
    endOrphanedActivities: keepActivityId => {
      calls.push(`sweep:${keepActivityId}`);
    },
  });

  assert.deepStrictEqual(calls, [
    'consume:known-activity',
    'end:known-activity',
    'sweep:null',
  ]);
});

test('recovery cleanup still sweeps every orphan when no known activity was persisted', () => {
  const calls: string[] = [];

  cleanUpRecoveredLiveActivities(null, {
    consumePendingAction: activityId => {
      calls.push(`consume:${activityId}`);
    },
    endActivity: activityId => {
      calls.push(`end:${activityId}`);
    },
    endOrphanedActivities: keepActivityId => {
      calls.push(`sweep:${keepActivityId}`);
    },
  });

  assert.deepStrictEqual(calls, ['sweep:null']);
});

test('unfinished-rep choices persist their decision before cleaning up native activity state', () => {
  const appRootSource = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'app', 'AppRoot.tsx'),
    'utf8',
  );
  const recoveryBranch = appRootSource.slice(
    appRootSource.indexOf("if (screen === 'unfinishedRep' && staleRecovery)"),
    appRootSource.indexOf("if (screen === 'onboarding')"),
  );
  const reviewStart = recoveryBranch.indexOf('const review = async () =>');
  const discardStart = recoveryBranch.indexOf('const discard = () =>');
  const review = recoveryBranch.slice(reviewStart, discardStart);
  const discard = recoveryBranch.slice(discardStart);

  assert.ok(reviewStart >= 0 && discardStart > reviewStart);
  assert.ok(review.indexOf('await writeActiveRep(reviewSnapshot)') < review.indexOf('cleanUpActivity()'));
  assert.ok(review.indexOf('cleanUpActivity()') < review.indexOf("navigate('rate')"));
  assert.ok(discard.indexOf('writeActiveRep(null)') < discard.indexOf('cleanUpActivity()'));
  assert.ok(discard.indexOf('cleanUpActivity()') < discard.indexOf("navigate('dashboard', 'back')"));
  // A failed persist must return before native cleanup or navigation.
  const reviewFailure = review.slice(review.indexOf('catch (error)'), review.indexOf('cleanUpActivity()'));
  assert.match(reviewFailure, /showActiveRepWriteFailure\(\);\s*return;/);
  // Discard cleans up only inside the successful write branch.
  assert.ok(discard.indexOf('.then(') < discard.indexOf('cleanUpActivity()'));
  assert.ok(discard.indexOf('cleanUpActivity()') < discard.indexOf('.catch('));
});
