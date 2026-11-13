import fs from 'fs';
import path from 'path';
import { FREE_MAX_LEVEL } from '../src/shared/constants/premiumGate';
import { getDailyCapacityPoints } from '../src/shared/lib/load';
import { detectPersonalBest } from '../src/shared/lib/personalBests';
import {
  buildLevelUpPayload,
  capStaminaForPlan,
  getDurationLadder,
  getStaminaTracking,
  isLevelLocked,
  STAMINA_LEVELS,
} from '../src/shared/lib/stamina';
import type { SessionData, UserState } from '../src/shared/types';
import { buildStateAtLevel } from './fixtures/repFixtures';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const base = { onboardingComplete: true, sessions: [] } as unknown as UserState;
const sessionsAt = (level: number): SessionData[] => buildStateAtLevel(base, level).sessions;
const read = (relative: string) => fs.readFileSync(path.join(__dirname, relative), 'utf8');

test('FREE_MAX_LEVEL is 4 and only Levels 5-9 are locked for free users', () => {
  assert.strictEqual(FREE_MAX_LEVEL, 4);
  assert.deepStrictEqual(STAMINA_LEVELS.filter(l => isLevelLocked(l.level, false)).map(l => l.level), [5, 6, 7, 8, 9]);
  assert.ok(STAMINA_LEVELS.every(l => !isLevelLocked(l.level, true)));
});

test('free users keep Levels 1-3 as earned (boundary below the cap)', () => {
  const level3 = getStaminaTracking(sessionsAt(3));
  assert.strictEqual(level3.level, 3);
  assert.deepStrictEqual(capStaminaForPlan(level3, false), level3);
});

test('free users at Level 4 have no advancement shown (boundary at the cap)', () => {
  const level4 = getStaminaTracking(sessionsAt(4));
  assert.strictEqual(level4.level, 4);
  const capped = capStaminaForPlan(level4, false);
  assert.strictEqual(capped.level, 4);
  assert.strictEqual(capped.isMaxLvl, true);
  assert.strictEqual(capped.reachTarget, 45);
  assert.strictEqual(capped.completionsHit, capped.completionsRequired);
});

test('free Level 3 to 4 is not a peak celebration; Premium Level 8 to 9 is', () => {
  const freePayload = buildLevelUpPayload(
    capStaminaForPlan(getStaminaTracking(sessionsAt(3)), false),
    capStaminaForPlan(getStaminaTracking(sessionsAt(4)), false),
  );
  const premiumPayload = buildLevelUpPayload(
    capStaminaForPlan(getStaminaTracking(sessionsAt(8)), true),
    capStaminaForPlan(getStaminaTracking(sessionsAt(9)), true),
  );

  assert.strictEqual(freePayload?.isMax, false);
  assert.strictEqual(premiumPayload?.isMax, true);
});

test('a RevenueCat unlock re-reconciles opted-in reminders at the Premium range', () => {
  const sessions = sessionsAt(5);
  const freeTarget = capStaminaForPlan(getStaminaTracking(sessions), false).currentDurationTarget;
  const premiumTarget = capStaminaForPlan(getStaminaTracking(sessions), true).currentDurationTarget;
  const appRoot = read('../src/app/AppRoot.tsx');
  const applyStart = appRoot.indexOf('const applyReminderReconciliation = useCallback');
  const applyBlock = appRoot.slice(applyStart, appRoot.indexOf('const applyDailyReminderReconciliation', applyStart));
  const reconcileStart = appRoot.indexOf('const reconcileNotifications = async () => {');
  const reconcileBlock = appRoot.slice(reconcileStart, appRoot.indexOf("const subscription = AppState.addEventListener('change'", reconcileStart));

  assert.strictEqual(freeTarget, 45);
  assert.strictEqual(premiumTarget, 60);
  assert.match(applyBlock, /\}, \[recordReminderCancellationOutcome, hasPremiumEntitlement\]\);/);
  assert.match(reconcileBlock, /if \(enabled && permissionGranted\) \{\s*applyReminderReconciliation\(prefs, userStateRef\.current\.sessions, getSchedulingCurrent\)\s*\.catch\(/);
  // TEM-274 adds plan/preference inputs to the same effect so plan edits and
  // reminder controls re-run the owner-fenced pass.
  assert.match(appRoot, /\}, \[applyReminderReconciliation, isAccountBoundaryInProgress, loading, refreshRevenueCatEntitlement(?:,[^\]]*)?\]\);/);
});

test('a free user at Level 5 is displayed at Level 4 with the 45-minute target (boundary above)', () => {
  assert.strictEqual(getStaminaTracking(sessionsAt(5)).level, 5);
  const capped = capStaminaForPlan(getStaminaTracking(sessionsAt(5)), false);
  assert.strictEqual(capped.level, 4);
  assert.strictEqual(capped.currentDurationTarget, 45);
});

