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
  assert.ok(source.includes('const seedBase = { ...hydratedState, onboardingComplete: true }'));
  assert.ok(source.includes('buildDevAnalyticsState(seedBase)'));
});

test('heavy seed variant is gated the same way and stays inert without the build flag', () => {
  const devTools = fs.readFileSync(path.join(__dirname, '../src/shared/lib/devTools.ts'), 'utf8');
  assert.ok(devTools.includes("process.env.EXPO_PUBLIC_SCREENSHOT_SEED_HEAVY === '1'"));
  assert.ok(devTools.includes('export function buildHeavyDevAnalyticsState'));
  const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  assert.ok(appRoot.includes('SCREENSHOT_SEED_HEAVY ? buildHeavyDevAnalyticsState(seedBase) : buildDevAnalyticsState(seedBase)'));
});

test('screenshot workflow bakes the seed flag via .env.local, never a committed env file', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '../../.github/workflows/ios-screenshots.yml'), 'utf8');
  assert.ok(workflow.includes("printf 'EXPO_PUBLIC_SCREENSHOT_SEED=1\\nEXPO_PUBLIC_SCREENSHOT_SEED_HEAVY=1\\n' > .env.local"));
  assert.ok(workflow.includes('rm -f .env.local'));
  // Metro's transform cache is keyed without env vars; the premium build
  // must start cold or it silently reuses the standard build's bundle.
  assert.ok(workflow.includes('METRO_CACHE_DIR'));
  assert.ok(workflow.includes('rm -rf "$METRO_CACHE_DIR"'));
  // .env.local must stay gitignored so the flag can never leak into a
  // shipped build through a committed file.
  const gitignore = fs.readFileSync(path.join(__dirname, '../../.gitignore'), 'utf8');
  assert.ok(gitignore.includes('.env*'));
});

test('flag definition requires __DEV__ or the explicit screenshot build var', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/shared/lib/devTools.ts'), 'utf8');
  const flagBlock = source.slice(source.indexOf('export const SCREENSHOT_SEED_ENABLED'));
  assert.ok(flagBlock.includes('typeof __DEV__'));
  assert.ok(flagBlock.includes('? true'));
  assert.ok(flagBlock.includes("process.env.EXPO_PUBLIC_SCREENSHOT_SEED === '1'"));
});
