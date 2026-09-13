import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const wrapperSource = fs.readFileSync(path.join(__dirname, '../src/modules/deviceLockState.ts'), 'utf8');
const kotlinSource = fs.readFileSync(path.join(__dirname, '../modules/inline/DeviceLockState.kt'), 'utf8');

test('F-002: the native module is attempted on every platform except web, not just iOS', () => {
  assert.doesNotMatch(wrapperSource, /Platform\.OS !== 'ios'/);
  assert.match(wrapperSource, /Platform\.OS === 'web'/);
});

test('F-002: an Android DeviceLockState module exists and reports the real keyguard state', () => {
  assert.match(kotlinSource, /class DeviceLockState : Module\(\)/);
  assert.match(kotlinSource, /Name\("DeviceLockState"\)/);
  assert.match(kotlinSource, /Function\("isLocked"\)/);
  assert.match(kotlinSource, /KeyguardManager/);
  // Must never throw/crash when no react context or keyguard service is
  // available -- isDeviceLocked()'s whole contract is "best-effort, defaults
  // to false", so a null keyguardManager falls back to false, not a native
  // exception that would take down the bridge call.
  assert.match(kotlinSource, /keyguardManager\?\.isKeyguardLocked \?: false/);
});