test('a free user at Level 7 never sees a 60+ minute rung in the duration ladder', () => {
  const capped = capStaminaForPlan(getStaminaTracking(sessionsAt(7)), false);
  assert.deepStrictEqual(getDurationLadder(capped), [5, 10, 15, 20, 30, 45]);
});

test('Premium is never capped and reaches the top level', () => {
  const top = getStaminaTracking(sessionsAt(9));
  assert.strictEqual(top.level, 9);
  assert.deepStrictEqual(capStaminaForPlan(top, true), top);
  assert.strictEqual(capStaminaForPlan(getStaminaTracking(sessionsAt(7)), true).level, 7);
});

test('a lapsed Premium user keeps stored progress: the level is capped on display only', () => {
  const sessions = sessionsAt(7);
  const before = JSON.stringify(sessions);
  const stored = getStaminaTracking(sessions);
  assert.strictEqual(capStaminaForPlan(stored, false).level, 4);
  assert.strictEqual(stored.level, 7);
  assert.strictEqual(JSON.stringify(sessions), before);
  assert.strictEqual(capStaminaForPlan(getStaminaTracking(sessions), true).level, 7);
});

test('the Focus Tank stops growing at the free cap', () => {
  const sessions = sessionsAt(7);
  assert.strictEqual(getDailyCapacityPoints(sessions, true), 240);
  assert.strictEqual(getDailyCapacityPoints(sessions, false), 192);
});

test('a free user at Level 4 gets no Level 5 level-up; Premium does', () => {
  const all = sessionsAt(5);
  const prev = getStaminaTracking(all.slice(0, -1));
  const next = getStaminaTracking(all);
  assert.strictEqual(prev.level, 4);
  assert.strictEqual(next.level, 5);
  assert.ok(buildLevelUpPayload(prev, next));
  assert.strictEqual(buildLevelUpPayload(capStaminaForPlan(prev, false), capStaminaForPlan(next, false)), null);
  assert.ok(buildLevelUpPayload(capStaminaForPlan(prev, true), capStaminaForPlan(next, true)));
});

test('a free user at the cap is not awarded a new trained range; Premium is', () => {
  const all = sessionsAt(5);
  const prior = all.slice(0, -1);
  const rep = all[all.length - 1];
  assert.notStrictEqual(detectPersonalBest(prior, rep, false)?.kind, 'range');
  assert.strictEqual(detectPersonalBest(prior, rep, true)?.kind, 'range');
});

test('the Stamina Ladder locks Levels 5-9 for free users and opens the existing paywall', () => {
  const sheet = read('../src/shared/components/LevelProgressionSheet.tsx');
  assert.ok(sheet.includes('premium: boolean'));
  assert.ok(sheet.includes('onUpgrade?: () => void'));
  assert.ok(sheet.includes('const locked = isLevelLocked(lvl.level, premium);'));
  assert.ok(sheet.includes('onPress={locked ? onUpgrade : undefined}'));
  assert.ok(sheet.includes('<PremiumSignalBadge />'));
});

test('every level display and award site reads the level through capStaminaForPlan', () => {
  const sites = [
    '../src/app/AppRoot.tsx',
    '../src/screens/DashboardScreen.tsx',
    '../src/screens/PlanSessionScreen.tsx',
    '../src/screens/AnalyticsScreen.tsx',
    '../src/shared/lib/load.ts',
    '../src/shared/lib/recommendation.ts',
  ];
  for (const site of sites) {
    const raw = read(site).match(/(?<!capStaminaForPlan\()getStaminaTracking\(/g) ?? [];
    assert.deepStrictEqual(raw, [], `${site} still reads the uncapped level`);
  }
});

test('free users at the cap read the Free tier line on Plan, and Premium at Level 9 keeps the warm-up line', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/screens/PlanSessionScreen.tsx'), 'utf8');
  assert.ok(source.includes('stamina.isMaxLvl && !premium'));
  assert.ok(source.includes("`Free tier tops out at Level ${FREE_MAX_LEVEL}.`"));
});

test('dev analytics seed lands past level 1 with clean, returned, and escaped reps', () => {
  const { buildDevAnalyticsState } = require('../src/shared/lib/devTools') as typeof import('../src/shared/lib/devTools');
  const seeded = buildDevAnalyticsState(base);
  assert.ok(getStaminaTracking(seeded.sessions).level >= 6);
  const outcomes = new Set(seeded.sessions.map(s => s.outcome));
  for (const o of ['completed', 'returned', 'failed']) assert.ok(outcomes.has(o as SessionData['outcome']), o);
  assert.ok(seeded.sessions.length > 150);
});
