// Offline mounted test. Builds a disposable copy without credentials, then runs fake auth and StoreReview.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const source = path.resolve(__dirname, '../..');
const scratchBase = process.env.TMPDIR || path.join(process.env.LOCALAPPDATA, 'hermes', 'cache', 'scratch');
const scratch = fs.mkdtempSync(path.join(scratchBase, 'tempo-rating-owner-test-'));
const excluded = new Set(['node_modules', '.expo', 'test-results', 'playwright-report', 'ios', 'android']);
fs.cpSync(source, scratch, { recursive: true, filter: item => {
  const name = path.basename(item);
  return !excluded.has(name) && name !== '.env' && !name.startsWith('.env.');
} });
fs.symlinkSync(path.join(source, 'node_modules'), path.join(scratch, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
fs.copyFileSync(path.join(__dirname, 'setup.cjs'), path.join(scratch, 'setup.cjs'));
fs.copyFileSync(path.join(__dirname, 'verify-rating-owner.fixture.ts'), path.join(scratch, 'tests', 'verify-rating-owner.spec.ts'));
console.log(`Synthetic test copy: ${scratch}`);
const env = { ...process.env, EXPO_NO_DOTENV: '1', EXPO_OFFLINE: '1', CI: '1', PLAYWRIGHT_PORT: process.env.PLAYWRIGHT_PORT || '19971' };
for (const key of Object.keys(env)) if (key.startsWith('EXPO_PUBLIC_')) delete env[key];
let result = spawnSync(process.execPath, ['setup.cjs'], { cwd: scratch, env, stdio: 'inherit' });
if (result.status === 0) result = spawnSync(process.execPath, [require.resolve('@playwright/test/cli'), 'test', '--config=tests/playwright.config.ts', 'tests/verify-rating-owner.spec.ts', '--workers=1'], { cwd: scratch, env, stdio: 'inherit' });
if (result.error) console.error(result.error);
process.exitCode = result.status ?? 1;
