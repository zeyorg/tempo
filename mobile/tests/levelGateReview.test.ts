import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8');
const appRoot = read('../src/app/AppRoot.tsx');
const dashboard = read('../src/screens/DashboardScreen.tsx');
const levelGateSpec = read('./verify-level-gate.spec.ts');

test('Home level paywall receives RevenueCat pricing and restore handlers', () => {
  const home = appRoot.slice(appRoot.indexOf('const dashboardTab = ('), appRoot.indexOf('const logTab = ('));
  const paywall = dashboard.slice(dashboard.indexOf('<UpgradePaywallSheet'), dashboard.indexOf('/>', dashboard.indexOf('<UpgradePaywallSheet')));

  assert.match(home, /revenueCatPlanDetails={revenueCatPlanDetails}/);
  assert.match(home, /onRestorePurchases={handleRestorePurchases}/);
  assert.match(paywall, /revenueCatPlanDetails={revenueCatPlanDetails}/);
  assert.match(paywall, /onRestorePurchases={onRestorePurchases}/);
});

test('Premium ladder negative checks first assert that the progression sheet opened', () => {
  const start = levelGateSpec.indexOf("test('Premium user trained to Level 7");
  const premiumTest = levelGateSpec.slice(start, levelGateSpec.indexOf("test('free Focus Tank", start));
  const opened = premiumTest.indexOf("await expect(page.getByText('Level Progression', { exact: true })).toBeVisible();");
  const negative = premiumTest.indexOf('toHaveCount(0)');

  assert.ok(start >= 0 && opened >= 0 && negative > opened);
});

test('Dashboard closes the level paywall when its tab becomes inactive', () => {
  const guard = dashboard.indexOf('if (isActive) return;');
  const effectStart = dashboard.lastIndexOf('useEffect(() => {', guard);
  const effect = dashboard.slice(effectStart, dashboard.indexOf('}, [isActive]);', guard));

  assert.ok(guard >= 0 && effectStart >= 0, 'tab-switch cleanup effect exists');
  assert.match(effect, /setLevelPaywallOpen\(false\);/);
});
