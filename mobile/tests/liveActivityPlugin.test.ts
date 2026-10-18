const fs = require('fs');
const os = require('os');
const path = require('path');
const xcode = require('xcode');
const { IOSConfig } = require('expo/config-plugins');
const withLiveActivity = require('../plugins/withLiveActivity');

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const appConfig = require('../app.json').expo;
const APP_BUNDLE_IDENTIFIER = appConfig.ios.bundleIdentifier;
// Expo SDK 57's locked template starts at 1.0/1; the built-in version mods
// replace the host Info.plist values with the configured app version/build.
const HOST_INFO_PLIST = IOSConfig.Version.setBuildNumber(
  appConfig,
  IOSConfig.Version.setVersion(appConfig, {
    CFBundleShortVersionString: '1.0',
    CFBundleVersion: '1',
  }),
);
const APP_VERSION = HOST_INFO_PLIST.CFBundleShortVersionString;
const APP_BUILD_NUMBER = HOST_INFO_PLIST.CFBundleVersion;
const WIDGET_BUNDLE_IDENTIFIER = `${APP_BUNDLE_IDENTIFIER}.widget`;

function normalize(value: unknown): string {
  return typeof value === 'string' ? value.replace(/^"(.*)"$/, '$1') : String(value ?? '');
}

function getBuildSettings(project: any, target: any): Record<string, any> {
  const listId = target.buildConfigurationList?.value ?? target.buildConfigurationList;
  const list = project.pbxXCConfigurationList()[listId];
  return Object.fromEntries(
    (list?.buildConfigurations ?? []).map(({ value }: { value: string }) => {
      const configuration = project.pbxXCBuildConfigurationSection()[value];
      return [normalize(configuration?.name), configuration?.buildSettings ?? {}];
    }),
  );
}

function assertWidgetVersionsMatchHost(project: any, widgetPlist: string): void {
  const widgetTarget = Object.values(project.pbxNativeTargetSection()).find((target: any) =>
    target?.isa === 'PBXNativeTarget' && normalize(target.name) === 'TempoWidget',
  );
  assert.ok(widgetTarget, 'Generated project must contain the TempoWidget target');

  const settingsByConfiguration = getBuildSettings(project, widgetTarget);
  const resolve = (value: string, settings: Record<string, any>) => value.replace(
    /\$\(([^)]+)\)/g,
    (placeholder, key) => settings[key] == null ? placeholder : normalize(settings[key]),
  );
  const readString = (key: string) => {
    const match = widgetPlist.match(new RegExp(`<key>${key}</key>\\s*<string>([^<]+)</string>`));
    assert.ok(match, `Widget Info.plist must contain ${key}`);
    return match[1];
  };

  for (const settings of Object.values(settingsByConfiguration)) {
    assert.strictEqual(resolve(readString('CFBundleShortVersionString'), settings), HOST_INFO_PLIST.CFBundleShortVersionString);
    assert.strictEqual(resolve(readString('CFBundleVersion'), settings), HOST_INFO_PLIST.CFBundleVersion);
  }
}

function assertLiveActivityProject(project: any): void {
  const targets = project.pbxNativeTargetSection();
  const widgetEntry = Object.entries(targets).find(([, target]: [string, any]) =>
    target?.isa === 'PBXNativeTarget' && normalize(target.name) === 'TempoWidget',
  );
  assert.ok(widgetEntry, 'Generated project must contain the TempoWidget target');

  const [widgetUuid, widgetTarget] = widgetEntry as [string, any];
  const hostUuid = project.getFirstTarget().uuid;
  const hostTarget = targets[hostUuid];
  const targetDependencies = project.hash.project.objects.PBXTargetDependency ?? {};
  const hostDependencies = (hostTarget.dependencies ?? []).map(({ value }: { value: string }) => targetDependencies[value]);
  assert.ok(
    hostDependencies.some((dependency: any) => dependency?.target === widgetUuid),
    'Host target must depend on TempoWidget',
  );

  const copyFilePhases = project.hash.project.objects.PBXCopyFilesBuildPhase ?? {};
  const buildFiles = project.pbxBuildFileSection();
  const hostCopyPhases = (hostTarget.buildPhases ?? [])
    .map(({ value }: { value: string }) => copyFilePhases[value])
    .filter(Boolean);
  const embedPhase = hostCopyPhases.find((phase: any) => normalize(phase.name) === 'Embed App Extensions');
  assert.ok(embedPhase, 'Host target must have an Embed App Extensions copy phase');
  assert.strictEqual(normalize(embedPhase.dstSubfolderSpec), '13', 'The extension must be copied into PlugIns');
  assert.ok(
    embedPhase.files?.some(({ value }: { value: string }) => buildFiles[value]?.fileRef === widgetTarget.productReference),
    'Embed App Extensions must include the TempoWidget product',
  );

  const hostSettings = getBuildSettings(project, hostTarget);
  const widgetSettings = getBuildSettings(project, widgetTarget);
  assert.deepStrictEqual(Object.keys(widgetSettings).sort(), Object.keys(hostSettings).sort());
  for (const configuration of Object.keys(hostSettings)) {
    const host = hostSettings[configuration];
    const widget = widgetSettings[configuration];
    assert.strictEqual(normalize(host.PRODUCT_BUNDLE_IDENTIFIER), APP_BUNDLE_IDENTIFIER);
    assert.strictEqual(normalize(widget.PRODUCT_BUNDLE_IDENTIFIER), WIDGET_BUNDLE_IDENTIFIER);
  }
}

