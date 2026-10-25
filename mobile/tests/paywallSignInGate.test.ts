import fs from 'fs';
import path from 'path';

// Source-shape wiring checks for the paywall sign-in gate. AppRoot.tsx cannot be
// rendered by this repo's test runner, so the gate's order and outcomes are
// asserted against its source, the same way appRootRegression.test.ts does.

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');

function block(start: string, end: string): string {
  const from = appRoot.indexOf(start);
  assert.ok(from >= 0, `expected "${start}" in AppRoot.tsx`);
  const to = appRoot.indexOf(end, from);
  assert.ok(to > from, `expected "${end}" after "${start}"`);
  return appRoot.slice(from, to);
}

test('a guest purchase signs in with Apple after the beta branch and before any owner-scoped purchase', () => {
  const upgrade = block('const handleUpgrade', 'const handleRestorePurchases');
  const beta = upgrade.indexOf('if (PAYWALL_LIVE) {');
  const identityCheck = upgrade.indexOf('if (!authIdentityResolvedRef.current || isAccountBoundaryInProgress())');
  const gate = upgrade.indexOf('await signInGuestForPurchase()');
  const purchase = upgrade.indexOf('purchaseRevenueCatPlan(ownerId, plan)');
  assert.ok(beta >= 0 && identityCheck >= 0 && gate >= 0 && purchase >= 0, 'beta branch, identity check, sign-in gate, and purchase must all exist');
  assert.ok(beta < identityCheck && identityCheck < gate && gate < purchase, 'sign-in gate must sit between the identity check and the purchase');
  assert.match(upgrade, /let ownerId = authenticatedOwnerIdRef\.current;/);
});

test('the PAYWALL_LIVE beta branch in handleUpgrade is unchanged', () => {
  const upgrade = block('const handleUpgrade', 'const handleRestorePurchases');
  assert.match(
    upgrade,
    /if \(PAYWALL_LIVE\) \{\s*setUserState\(previous => \(\{\s*\.\.\.previous,\s*preferences: \{ \.\.\.\(previous\.preferences \|\| \{\}\), onboardingPaywallChoice: resolvePaywallChoice\(plan\) \},\s*\}\)\);\s*return;\s*\}/,
  );
});

test('a guest restore signs in with Apple only in the real purchase path, before the restore call', () => {
  const restore = block('const handleRestorePurchases', 'const setActiveRepBoundaryInProgress');
  const realPathGuard = restore.indexOf('if (!PAYWALL_LIVE && ownerId === null) {');
  const gate = restore.indexOf('await signInGuestForPurchase()');
  const restoreCall = restore.indexOf('restoreRevenueCatPurchases(ownerId)');
  assert.ok(realPathGuard >= 0 && gate >= 0 && restoreCall >= 0, 'restore needs the real-path guard, the sign-in gate, and the restore call');
  assert.ok(realPathGuard < gate && gate < restoreCall, 'the gate must run before the restore, in the real purchase path only');
});

test('a cancelled Apple sign-in returns a cancelled result, not an error', () => {
  const gate = block('const signInGuestForPurchase', 'const handleUpgrade');
  assert.ok(gate.includes('const signIn = await signInWithAppleNative();'));
  assert.ok(gate.includes("signIn.cancelled ? { status: 'cancelled' }"), 'a cancel must map to the cancelled status');
});

test('other Apple sign-in failures show the email fallback copy', () => {
  assert.ok(appRoot.includes("Sign in with Apple didn't finish. You can also sign in with email in Profile, then subscribe."));
  const gate = block('const signInGuestForPurchase', 'const handleUpgrade');
  assert.ok(gate.includes('PAYWALL_SIGN_IN_FAILED_MESSAGE'));
});

test('a successful paywall sign-in runs the sign-in reconciliation for that user without navigating', () => {
  const declared = appRoot.indexOf('const handleSignedIn = useCallback(');
  const wiring = appRoot.indexOf('reconcilePaywallSignInRef.current = userId => handleSignedIn({ expectedUserId: userId, navigateOnSuccess: false });');
  assert.ok(declared >= 0 && wiring > declared, 'wire the reconciliation after handleSignedIn is declared');
  const gate = block('const signInGuestForPurchase', 'const handleUpgrade');
  const reconcile = gate.indexOf('await reconcilePaywallSignInRef.current(userId)');
  const settle = gate.indexOf('waitedMs');
  assert.ok(reconcile >= 0 && settle >= 0 && reconcile < settle, 'reconcile the account before waiting for it to settle');
});

test('the paywall waits about ten seconds for that exact owner to settle, then asks the user to tap again', () => {
  const gate = block('const signInGuestForPurchase', 'const handleUpgrade');
  assert.ok(gate.includes('authIdentityResolvedRef.current'));
  assert.ok(gate.includes('authenticatedOwnerIdRef.current === userId'));
  assert.ok(gate.includes('!isAccountBoundaryInProgress()'));
  assert.match(gate, /waitedMs >= 10_000\b/);
  assert.ok(gate.includes("You're signed in. Tap your plan again to subscribe."));
});

test('the purchase and restore act only under the owner that just signed in', () => {
  const gate = block('const signInGuestForPurchase', 'const handleUpgrade');
  const upgrade = block('const handleUpgrade', 'const handleRestorePurchases');
  const restore = block('const handleRestorePurchases', 'const setActiveRepBoundaryInProgress');
  assert.ok(gate.includes('return userId;'), 'the gate hands back only the owner it just settled');
  assert.ok(upgrade.includes('ownerId = signedInOrResult;'));
  assert.ok(restore.includes('ownerId = signedInOrResult;'));
  const ownerRecheck = upgrade.indexOf('ownerId !== authenticatedOwnerIdRef.current');
  const purchase = upgrade.indexOf('purchaseRevenueCatPlan(ownerId, plan)');
  assert.ok(ownerRecheck >= 0 && purchase > ownerRecheck, 're-check the owner right before the purchase');
});

test('the price checks run before the guest sign-in gate, so Retry price never opens the Apple sign-in sheet', () => {
  const upgrade = block('const handleUpgrade', 'const handleRestorePurchases');
  const priceCheck = upgrade.indexOf('if (!latestDetails) {');
  const gate = upgrade.indexOf('await signInGuestForPurchase()');
  assert.ok(priceCheck >= 0 && gate >= 0, 'the price check and the sign-in gate must both exist');
  assert.ok(priceCheck < gate, 'the price checks must come before the sign-in gate');
});
