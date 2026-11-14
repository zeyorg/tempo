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
  };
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

test('app config: expo-audio does not request microphone access', () => {
  const audioPlugin = config.expo.plugins.find(
    (plugin): plugin is [string, Record<string, unknown>] => Array.isArray(plugin) && plugin[0] === 'expo-audio',
  );
  assert.ok(audioPlugin, 'expo-audio is configured');
  assert.strictEqual(audioPlugin[1].microphonePermission, false);
});
