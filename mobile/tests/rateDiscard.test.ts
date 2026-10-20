import fs from 'fs';
import path from 'path';
import { canDiscardRateRep } from '../src/shared/lib/rateDiscard';
import type { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const rateSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'screens', 'RateSessionScreen.tsx'), 'utf8');
const appRootSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'AppRoot.tsx'), 'utf8');

test('only an unsaved timer rep with no urge can be discarded from Rate', () => {
  const timerRep: Partial<SessionData> = { mode: 'Intense' };
  assert.equal(canDiscardRateRep(timerRep, false), true);
  // An urge is part of the rep's outcome; discarding it would erase an escape or return.
  assert.equal(canDiscardRateRep(timerRep, true), false);
  // Manual entries are discarded through Back, which asks first.
  assert.equal(canDiscardRateRep({ ...timerRep, isManual: true }, false), false);
  // Recovered and recovery-mode reps keep their own discard paths.
  assert.equal(canDiscardRateRep({ ...timerRep, recoveredFromStaleRep: true }, false), false);
  assert.equal(canDiscardRateRep({ ...timerRep, mode: 'Recovery' }, false), false);
  // An explicit Escaped or Returned outcome is a recorded result even without an urge; discard must not erase it.
  assert.equal(canDiscardRateRep({ ...timerRep, outcome: 'failed' }, false), false);
  assert.equal(canDiscardRateRep({ ...timerRep, outcome: 'returned' }, false), false);
  assert.equal(canDiscardRateRep({ ...timerRep, outcome: 'completed' }, false), true);
});

test('Rate Back keeps resuming timer reps, and only manual entries confirm before discarding', () => {
  assert.match(rateSource, /onPress=\{activeSession\.isManual \? \(\) => setConfirmBackVisible\(true\) : onBack\}/);
  assert.match(rateSource, /title="Discard this entry\?"/);
  assert.match(rateSource, /onConfirm=\{\(\) => \{ setConfirmBackVisible\(false\); onBack\(\); \}\}/);
});

test('Discard rep is offered only when allowed, confirmed before deleting, and Keep rep leaves it', () => {
  assert.match(rateSource, /const canDiscard = canDiscardRateRep\(activeSession, hadUrge\);/);
  assert.match(rateSource, /\{canDiscard && \(/);
  assert.match(rateSource, /title="Discard this rep\?"/);
  assert.match(rateSource, /cancelLabel="Keep rep"/);
  assert.match(rateSource, /onConfirm=\{\(\) => \{ setConfirmDiscardVisible\(false\); onDiscardRep\(\); \}\}/);
  assert.match(rateSource, /onCancel=\{\(\) => setConfirmDiscardVisible\(false\)\}/);
});

test('AppRoot discards a timer rep without resuming it, and keeps Back as resume', () => {
  const start = appRootSource.indexOf('onDiscardRep={() => {');
  assert.ok(start >= 0, 'onDiscardRep handler is missing from the Rate branch');
  const end = appRootSource.indexOf('        />', start);
  const handler = appRootSource.slice(start, end);
  assert.match(handler, /writeActiveRep\(null\)/);
  assert.match(handler, /setActiveSession\(null\)/);
  assert.match(handler, /setTimerResumeState\(undefined\)/);
  assert.match(handler, /navigate\('dashboard', 'back'\)/);
  // Negative check with a positive control: the discard must not resume the timer, while Back still does.
  assert.doesNotMatch(handler, /endTime: undefined/);
  const backStart = appRootSource.indexOf('onBack={() => {');
  assert.ok(backStart >= 0 && backStart < start, 'Back handler must sit above onDiscardRep');
  assert.ok(appRootSource.slice(backStart, start).includes('endTime: undefined'), 'Back should still resume timer reps');
});
