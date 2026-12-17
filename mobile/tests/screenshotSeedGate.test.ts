import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

// The CI screenshot premium pass unlocks seeded analytics via
// EXPO_PUBLIC_SCREENSHOT_SEED=1 baked into the Release bundle. Shipped
// builds never set that variable, so these gates must keep the seed/premium
// path inert unless __DEV__ or the explicit build flag enables it.
test('screenshot seed flag defaults off without __DEV__ or the build env var', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/shared/lib/devTools.ts'), 'utf8');
  assert.ok(source.includes("process.env.EXPO_PUBLIC_SCREENSHOT_SEED === '1'"));
  assert.ok(source.includes('typeof __DEV__'));
  assert.ok(source.includes('SCREENSHOT_SEED_ENABLED'));
});

test('premium override and dev menu are gated on SCREENSHOT_SEED_ENABLED, not raw __DEV__', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  assert.ok(source.includes('SCREENSHOT_SEED_ENABLED && devPremium'));
  assert.ok(source.includes('onOpenDevTools={SCREENSHOT_SEED_ENABLED ?'));
  assert.ok(!source.includes('onOpenDevTools={__DEV__ ?'));
});

test('seeded startup apply is inert outside the screenshot seed flag', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  // Self-applying seed for the CI premium pass; must require the flag AND
  // explicitly exclude __DEV__ so dev-menu behavior is unchanged locally.
  assert.ok(source.includes("SCREENSHOT_SEED_ENABLED && !(typeof __DEV__ !== 'undefined' && __DEV__)"));
  assert.ok(source.includes('setDevPremium(true)'));
  assert.ok(source.includes('buildDevAnalyticsState({ ...hydratedState, onboardingComplete: true })'));
});

test('flag definition requires __DEV__ or the explicit screenshot build var', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/shared/lib/devTools.ts'), 'utf8');
  const flagBlock = source.slice(source.indexOf('export const SCREENSHOT_SEED_ENABLED'));
  assert.ok(flagBlock.includes('typeof __DEV__'));
  assert.ok(flagBlock.includes('? true'));
  assert.ok(flagBlock.includes("process.env.EXPO_PUBLIC_SCREENSHOT_SEED === '1'"));
});
