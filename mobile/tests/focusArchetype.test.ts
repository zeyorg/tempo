import { compute } from '../src/shared/lib/focusArchetype';
import { test, assert } from './test-shim';

test('Phone + Short-form routes → Quick-Slip with non-trivial projectedReturns', () => {
  const result = compute({ frequency: 7, focusGoal: 'deep work', escapeRoutes: ['Phone', 'Short-form content'] });
  assert.strictEqual(result.label, 'Quick-Slip');
  assert.ok(result.baselineScore > 0 && result.baselineScore <= 100, `score out of range: ${result.baselineScore}`);
  assert.ok(result.projectedReturns > 10, `projectedReturns too low: ${result.projectedReturns}`);
  assert.ok(result.blurb.length > 0, 'blurb should not be empty');
});

test('Fatigue + Anxiety routes → Mind-Wanderer', () => {
  const result = compute({ frequency: 3, focusGoal: 'calm focus', escapeRoutes: ['Fatigue', 'Anxiety'] });
  assert.strictEqual(result.label, 'Mind-Wanderer');
  assert.ok(result.baselineScore > 0 && result.baselineScore <= 100);
  assert.ok(result.projectedReturns > 0);
});

test('Email + Task switching → Steady-Climber with high baselineScore', () => {
  const result = compute({ frequency: 5, focusGoal: 'flow state', escapeRoutes: ['Email', 'Task switching'] });
  assert.strictEqual(result.label, 'Steady-Climber');
  assert.ok(result.baselineScore >= 40, `expected moderate+ score, got ${result.baselineScore}`);
});

test('empty inputs → sensible default archetype with no crash', () => {
  const result = compute({});
  assert.ok(['Quick-Slip', 'Mind-Wanderer', 'Steady-Climber', 'Scattered-Starter'].includes(result.label));
  assert.ok(result.baselineScore >= 0 && result.baselineScore <= 100);
  assert.ok(result.projectedReturns >= 0);
  assert.ok(result.blurb.length > 0);
});

test('same inputs always produce same output (deterministic)', () => {
  const input = { frequency: 5, focusGoal: 'clarity', escapeRoutes: ['Phone' as const] };
  const a = compute(input);
  const b = compute(input);
  assert.strictEqual(a.label, b.label);
  assert.strictEqual(a.baselineScore, b.baselineScore);
  assert.strictEqual(a.projectedReturns, b.projectedReturns);
});

test('blurb uses Tempo vocabulary (urge, return, rep, or escape)', () => {
  const result = compute({ frequency: 7, escapeRoutes: ['Phone'] });
  const tempoWords = ['urge', 'return', 'rep', 'escape', 'drift'];
  const hasTempoVocab = tempoWords.some(w => result.blurb.toLowerCase().includes(w));
  assert.ok(hasTempoVocab, `blurb missing Tempo vocabulary: "${result.blurb}"`);
});

test('archetype blurbs describe selected routes without inventing personal behavior', () => {
  assert.strictEqual(compute({ escapeRoutes: ['Short-form content'] }).blurb, 'You selected a digital escape route. Practice noticing the urge and returning to your rep.');
  assert.strictEqual(compute({ escapeRoutes: ['Fatigue'] }).blurb, 'You selected an internal escape route. Practice noticing the urge and returning to your rep.');
  assert.strictEqual(compute({ escapeRoutes: ['Email'] }).blurb, 'You selected a work-related escape route. Practice noticing the urge and returning to your rep.');
  assert.strictEqual(compute({ escapeRoutes: ['Other'] }).blurb, 'Your escape route is personal. Use your reps to notice what pulls you away.');
});

test('skipped escape routes do not imply a route was selected', () => {
  const expected = 'Use your reps to notice what pulls you away.';
  assert.strictEqual(compute({ escapeRoutes: [] }).blurb, expected);
  assert.strictEqual(compute({ escapeRoutes: null }).blurb, expected);
  assert.strictEqual(compute({}).blurb, expected);
});
