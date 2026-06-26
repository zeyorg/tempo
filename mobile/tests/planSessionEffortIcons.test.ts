import assert from 'assert';
import { getPlanSessionEffortIconNames } from '../src/shared/lib/planSessionEffortIcons';

test('plan session effort icons map shallow depth to Waves', () => {
  assert.deepStrictEqual(getPlanSessionEffortIconNames(0), ['Waves']);
});

test('plan session effort icons map depth marks to repeated Zap icons', () => {
  assert.deepStrictEqual(getPlanSessionEffortIconNames(1), ['Zap']);
  assert.deepStrictEqual(getPlanSessionEffortIconNames(3), ['Zap', 'Zap', 'Zap']);
});
