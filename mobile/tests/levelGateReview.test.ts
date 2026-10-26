import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8');
const appRoot = read('../src/app/AppRoot.tsx');
const dashboard = read('../src/screens/DashboardScreen.tsx');

test('Home level paywall receives RevenueCat pricing and restore handlers', () => {
  const home = appRoot.slice(appRoot.indexOf('const dashboardTab = ('), appRoot.indexOf('const logTab = ('));
  const paywall = dashboard.slice(dashboard.indexOf('<UpgradePaywallSheet'), dashboard.indexOf('/>', dashboard.indexOf('<UpgradePaywallSheet')));

  assert.match(home, /revenueCatPlanDetails={revenueCatPlanDetails}/);
  assert.match(home, /onRestorePurchases={handleRestorePurchases}/);
  assert.match(paywall, /revenueCatPlanDetails={revenueCatPlanDetails}/);
  assert.match(paywall, /onRestorePurchases={onRestorePurchases}/);
});
