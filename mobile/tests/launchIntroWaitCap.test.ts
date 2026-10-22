import assert from 'assert';
import fs from 'fs';
import path from 'path';

const launchIntro = fs.readFileSync(path.join(__dirname, '../src/shared/components/LaunchIntro.tsx'), 'utf8');

test('launch intro stops waiting for startup after LAUNCH_MAX_WAIT_MS', () => {
  assert.ok(launchIntro.includes('const LAUNCH_MAX_WAIT_MS = 5000;'));
  assert.ok(launchIntro.includes('setTimeout(() => setWaitCapReached(true), LAUNCH_MAX_WAIT_MS)'));
});

test('launch intro fades once the intro has played and startup is ready or the wait cap is reached', () => {
  assert.ok(launchIntro.includes('if ((!ready && !waitCapReached) || !introDone) return;'));
  assert.ok(!launchIntro.includes('if (!ready || !introDone) return;'));
});
