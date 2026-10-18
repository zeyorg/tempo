import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const appConfig = JSON.parse(fs.readFileSync(path.join(__dirname, '../app.json'), 'utf8'));

test('iOS privacy manifest declares only the app-only UserDefaults reason', () => {
  assert.deepStrictEqual(appConfig.expo.ios.privacyManifests, {
    NSPrivacyAccessedAPITypes: [
      {
        NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
        NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
      },
    ],
  });
});
