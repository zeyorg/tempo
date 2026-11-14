import * as fs from 'fs';
import * as path from 'path';
import * as assert from 'assert';

declare const test: (name: string, fn: () => void | Promise<void>) => void;

const config = JSON.parse(fs.readFileSync(path.join(__dirname, '../app.json'), 'utf8')) as {
  expo: {
    version: string;
    ios: {
      buildNumber?: string;
      infoPlist: Record<string, unknown>;
    };
    plugins: Array<string | [string, Record<string, unknown>]>;
    runtimeVersion: { policy: string };
  };
};

const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8')) as {
  dependencies: Record<string, string>;
};

test('app config: the marketing version matches App Store version 1.0', () => {
  assert.strictEqual(config.expo.version, '1.0');
});

test('app config: the ignored iOS buildNumber is absent', () => {
  assert.strictEqual(config.expo.ios.buildNumber, undefined);
});

test('app config: the app does not declare unused motion or photo permissions', () => {
  assert.strictEqual(config.expo.ios.infoPlist.NSMotionUsageDescription, undefined);
  assert.strictEqual(config.expo.ios.infoPlist.NSPhotoLibraryUsageDescription, undefined);
});

test('app config: OTA updates are gated on the native fingerprint', () => {
  assert.strictEqual(config.expo.runtimeVersion.policy, 'fingerprint');
});

test('app config: react-native-purchases is pinned to an exact version', () => {
  assert.strictEqual(packageJson.dependencies['react-native-purchases'], '10.15.0');
});

test('app config: expo-audio does not request microphone access', () => {
  const audioPlugin = config.expo.plugins.find(
    (plugin): plugin is [string, Record<string, unknown>] => Array.isArray(plugin) && plugin[0] === 'expo-audio',
  );
  assert.ok(audioPlugin, 'expo-audio is configured');
  assert.strictEqual(audioPlugin[1].microphonePermission, false);
});

test('app config: expo-secure-store does not request Face ID access', () => {
  const secureStorePlugin = config.expo.plugins.find(
    (plugin): plugin is [string, Record<string, unknown>] => Array.isArray(plugin) && plugin[0] === 'expo-secure-store',
  );
  assert.ok(secureStorePlugin, 'expo-secure-store is configured');
  assert.strictEqual(secureStorePlugin[1].faceIDPermission, false);
});
