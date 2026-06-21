import { getDurationLadder, snapToLadder, getStaminaTracking } from '../src/shared/lib/stamina';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

type Stamina = ReturnType<typeof getStaminaTracking>;

function makeStamina(level: number, isMaxLvl = false): Stamina {
  return { level, isMaxLvl } as Stamina;
}

test('getDurationLadder: Level 1 has anchors + first rung + next', () => {
  assert.deepStrictEqual(getDurationLadder(makeStamina(1)), [5, 10, 15, 20]);
});

test('getDurationLadder: Level 3 fills in unlocked rungs with no gaps', () => {
  assert.deepStrictEqual(getDurationLadder(makeStamina(3)), [5, 10, 15, 20, 30, 45]);
});

test('getDurationLadder: Level 5 extends past 60 to the next rung', () => {
  assert.deepStrictEqual(getDurationLadder(makeStamina(5)), [5, 10, 15, 20, 30, 45, 60, 75]);
});

test('getDurationLadder: peak shows every rung and no phantom "next"', () => {
  assert.deepStrictEqual(
    getDurationLadder(makeStamina(9, true)),
    [5, 10, 15, 20, 30, 45, 60, 75, 90, 120, 150],
  );
});

test('getDurationLadder grows by exactly one chip per level', () => {
  const l4 = getDurationLadder(makeStamina(4));
  const l5 = getDurationLadder(makeStamina(5));
  // Every L4 option survives into L5 (nothing is ever removed).
  assert.ok(l4.every(d => l5.includes(d)), 'L4 durations must persist into L5');
  assert.strictEqual(l5.length, l4.length + 1);
});

test('snapToLadder picks the nearest existing chip without inserting', () => {
  const ladder = [5, 10, 15, 20, 30, 45];
  assert.strictEqual(snapToLadder(22, ladder), 20);
  assert.strictEqual(snapToLadder(26, ladder), 30);
  assert.strictEqual(snapToLadder(30, ladder), 30);
  assert.strictEqual(snapToLadder(100, ladder), 45);
});
