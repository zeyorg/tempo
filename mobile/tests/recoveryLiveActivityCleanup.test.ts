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

test('both unfinished-rep choices run the shared activity cleanup before changing durable recovery state', () => {
  const appRootSource = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'app', 'AppRoot.tsx'),
    'utf8',
  );

  assert.match(appRootSource, /onReview=\{\(\) => \{\s*cleanUpActivity\(\);[\s\S]*?saveActiveRep\(\{/);
  assert.match(appRootSource, /onDiscard=\{\(\) => \{\s*cleanUpActivity\(\);[\s\S]*?saveActiveRep\(null\)/);
});
