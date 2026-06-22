import { compute } from '../src/shared/lib/focusArchetype';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('Phone + Short-form routes → Quick-Slip with non-trivial projectedReturns', () => {
  const result = compute({ frequency: 'daily', focusGoal: 'deep work', escapeRoutes: ['Phone', 'Short-form content'] });
  assert.strictEqual(result.label, 'Quick-Slip');
  assert.ok(result.baselineScore > 0 && result.baselineScore <= 100, `score out of range: ${result.baselineScore}`);
  assert.ok(result.projectedReturns > 10, `projectedReturns too low: ${result.projectedReturns}`);
  assert.ok(result.blurb.length > 0, 'blurb should not be empty');
});

test('Fatigue + Anxiety routes → Mind-Wanderer', () => {
  const result = compute({ frequency: '3x', focusGoal: 'calm focus', escapeRoutes: ['Fatigue', 'Anxiety'] });
  assert.strictEqual(result.label, 'Mind-Wanderer');
  assert.ok(result.baselineScore > 0 && result.baselineScore <= 100);
  assert.ok(result.projectedReturns > 0);
});

test('Email + Task switching → Steady-Climber with high baselineScore', () => {
  const result = compute({ frequency: '5x', focusGoal: 'flow state', escapeRoutes: ['Email', 'Task switching'] });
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
  const input = { frequency: '5x' as const, focusGoal: 'clarity', escapeRoutes: ['Phone' as const] };
  const a = compute(input);
  const b = compute(input);
  assert.strictEqual(a.label, b.label);
  assert.strictEqual(a.baselineScore, b.baselineScore);
  assert.strictEqual(a.projectedReturns, b.projectedReturns);
});

test('blurb uses Tempo vocabulary (urge, return, rep, or escape)', () => {
  const result = compute({ frequency: 'daily', escapeRoutes: ['Phone'] });
  const tempoWords = ['urge', 'return', 'rep', 'escape', 'drift'];
  const hasTempoVocab = tempoWords.some(w => result.blurb.toLowerCase().includes(w));
  assert.ok(hasTempoVocab, `blurb missing Tempo vocabulary: "${result.blurb}"`);
});
