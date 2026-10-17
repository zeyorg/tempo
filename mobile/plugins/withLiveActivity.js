// Expo config plugin that wires up the TempoWidget extension for Live Activities.
//
// What it does:
//   1. Adds NSSupportsLiveActivities + NSSupportsLiveActivitiesFrequentUpdates
//      to the main app's Info.plist
//   2. Copies mobile/modules/TempoWidget/ source files into ios/TempoWidget/
//   3. Adds the TempoWidget extension target to the Xcode project
//   4. Sets build settings (bundle ID, deployment target, Swift version)
//   5. Embeds the extension in the main app target
//
// Runs during: npx expo prebuild (or eas build, which prebuild first)
// Safe to re-run: idempotent — skips target creation if already present

const { withDangerousMod, withXcodeProject, withInfoPlist } = require('expo/config-plugins');
const path = require('path');
const fs = require('fs');

const WIDGET_TARGET = 'TempoWidget';
// Matches the actual minimum used throughout LiveActivity.swift / TempoWidgetExtension.swift
// (base Live Activity APIs gate at 16.2; interactive buttons gate separately at 17.0 via @available).
const DEPLOYMENT_TARGET = '16.2';
const GOOGLE_MODULAR_PODS = [
  "  pod 'GoogleUtilities', :modular_headers => true",
  "  pod 'RecaptchaInterop', :modular_headers => true",
];
const RESOURCE_BUNDLE_SIGNING_PATCH = [
  "    installer.target_installation_results.pod_target_installation_results.each do |_pod_name, target_installation_result|",
  '      target_installation_result.resource_bundle_targets.each do |resource_bundle_target|',
  '        resource_bundle_target.build_configurations.each do |config|',
  "          config.build_settings['CODE_SIGNING_ALLOWED'] = 'NO'",
  '        end',
  '      end',
  '    end',
].join('\n');

// ─── Step 1: Info.plist ───────────────────────────────────────────────────────

function withLiveActivityInfoPlist(config) {
  return withInfoPlist(config, (config) => {
    config.modResults.NSSupportsLiveActivities = true;
    config.modResults.NSSupportsLiveActivitiesFrequentUpdates = true;
    return config;
  });
}

function withGoogleSignInPodfile(config) {
  return withDangerousMod(config, [
    'ios',
    async (config) => {
      const podfilePath = path.join(config.modRequest.platformProjectRoot, 'Podfile');
      if (!fs.existsSync(podfilePath)) return config;

      let podfile = fs.readFileSync(podfilePath, 'utf8');
      if (
        GOOGLE_MODULAR_PODS.every((line) => podfile.includes(line)) &&
        podfile.includes("CODE_SIGNING_ALLOWED'] = 'NO'")
      ) {
        return config;
      }

      const insertAfter = '  use_expo_modules!';
      const linesToInsert = GOOGLE_MODULAR_PODS.filter((line) => !podfile.includes(line)).join('\n');
      podfile = podfile.includes(insertAfter)
        ? podfile.replace(insertAfter, `${insertAfter}\n\n${linesToInsert}`)
        : `${podfile.trimEnd()}\n\n${linesToInsert}\n`;

      if (!podfile.includes("CODE_SIGNING_ALLOWED'] = 'NO'")) {
        podfile = podfile.includes('post_install do |installer|')
          ? podfile.replace(/post_install do \|installer\|\n/, `post_install do |installer|\n${RESOURCE_BUNDLE_SIGNING_PATCH}\n`)
          : `${podfile.trimEnd()}\n\npost_install do |installer|\n${RESOURCE_BUNDLE_SIGNING_PATCH}\nend\n`;
      }

      fs.writeFileSync(podfilePath, podfile);
      return config;
    },
  ]);
}

// ─── Step 2 & 3: Xcode project ────────────────────────────────────────────────

