import fs from 'fs';
import path from 'path';

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
const challenges = fs.readFileSync(path.join(__dirname, '../src/shared/lib/challenges.ts'), 'utf8');
const levelUpSheet = fs.readFileSync(path.join(__dirname, '../src/shared/components/LevelUpSheet.tsx'), 'utf8');
const levelProgressionSheet = fs.readFileSync(path.join(__dirname, '../src/shared/components/LevelProgressionSheet.tsx'), 'utf8');
const repCompleteCelebration = fs.readFileSync(path.join(__dirname, '../src/shared/components/RepCompleteCelebration.tsx'), 'utf8');
const planSessionScreen = fs.readFileSync(path.join(__dirname, '../src/screens/PlanSessionScreen.tsx'), 'utf8');

test('return-trio suggestion excludes completed challenges, not just active ones', () => {
  // Anchor on the exact fixed line (the special-case short-circuit above the
  // generic CHALLENGES.find fallback), not just any nearby "return-trio" match --
  // the fallback's own unrelated completedIds.has(c.id) check sits one line
  // below a different 'return-trio' occurrence and would false-pass a weaker check.
  assert.ok(challenges.includes(
    "if (!activeIds.has('return-trio') && !completedIds.has('return-trio') && metrics.urgesHandled > 0) return CHALLENGES[1];",
  ));
});

test('LevelProgressionSheet gates the Focus Tank hint on real capacity growth, not unconditionally', () => {
  assert.ok(levelProgressionSheet.includes('capacityForLevel'));
  assert.ok(levelProgressionSheet.includes("import { capacityForLevel } from '../lib/load';"));
  const hintBlock = levelProgressionSheet.slice(
    levelProgressionSheet.indexOf('Focus tank hint'),
    levelProgressionSheet.indexOf('Focus tank hint') + 400,
  );
  assert.ok(hintBlock.includes('capacityForLevel(lvl.level + 1) > capacityForLevel(lvl.level)'));
});

test('LevelUpSheet and LevelProgressionSheet use the same capacityForLevel cap formula', () => {
  assert.ok(levelUpSheet.includes('capacityForLevel(payload.nextLevel) > capacityForLevel(payload.prevLevel)'));
  assert.ok(levelProgressionSheet.includes('capacityForLevel(lvl.level + 1) > capacityForLevel(lvl.level)'));
});

test('RepCompleteCelebration pip height matches LevelUpSheet/LevelProgressionSheet (8, not 7)', () => {
  assert.ok(!repCompleteCelebration.includes('height: 7,'));
  const levelSegmentRow = repCompleteCelebration.slice(
    repCompleteCelebration.indexOf('function LevelSegmentRow'),
    repCompleteCelebration.indexOf('function LevelSegmentRow') + 1500,
  );
  assert.ok(levelSegmentRow.includes('height: 8'));
});

test('PlanSessionScreen: isTrainingTarget is not gated on isMaxLvl, so max-level chips keep their role label and highlight', () => {
  assert.ok(planSessionScreen.includes('const isTrainingTarget = item === stamina.currentDurationTarget;'));
  assert.ok(!planSessionScreen.includes('!stamina.isMaxLvl && item === stamina.currentDurationTarget'));
  // roleLabel's first branch reuses isTrainingTarget directly again (single source of truth
  // for both the caption and the chip's own highlight/accessibility label).
  assert.ok(/const roleLabel =\s*isTrainingTarget/.test(planSessionScreen));
});

test('PlanSessionScreen: qualifiesForStaminaProgress and wouldQualifyIfLive share one derivation', () => {
  assert.ok(planSessionScreen.includes('const meetsLevelDurationAndEffort ='));
  assert.ok(planSessionScreen.includes('const qualifiesForStaminaProgress = !manual && !stamina.isMaxLvl && meetsLevelDurationAndEffort;'));
  assert.ok(planSessionScreen.includes('const wouldQualifyIfLive = !stamina.isMaxLvl && meetsLevelDurationAndEffort;'));
});

test('AppRoot: level-up secondary-reward fold and setLevelUp are one consolidated if-block', () => {
  const saveRating = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  const ifCount = (saveRating.match(/if \(levelUpPayload\)/g) || []).length;
  assert.strictEqual(ifCount, 1);
  const setLevelUpAt = saveRating.indexOf('setLevelUp({ payload: levelUpPayload, receipt: celebrationReceipt });');
  assert.ok(setLevelUpAt >= 0, 'the level-up is queued with the rep receipt');
  assert.ok(setLevelUpAt < saveRating.indexOf('} else if (newlyCompleted.length > 0) {'));
});
