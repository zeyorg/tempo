import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const appRootSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'AppRoot.tsx'), 'utf8');

test('F-030 follow-up: timer progress reports mirror into live React state, not just AsyncStorage', () => {
  const start = appRootSource.indexOf('const handleTimerProgressChange = useCallback');
  const end = appRootSource.indexOf('}, [activeSession]);', start);
  assert.notStrictEqual(start, -1, 'handleTimerProgressChange was not found');
  assert.notStrictEqual(end, -1, 'end of handleTimerProgressChange was not found');
  const body = appRootSource.slice(start, end);

  // Without these, navigating away from 'timer' and back within the same
  // app session (e.g. an interrupting password-reset deep link) remounts
  // TimerView from stale start-of-rep data and silently resets to 0:00.
  assert.match(body, /setActiveSession\(prev/);
  assert.match(body, /pauses: snapshot\.pauses/);
  assert.match(body, /setTimerResumeState\(\{/);
  assert.match(body, /repState: snapshot\.repState/);
  assert.match(body, /accumulatedMs: snapshot\.accumulatedMs/);
  assert.match(body, /runStartMs: snapshot\.runStartMs/);
  // saveActiveRep (AsyncStorage) must still happen -- this is additive, not
  // a replacement for the existing cold-relaunch durability path.
  assert.match(body, /saveActiveRep\(\{/);
});

test('F-053 follow-up: the tomorrows-task intent survives a Ritual -> Customize -> Ritual round trip', () => {
  // Ritual's onBack must capture the ref's value into planDraft BEFORE
  // resetting the ref -- otherwise there is nothing left to re-arm from.
  const wasFromIdx = appRootSource.indexOf('const wasFromTomorrowsTask = pendingSessionFromTomorrowsTaskRef.current;');
  assert.notStrictEqual(wasFromIdx, -1, 'Ritual onBack must read the ref into a local before resetting it');
  const refResetIdx = appRootSource.indexOf('pendingSessionFromTomorrowsTaskRef.current = false;', wasFromIdx);
  assert.ok(refResetIdx > wasFromIdx, 'the ref must be reset AFTER capturing its value, not before');
  const onBackBody = appRootSource.slice(wasFromIdx, appRootSource.indexOf('navigate(backToRecovery', wasFromIdx));
  assert.match(onBackBody, /fromTomorrowsTask: wasFromTomorrowsTask/);

  // PlanSession's onStart calls handleStartSession directly (never
  // handleResumeTomorrowsTask), so it must re-arm the ref itself from
  // planDraft, or the task is never cleared on the second attempt.
  const customizeStart = appRootSource.indexOf("if (screen === 'customize')");
  const customizeOnStart = appRootSource.slice(customizeStart, appRootSource.indexOf('onUpgrade=', customizeStart));
  assert.match(customizeOnStart, /if \(planDraft\?\.fromTomorrowsTask\) pendingSessionFromTomorrowsTaskRef\.current = true;/);

  // A category-management detour from Customize must not silently drop the
  // flag by overwriting planDraft without it.
  assert.match(customizeOnStart, /fromTomorrowsTask: planDraft\?\.fromTomorrowsTask \}\);/);
});