function withLiveActivityXcode(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const platformRoot = config.modRequest.platformProjectRoot; // .../ios/
    const projectRoot = config.modRequest.projectRoot;           // .../mobile/

    const nativeTargets = project.pbxNativeTargetSection() || {};
    // xcode serializes added target names with quotes; normalize them for repeat prebuilds.
    const widgetTargets = Object.entries(nativeTargets).filter(([, target]) =>
      target?.isa === 'PBXNativeTarget' && String(target.name).replace(/^"(.*)"$/, '$1') === WIDGET_TARGET,
    );
    // shortcut: don't merge legacy duplicate PBX graphs; regenerate them with a clean prebuild.
    if (widgetTargets.length > 1) {
      throw new Error('Multiple TempoWidget targets found. Run `npx expo prebuild --clean` to regenerate the iOS project.');
    }
    const existingWidget = widgetTargets[0];
    const bundleId = `${config.ios?.bundleIdentifier ?? 'com.tempo.focus'}.widget`;
    const developmentTeam = config.ios?.appleTeamId ?? process.env.EXPO_APPLE_TEAM_ID ?? '3879GPB4L5';

    // ── Copy source files into ios/TempoWidget/ ──
    const srcDir = path.join(projectRoot, 'modules', 'TempoWidget');
    const dstDir = path.join(platformRoot, WIDGET_TARGET);
    fs.mkdirSync(dstDir, { recursive: true });

    const widgetFiles = fs.readdirSync(srcDir).filter((f) => !f.startsWith('.'));
    for (const file of widgetFiles) {
      fs.copyFileSync(path.join(srcDir, file), path.join(dstDir, file));
    }

    let widgetTargetUuid;
    let widgetProjectTarget;
    if (existingWidget) {
      [widgetTargetUuid, widgetProjectTarget] = existingWidget;
    } else {
      const widgetTarget = project.addTarget(
        WIDGET_TARGET,
        'app_extension',
        WIDGET_TARGET,
        bundleId,
      );
      widgetTargetUuid = widgetTarget.uuid;
      widgetProjectTarget = project.pbxNativeTargetSection()[widgetTargetUuid];

      const swiftFiles = widgetFiles.filter((f) => f.endsWith('.swift'));
      const widgetGroup = project.addPbxGroup(
        swiftFiles,
        WIDGET_TARGET,
        WIDGET_TARGET,
      );
      const firstProject = project.getFirstProject().firstProject;
      project.addToPbxGroup(widgetGroup.uuid, firstProject.mainGroup);
      project.addBuildPhase(
        swiftFiles,
        'PBXSourcesBuildPhase',
        'Sources',
        widgetTargetUuid,
      );
    }

    // ── Make the host dependency and extension embed phase explicit ──
    const hostTargetUuid = project.getFirstTarget().uuid;
    const hostTarget = project.pbxNativeTargetSection()[hostTargetUuid];
    const targetDependencies = project.hash.project.objects.PBXTargetDependency ?? {};
    const hasHostDependency = (hostTarget.dependencies ?? []).some(({ value }) =>
      targetDependencies[value]?.target === widgetTargetUuid,
    );
    if (!hasHostDependency) project.addTargetDependency(hostTargetUuid, [widgetTargetUuid]);

    const copyFilesBuildPhases = project.hash.project.objects.PBXCopyFilesBuildPhase ?? {};
    const buildFiles = project.pbxBuildFileSection();
    const embedPhase = (hostTarget.buildPhases ?? [])
      .map(({ value }) => copyFilesBuildPhases[value])
      .find((phase) => phase?.files?.some(({ value }) =>
        buildFiles[value]?.fileRef === widgetProjectTarget.productReference,
      ));
    if (!embedPhase) throw new Error('Could not find the TempoWidget product in a host copy phase.');
    embedPhase.name = '"Embed App Extensions"';
    embedPhase.dstSubfolderSpec = 13;

    // ── Configure build settings for the widget target ──
    const buildConfigs = project.pbxXCBuildConfigurationSection();
    const hostConfigList = hostTarget.buildConfigurationList;
    const hostConfigListId = hostConfigList?.value ?? hostConfigList;
    const hostConfigurations = project.pbxXCConfigurationList()?.[hostConfigListId]?.buildConfigurations ?? [];
    const hostBuildSettingsByName = new Map(hostConfigurations.map(({ value }) => {
      const hostConfig = buildConfigs[value];
      return [String(hostConfig?.name ?? '').replace(/^"(.*)"$/, '$1'), hostConfig?.buildSettings ?? {}];
    }));
    const targetConfigList = widgetProjectTarget.buildConfigurationList;
    const configListId = targetConfigList?.value ?? targetConfigList;

    if (configListId) {
      const configList = project.pbxXCConfigurationList()?.[configListId];
      const configIds = (configList?.buildConfigurations ?? []).map((c) => c.value);

      for (const configId of configIds) {
        const cfg = buildConfigs[configId];
        if (!cfg?.buildSettings) continue;
        const hostBuildSettings = hostBuildSettingsByName.get(String(cfg.name ?? '').replace(/^"(.*)"$/, '$1'));

        Object.assign(cfg.buildSettings, {
          PRODUCT_BUNDLE_IDENTIFIER: bundleId,
          MARKETING_VERSION: hostBuildSettings?.MARKETING_VERSION ?? config.version,
          CURRENT_PROJECT_VERSION: hostBuildSettings?.CURRENT_PROJECT_VERSION ?? config.ios?.buildNumber,
          DEVELOPMENT_TEAM: developmentTeam,
          SWIFT_VERSION: '5.9',
          IPHONEOS_DEPLOYMENT_TARGET: DEPLOYMENT_TARGET,
          TARGETED_DEVICE_FAMILY: '"1,2"',
          INFOPLIST_FILE: `${WIDGET_TARGET}/TempoWidget-Info.plist`,
          SKIP_INSTALL: 'YES',
          APPLICATION_EXTENSION_API_ONLY: 'YES',
          ALWAYS_EMBED_SWIFT_STANDARD_LIBRARIES: 'NO',
        });
      }
    }

    return config;
  });
}

// ─── Compose ──────────────────────────────────────────────────────────────────

module.exports = function withLiveActivity(config) {
  config = withLiveActivityInfoPlist(config);
  config = withGoogleSignInPodfile(config);
  config = withLiveActivityXcode(config);
  return config;
};
