const fs = require('fs');
const os = require('os');
const path = require('path');
const xcode = require('xcode');
const withHermesPrivacyManifest = require('../plugins/withHermesPrivacyManifest');

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

// The podspec vendors Hermes from this xcframework (sdks/hermes-engine/hermes-engine.podspec).
const HERMES_MARKER = 'hermesvm.xcframework';

function createHostProject(projectPath: string): any {
  const project = xcode.project(projectPath);
  project.hash = {
    project: {
      rootObject: 'PROJ',
      rootObject_comment: 'Project object',
      objects: {
        PBXBuildFile: {},
        PBXFileReference: {},
        PBXNativeTarget: {
          APP: { isa: 'PBXNativeTarget', name: '"Tempo"', buildPhases: [], buildRules: [], dependencies: [] },
          APP_comment: 'Tempo',
        },
        PBXProject: {
          PROJ: { isa: 'PBXProject', targets: [{ value: 'APP', comment: 'Tempo' }] },
          PROJ_comment: 'Project object',
        },
      },
    },
  };
  return project;
}

test('Hermes privacy manifest plugin adds one build phase, first, on the host target', async () => {
  const scratchRoot = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'tempo-hermes-manifest-'));
  const fixturePath = path.join(scratchRoot, 'Tempo.xcodeproj', 'project.pbxproj');

  try {
    fs.mkdirSync(path.dirname(fixturePath), { recursive: true });
    const config = withHermesPrivacyManifest({ mods: { ios: { xcodeproj: (modConfig: any) => modConfig } } });
    const runMod = (modResults: any) =>
      config.mods.ios.xcodeproj({
        ...config,
        modResults,
        modRequest: {
          projectRoot: scratchRoot,
          platformProjectRoot: path.join(scratchRoot, 'ios'),
          platform: 'ios',
          modName: 'xcodeproj',
        },
      });

    const project = createHostProject(fixturePath);
    await runMod(project);
    await runMod(project); // a second prebuild must not add a second phase
    fs.writeFileSync(fixturePath, project.writeSync());

    const generated = xcode.project(fixturePath).parseSync();
    const host = generated.pbxNativeTargetSection()[generated.getFirstTarget().uuid];
    const shellPhases = generated.hash.project.objects.PBXShellScriptBuildPhase ?? {};
    const hermesPhases = (host.buildPhases ?? [])
      .map(({ value }: { value: string }) => shellPhases[value])
      .filter((phase: any) => String(phase?.shellScript ?? '').includes(HERMES_MARKER));

    assert.strictEqual(hermesPhases.length, 1, 'Expected exactly one Hermes privacy manifest phase');
    assert.ok(
      String(shellPhases[host.buildPhases[0].value]?.shellScript ?? '').includes(HERMES_MARKER),
      'The Hermes privacy manifest phase must run before CocoaPods copies the framework',
    );

    const [phase] = hermesPhases;
    assert.strictEqual(phase.shellPath, '/bin/sh');
    for (const fragment of [
      'set -e',
      'hermes-engine/destroot/Library/Frameworks/universal/hermesvm.xcframework/*/hermesvm.framework',
      'PrivacyInfo.xcprivacy',
      'NSPrivacyTracking',
      'NSPrivacyCollectedDataTypes',
      'NSPrivacyAccessedAPITypes',
    ]) {
      assert.ok(String(phase.shellScript).includes(fragment), `Hermes manifest script must contain: ${fragment}`);
    }
  } finally {
    fs.rmSync(scratchRoot, { recursive: true, force: true });
  }
});
