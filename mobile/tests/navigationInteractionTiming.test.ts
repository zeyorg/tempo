import { createInteractionTiming, createPendingInteraction } from '../src/shared/lib/interactionTiming';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('navigation timing follows event identity across repeated destinations, no-ops and unmount', () => {
  let now = 0;
  const records: unknown[] = [];
  const timing = createInteractionTiming({ dev: true, optIn: true, now: () => now, report: record => records.push(record) });
  type Screen = 'dashboard' | 'log' | 'settings' | 'planRep';
  type Transition = { screen: Screen };
  const pending = createPendingInteraction<Transition>(timing);
  let requested: Transition = { screen: 'dashboard' };
  const request = (screen: Screen, interaction: 'tab' | 'plan-rep' | 'settings') => {
    if (requested.screen === screen) {
      pending.cancel();
      return requested;
    }
    requested = { screen };
    pending.start(interaction, requested);
    return requested;
  };
  const oldLog = request('log', 'tab');
  request('settings', 'settings');
  now = 5;
  const latestLog = request('log', 'tab');
  pending.commit(oldLog);
  assert.deepStrictEqual(records, []);
  now = 8;
  pending.commit(latestLog);
  assert.deepStrictEqual(records, [{ interaction: 'tab', interval: 'js-event-to-react-commit', durationMs: 3 }]);
  const settings = request('settings', 'settings');
  request('settings', 'settings');
  pending.commit(settings);
  assert.strictEqual(records.length, 1);
  const plan = request('planRep', 'plan-rep');
  pending.cancel(); // effect cleanup on unmount
  pending.commit(plan);
  assert.strictEqual(records.length, 1);
});