function createFixtureProject(projectPath: string): any {
  const project = xcode.project(projectPath);
  const ids = {
    app: 'A11111111111111111111111',
    project: 'B22222222222222222222222',
    mainGroup: 'C33333333333333333333333',
    productsGroup: 'D44444444444444444444444',
    appProduct: 'E55555555555555555555555',
    appDebug: 'F66666666666666666666666',
    appRelease: 'A77777777777777777777777',
    appConfigurationList: 'B88888888888888888888888',
    projectDebug: 'C99999999999999999999999',
    projectRelease: 'AAAAAAAAAAAAAAAAAAAAAAAA',
    projectConfigurationList: 'BBBBBBBBBBBBBBBBBBBBBBBB',
  };
  const targetConfigurations = [
    { value: ids.appDebug, comment: 'Debug' },
    { value: ids.appRelease, comment: 'Release' },
  ];
  const projectConfigurations = [
    { value: ids.projectDebug, comment: 'Debug' },
    { value: ids.projectRelease, comment: 'Release' },
  ];

  project.hash = {
    project: {
      rootObject: ids.project,
      rootObject_comment: 'Project object',
      objects: {
        PBXBuildFile: {},
        PBXContainerItemProxy: {},
        PBXCopyFilesBuildPhase: {},
        PBXFileReference: {
          [ids.appProduct]: {
            isa: 'PBXFileReference',
            explicitFileType: 'wrapper.application',
            includeInIndex: 0,
            path: 'Tempo.app',
            sourceTree: 'BUILT_PRODUCTS_DIR',
          },
          [`${ids.appProduct}_comment`]: 'Tempo.app',
        },
        PBXFrameworksBuildPhase: {},
        PBXGroup: {
          [ids.mainGroup]: {
            isa: 'PBXGroup',
            children: [{ value: ids.productsGroup, comment: 'Products' }],
            name: 'Tempo',
            sourceTree: '"<group>"',
          },
          [`${ids.mainGroup}_comment`]: 'Tempo',
          [ids.productsGroup]: {
            isa: 'PBXGroup',
            children: [{ value: ids.appProduct, comment: 'Tempo.app' }],
            name: 'Products',
            sourceTree: '"<group>"',
          },
          [`${ids.productsGroup}_comment`]: 'Products',
        },
        PBXNativeTarget: {
          [ids.app]: {
            isa: 'PBXNativeTarget',
            name: '"Tempo"',
            productName: '"Tempo"',
            productReference: ids.appProduct,
            productType: '"com.apple.product-type.application"',
            buildConfigurationList: {
              value: ids.appConfigurationList,
              comment: 'Build configuration list for PBXNativeTarget "Tempo"',
            },
            buildPhases: [],
            buildRules: [],
            dependencies: [],
          },
          [`${ids.app}_comment`]: 'Tempo',
        },
        PBXProject: {
          [ids.project]: {
            isa: 'PBXProject',
            attributes: { LastUpgradeCheck: '1500' },
            buildConfigurationList: ids.projectConfigurationList,
            compatibilityVersion: '"Xcode 14.0"',
            developmentRegion: 'en',
            hasScannedForEncodings: 0,
            mainGroup: ids.mainGroup,
            productRefGroup: ids.productsGroup,
            projectDirPath: '""',
            projectRoot: '""',
            targets: [{ value: ids.app, comment: 'Tempo' }],
          },
          [`${ids.project}_comment`]: 'Project object',
        },
        PBXResourcesBuildPhase: {},
        PBXSourcesBuildPhase: {},
        PBXTargetDependency: {},
        XCBuildConfiguration: {
          [ids.appDebug]: {
            isa: 'XCBuildConfiguration',
            buildSettings: {
              PRODUCT_BUNDLE_IDENTIFIER: APP_BUNDLE_IDENTIFIER,
              MARKETING_VERSION: '1.0',
              CURRENT_PROJECT_VERSION: '1',
            },
            name: 'Debug',
          },
          [`${ids.appDebug}_comment`]: 'Debug',
          [ids.appRelease]: {
            isa: 'XCBuildConfiguration',
            buildSettings: {
              PRODUCT_BUNDLE_IDENTIFIER: APP_BUNDLE_IDENTIFIER,
              MARKETING_VERSION: '1.0',
              CURRENT_PROJECT_VERSION: '1',
            },
            name: 'Release',
          },
          [`${ids.appRelease}_comment`]: 'Release',
          [ids.projectDebug]: { isa: 'XCBuildConfiguration', buildSettings: {}, name: 'Debug' },
          [`${ids.projectDebug}_comment`]: 'Debug',
          [ids.projectRelease]: { isa: 'XCBuildConfiguration', buildSettings: {}, name: 'Release' },
          [`${ids.projectRelease}_comment`]: 'Release',
        },
        XCConfigurationList: {
          [ids.appConfigurationList]: {
            isa: 'XCConfigurationList',
            buildConfigurations: targetConfigurations,
            defaultConfigurationIsVisible: 0,
            defaultConfigurationName: 'Release',
          },
          [`${ids.appConfigurationList}_comment`]: 'Build configuration list for PBXNativeTarget "Tempo"',
          [ids.projectConfigurationList]: {
            isa: 'XCConfigurationList',
            buildConfigurations: projectConfigurations,
            defaultConfigurationIsVisible: 0,
            defaultConfigurationName: 'Release',
          },
          [`${ids.projectConfigurationList}_comment`]: 'Build configuration list for PBXProject "Tempo"',
        },
      },
    },
  };
  return project;
}

