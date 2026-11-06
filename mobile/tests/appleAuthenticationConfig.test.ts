import assert from 'assert';
import path from 'path';

const { withPlugins } = require('expo/config-plugins');
const app = require('../app.json').expo;

declare const test: (name: string, fn: () => void | Promise<void>) => void;

async function runIosMods(plugins: unknown[]) {
  const projectRoot = path.resolve(__dirname, '..');
  const config = withPlugins({ ...structuredClone(app), plugins: structuredClone(plugins), _internal: { projectRoot } }, structuredClone(plugins));
  const modRequest = { platform: 'ios', projectRoot, introspect: false };
  const entitlements = await config.mods.ios.entitlements({ ...config, modResults: { ...app.ios.entitlements }, modRequest });
  const info = await config.mods.ios.infoPlist({ ...config, modResults: { ...app.ios.infoPlist }, modRequest });
  return { entitlements: entitlements.modResults, info: info.modResults };
}

test('Apple authentication config plugin generates the iOS sign-in capability', async () => {
  const { entitlements, info } = await runIosMods(app.plugins);
  const withoutApple = await runIosMods(app.plugins.filter((plugin: unknown) => plugin !== 'expo-apple-authentication'));
  assert.strictEqual(withoutApple.entitlements['com.apple.developer.applesignin'], undefined);
  assert.deepStrictEqual(entitlements['com.apple.developer.applesignin'], ['Default']);
  assert.strictEqual(info.CFBundleAllowMixedLocalizations, true);
});
