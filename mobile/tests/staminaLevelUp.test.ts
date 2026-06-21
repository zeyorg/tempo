import { buildLevelUpPayload, getLevelName } from '../src/shared/lib/stamina';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

type Stamina = ReturnType<typeof import('../src/shared/lib/stamina').getStaminaTracking>;

function makeStamina(overrides: Partial<Stamina> = {}): Stamina {
  return {
    level: 3,
    currentDurationTarget: 30,
    completionsHit: 0,
    completionsRequired: 3,
    isMaxLvl: false,
    reachTarget: 45,
    recentlySoftened: false,
    consistentlyDrained: false,
    failsTowardDemotion: 0,
    demotionThreshold: 6,
    ...overrides,
  } as Stamina;
}

test('getLevelName maps levels to display names', () => {
  assert.strictEqual(getLevelName(1), 'Starter');
  assert.strictEqual(getLevelName(6), 'Deep Work');
  assert.strictEqual(getLevelName(9), 'Peak');
});

test('getLevelName falls back to Starter for out-of-range levels', () => {
  assert.strictEqual(getLevelName(0), 'Starter');
  assert.strictEqual(getLevelName(99), 'Starter');
});

test('buildLevelUpPayload returns null when level did not increase', () => {
  const prev = makeStamina({ level: 3 });
  const next = makeStamina({ level: 3 });
  assert.strictEqual(buildLevelUpPayload(prev, next), null);
});

test('buildLevelUpPayload returns populated payload on a level increase', () => {
  const prev = makeStamina({ level: 3, currentDurationTarget: 30 });
  const next = makeStamina({ level: 4, currentDurationTarget: 45, completionsRequired: 4 });
  const payload = buildLevelUpPayload(prev, next);
  assert.ok(payload, 'expected a payload');
  assert.strictEqual(payload!.prevLevel, 3);
  assert.strictEqual(payload!.nextLevel, 4);
  assert.strictEqual(payload!.prevName, 'Builder');
  assert.strictEqual(payload!.nextName, 'Steady');
  assert.strictEqual(payload!.newTarget, 45);
  assert.strictEqual(payload!.nextCompletionsRequired, 4);
  assert.strictEqual(payload!.isMax, false);
});

test('buildLevelUpPayload flags isMax at the peak level', () => {
  const prev = makeStamina({ level: 8 });
  const next = makeStamina({ level: 9, currentDurationTarget: 150, completionsRequired: 0, isMaxLvl: true });
  const payload = buildLevelUpPayload(prev, next);
  assert.ok(payload, 'expected a payload');
  assert.strictEqual(payload!.isMax, true);
  assert.strictEqual(payload!.nextName, 'Peak');
});