test('Live Activity plugin embeds and versions the widget extension in an Xcode fixture', async () => {
  const mobileRoot = path.resolve(__dirname, '..');
  const scratchRoot = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'tempo-live-activity-'));
  const fixturePath = path.join(scratchRoot, 'Tempo.xcodeproj', 'project.pbxproj');

  try {
    fs.mkdirSync(path.dirname(fixturePath), { recursive: true });
    fs.mkdirSync(path.join(scratchRoot, 'ios'), { recursive: true });
    const project = createFixtureProject(fixturePath);
    const config = withLiveActivity({
      version: APP_VERSION,
      ios: {
        bundleIdentifier: APP_BUNDLE_IDENTIFIER,
        buildNumber: APP_BUILD_NUMBER,
        appleTeamId: 'A1B2C3D4E5',
      },
      mods: { ios: { xcodeproj: (modConfig: any) => modConfig } },
    });

    await config.mods.ios.xcodeproj({
      ...config,
      modResults: project,
      modRequest: {
        projectRoot: mobileRoot,
        platformProjectRoot: path.join(scratchRoot, 'ios'),
        platform: 'ios',
        modName: 'xcodeproj',
      },
    });

    fs.writeFileSync(fixturePath, project.writeSync());
    const generatedProject = xcode.project(fixturePath).parseSync();
    assertLiveActivityProject(generatedProject);
    assert.strictEqual(
      appConfig.extra.eas.build.experimental.ios.appExtensions.find((extension: any) => extension.targetName === 'TempoWidget')?.bundleIdentifier,
      WIDGET_BUNDLE_IDENTIFIER,
    );

    const widgetPlistPath = path.join(scratchRoot, 'ios', 'TempoWidget', 'TempoWidget-Info.plist');
    const widgetPlist = fs.readFileSync(widgetPlistPath, 'utf8');
    assertWidgetVersionsMatchHost(generatedProject, widgetPlist);
    assert.match(widgetPlist, /<key>CFBundleShortVersionString<\/key>\s*<string>\$\(MARKETING_VERSION\)<\/string>/);
    assert.match(widgetPlist, /<key>CFBundleVersion<\/key>\s*<string>\$\(CURRENT_PROJECT_VERSION\)<\/string>/);

    const host = generatedProject.pbxNativeTargetSection()[generatedProject.getFirstTarget().uuid];
    const targetDependencies = generatedProject.hash.project.objects.PBXTargetDependency;
    const widgetEntries = Object.entries(generatedProject.pbxNativeTargetSection())
      .filter(([, target]: [string, any]) => target?.isa === 'PBXNativeTarget' && normalize(target.name) === 'TempoWidget');
    assert.strictEqual(widgetEntries.length, 1);
    const [widgetUuid, widgetTarget] = widgetEntries[0] as [string, any];
    const dependencyIndex = host.dependencies.findIndex(({ value }: { value: string }) => targetDependencies[value]?.target === widgetUuid);
    assert.notStrictEqual(dependencyIndex, -1, 'Fixture must contain the generated host dependency before mutation');
    host.dependencies.splice(dependencyIndex, 1);
    const copyFilesBuildPhases = generatedProject.hash.project.objects.PBXCopyFilesBuildPhase;
    const buildFiles = generatedProject.pbxBuildFileSection();
    const legacyEmbedPhase = host.buildPhases
      .map(({ value }: { value: string }) => copyFilesBuildPhases[value])
      .find((phase: any) => phase?.files?.some(({ value }: { value: string }) =>
        buildFiles[value]?.fileRef === widgetTarget.productReference,
      ));
    assert.ok(legacyEmbedPhase, 'Fixture must contain the widget product in a host copy phase before mutation');
    legacyEmbedPhase.name = '"Copy Files"';
    fs.writeFileSync(widgetPlistPath, widgetPlist.replace('$(MARKETING_VERSION)', '1.0').replace('$(CURRENT_PROJECT_VERSION)', '1'));
    fs.writeFileSync(fixturePath, generatedProject.writeSync());

    const existingProject = xcode.project(fixturePath).parseSync();
    await config.mods.ios.xcodeproj({
      ...config,
      modResults: existingProject,
      modRequest: {
        projectRoot: mobileRoot,
        platformProjectRoot: path.join(scratchRoot, 'ios'),
        platform: 'ios',
        modName: 'xcodeproj',
      },
    });

    fs.writeFileSync(fixturePath, existingProject.writeSync());
    const reconciledProject = xcode.project(fixturePath).parseSync();
    const reconciledWidgetTargets = Object.values(reconciledProject.pbxNativeTargetSection())
      .filter((target: any) => target?.isa === 'PBXNativeTarget' && normalize(target.name) === 'TempoWidget');
    assert.strictEqual(reconciledWidgetTargets.length, 1, 'Re-running the plugin must not add a duplicate widget target');
    assertLiveActivityProject(reconciledProject);
    const reconciledWidgetPlist = fs.readFileSync(widgetPlistPath, 'utf8');
    assertWidgetVersionsMatchHost(reconciledProject, reconciledWidgetPlist);
    assert.match(reconciledWidgetPlist, /<key>CFBundleShortVersionString<\/key>\s*<string>\$\(MARKETING_VERSION\)<\/string>/);
    assert.match(reconciledWidgetPlist, /<key>CFBundleVersion<\/key>\s*<string>\$\(CURRENT_PROJECT_VERSION\)<\/string>/);

    reconciledProject.addTarget('TempoWidget', 'app_extension', 'TempoWidget', WIDGET_BUNDLE_IDENTIFIER);
    fs.writeFileSync(fixturePath, reconciledProject.writeSync());
    const duplicateProject = xcode.project(fixturePath).parseSync();
    const duplicateWidgetTargets = Object.values(duplicateProject.pbxNativeTargetSection())
      .filter((target: any) => target?.isa === 'PBXNativeTarget' && normalize(target.name) === 'TempoWidget');
    assert.strictEqual(duplicateWidgetTargets.length, 2, 'Fixture must reproduce an older prebuild that already duplicated the widget target');
    await assert.rejects(async () => {
      await config.mods.ios.xcodeproj({
        ...config,
        modResults: duplicateProject,
        modRequest: {
          projectRoot: mobileRoot,
          platformProjectRoot: path.join(scratchRoot, 'ios'),
          platform: 'ios',
          modName: 'xcodeproj',
        },
      });
    }, /Multiple TempoWidget targets found.*npx expo prebuild --clean/);
  } finally {
    fs.rmSync(scratchRoot, { recursive: true, force: true });
  }
});
